//! Colours and widget styling in the spirit of the Steam desktop client:
//! deep blue-grey surfaces, one bright blue accent for anything interactive,
//! a single green call-to-action button, and small uppercase section labels.
//!
//! #1B2838, #171A21, #2A475E, #66C0F4 and #C7D5E0 are the hex values most
//! often published for Steam's palette. Valve does not publish an official
//! UI palette, so these come from third-party colour references.

use egui::{Color32, CornerRadius, FontFamily, FontId, Margin, Stroke, TextStyle};

pub const TOP_BAR: Color32 = Color32::from_rgb(0x17, 0x1a, 0x21);
pub const CANVAS: Color32 = Color32::from_rgb(0x1b, 0x28, 0x38);
pub const SIDEBAR: Color32 = Color32::from_rgb(0x17, 0x1d, 0x25);
pub const CARD: Color32 = Color32::from_rgb(0x16, 0x20, 0x2d);
pub const CARD_HOVER: Color32 = Color32::from_rgb(0x20, 0x30, 0x44);
pub const HIGHLIGHT: Color32 = Color32::from_rgb(0x2a, 0x47, 0x5e);
pub const ACCENT: Color32 = Color32::from_rgb(0x66, 0xc0, 0xf4);
pub const TEXT: Color32 = Color32::from_rgb(0xc7, 0xd5, 0xe0);
pub const TEXT_BRIGHT: Color32 = Color32::from_rgb(0xff, 0xff, 0xff);
pub const TEXT_DIM: Color32 = Color32::from_rgb(0x8f, 0x98, 0xa0);
pub const TEXT_FAINT: Color32 = Color32::from_rgb(0x5d, 0x6a, 0x77);
pub const PLAY_GREEN: Color32 = Color32::from_rgb(0x5c, 0xa8, 0x1f);
pub const PLAY_GREEN_HOVER: Color32 = Color32::from_rgb(0x74, 0xc4, 0x2c);
pub const DANGER: Color32 = Color32::from_rgb(0xd9, 0x4a, 0x4a);
pub const GOLD: Color32 = Color32::from_rgb(0xe5, 0xb9, 0x4a);

pub fn apply(ctx: &egui::Context) {
    ctx.set_theme(egui::Theme::Dark);
    ctx.global_style_mut(|style| {
        style.text_styles = [
            (TextStyle::Heading, FontId::new(24.0, FontFamily::Proportional)),
            (TextStyle::Body, FontId::new(14.0, FontFamily::Proportional)),
            (TextStyle::Button, FontId::new(14.0, FontFamily::Proportional)),
            (TextStyle::Small, FontId::new(11.0, FontFamily::Proportional)),
            (TextStyle::Monospace, FontId::new(13.0, FontFamily::Monospace)),
        ]
        .into();
        style.spacing.item_spacing = egui::vec2(8.0, 6.0);
        style.spacing.button_padding = egui::vec2(12.0, 6.0);
        style.spacing.interact_size.y = 28.0;
        style.spacing.window_margin = Margin::same(16);

        let v = &mut style.visuals;
        v.dark_mode = true;
        v.override_text_color = None;
        v.panel_fill = CANVAS;
        v.window_fill = CARD;
        v.window_stroke = Stroke::new(1.0, HIGHLIGHT);
        v.window_corner_radius = CornerRadius::same(4);
        v.menu_corner_radius = CornerRadius::same(3);
        v.extreme_bg_color = Color32::from_rgb(0x10, 0x16, 0x1f);
        v.text_edit_bg_color = Some(Color32::from_rgb(0x10, 0x16, 0x1f));
        v.faint_bg_color = CARD;
        v.hyperlink_color = ACCENT;
        v.selection.bg_fill = HIGHLIGHT;
        v.selection.stroke = Stroke::new(1.0, ACCENT);

        let round = CornerRadius::same(3);
        let w = &mut v.widgets;
        w.noninteractive.bg_fill = CARD;
        w.noninteractive.weak_bg_fill = CARD;
        w.noninteractive.bg_stroke = Stroke::new(1.0, Color32::from_rgb(0x2a, 0x34, 0x40));
        w.noninteractive.fg_stroke = Stroke::new(1.0, TEXT);
        w.noninteractive.corner_radius = round;

        w.inactive.bg_fill = Color32::from_rgb(0x2a, 0x34, 0x40);
        w.inactive.weak_bg_fill = Color32::from_rgb(0x2a, 0x34, 0x40);
        w.inactive.bg_stroke = Stroke::NONE;
        w.inactive.fg_stroke = Stroke::new(1.0, TEXT);
        w.inactive.corner_radius = round;

        w.hovered.bg_fill = HIGHLIGHT;
        w.hovered.weak_bg_fill = HIGHLIGHT;
        w.hovered.bg_stroke = Stroke::new(1.0, ACCENT);
        w.hovered.fg_stroke = Stroke::new(1.5, TEXT_BRIGHT);
        w.hovered.corner_radius = round;

        w.active.bg_fill = ACCENT;
        w.active.weak_bg_fill = ACCENT;
        w.active.bg_stroke = Stroke::new(1.0, ACCENT);
        w.active.fg_stroke = Stroke::new(1.5, Color32::from_rgb(0x0e, 0x14, 0x1b));
        w.active.corner_radius = round;

        w.open = w.hovered;
    });
}

/// Small uppercase label used above every section, Steam-style.
pub fn section_label(ui: &mut egui::Ui, text: &str) {
    ui.label(
        egui::RichText::new(text.to_uppercase())
            .size(12.0)
            .color(TEXT_DIM)
            .strong(),
    );
}
