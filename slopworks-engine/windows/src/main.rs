//! The editor of the Slopworks Engine as one Windows program.
//!
//! The editor is a web page. The page is copied into this program when it is compiled, and shown in WebView2: the web
//! view made from Chromium that comes with Windows 10 and 11. Projects are kept in %LOCALAPPDATA%\SlopworksEngine.

#![cfg_attr(windows, windows_subsystem = "windows")] // no black window next to the program

use std::{borrow::Cow, path::PathBuf, time::{Duration, Instant}};

use tao::{
    dpi::{LogicalPosition, LogicalSize},
    event::{Event, StartCause, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    monitor::MonitorHandle,
    window::{Fullscreen, WindowBuilder},
};
use wry::{http::Response, NewWindowResponse, WebContext, WebViewBuilder};

/// Made by: node tools/build.mjs editor
const PAGE: &[u8] = include_bytes!("../../dist/SlopworksEditor.html");
/// Where the page seems to come from. This must never change: the web view keeps the projects under this address.
const SCHEME: &str = "slopworks";
const ADDRESS: &str = "slopworks://editor/";
const TITLE: &str = "Slopworks Engine";
/// The colour of the editor, so that the window doesn't flash white at the start.
const DARK: (u8, u8, u8, u8) = (32, 35, 39, 255);
/// A script in the game may be busy for 5 seconds before the engine stops it. After that the page should answer.
const PATIENCE: Duration = Duration::from_secs(7);

/// Runs inside the page before anything else. `ipc` is the way back to this program. The menu of the browser, with
/// "Back" and "Print", only makes sense where there is text to copy or a place to paste it.
const LISTEN: &str = "document.addEventListener('fullscreenchange', () => ipc.postMessage(document.fullscreenElement ? 'full' : 'window'));
    addEventListener('contextmenu', e => { if (!e.target.closest?.('input, textarea') && !String(getSelection())) e.preventDefault(); });";
/// Asks the page whether the window may be closed. It saves what is left, and asks the person if that isn't possible.
const MAY_CLOSE: &str = "ipc.postMessage('heard'); window.editor ? editor.quit().then(ok => ipc.postMessage(ok ? 'close' : 'stay')) : ipc.postMessage('close');";
/// Only for the build machine: tries the editor and reports what happened. See test.js.
const TEST: &str = include_str!("test.js");

/// What the page can ask this program to do.
enum Wish { Heard, Close, Stay, Full(bool), Title(String) }

fn main() {
    if let Err(message) = run() {
        show_error(&message);
        std::process::exit(1);
    }
}

fn run() -> Result<(), String> {
    let events = EventLoopBuilder::<Wish>::with_user_event().build();
    let mut window = WindowBuilder::new().with_title(TITLE).with_min_inner_size(LogicalSize::new(800.0, 500.0)).with_background_color(DARK);
    if let Some((place, size)) = events.primary_monitor().map(|m| fit(&m)) {
        window = window.with_position(place).with_inner_size(size);
    }
    #[cfg(windows)]
    {
        use tao::{platform::windows::{IconExtWindows, WindowBuilderExtWindows}, window::Icon};
        window = window.with_window_icon(Icon::from_resource(1, None).ok()).with_taskbar_icon(Icon::from_resource(1, None).ok());
    }
    let window = window.build(&events).map_err(|e| format!("Couldn't open a window: {e}"))?;

    let report = std::env::var_os("SLOPWORKS_TEST").map(PathBuf::from);
    let (tell, titles) = (events.create_proxy(), events.create_proxy());
    let mut context = WebContext::new(data_folder());
    let mut view = WebViewBuilder::new_with_web_context(&mut context)
        .with_background_color(DARK)
        .with_custom_protocol(SCHEME.into(), |_, request| page(request.uri().path()))
        .with_url(ADDRESS)
        .with_initialization_script(LISTEN)
        // Something dropped onto the window mustn't replace the editor.
        .with_navigation_handler(is_own)
        // "Build and play" opens the finished game in its own window. Other pages belong into the browser.
        .with_new_window_req_handler(|url, _| if is_web(&url) { open_in_browser(&url); NewWindowResponse::Deny } else { NewWindowResponse::Allow })
        .with_document_title_changed_handler(move |title| { let _ = titles.send_event(Wish::Title(title)); });
    if report.is_some() { view = view.with_initialization_script(TEST); }
    let view = view.with_ipc_handler(move |message| {
        let wish = match message.body().as_str() {
            "heard" => Wish::Heard,
            "close" => Wish::Close,
            "stay" => Wish::Stay,
            "full" => Wish::Full(true),
            "window" => Wish::Full(false),
            text => { if let Some(file) = &report { let _ = std::fs::write(file, text); } return; }
        };
        let _ = tell.send_event(wish);
    });
    #[cfg(windows)]
    let view = {
        use wry::WebViewBuilderExtWindows;
        view.with_https_scheme(true) // some abilities of the browser are only there for safe addresses
            .with_browser_accelerator_keys(false) // F5, Ctrl+P and Ctrl+F belong to the editor, not to the browser
    };
    let view = view.build(&window).map_err(|e| format!(
        "Couldn't start WebView2: {e}\n\nThe editor needs the Microsoft Edge WebView2 Runtime. It comes with Windows 11 \
         and with updated versions of Windows 10. If it is missing, install the \"Evergreen\" runtime from Microsoft's \
         WebView2 page, or open SlopworksEditor.html in a browser instead."))?;

    let mut asked: Option<Instant> = None; // since when the page has been asked whether the window may close, until it answers
    events.run(move |event, _, flow| {
        *flow = asked.map_or(ControlFlow::Wait, |since| ControlFlow::WaitUntil(since + PATIENCE));
        match event {
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => {
                asked = Some(Instant::now());
                *flow = if view.evaluate_script(MAY_CLOSE).is_ok() { ControlFlow::WaitUntil(Instant::now() + PATIENCE) } else { ControlFlow::Exit };
            }
            // No answer at all: the page hangs. What was changed more than a moment ago is saved anyway.
            Event::NewEvents(StartCause::ResumeTimeReached { .. }) if asked.is_some() => *flow = ControlFlow::Exit,
            Event::UserEvent(Wish::Heard | Wish::Stay) => { asked = None; *flow = ControlFlow::Wait; }
            Event::UserEvent(Wish::Close) => *flow = ControlFlow::Exit,
            Event::UserEvent(Wish::Full(on)) => window.set_fullscreen(on.then_some(Fullscreen::Borderless(None))),
            Event::UserEvent(Wish::Title(title)) => window.set_title(&if title.is_empty() || title == TITLE { TITLE.into() } else { format!("{title} - {TITLE}") }),
            _ => {}
        }
    });
}

/// Where the window goes: in the middle, and as large as it is useful.
fn fit(monitor: &MonitorHandle) -> (LogicalPosition<f64>, LogicalSize<f64>) {
    let (screen, origin) = (monitor.size().to_logical::<f64>(monitor.scale_factor()), monitor.position().to_logical::<f64>(monitor.scale_factor()));
    let size = LogicalSize::new((screen.width * 0.92).min(1720.0), (screen.height * 0.86).min(1040.0));
    (LogicalPosition::new(origin.x + (screen.width - size.width) / 2.0, origin.y + (screen.height - size.height) * 0.35), size)
}

/// Answers what the web view asks for: there is only this one page.
fn page(path: &str) -> Response<Cow<'static, [u8]>> {
    let (status, body) = if path == "/" { (200, PAGE) } else { (404, &b"There is nothing here."[..]) };
    Response::builder().status(status).header("Content-Type", "text/html; charset=utf-8").header("Cache-Control", "no-store").body(Cow::Borrowed(body)).expect("a valid answer")
}

