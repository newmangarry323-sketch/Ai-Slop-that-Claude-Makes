//! Liquid Glass demo as a single Windows .exe.
//!
//! The web page (index.html, style.css, glass.js) is copied into the program
//! when it is compiled, so the .exe needs no other files. It is shown in
//! WebView2, the Chromium-based web view that ships with Windows 10 and 11,
//! which is why the refraction works here like it does in Chrome or Edge.

// Don't open a console window next to the app.
#![cfg_attr(windows, windows_subsystem = "windows")]

use std::path::PathBuf;

use tao::{
    dpi::{LogicalPosition, LogicalSize},
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoop},
    window::WindowBuilder,
};
use wry::{WebContext, WebViewBuilder};

// The three files of the demo, read at compile time from the folder above.
const PAGE: &str = include_str!("../../index.html");
const STYLE: &str = include_str!("../../style.css");
const SCRIPT: &str = include_str!("../../glass.js");

/// Puts the CSS and JS straight into the HTML, because a page loaded from a
/// string can't fetch files next to it.
fn build_page() -> String {
    let css_link = r#"<link rel="stylesheet" href="style.css">"#;
    let js_tag = r#"<script src="glass.js"></script>"#;
    assert!(PAGE.contains(css_link) && PAGE.contains(js_tag),
            "index.html no longer links style.css / glass.js the way main.rs expects");
    PAGE.replace(css_link, &format!("<style>\n{STYLE}\n</style>"))
        .replace(js_tag, &format!("<script>\n{SCRIPT}\n</script>"))
}

/// WebView2 keeps a cache folder. By default it sits next to the .exe, which
/// fails in read-only places like Program Files, so use %LOCALAPPDATA% instead.
fn data_dir() -> Option<PathBuf> {
    std::env::var_os("LOCALAPPDATA").map(|base| PathBuf::from(base).join("LiquidGlassDemo"))
}

/// Runs inside the page in test mode. `window.ipc` is wry's bridge back to Rust.
const SMOKE_TEST_SCRIPT: &str = r#"
  window.addEventListener('load', () => setTimeout(() => {
    window.ipc.postMessage(JSON.stringify({
      classes: document.documentElement.className,
      filters: document.querySelectorAll('#glass-defs filter').length,
      mapsBuilt: [...document.querySelectorAll('[data-glass]')]
        .filter(el => el.style.getPropertyValue('--map-url')).length,
      userAgent: navigator.userAgent
    }));
  }, 2500));
"#;

fn main() {
    if let Err(message) = run() {
        show_error(&message);
        std::process::exit(1);
    }
}

fn run() -> Result<(), String> {
    let event_loop = EventLoop::new();

    // 1180 × 960 fits the phone and the panel side by side. On smaller screens,
    // shrink to fit and centre the window (below 700 px tall the page switches
    // to its phone-only layout).
    let mut size: LogicalSize<f64> = LogicalSize::new(1180.0, 960.0);
    let mut position = None;
    if let Some(monitor) = event_loop.primary_monitor() {
        let screen: LogicalSize<f64> = monitor.size().to_logical(monitor.scale_factor());
        size.width = size.width.min(screen.width * 0.92);
        size.height = size.height.min(screen.height * 0.86);
        let origin: LogicalPosition<f64> = monitor.position().to_logical(monitor.scale_factor());
        position = Some(LogicalPosition::new(
            origin.x + (screen.width - size.width) / 2.0,
            origin.y + (screen.height - size.height) / 2.0 * 0.6, // a little above centre
        ));
    }

    let mut window = WindowBuilder::new()
        .with_title("Liquid Glass demo")
        .with_inner_size(size)
        .with_min_inner_size(LogicalSize::new(360.0, 560.0));
    if let Some(position) = position {
        window = window.with_position(position);
    }
    let window = window
        .build(&event_loop)
        .map_err(|e| format!("Couldn't open a window: {e}"))?;

    let mut context = WebContext::new(data_dir());
    let mut builder = WebViewBuilder::new_with_web_context(&mut context).with_html(build_page());

    // Test mode for the build machine: once the page has run, it reports what it
    // set up, and we write that to the file named by LIQUID_GLASS_SMOKE_TEST.
    if let Some(report_path) = std::env::var_os("LIQUID_GLASS_SMOKE_TEST") {
        builder = builder
            .with_initialization_script(SMOKE_TEST_SCRIPT)
            .with_ipc_handler(move |request| {
                if let Err(e) = std::fs::write(&report_path, request.body()) {
                    show_error(&format!("Couldn't write the smoke-test report: {e}"));
                }
            });
    }

    let _webview = builder
        .build(&window)
        .map_err(|e| {
            format!(
                "Couldn't start WebView2: {e}\n\n\
                 This app needs the Microsoft Edge WebView2 Runtime. It comes with \
                 Windows 11 and updated Windows 10. If it's missing, install the \
                 \"Evergreen\" runtime from Microsoft's WebView2 download page."
            )
        })?;

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        if let Event::WindowEvent { event: WindowEvent::CloseRequested, .. } = event {
            *control_flow = ControlFlow::Exit;
        }
    });
}

#[cfg(windows)]
fn show_error(message: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
    let wide = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
    let (text, title) = (wide(message), wide("Liquid Glass demo"));
    // SAFETY: both buffers are NUL-terminated UTF-16 and outlive the call.
    unsafe { MessageBoxW(std::ptr::null_mut(), text.as_ptr(), title.as_ptr(), MB_OK | MB_ICONERROR) };
}

#[cfg(not(windows))]
fn show_error(message: &str) {
    eprintln!("{message}");
}

#[cfg(test)]
mod tests {
    #[test]
    fn page_is_self_contained() {
        let page = super::build_page();
        assert!(!page.contains("href=\"style.css\""));
        assert!(!page.contains("src=\"glass.js\""));
        assert!(page.contains("makeDisplacementMap"));
        assert!(page.len() < 2 * 1024 * 1024, "WebView2 limits HTML strings to 2 MB");
    }
}
