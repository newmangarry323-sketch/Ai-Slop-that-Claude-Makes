//! Starlog: a log of the stars you've seen, with photos and notes.

// Hide the console window on Windows release builds.
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod achievements;
mod app;
mod catalog;
mod model;
mod theme;

use model::Store;

fn main() -> eframe::Result {
    let dir = Store::default_dir();
    let (store, outcome) = match Store::open(&dir) {
        Ok(opened) => opened,
        Err(e) => {
            eprintln!("starlog: {e}");
            std::process::exit(1);
        }
    };

    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("Starlog")
            .with_app_id("starlog")
            .with_inner_size([1280.0, 820.0])
            .with_min_inner_size([960.0, 600.0]),
        ..Default::default()
    };

    eframe::run_native(
        "Starlog",
        options,
        Box::new(move |cc| {
            egui_extras::install_image_loaders(&cc.egui_ctx);
            theme::apply(&cc.egui_ctx);
            Ok(Box::new(app::StarlogApp::new(store, outcome)))
        }),
    )
}