/// Is this the page of the editor? On Windows, slopworks://editor/ is called https://slopworks.editor/.
fn is_own(url: String) -> bool { url.starts_with(ADDRESS) || url.starts_with("https://slopworks.editor/") || url == "about:blank" }
fn is_web(url: &str) -> bool { (url.starts_with("https://") || url.starts_with("http://")) && !is_own(url.into()) }

/// The web view keeps the projects here. Next to the program it wouldn't always be allowed to write.
fn data_folder() -> Option<PathBuf> { std::env::var_os("LOCALAPPDATA").map(|base| PathBuf::from(base).join("SlopworksEngine")) }

#[cfg(windows)]
fn wide(text: &str) -> Vec<u16> { text.encode_utf16().chain(std::iter::once(0)).collect() }

#[cfg(windows)]
fn show_error(message: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
    let (text, title) = (wide(message), wide(TITLE));
    // SAFETY: both texts end with a zero and live until the call is over.
    unsafe { MessageBoxW(std::ptr::null_mut(), text.as_ptr(), title.as_ptr(), MB_OK | MB_ICONERROR) };
}
#[cfg(not(windows))]
fn show_error(message: &str) { eprintln!("{message}"); }

#[cfg(windows)]
fn open_in_browser(url: &str) {
    use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};
    let (how, what) = (wide("open"), wide(url));
    // SAFETY: both texts end with a zero and live until the call is over. Only web addresses get here: see is_web.
    unsafe { ShellExecuteW(std::ptr::null_mut(), how.as_ptr(), what.as_ptr(), std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL) };
}
#[cfg(not(windows))]
fn open_in_browser(url: &str) { println!("{url}"); }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_page_is_inside() {
        let text = std::str::from_utf8(PAGE).unwrap();
        assert!(text.starts_with("<!doctype html>") && text.contains("Slopworks Engine"));
        assert_eq!(page("/").status(), 200);
        assert_eq!(page("/favicon.ico").status(), 404);
    }

    #[test]
    fn only_other_web_pages_go_to_the_browser() {
        for own in ["slopworks://editor/", "https://slopworks.editor/#project=1", "about:blank"] { assert!(is_own(own.into()) && !is_web(own), "{own}"); }
        for web in ["https://example.com/", "http://slopworks.editor.example.com/", "https://slopworks.editor.example.com/"] { assert!(is_web(web) && !is_own(web.into()), "{web}"); }
        // A finished game, and things that must not be started from a script.
        for other in ["blob:https://slopworks.editor/1", "file:///C:/Windows/System32/calc.exe", "ms-settings:"] { assert!(!is_web(other) && !is_own(other.into()), "{other}"); }
    }
}
