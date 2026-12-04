//! The user interface.
//!
//! egui is an "immediate mode" GUI: every frame, `ui()` below runs from the
//! top and draws the whole window again from the current state. There are no
//! widget objects to keep in sync. Clicks are read straight from the widget
//! that was just drawn.
//!
//! Drawing code only borrows the log, so anything that changes it (selecting a
//! star, deleting a sighting...) is recorded as an [`Action`] and applied after
//! the frame is drawn, in [`StarlogApp::apply`].

use std::collections::{BTreeSet, HashMap};
use std::path::PathBuf;

use chrono::{Local, NaiveDate, NaiveDateTime, NaiveTime};
use egui::{
    Align, Align2, Color32, CornerRadius, FontId, Frame, Layout, Margin, Mesh, Pos2, Rect, RichText, Sense,
    Stroke, Ui, Vec2, pos2, vec2,
};

use crate::achievements::{self, ACHIEVEMENTS};
use crate::model::{
    CustomStar, Equipment, IMAGE_EXTENSIONS, OpenOutcome, Sighting, StarView, Store, bortle_label,
};
use crate::theme::{self, *};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Page {
    Library,
    Journal,
    Achievements,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Filter {
    All,
    Seen,
    NotSeen,
}

enum Action {
    Select(Option<String>),
    OpenStar(String),
    GoTo(Page),
    NewSighting(String),
    EditSighting(u64),
    AskDeleteSighting(u64),
    NewStar,
    EditStar(String),
    AskDeleteStar(String),
    ShowPhoto(String),
}

enum Confirm {
    DeleteSighting(u64),
    DeleteStar(String),
}

#[derive(PartialEq)]
enum ToastKind {
    Info,
    Error,
    Achievement,
}

struct Toast {
    title: String,
    body: String,
    kind: ToastKind,
    born: f64,
}

/// The "log a sighting" dialog while it is open.
struct SightingForm {
    editing: Option<u64>,
    star_id: String,
    date: String,
    time: String,
    location: String,
    equipment: Equipment,
    record_bortle: bool,
    bortle: u8,
    description: String,
    images: Vec<String>,
    /// Photos copied in while this dialog was open; removed again on Cancel.
    added: Vec<String>,
    /// Photos taken off the sighting; their files are removed on Save.
    removed: Vec<String>,
    path_input: String,
    error: Option<String>,
}

struct StarForm {
    editing: Option<String>,
    name: String,
    constellation: String,
    magnitude: String,
    note: String,
    error: Option<String>,
}

pub struct StarlogApp {
    store: Store,
    page: Page,
    selected: Option<String>,
    search: String,
    filter: Filter,
    sighting_form: Option<SightingForm>,
    star_form: Option<StarForm>,
    confirm: Option<Confirm>,
    photo: Option<String>,
    toasts: Vec<Toast>,
    unlocked: BTreeSet<&'static str>,
    pending_toasts: Vec<(String, String, ToastKind)>,
}

impl StarlogApp {
    pub fn new(store: Store, outcome: OpenOutcome) -> Self {
        let unlocked = achievements::unlocked_ids(&store.data);
        let mut app = Self {
            store,
            page: Page::Library,
            selected: None,
            search: String::new(),
            filter: Filter::All,
            sighting_form: None,
            star_form: None,
            confirm: None,
            photo: None,
            toasts: Vec::new(),
            unlocked,
            pending_toasts: Vec::new(),
        };
        if let OpenOutcome::RecoveredFromCorrupt(aside) = outcome {
            app.pending_toasts.push((
                "Your log file could not be read".into(),
                format!("It was kept as {} and a new log was started.", aside.display()),
                ToastKind::Error,
            ));
        }
        app
    }

    fn toast(
        &mut self,
        ctx: &egui::Context,
        title: impl Into<String>,
        body: impl Into<String>,
        kind: ToastKind,
    ) {
        self.toasts.push(Toast {
            title: title.into(),
            body: body.into(),
            kind,
            born: ctx.input(|i| i.time),
        });
    }

    /// Saves the log and announces any achievement that just unlocked.
    fn commit(&mut self, ctx: &egui::Context) {
        if let Err(e) = self.store.save() {
            self.toast(ctx, "Could not save", e, ToastKind::Error);
        }
        let now = achievements::unlocked_ids(&self.store.data);
        for a in ACHIEVEMENTS {
            if now.contains(a.id) && !self.unlocked.contains(a.id) {
                self.toast(
                    ctx,
                    format!("Achievement unlocked: {}", a.title),
                    a.description,
                    ToastKind::Achievement,
                );
            }
        }
        self.unlocked = now;
    }

    fn apply(&mut self, action: Action) {
        match action {
            Action::Select(id) => self.selected = id,
            Action::OpenStar(id) => {
                self.page = Page::Library;
                self.selected = Some(id);
            }
            Action::GoTo(page) => self.page = page,
            Action::NewSighting(star_id) => self.sighting_form = Some(self.new_sighting_form(star_id)),
            Action::EditSighting(id) => {
                if let Some(s) = self.store.data.sightings.iter().find(|s| s.id == id) {
                    self.sighting_form = Some(SightingForm {
                        editing: Some(id),
                        star_id: s.star_id.clone(),
                        date: s.seen_at.format("%Y-%m-%d").to_string(),
                        time: s.seen_at.format("%H:%M").to_string(),
                        location: s.location.clone(),
                        equipment: s.equipment,
                        record_bortle: s.bortle.is_some(),
                        bortle: s.bortle.unwrap_or(5),
                        description: s.description.clone(),
                        images: s.images.clone(),
                        added: Vec::new(),
                        removed: Vec::new(),
                        path_input: String::new(),
                        error: None,
                    });
                }
            }
            Action::AskDeleteSighting(id) => self.confirm = Some(Confirm::DeleteSighting(id)),
            Action::NewStar => {
                self.star_form = Some(StarForm {
                    editing: None,
                    name: self.search.trim().to_string(),
                    constellation: String::new(),
                    magnitude: String::new(),
                    note: String::new(),
                    error: None,
                })
            }
            Action::EditStar(id) => {
                if let Some(c) = self.store.data.custom_stars.iter().find(|c| c.id == id) {
                    self.star_form = Some(StarForm {
                        editing: Some(id),
                        name: c.name.clone(),
                        constellation: c.constellation.clone(),
                        magnitude: c.magnitude.map(|m| m.to_string()).unwrap_or_default(),
                        note: c.note.clone(),
                        error: None,
                    });
                }
            }
            Action::AskDeleteStar(id) => self.confirm = Some(Confirm::DeleteStar(id)),
            Action::ShowPhoto(name) => self.photo = Some(name),
        }
    }

    fn new_sighting_form(&self, star_id: String) -> SightingForm {
        let now = Local::now().naive_local();
        // Most people observe from the same few places, so start from the last one used.
        let last = self.store.data.sightings.iter().max_by_key(|s| (s.seen_at, s.id));
        SightingForm {
            editing: None,
            star_id,
            date: now.format("%Y-%m-%d").to_string(),
            time: now.format("%H:%M").to_string(),
            location: last.map(|s| s.location.clone()).unwrap_or_default(),
            equipment: last.map(|s| s.equipment).unwrap_or_default(),
            record_bortle: last.is_some_and(|s| s.bortle.is_some()),
            bortle: last.and_then(|s| s.bortle).unwrap_or(5),
            description: String::new(),
            images: Vec::new(),
            added: Vec::new(),
            removed: Vec::new(),
            path_input: String::new(),
            error: None,
        }
    }

    fn import_into_form(&mut self, ctx: &egui::Context, paths: Vec<PathBuf>) {
        let mut errors = Vec::new();
        let Some(form) = self.sighting_form.as_mut() else {
            return;
        };
        for path in paths {
            match self.store.import_image(&path) {
                Ok(name) => {
                    form.images.push(name.clone());
                    form.added.push(name);
                }
                Err(e) => errors.push(e),
            }
        }
        for e in errors {
            self.toast(ctx, "Photo not added", e, ToastKind::Error);
        }
    }

    fn handle_dropped_files(&mut self, ctx: &egui::Context) {
        let dropped: Vec<PathBuf> = ctx.input(|i| {
            i.raw
                .dropped_files
                .iter()
                .map(|f| f.path().to_path_buf())
                .filter(|p| !p.as_os_str().is_empty())
                .collect()
        });
        if dropped.is_empty() {
            return;
        }
        if self.star_form.is_some() || self.confirm.is_some() || self.photo.is_some() {
            self.toast(
                ctx,
                "Photos not added",
                "Close the open dialog first, then drop them again.",
                ToastKind::Info,
            );
            return;
        }
        if self.sighting_form.is_none() {
            match (&self.selected, self.page) {
                (Some(star), Page::Library) => {
                    self.sighting_form = Some(self.new_sighting_form(star.clone()))
                }
                _ => {
                    self.toast(
                        ctx,
                        "Pick a star first",
                        "Open a star in the library, then drop photos on the window.",
                        ToastKind::Info,
                    );
                    return;
                }
            }
        }
        self.import_into_form(ctx, dropped);
    }
}

impl eframe::App for StarlogApp {
    fn ui(&mut self, ui: &mut Ui, _frame: &mut eframe::Frame) {
        let ctx = ui.ctx().clone();
        for (title, body, kind) in std::mem::take(&mut self.pending_toasts) {
            self.toast(&ctx, title, body, kind);
        }
        self.handle_dropped_files(&ctx);

        let mut actions = Vec::new();
        self.top_bar(ui, &mut actions);
        match self.page {
            Page::Library => {
                self.sidebar(ui, &mut actions);
                egui::CentralPanel::default()
                    .frame(Frame::new().fill(CANVAS))
                    .show(ui, |ui| {
                        match self.selected.clone().and_then(|id| self.store.star(&id)) {
                            Some(star) => self.star_page(ui, &star, &mut actions),
                            None => self.home_page(ui, &mut actions),
                        }
                    });
            }
            Page::Journal => {
                egui::CentralPanel::default()
                    .frame(Frame::new().fill(CANVAS))
                    .show(ui, |ui| self.journal_page(ui, &mut actions));
            }
            Page::Achievements => {
                egui::CentralPanel::default()
                    .frame(Frame::new().fill(CANVAS))
                    .show(ui, |ui| self.achievements_page(ui));
            }
        }

        self.sighting_dialog(&ctx);
        self.star_dialog(&ctx);
        self.confirm_dialog(&ctx);
        self.photo_viewer(&ctx);
        self.draw_toasts(&ctx);

        for action in actions {
            self.apply(action);
        }
    }
}

// ---------------------------------------------------------------- top bar

impl StarlogApp {
    fn top_bar(&self, ui: &mut Ui, actions: &mut Vec<Action>) {
        egui::Panel::top("top_bar")
            .frame(Frame::new().fill(TOP_BAR).inner_margin(Margin::symmetric(24, 0)))
            .exact_size(56.0)
            .show(ui, |ui| {
                ui.horizontal_centered(|ui| {
                    let (rect, _) = ui.allocate_exact_size(vec2(22.0, 22.0), Sense::hover());
                    paint_sparkle(ui.painter(), rect.center(), 9.0, ACCENT);
                    ui.label(RichText::new("STARLOG").size(18.0).strong().color(TEXT_BRIGHT));
                    ui.add_space(28.0);
                    for (page, label) in [
                        (Page::Library, "LIBRARY"),
                        (Page::Journal, "JOURNAL"),
                        (Page::Achievements, "ACHIEVEMENTS"),
                    ] {
                        if nav_tab(ui, label, self.page == page).clicked() {
                            actions.push(Action::GoTo(page));
                        }
                        ui.add_space(10.0);
                    }
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        let seen = self.store.seen_star_ids().len();
                        let total = self.store.all_stars().len();
                        ui.label(
                            RichText::new(format!("{seen} / {total} STARS SEEN"))
                                .size(12.0)
                                .color(TEXT_DIM),
                        );
                    });
                });
            });
    }

    // ---------------------------------------------------------------- sidebar

    fn sidebar(&mut self, ui: &mut Ui, actions: &mut Vec<Action>) {
        egui::Panel::left("library_sidebar")
            .frame(Frame::new().fill(SIDEBAR).inner_margin(Margin::symmetric(10, 12)))
            .default_size(270.0)
            .size_range(220.0..=420.0)
            .show(ui, |ui| {
                let home = self.selected.is_none();
                let home_resp = sidebar_button(ui, "HOME", home);
                if home_resp.clicked() {
                    actions.push(Action::Select(None));
                }
                ui.add_space(6.0);
                ui.add(
                    egui::TextEdit::singleline(&mut self.search)
                        .hint_text("Search stars or constellations")
                        .desired_width(f32::INFINITY),
                );
                ui.add_space(2.0);
                ui.horizontal(|ui| {
                    for (f, label) in [
                        (Filter::All, "ALL"),
                        (Filter::Seen, "SEEN"),
                        (Filter::NotSeen, "NOT SEEN"),
                    ] {
                        let text = RichText::new(label).size(11.0).color(if self.filter == f {
                            TEXT_BRIGHT
                        } else {
                            TEXT_DIM
                        });
                        if ui.add(egui::Button::selectable(self.filter == f, text)).clicked() {
                            self.filter = f;
                        }
                    }
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        if ui
                            .add(egui::Button::new(RichText::new("+").size(14.0)).min_size(vec2(26.0, 22.0)))
                            .on_hover_text("Add a star that isn't in the list")
                            .clicked()
                        {
                            actions.push(Action::NewStar);
                        }
                    });
                });
                ui.add_space(4.0);
                ui.separator();

                let counts = sighting_counts(&self.store);
                let mut groups: Vec<(String, Vec<StarView>)> = Vec::new();
                let mut stars = self.store.all_stars();
                stars.retain(|s| s.matches(&self.search));
                stars.retain(|s| match self.filter {
                    Filter::All => true,
                    Filter::Seen => counts.contains_key(&s.id),
                    Filter::NotSeen => !counts.contains_key(&s.id),
                });
                stars.sort_by(|a, b| {
                    a.constellation
                        .cmp(&b.constellation)
                        .then(
                            a.magnitude
                                .unwrap_or(99.0)
                                .total_cmp(&b.magnitude.unwrap_or(99.0)),
                        )
                        .then(a.name.cmp(&b.name))
                });
                for star in stars {
                    match groups.last_mut() {
                        Some((c, list)) if *c == star.constellation => list.push(star),
                        _ => groups.push((star.constellation.clone(), vec![star])),
                    }
                }

                egui::ScrollArea::vertical()
                    .auto_shrink([false, false])
                    .show(ui, |ui| {
                        if groups.is_empty() {
                            ui.add_space(12.0);
                            ui.label(RichText::new("No stars match.").color(TEXT_DIM));
                            if !self.search.trim().is_empty()
                                && ui
                                    .link(format!("Add \"{}\" as a new star", self.search.trim()))
                                    .clicked()
                            {
                                actions.push(Action::NewStar);
                            }
                        }
                        let searching = !self.search.trim().is_empty();
                        for (constellation, list) in groups {
                            let seen = list.iter().filter(|s| counts.contains_key(&s.id)).count();
                            let header = RichText::new(format!(
                                "{}  ({seen}/{})",
                                constellation.to_uppercase(),
                                list.len()
                            ))
                            .size(11.0)
                            .color(TEXT_DIM)
                            .strong();
                            let mut collapsing = egui::CollapsingHeader::new(header)
                                .id_salt(("group", &constellation))
                                .default_open(true);
                            if searching {
                                collapsing = collapsing.open(Some(true));
                            }
                            collapsing.show(ui, |ui| {
                                for star in list {
                                    let count = counts.get(&star.id).copied().unwrap_or(0);
                                    let selected = self.selected.as_deref() == Some(star.id.as_str());
                                    if star_row(ui, &star, count, selected).clicked() {
                                        actions.push(Action::Select(Some(star.id.clone())));
                                    }
                                }
                            });
                        }
                    });
            });
    }

    // ---------------------------------------------------------------- home

    fn home_page(&self, ui: &mut Ui, actions: &mut Vec<Action>) {
        egui::ScrollArea::vertical()
            .auto_shrink([false, false])
            .show(ui, |ui| {
                Frame::new()
                    .inner_margin(Margin::symmetric(32, 24))
                    .show(ui, |ui| {
                        let data = &self.store.data;
                        let seen = self.store.seen_star_ids();
                        let total = self.store.all_stars().len();

                        theme::section_label(ui, "Your sky");
                        ui.add_space(4.0);
                        ui.horizontal(|ui| {
                            stat(ui, "STARS SEEN", &format!("{} of {total}", seen.len()));
                            stat(ui, "SIGHTINGS", &data.sightings.len().to_string());
                            stat(
                                ui,
                                "NIGHTS OUT",
                                &self.store.sightings_by_night().len().to_string(),
                            );
                            stat(ui, "PHOTOS", &self.store.photo_count().to_string());
                            stat(
                                ui,
                                "ACHIEVEMENTS",
                                &format!("{} of {}", self.unlocked.len(), ACHIEVEMENTS.len()),
                            );
                        });
                        ui.add_space(6.0);
                        progress_bar(
                            ui,
                            ui.available_width().min(720.0),
                            seen.len() as f32 / total.max(1) as f32,
                        );
                        ui.add_space(28.0);

                        theme::section_label(ui, "Recent sightings");
                        ui.add_space(6.0);
                        let mut recent: Vec<&Sighting> = data.sightings.iter().collect();
                        recent.sort_by(|a, b| b.seen_at.cmp(&a.seen_at).then(b.id.cmp(&a.id)));
                        let mut shown = BTreeSet::new();
                        recent.retain(|s| shown.insert(s.star_id.clone()));
                        if recent.is_empty() {
                            empty_card(
                                ui,
                                "Nothing logged yet",
                                "Pick a star from the library on the left, then press LOG SIGHTING. \
                         Not sure where to start? Try one of the bright stars below.",
                            );
                        } else {
                            ui.horizontal_wrapped(|ui| {
                                ui.spacing_mut().item_spacing = vec2(16.0, 16.0);
                                for s in recent.into_iter().take(12) {
                                    let cover = s.images.first().map(|n| file_uri(&self.store.thumb_path(n)));
                                    let caption = s.seen_at.format("%-d %b %Y").to_string();
                                    if capsule(
                                        ui,
                                        &s.star_id,
                                        &self.store.star_name(&s.star_id),
                                        &caption,
                                        cover.as_deref(),
                                        star_mag(&self.store, &s.star_id),
                                    )
                                    .clicked()
                                    {
                                        actions.push(Action::Select(Some(s.star_id.clone())));
                                    }
                                }
                            });
                        }
                        ui.add_space(28.0);

                        theme::section_label(ui, "Brightest stars you haven't logged");
                        ui.add_space(6.0);
                        let mut unseen: Vec<StarView> = self
                            .store
                            .all_stars()
                            .into_iter()
                            .filter(|s| !seen.contains(&s.id))
                            .collect();
                        unseen.sort_by(|a, b| {
                            a.magnitude
                                .unwrap_or(99.0)
                                .total_cmp(&b.magnitude.unwrap_or(99.0))
                        });
                        if unseen.is_empty() {
                            ui.label(
                                RichText::new("You've logged every star in your library.").color(TEXT_DIM),
                            );
                        }
                        ui.horizontal_wrapped(|ui| {
                            ui.spacing_mut().item_spacing = vec2(16.0, 16.0);
                            for star in unseen.into_iter().take(6) {
                                let caption = match star.magnitude {
                                    Some(m) => format!("{} · mag {m:.2}", star.constellation),
                                    None => star.constellation.clone(),
                                };
                                if capsule(ui, &star.id, &star.name, &caption, None, star.magnitude).clicked()
                                {
                                    actions.push(Action::Select(Some(star.id.clone())));
                                }
                            }
                        });
                        ui.add_space(28.0);
                        ui.label(
                            RichText::new(format!(
                                "Your log and photos are kept in {}",
                                self.store.dir().display()
                            ))
                            .size(11.0)
                            .color(TEXT_FAINT),
                        );
                    });
            });
    }

    // ---------------------------------------------------------------- star page

    fn star_page(&self, ui: &mut Ui, star: &StarView, actions: &mut Vec<Action>) {
        let sightings = self.store.sightings_of(&star.id);
        egui::ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
            // Hero banner: your latest photo of the star if there is one, otherwise drawn art.
            let hero_photo = sightings.iter().flat_map(|s| s.images.first()).next();
            let (hero, _) = ui.allocate_exact_size(vec2(ui.available_width(), 300.0), Sense::hover());
            let drew_photo = hero_photo.is_some_and(|n| paint_cover(ui, hero, &file_uri(&self.store.preview_path(n))));
            if !drew_photo {
                paint_sky(ui.painter(), hero, &star.id);
                let center = pos2(hero.right() - hero.width() * 0.28, hero.center().y - 10.0);
                paint_star(ui.painter(), center, star.magnitude);
            }
            fade_bottom(ui.painter(), hero, 140.0, CANVAS);
            let p = ui.painter();
            p.text(hero.left_bottom() + vec2(32.0, -58.0), Align2::LEFT_BOTTOM, &star.name, FontId::proportional(44.0), TEXT_BRIGHT);
            let mut sub = Vec::new();
            if !star.designation.is_empty() {
                sub.push(star.designation.clone());
            }
            sub.push(star.constellation.clone());
            if star.custom {
                sub.push("added by you".into());
            }
            p.text(hero.left_bottom() + vec2(34.0, -32.0), Align2::LEFT_BOTTOM, sub.join("  ·  "), FontId::proportional(15.0), TEXT);

            // Action bar: one big green button and the key numbers, like a game's Play bar.
            Frame::new()
                .fill(Color32::from_rgba_unmultiplied(0x0e, 0x14, 0x1b, 200))
                .inner_margin(Margin::symmetric(32, 14))
                .show(ui, |ui| {
                    ui.set_width(ui.available_width());
                    ui.horizontal(|ui| {
                        if play_button(ui, "+  LOG SIGHTING").clicked() {
                            actions.push(Action::NewSighting(star.id.clone()));
                        }
                        ui.add_space(20.0);
                        let first = sightings.last().map(|s| s.seen_at.format("%-d %b %Y").to_string());
                        let last = sightings.first().map(|s| s.seen_at.format("%-d %b %Y").to_string());
                        stat(ui, "SIGHTINGS", &sightings.len().to_string());
                        stat(ui, "FIRST SEEN", first.as_deref().unwrap_or("Never"));
                        stat(ui, "LAST SEEN", last.as_deref().unwrap_or("Never"));
                        stat(ui, "MAGNITUDE", &star.magnitude.map(|m| format!("{m:.2}")).unwrap_or_else(|| "—".into()));
                        if star.custom {
                            ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                                if ui.button("Delete star").clicked() {
                                    actions.push(Action::AskDeleteStar(star.id.clone()));
                                }
                                if ui.button("Edit star").clicked() {
                                    actions.push(Action::EditStar(star.id.clone()));
                                }
                            });
                        }
                    });
                });

            Frame::new().inner_margin(Margin { left: 32, right: 32, top: 20, bottom: 32 }).show(ui, |ui| {
                let total = ui.available_width();
                let side = (total * 0.32).clamp(240.0, 340.0);
                let main = total - side - 24.0;
                ui.horizontal_top(|ui| {
                    ui.vertical(|ui| {
                        ui.set_width(main);
                        theme::section_label(ui, "Activity");
                        ui.add_space(4.0);
                        if sightings.is_empty() {
                            empty_card(
                                ui,
                                &format!("You haven't logged {} yet", star.name),
                                "When you spot it, press LOG SIGHTING to note when and where, how you saw it, \
                                 and attach photos. You can also drop photo files onto this window.",
                            );
                        }
                        for s in &sightings {
                            self.sighting_card(ui, s, None, actions);
                            ui.add_space(10.0);
                        }
                    });
                    ui.add_space(24.0);
                    ui.vertical(|ui| {
                        ui.set_width(side);
                        self.about_card(ui, star);
                        let related = achievements::involving(&star.id);
                        if !related.is_empty() {
                            ui.add_space(16.0);
                            theme::section_label(ui, "Achievements");
                            ui.add_space(4.0);
                            card_frame().show(ui, |ui| {
                                ui.set_width(ui.available_width());
                                for a in related {
                                    let p = achievements::progress(a.goal, &self.store.data);
                                    ui.horizontal(|ui| {
                                        let (r, _) = ui.allocate_exact_size(vec2(30.0, 30.0), Sense::hover());
                                        achievement_icon(ui.painter(), r, p.unlocked());
                                        ui.vertical(|ui| {
                                            ui.label(RichText::new(a.title).color(if p.unlocked() { TEXT_BRIGHT } else { TEXT }));
                                            ui.label(RichText::new(format!("{} / {}", p.current, p.target)).size(11.0).color(TEXT_DIM));
                                        });
                                    });
                                    ui.add_space(4.0);
                                }
                            });
                        }
                    });
                });
            });
        });
    }

    fn about_card(&self, ui: &mut Ui, star: &StarView) {
        theme::section_label(ui, "About");
        ui.add_space(4.0);
        card_frame().show(ui, |ui| {
            ui.set_width(ui.available_width());
            if !star.note.trim().is_empty() {
                ui.label(RichText::new(&star.note).color(TEXT));
                ui.add_space(8.0);
            }
            let row = |ui: &mut Ui, k: &str, v: &str| {
                ui.horizontal(|ui| {
                    ui.label(RichText::new(k).size(12.0).color(TEXT_DIM));
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        ui.label(RichText::new(v).color(TEXT_BRIGHT))
                    });
                });
            };
            if !star.designation.is_empty() {
                row(ui, "Designation", &star.designation);
            }
            row(ui, "Constellation", &star.constellation);
            if let Some(m) = star.magnitude {
                row(ui, "Apparent magnitude", &format!("{m:.2}"));
            }
            ui.add_space(6.0);
            ui.label(
                RichText::new(
                    "Magnitude: lower numbers are brighter. Under a dark sky the faintest \
                     stars you can see without help are around magnitude 6.",
                )
                .size(11.0)
                .color(TEXT_DIM),
            );
        });
    }

    /// One sighting. `star_link` shows the star's name as a link (used in the journal).
    fn sighting_card(&self, ui: &mut Ui, s: &Sighting, star_link: Option<&str>, actions: &mut Vec<Action>) {
        card_frame().show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.horizontal(|ui| {
                if let Some(name) = star_link {
                    if ui
                        .add(
                            egui::Label::new(RichText::new(name).size(17.0).color(ACCENT))
                                .sense(Sense::click()),
                        )
                        .on_hover_cursor(egui::CursorIcon::PointingHand)
                        .clicked()
                    {
                        actions.push(Action::OpenStar(s.star_id.clone()));
                    }
                    ui.label(RichText::new(s.seen_at.format("%H:%M").to_string()).color(TEXT_DIM));
                } else {
                    ui.label(
                        RichText::new(s.seen_at.format("%a %-d %b %Y  ·  %H:%M").to_string())
                            .size(15.0)
                            .color(TEXT_BRIGHT),
                    );
                }
                ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                    if ui.small_button("Delete").clicked() {
                        actions.push(Action::AskDeleteSighting(s.id));
                    }
                    if ui.small_button("Edit").clicked() {
                        actions.push(Action::EditSighting(s.id));
                    }
                });
            });
            let mut facts = Vec::new();
            if !s.location.trim().is_empty() {
                facts.push(s.location.trim().to_string());
            }
            facts.push(s.equipment.label().to_string());
            if let Some(b) = s.bortle {
                facts.push(format!("Bortle {b} ({})", bortle_label(b)));
            }
            ui.label(RichText::new(facts.join("  ·  ")).size(12.0).color(TEXT_DIM));
            if !s.description.trim().is_empty() {
                ui.add_space(4.0);
                ui.label(RichText::new(s.description.trim()).color(TEXT));
            }
            if !s.images.is_empty() {
                ui.add_space(6.0);
                ui.horizontal_wrapped(|ui| {
                    for name in &s.images {
                        if thumbnail(ui, &file_uri(&self.store.thumb_path(name)), vec2(144.0, 96.0)).clicked()
                        {
                            actions.push(Action::ShowPhoto(name.clone()));
                        }
                    }
                });
            }
        });
    }

    // ---------------------------------------------------------------- journal

    fn journal_page(&self, ui: &mut Ui, actions: &mut Vec<Action>) {
        egui::ScrollArea::vertical()
            .auto_shrink([false, false])
            .show(ui, |ui| {
                Frame::new()
                    .inner_margin(Margin::symmetric(32, 24))
                    .show(ui, |ui| {
                        ui.set_max_width(880.0);
                        ui.label(RichText::new("Journal").size(30.0).color(TEXT_BRIGHT));
                        ui.label(
                            RichText::new("Every sighting, grouped by observing night (noon to noon).")
                                .color(TEXT_DIM),
                        );
                        ui.add_space(16.0);
                        let nights = self.store.sightings_by_night();
                        if nights.is_empty() {
                            empty_card(
                                ui,
                                "No sightings yet",
                                "Open a star in the LIBRARY and press LOG SIGHTING.",
                            );
                        }
                        for (night, list) in nights {
                            let label = format!(
                                "Night of {}  ·  {} sighting{}",
                                night.format("%A %-d %B %Y"),
                                list.len(),
                                if list.len() == 1 { "" } else { "s" }
                            );
                            theme::section_label(ui, &label);
                            ui.add_space(4.0);
                            for s in list {
                                self.sighting_card(ui, s, Some(&self.store.star_name(&s.star_id)), actions);
                                ui.add_space(8.0);
                            }
                            ui.add_space(14.0);
                        }
                    });
            });
    }

    // ---------------------------------------------------------------- achievements

    fn achievements_page(&self, ui: &mut Ui) {
        egui::ScrollArea::vertical()
            .auto_shrink([false, false])
            .show(ui, |ui| {
                Frame::new()
                    .inner_margin(Margin::symmetric(32, 24))
                    .show(ui, |ui| {
                        ui.set_max_width(880.0);
                        ui.label(RichText::new("Achievements").size(30.0).color(TEXT_BRIGHT));
                        let done = self.unlocked.len();
                        let total = ACHIEVEMENTS.len();
                        ui.label(
                            RichText::new(format!(
                                "You've unlocked {done} of {total} ({}%)",
                                done * 100 / total.max(1)
                            ))
                            .color(TEXT),
                        );
                        ui.add_space(6.0);
                        progress_bar(ui, ui.available_width(), done as f32 / total.max(1) as f32);
                        ui.add_space(18.0);

                        let mut rows: Vec<_> = ACHIEVEMENTS
                            .iter()
                            .map(|a| (a, achievements::progress(a.goal, &self.store.data)))
                            .collect();
                        // Unlocked first (newest first), then locked by how close you are.
                        rows.sort_by(|(_, a), (_, b)| match (a.unlocked_at, b.unlocked_at) {
                            (Some(x), Some(y)) => y.cmp(&x),
                            (Some(_), None) => std::cmp::Ordering::Less,
                            (None, Some(_)) => std::cmp::Ordering::Greater,
                            (None, None) => b.fraction().total_cmp(&a.fraction()),
                        });
                        for (a, p) in rows {
                            card_frame().show(ui, |ui| {
                                ui.set_width(ui.available_width());
                                ui.horizontal(|ui| {
                                    let (r, _) = ui.allocate_exact_size(vec2(56.0, 56.0), Sense::hover());
                                    achievement_icon(ui.painter(), r, p.unlocked());
                                    ui.add_space(6.0);
                                    ui.vertical(|ui| {
                                        ui.add_space(6.0);
                                        ui.label(RichText::new(a.title).size(16.0).color(if p.unlocked() {
                                            TEXT_BRIGHT
                                        } else {
                                            TEXT
                                        }));
                                        ui.label(RichText::new(a.description).color(TEXT_DIM));
                                    });
                                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                                        match p.unlocked_at {
                                            Some(t) => {
                                                ui.label(
                                                    RichText::new(format!(
                                                        "Unlocked {}",
                                                        t.format("%-d %b %Y")
                                                    ))
                                                    .size(12.0)
                                                    .color(TEXT_DIM),
                                                );
                                            }
                                            None => {
                                                // A fixed-size box so the column hugs the right edge.
                                                let size = vec2(170.0, 34.0);
                                                ui.allocate_ui_with_layout(
                                                    size,
                                                    Layout::top_down(Align::Min),
                                                    |ui| {
                                                        ui.set_width(170.0);
                                                        ui.label(
                                                            RichText::new(format!(
                                                                "{} / {}",
                                                                p.current, p.target
                                                            ))
                                                            .size(12.0)
                                                            .color(TEXT_DIM),
                                                        );
                                                        progress_bar(ui, 170.0, p.fraction());
                                                    },
                                                );
                                            }
                                        }
                                    });
                                });
                            });
                            ui.add_space(8.0);
                        }
                    });
            });
    }

    // ---------------------------------------------------------------- dialogs

    fn sighting_dialog(&mut self, ctx: &egui::Context) {
        let Some(form) = self.sighting_form.as_mut() else {
            return;
        };
        let star_name = self.store.star_name(&form.star_id);
        let mut pick_files = false;
        let mut add_path: Option<PathBuf> = None;
        let mut close: Option<bool> = None; // Some(true) = save, Some(false) = cancel

        egui::Modal::new(egui::Id::unique("sighting_form")).show(ctx, |ui| {
            // Scroll if the form (with lots of photos) is taller than the window.
            let max_h = (ctx.content_rect().height() - 80.0).max(200.0);
            egui::ScrollArea::vertical().max_height(max_h).show(ui, |ui| {
                ui.set_width(540.0);
                let title = if form.editing.is_some() {
                    "Edit sighting"
                } else {
                    "Log a sighting"
                };
                ui.label(RichText::new(title).size(22.0).color(TEXT_BRIGHT));
                ui.label(RichText::new(&star_name).color(ACCENT));
                ui.add_space(10.0);

                egui::Grid::new("sighting_grid")
                    .num_columns(2)
                    .spacing(vec2(12.0, 10.0))
                    .show(ui, |ui| {
                        ui.label(RichText::new("When").color(TEXT_DIM));
                        ui.horizontal(|ui| {
                            ui.add(
                                egui::TextEdit::singleline(&mut form.date)
                                    .desired_width(110.0)
                                    .hint_text("YYYY-MM-DD"),
                            );
                            ui.add(
                                egui::TextEdit::singleline(&mut form.time)
                                    .desired_width(60.0)
                                    .hint_text("HH:MM"),
                            );
                            if ui.small_button("Now").clicked() {
                                let now = Local::now().naive_local();
                                form.date = now.format("%Y-%m-%d").to_string();
                                form.time = now.format("%H:%M").to_string();
                            }
                        });
                        ui.end_row();

                        ui.label(RichText::new("Where").color(TEXT_DIM));
                        ui.add(
                            egui::TextEdit::singleline(&mut form.location)
                                .hint_text("e.g. back garden, Brecon Beacons")
                                .desired_width(f32::INFINITY),
                        );
                        ui.end_row();

                        ui.label(RichText::new("Seen with").color(TEXT_DIM));
                        egui::ComboBox::from_id_salt("equipment")
                            .selected_text(form.equipment.label())
                            .show_ui(ui, |ui| {
                                for e in Equipment::ALL {
                                    ui.selectable_value(&mut form.equipment, e, e.label());
                                }
                            });
                        ui.end_row();

                        ui.label(RichText::new("Sky darkness").color(TEXT_DIM));
                        ui.vertical(|ui| {
                            ui.checkbox(&mut form.record_bortle, "Record Bortle class");
                            if form.record_bortle {
                                ui.add(egui::Slider::new(&mut form.bortle, 1..=9));
                                ui.label(
                                    RichText::new(format!(
                                        "{}  (1 = darkest, 9 = inner city)",
                                        bortle_label(form.bortle)
                                    ))
                                    .size(11.0)
                                    .color(TEXT_DIM),
                                );
                            }
                        });
                        ui.end_row();
                    });

                ui.add_space(8.0);
                ui.label(RichText::new("Notes").color(TEXT_DIM));
                ui.add(
                    egui::TextEdit::multiline(&mut form.description)
                        .hint_text(
                            "What did it look like? Colour, twinkling, what was nearby, the weather...",
                        )
                        .desired_rows(4)
                        .desired_width(f32::INFINITY),
                );

                ui.add_space(8.0);
                ui.label(RichText::new("Photos").color(TEXT_DIM));
                if !form.images.is_empty() {
                    let mut remove = None;
                    ui.horizontal_wrapped(|ui| {
                        for (i, name) in form.images.iter().enumerate() {
                            ui.vertical(|ui| {
                                thumbnail(ui, &file_uri(&self.store.thumb_path(name)), vec2(96.0, 64.0));
                                if ui.small_button("Remove").clicked() {
                                    remove = Some(i);
                                }
                            });
                        }
                    });
                    if let Some(i) = remove {
                        let name = form.images.remove(i);
                        form.removed.push(name);
                    }
                }
                ui.horizontal(|ui| {
                    if ui.button("Add photos…").clicked() {
                        pick_files = true;
                    }
                    ui.label(
                        RichText::new("or drop files on the window")
                            .size(11.0)
                            .color(TEXT_DIM),
                    );
                });
                ui.horizontal(|ui| {
                    ui.add(
                        egui::TextEdit::singleline(&mut form.path_input)
                            .hint_text("…or paste a file path")
                            .desired_width(400.0),
                    );
                    if ui.button("Add").clicked() && !form.path_input.trim().is_empty() {
                        add_path = Some(PathBuf::from(form.path_input.trim().trim_matches('"')));
                        form.path_input.clear();
                    }
                });
            });
            if let Some(err) = &form.error {
                ui.add_space(6.0);
                ui.label(RichText::new(err).color(DANGER));
            }

            ui.add_space(12.0);
            ui.horizontal(|ui| {
                if play_button(ui, "SAVE").clicked() {
                    close = Some(true);
                }
                if ui.button("Cancel").clicked() {
                    close = Some(false);
                }
            });
        });

        // On Linux this uses the desktop's file chooser portal. If none is available
        // it returns nothing, which is why the dialog also accepts drops and pasted paths.
        if pick_files
            && let Some(files) = rfd::FileDialog::new()
                .add_filter("Photos", IMAGE_EXTENSIONS)
                .pick_files()
        {
            self.import_into_form(ctx, files);
        }
        if let Some(path) = add_path {
            self.import_into_form(ctx, vec![path]);
        }

        match close {
            Some(true) => {
                let form = self.sighting_form.as_mut().expect("form is open");
                let seen_at = match parse_when(&form.date, &form.time) {
                    Ok(t) => t,
                    Err(e) => {
                        form.error = Some(e);
                        return;
                    }
                };
                let form = self.sighting_form.take().expect("form is open");
                let id = form.editing.unwrap_or_else(|| self.store.take_id());
                for name in &form.removed {
                    self.store.delete_image_files(name);
                }
                self.store.upsert_sighting(Sighting {
                    id,
                    star_id: form.star_id,
                    seen_at,
                    location: form.location.trim().to_string(),
                    equipment: form.equipment,
                    bortle: form.record_bortle.then_some(form.bortle),
                    description: form.description,
                    images: form.images,
                });
                self.commit(ctx);
            }
            Some(false) => {
                let form = self.sighting_form.take().expect("form is open");
                for name in &form.added {
                    self.store.delete_image_files(name);
                }
            }
            None => {}
        }
    }

    fn star_dialog(&mut self, ctx: &egui::Context) {
        let Some(form) = self.star_form.as_mut() else {
            return;
        };
        let mut close: Option<bool> = None;
        egui::Modal::new(egui::Id::unique("star_form")).show(ctx, |ui| {
            ui.set_width(440.0);
            let title = if form.editing.is_some() {
                "Edit star"
            } else {
                "Add a star"
            };
            ui.label(RichText::new(title).size(22.0).color(TEXT_BRIGHT));
            ui.label(RichText::new("For stars that aren't in the built-in list.").color(TEXT_DIM));
            ui.add_space(10.0);
            egui::Grid::new("star_grid")
                .num_columns(2)
                .spacing(vec2(12.0, 10.0))
                .show(ui, |ui| {
                    ui.label(RichText::new("Name").color(TEXT_DIM));
                    ui.add(
                        egui::TextEdit::singleline(&mut form.name)
                            .hint_text("e.g. Albireo")
                            .desired_width(f32::INFINITY),
                    );
                    ui.end_row();
                    ui.label(RichText::new("Constellation").color(TEXT_DIM));
                    ui.add(
                        egui::TextEdit::singleline(&mut form.constellation)
                            .hint_text("e.g. Cygnus")
                            .desired_width(f32::INFINITY),
                    );
                    ui.end_row();
                    ui.label(RichText::new("Magnitude").color(TEXT_DIM));
                    ui.add(
                        egui::TextEdit::singleline(&mut form.magnitude)
                            .hint_text("optional, e.g. 3.1")
                            .desired_width(80.0),
                    );
                    ui.end_row();
                });
            ui.add_space(6.0);
            ui.label(RichText::new("Note").color(TEXT_DIM));
            ui.add(
                egui::TextEdit::multiline(&mut form.note)
                    .desired_rows(3)
                    .desired_width(f32::INFINITY),
            );
            if let Some(err) = &form.error {
                ui.label(RichText::new(err).color(DANGER));
            }
            ui.add_space(12.0);
            ui.horizontal(|ui| {
                if play_button(ui, "SAVE").clicked() {
                    close = Some(true);
                }
                if ui.button("Cancel").clicked() {
                    close = Some(false);
                }
            });
        });

        match close {
            Some(true) => {
                let form = self.star_form.as_mut().expect("form is open");
                if form.name.trim().is_empty() {
                    form.error = Some("Give the star a name.".into());
                    return;
                }
                let magnitude = match form.magnitude.trim() {
                    "" => None,
                    text => match text.replace(',', ".").replace('−', "-").parse::<f32>() {
                        Ok(m) if m.is_finite() => Some(m),
                        _ => {
                            form.error =
                                Some("Magnitude must be a number such as 3.1 or -0.5, or left empty.".into());
                            return;
                        }
                    },
                };
                let form = self.star_form.take().expect("form is open");
                let star = CustomStar {
                    id: form.editing.clone().unwrap_or_default(),
                    name: form.name.trim().to_string(),
                    constellation: form.constellation.trim().to_string(),
                    magnitude,
                    note: form.note.trim().to_string(),
                };
                let id = match form.editing {
                    Some(_) => {
                        let id = star.id.clone();
                        self.store.update_custom_star(star);
                        id
                    }
                    None => self.store.add_custom_star(star),
                };
                self.selected = Some(id);
                self.search.clear();
                self.commit(ctx);
            }
            Some(false) => self.star_form = None,
            None => {}
        }
    }

    fn confirm_dialog(&mut self, ctx: &egui::Context) {
        let Some(confirm) = &self.confirm else { return };
        let (title, body) = match confirm {
            Confirm::DeleteSighting(_) => (
                "Delete this sighting?".to_string(),
                "Its photos are removed from the log folder too. This can't be undone.".to_string(),
            ),
            Confirm::DeleteStar(id) => {
                let n = self.store.sightings_of(id).len();
                (
                    format!("Delete {}?", self.store.star_name(id)),
                    format!("This also deletes its {n} sighting(s) and their photos. This can't be undone."),
                )
            }
        };
        let mut decision: Option<bool> = None;
        let resp = egui::Modal::new(egui::Id::unique("confirm")).show(ctx, |ui| {
            ui.set_width(380.0);
            ui.label(RichText::new(title).size(18.0).color(TEXT_BRIGHT));
            ui.add_space(4.0);
            ui.label(RichText::new(body).color(TEXT));
            ui.add_space(12.0);
            ui.horizontal(|ui| {
                let delete = egui::Button::new(RichText::new("Delete").color(TEXT_BRIGHT)).fill(DANGER);
                if ui.add(delete).clicked() {
                    decision = Some(true);
                }
                if ui.button("Cancel").clicked() {
                    decision = Some(false);
                }
            });
        });
        if decision.is_none() && resp.should_close() {
            decision = Some(false);
        }
        match decision {
            Some(true) => {
                match self.confirm.take() {
                    Some(Confirm::DeleteSighting(id)) => self.store.delete_sighting(id),
                    Some(Confirm::DeleteStar(id)) => {
                        self.store.delete_custom_star(&id);
                        if self.selected.as_deref() == Some(id.as_str()) {
                            self.selected = None;
                        }
                    }
                    None => {}
                }
                self.commit(ctx);
            }
            Some(false) => self.confirm = None,
            None => {}
        }
    }

    fn photo_viewer(&mut self, ctx: &egui::Context) {
        let Some(name) = self.photo.clone() else { return };
        let preview = file_uri(&self.store.preview_path(&name));
        let original = self.store.image_path(&name);
        let screen = ctx.content_rect();
        let resp = egui::Modal::new(egui::Id::unique("photo"))
            .frame(
                Frame::new()
                    .fill(Color32::from_rgb(0x0b, 0x10, 0x16))
                    .inner_margin(12)
                    .corner_radius(4),
            )
            .show(ctx, |ui| {
                let max = vec2(screen.width() * 0.85, screen.height() * 0.8);
                ui.add(
                    egui::Image::new(preview.clone())
                        .max_size(max)
                        .maintain_aspect_ratio(true)
                        .show_loading_spinner(true),
                );
                ui.add_space(6.0);
                ui.horizontal(|ui| {
                    ui.label(
                        RichText::new(format!("Original: {}", original.display()))
                            .size(11.0)
                            .color(TEXT_DIM),
                    );
                    ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
                        ui.button("Close").clicked()
                    })
                    .inner
                })
                .inner
            });
        if resp.inner || resp.should_close() {
            self.photo = None;
            // Free the big texture; it's reloaded quickly if the photo is opened again.
            ctx.forget_image(&preview);
        }
    }

    fn draw_toasts(&mut self, ctx: &egui::Context) {
        let now = ctx.input(|i| i.time);
        self.toasts
            .retain(|t| now - t.born < if t.kind == ToastKind::Error { 9.0 } else { 5.0 });
        if self.toasts.is_empty() {
            return;
        }
        ctx.request_repaint_after(std::time::Duration::from_millis(250));
        egui::Area::new(egui::Id::unique("toasts"))
            .anchor(Align2::RIGHT_BOTTOM, vec2(-16.0, -16.0))
            .order(egui::Order::Tooltip)
            .show(ctx, |ui| {
                for t in &self.toasts {
                    let edge = match t.kind {
                        ToastKind::Achievement => GOLD,
                        ToastKind::Error => DANGER,
                        ToastKind::Info => ACCENT,
                    };
                    Frame::new()
                        .fill(Color32::from_rgb(0x1f, 0x2b, 0x3a))
                        .stroke(Stroke::new(1.0, edge))
                        .corner_radius(3)
                        .inner_margin(Margin::symmetric(14, 10))
                        .show(ui, |ui| {
                            ui.set_width(320.0);
                            ui.horizontal(|ui| {
                                if t.kind == ToastKind::Achievement {
                                    let (r, _) = ui.allocate_exact_size(vec2(40.0, 40.0), Sense::hover());
                                    achievement_icon(ui.painter(), r, true);
                                }
                                ui.vertical(|ui| {
                                    ui.label(RichText::new(&t.title).color(TEXT_BRIGHT).strong());
                                    ui.label(RichText::new(&t.body).size(12.0).color(TEXT));
                                });
                            });
                        });
                    ui.add_space(6.0);
                }
            });
    }
}

// ---------------------------------------------------------------- helpers

pub fn parse_when(date: &str, time: &str) -> Result<NaiveDateTime, String> {
    let d = NaiveDate::parse_from_str(date.trim(), "%Y-%m-%d").map_err(|_| {
        format!(
            "\"{}\" isn't a date. Use YYYY-MM-DD, e.g. 2026-12-04.",
            date.trim()
        )
    })?;
    let t = NaiveTime::parse_from_str(time.trim(), "%H:%M")
        .map_err(|_| format!("\"{}\" isn't a time. Use 24-hour HH:MM, e.g. 21:30.", time.trim()))?;
    Ok(d.and_time(t))
}

fn file_uri(path: &std::path::Path) -> String {
    format!("file://{}", path.display())
}

fn sighting_counts(store: &Store) -> HashMap<String, usize> {
    let mut counts = HashMap::new();
    for s in &store.data.sightings {
        *counts.entry(s.star_id.clone()).or_insert(0) += 1;
    }
    counts
}

fn star_mag(store: &Store, id: &str) -> Option<f32> {
    store.star(id).and_then(|s| s.magnitude)
}

fn card_frame() -> Frame {
    Frame::new()
        .fill(CARD)
        .corner_radius(3)
        .inner_margin(Margin::same(14))
}

fn empty_card(ui: &mut Ui, title: &str, body: &str) {
    card_frame().show(ui, |ui| {
        ui.set_width(ui.available_width().min(640.0));
        ui.label(RichText::new(title).size(16.0).color(TEXT_BRIGHT));
        ui.label(RichText::new(body).color(TEXT_DIM));
    });
}

fn stat(ui: &mut Ui, label: &str, value: &str) {
    ui.vertical(|ui| {
        ui.label(RichText::new(label).size(11.0).color(TEXT_DIM));
        ui.label(RichText::new(value).size(15.0).color(TEXT_BRIGHT));
    });
    ui.add_space(18.0);
}

/// Custom-drawn widgets have no text egui knows about, so tell screen readers
/// (and the UI tests) what they are called.
fn labeled(resp: egui::Response, label: &str) -> egui::Response {
    resp.widget_info(|| egui::WidgetInfo::labeled(egui::Role::Button, true, label));
    resp.on_hover_cursor(egui::CursorIcon::PointingHand)
}

fn nav_tab(ui: &mut Ui, label: &str, active: bool) -> egui::Response {
    let font = FontId::proportional(15.0);
    let galley = ui.painter().layout_no_wrap(label.to_string(), font, TEXT);
    let size = galley.size() + vec2(8.0, 20.0);
    let (rect, resp) = ui.allocate_exact_size(size, Sense::click());
    let color = if active {
        ACCENT
    } else if resp.hovered() {
        TEXT_BRIGHT
    } else {
        TEXT
    };
    let pos = rect.center() - galley.size() / 2.0;
    ui.painter().galley_with_override_text_color(pos, galley, color);
    if active {
        let y = rect.bottom() - 6.0;
        ui.painter().line_segment(
            [pos2(rect.left() + 4.0, y), pos2(rect.right() - 4.0, y)],
            Stroke::new(2.0, ACCENT),
        );
    }
    labeled(resp, label)
}

fn sidebar_button(ui: &mut Ui, label: &str, active: bool) -> egui::Response {
    let (rect, resp) = ui.allocate_exact_size(vec2(ui.available_width(), 32.0), Sense::click());
    let fill = if active {
        HIGHLIGHT
    } else if resp.hovered() {
        CARD_HOVER
    } else {
        Color32::from_rgb(0x23, 0x2c, 0x37)
    };
    ui.painter().rect_filled(rect, 3, fill);
    ui.painter().text(
        rect.left_center() + vec2(12.0, 0.0),
        Align2::LEFT_CENTER,
        label,
        FontId::proportional(13.0),
        TEXT_BRIGHT,
    );
    labeled(resp, label)
}

/// A library row. Like uninstalled games in Steam, stars you haven't seen are greyed out.
fn star_row(ui: &mut Ui, star: &StarView, count: usize, selected: bool) -> egui::Response {
    let (rect, resp) = ui.allocate_exact_size(vec2(ui.available_width(), 26.0), Sense::click());
    let p = ui.painter();
    if selected {
        p.rect_filled(rect, 2, HIGHLIGHT);
    } else if resp.hovered() {
        p.rect_filled(rect, 2, CARD_HOVER);
    }
    let seen = count > 0;
    let dot = rect.left_center() + vec2(12.0, 0.0);
    if seen {
        paint_sparkle(p, dot, 5.0, ACCENT);
    } else {
        p.circle_stroke(dot, 2.5, Stroke::new(1.0, TEXT_FAINT));
    }
    let color = if selected || seen { TEXT_BRIGHT } else { TEXT_DIM };
    p.text(
        rect.left_center() + vec2(26.0, 0.0),
        Align2::LEFT_CENTER,
        &star.name,
        FontId::proportional(14.0),
        color,
    );
    if seen {
        p.text(
            rect.right_center() - vec2(8.0, 0.0),
            Align2::RIGHT_CENTER,
            count.to_string(),
            FontId::proportional(11.0),
            TEXT_DIM,
        );
    }
    labeled(resp, &star.name)
}

/// The green call-to-action button (Steam's "Play" button).
fn play_button(ui: &mut Ui, label: &str) -> egui::Response {
    let font = FontId::proportional(16.0);
    let galley = ui.painter().layout_no_wrap(label.to_string(), font, TEXT_BRIGHT);
    let size = vec2(galley.size().x + 44.0, 44.0);
    let (rect, resp) = ui.allocate_exact_size(size, Sense::click());
    let (top, bottom) = if resp.is_pointer_button_down_on() {
        (PLAY_GREEN, PLAY_GREEN)
    } else if resp.hovered() {
        (Color32::from_rgb(0x8e, 0xd6, 0x3a), PLAY_GREEN_HOVER)
    } else {
        (PLAY_GREEN_HOVER, PLAY_GREEN)
    };
    paint_vertical_gradient(ui.painter(), rect, top, bottom);
    ui.painter()
        .galley(rect.center() - galley.size() / 2.0, galley, TEXT_BRIGHT);
    labeled(resp, label)
}

fn progress_bar(ui: &mut Ui, width: f32, fraction: f32) {
    let (rect, _) = ui.allocate_exact_size(vec2(width, 8.0), Sense::hover());
    let p = ui.painter();
    p.rect_filled(rect, 2, Color32::from_rgb(0x10, 0x16, 0x1f));
    let fill = Rect::from_min_size(
        rect.min,
        vec2(rect.width() * fraction.clamp(0.0, 1.0), rect.height()),
    );
    if fill.width() > 0.5 {
        let mut mesh = Mesh::default();
        mesh.colored_vertex(fill.left_top(), Color32::from_rgb(0x47, 0x9b, 0xd6));
        mesh.colored_vertex(fill.right_top(), ACCENT);
        mesh.colored_vertex(fill.right_bottom(), ACCENT);
        mesh.colored_vertex(fill.left_bottom(), Color32::from_rgb(0x47, 0x9b, 0xd6));
        mesh.add_triangle(0, 1, 2);
        mesh.add_triangle(0, 2, 3);
        p.add(mesh);
    }
}

/// A portrait "capsule" card like the covers on Steam's library home.
fn capsule(
    ui: &mut Ui,
    seed: &str,
    title: &str,
    caption: &str,
    cover_uri: Option<&str>,
    magnitude: Option<f32>,
) -> egui::Response {
    let size = vec2(160.0, 240.0);
    let (rect, resp) = ui.allocate_exact_size(size + vec2(0.0, 22.0), Sense::click());
    let art = Rect::from_min_size(rect.min, size);
    let lift = if resp.hovered() { -3.0 } else { 0.0 };
    let art = art.translate(vec2(0.0, lift));
    let drew = cover_uri.is_some_and(|u| paint_cover(ui, art, u));
    let p = ui.painter();
    if !drew {
        paint_sky(p, art, seed);
        paint_star(
            p,
            pos2(art.center().x, art.top() + art.height() * 0.38),
            magnitude,
        );
    }
    fade_bottom(p, art, 90.0, Color32::from_rgb(0x0b, 0x10, 0x16));
    let title_galley = p.layout(
        title.to_string(),
        FontId::proportional(17.0),
        TEXT_BRIGHT,
        art.width() - 20.0,
    );
    let title_pos = pos2(art.left() + 10.0, art.bottom() - 12.0 - title_galley.size().y);
    p.galley(title_pos, title_galley, TEXT_BRIGHT);
    if resp.hovered() {
        p.rect_stroke(art, 2, Stroke::new(1.5, ACCENT), egui::StrokeKind::Inside);
    }
    p.text(
        pos2(rect.left() + 2.0, rect.bottom() - 2.0),
        Align2::LEFT_BOTTOM,
        caption,
        FontId::proportional(11.0),
        TEXT_DIM,
    );
    labeled(resp, &format!("{title}, {caption}"))
}

fn thumbnail(ui: &mut Ui, uri: &str, size: Vec2) -> egui::Response {
    let (rect, resp) = ui.allocate_exact_size(size, Sense::click());
    ui.painter()
        .rect_filled(rect, 2, Color32::from_rgb(0x10, 0x16, 0x1f));
    paint_cover(ui, rect, uri);
    if resp.hovered() {
        ui.painter()
            .rect_stroke(rect, 2, Stroke::new(1.5, ACCENT), egui::StrokeKind::Inside);
    }
    labeled(resp, "Photo")
}

/// Draws an image so it fills `rect`, cropping the edges rather than squashing it.
/// Returns false while the image is still loading or if it can't be read.
fn paint_cover(ui: &Ui, rect: Rect, uri: &str) -> bool {
    let image = egui::Image::new(uri.to_owned());
    match image.load_for_size(ui.ctx(), rect.size()) {
        Ok(egui::load::TexturePoll::Ready { texture }) => {
            let uv = cover_uv(texture.size, rect.size());
            egui::Image::new(texture)
                .uv(uv)
                .corner_radius(2)
                .paint_at(ui, rect);
            true
        }
        _ => false,
    }
}

/// The part of an image (in 0..1 texture coordinates) that fills a target of a
/// different shape, centred and cropped.
pub fn cover_uv(image: Vec2, target: Vec2) -> Rect {
    if image.x <= 0.0 || image.y <= 0.0 || target.x <= 0.0 || target.y <= 0.0 {
        return Rect::from_min_max(Pos2::ZERO, pos2(1.0, 1.0));
    }
    let image_aspect = image.x / image.y;
    let target_aspect = target.x / target.y;
    if image_aspect > target_aspect {
        let w = target_aspect / image_aspect;
        Rect::from_min_max(pos2((1.0 - w) / 2.0, 0.0), pos2((1.0 + w) / 2.0, 1.0))
    } else {
        let h = image_aspect / target_aspect;
        Rect::from_min_max(pos2(0.0, (1.0 - h) / 2.0), pos2(1.0, (1.0 + h) / 2.0))
    }
}

fn paint_vertical_gradient(p: &egui::Painter, rect: Rect, top: Color32, bottom: Color32) {
    let mut mesh = Mesh::default();
    mesh.colored_vertex(rect.left_top(), top);
    mesh.colored_vertex(rect.right_top(), top);
    mesh.colored_vertex(rect.right_bottom(), bottom);
    mesh.colored_vertex(rect.left_bottom(), bottom);
    mesh.add_triangle(0, 1, 2);
    mesh.add_triangle(0, 2, 3);
    p.add(mesh);
}

fn fade_bottom(p: &egui::Painter, rect: Rect, height: f32, to: Color32) {
    let band = Rect::from_min_max(
        pos2(rect.left(), rect.bottom() - height.min(rect.height())),
        rect.max,
    );
    paint_vertical_gradient(p, band, Color32::TRANSPARENT, to);
}

/// Small deterministic pseudo-random numbers, so a star's artwork looks the same every time.
fn hash01(seed: &str, i: u32) -> f32 {
    let mut h: u32 = 0x811c_9dc5;
    for b in seed.bytes().chain(i.to_le_bytes()) {
        h ^= b as u32;
        h = h.wrapping_mul(0x0100_0193);
    }
    h ^= h >> 13;
    h = h.wrapping_mul(0x5bd1_e995);
    h ^= h >> 15;
    (h & 0x00ff_ffff) as f32 / 0x0100_0000 as f32
}

fn paint_sky(p: &egui::Painter, rect: Rect, seed: &str) {
    paint_vertical_gradient(
        p,
        rect,
        Color32::from_rgb(0x05, 0x09, 0x12),
        Color32::from_rgb(0x15, 0x22, 0x33),
    );
    let p = p.with_clip_rect(rect.intersect(p.clip_rect()));
    // A faint diagonal glow, a little like the Milky Way.
    let tilt = hash01(seed, 9999) * 0.6 - 0.3;
    for k in 0..40 {
        let t = k as f32 / 39.0;
        let x = rect.left() + rect.width() * t;
        let y = rect.center().y + (t - 0.5) * rect.height() * tilt * 2.0;
        p.circle_filled(
            pos2(x, y),
            rect.height() * 0.22,
            Color32::from_rgba_unmultiplied(70, 110, 160, 3),
        );
    }
    let count = (rect.area() / 900.0).clamp(40.0, 220.0) as u32;
    for i in 0..count {
        let x = rect.left() + hash01(seed, i * 3) * rect.width();
        let y = rect.top() + hash01(seed, i * 3 + 1) * rect.height();
        let b = hash01(seed, i * 3 + 2);
        let r = 0.5 + b * b * 1.4;
        let alpha = (60.0 + b * 170.0) as u8;
        p.circle_filled(
            pos2(x, y),
            r,
            Color32::from_rgba_unmultiplied(220, 230, 255, alpha),
        );
    }
}

/// The star itself: a glow whose size follows its brightness.
fn paint_star(p: &egui::Painter, center: Pos2, magnitude: Option<f32>) {
    let m = magnitude.unwrap_or(3.0);
    let size = (22.0 - m * 4.5).clamp(7.0, 30.0);
    for k in (1..=10).rev() {
        let r = size * k as f32 * 0.45;
        let a = (40.0 / (k as f32 * k as f32)).clamp(1.0, 40.0) as u8;
        p.circle_filled(center, r, Color32::from_rgba_unmultiplied(140, 200, 255, a));
    }
    let spike = Stroke::new(1.2, Color32::from_rgba_unmultiplied(200, 230, 255, 90));
    p.line_segment(
        [center - vec2(size * 2.6, 0.0), center + vec2(size * 2.6, 0.0)],
        spike,
    );
    p.line_segment(
        [center - vec2(0.0, size * 2.6), center + vec2(0.0, size * 2.6)],
        spike,
    );
    p.circle_filled(center, size * 0.38, Color32::WHITE);
}

/// A four-pointed sparkle, used as the logo and the "seen" marker.
fn paint_sparkle(p: &egui::Painter, c: Pos2, r: f32, color: Color32) {
    let w = r * 0.28;
    let pts = vec![
        c + vec2(0.0, -r),
        c + vec2(w, -w),
        c + vec2(r, 0.0),
        c + vec2(w, w),
        c + vec2(0.0, r),
        c + vec2(-w, w),
        c + vec2(-r, 0.0),
        c + vec2(-w, -w),
    ];
    p.add(egui::Shape::convex_polygon(pts, color, Stroke::NONE));
}

fn achievement_icon(p: &egui::Painter, r: Rect, unlocked: bool) {
    if unlocked {
        paint_vertical_gradient(
            p,
            r,
            Color32::from_rgb(0x3a, 0x6a, 0x8c),
            Color32::from_rgb(0x1d, 0x33, 0x47),
        );
        paint_sparkle(p, r.center(), r.width() * 0.34, GOLD);
    } else {
        p.rect_filled(r, CornerRadius::same(2), Color32::from_rgb(0x22, 0x29, 0x32));
        paint_sparkle(
            p,
            r.center(),
            r.width() * 0.34,
            Color32::from_rgb(0x3d, 0x46, 0x50),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_when_accepts_valid_and_explains_invalid() {
        let t = parse_when("2026-12-04", "21:30").unwrap();
        assert_eq!(t.format("%Y-%m-%d %H:%M").to_string(), "2026-12-04 21:30");
        assert!(parse_when(" 2026-12-04 ", " 07:05 ").is_ok());
        assert!(
            parse_when("04/12/2026", "21:30")
                .unwrap_err()
                .contains("YYYY-MM-DD")
        );
        assert!(parse_when("2026-02-30", "21:30").is_err());
        assert!(parse_when("2026-12-04", "9pm").unwrap_err().contains("HH:MM"));
    }

    #[test]
    fn cover_uv_crops_the_long_side_and_stays_centred() {
        // Wide image into a square: crop left and right.
        let uv = cover_uv(vec2(400.0, 200.0), vec2(100.0, 100.0));
        assert!((uv.min.x - 0.25).abs() < 1e-6 && (uv.max.x - 0.75).abs() < 1e-6);
        assert_eq!((uv.min.y, uv.max.y), (0.0, 1.0));
        // Tall image into a wide box: crop top and bottom.
        let uv = cover_uv(vec2(100.0, 200.0), vec2(200.0, 100.0));
        assert!((uv.min.y - 0.375).abs() < 1e-6 && (uv.max.y - 0.625).abs() < 1e-6);
        // Same shape: no crop.
        let uv = cover_uv(vec2(300.0, 200.0), vec2(150.0, 100.0));
        assert!((uv.width() - 1.0).abs() < 1e-6 && (uv.height() - 1.0).abs() < 1e-6);
    }

    #[test]
    fn hash01_is_stable_and_in_range() {
        for i in 0..1000 {
            let v = hash01("rigel", i);
            assert!((0.0..1.0).contains(&v));
            assert_eq!(v, hash01("rigel", i));
        }
        assert_ne!(hash01("rigel", 1), hash01("vega", 1));
    }
}

#[cfg(all(test, feature = "screenshots"))]
mod screenshots;

/// Whole-app tests: they run the real UI without a window, find widgets by their
/// accessible names and click them, the way a person would.
#[cfg(test)]
mod ui_tests {
    use super::*;
    use egui_kittest::Harness;
    use egui_kittest::kittest::Queryable as _;
    use std::path::Path;

    fn app(dir: &Path) -> Harness<'static, StarlogApp> {
        let (store, outcome) = Store::open(dir).unwrap();
        let mut h = Harness::builder()
            .with_size(vec2(1280.0, 820.0))
            .build_eframe(move |cc| {
                egui_extras::install_image_loaders(&cc.egui_ctx);
                theme::apply(&cc.egui_ctx);
                StarlogApp::new(store, outcome)
            });
        h.run_steps(3);
        h
    }

    fn click(h: &mut Harness<'_, StarlogApp>, label: &str) {
        h.get_by_label(label).click();
        h.run_steps(3);
    }

    /// Finds a star the way a person would: type in the search box, click the result.
    fn open_star(h: &mut Harness<'_, StarlogApp>, name: &str) {
        h.state_mut().search = name.to_string();
        h.run_steps(3);
        click(h, name);
        h.state_mut().search.clear();
        h.run_steps(3);
    }

    /// Clicks a top-bar tab (the home page also has an "ACHIEVEMENTS" stat label).
    fn tab(h: &mut Harness<'_, StarlogApp>, label: &str) {
        h.get_all_by_label(label).next().unwrap().click();
        h.run_steps(3);
    }

    fn saved(dir: &Path) -> crate::model::LogData {
        serde_json::from_str(&std::fs::read_to_string(dir.join(crate::model::DATA_FILE)).unwrap()).unwrap()
    }

    #[test]
    fn log_a_sighting_end_to_end() {
        let dir = tempfile::tempdir().unwrap();
        let mut h = app(dir.path());
        open_star(&mut h, "Sirius");
        assert!(
            h.query_by_label_contains("You haven't logged Sirius yet")
                .is_some()
        );

        click(&mut h, "+  LOG SIGHTING");
        assert!(h.query_by_label("Log a sighting").is_some());
        h.state_mut().sighting_form.as_mut().unwrap().description = "Twinkling low in the south".into();
        click(&mut h, "SAVE");

        assert!(h.state().sighting_form.is_none(), "dialog closes after saving");
        let data = saved(dir.path());
        assert_eq!(data.sightings.len(), 1);
        assert_eq!(data.sightings[0].star_id, "sirius");
        assert_eq!(data.sightings[0].description, "Twinkling low in the south");
        assert!(
            h.query_by_label("Twinkling low in the south").is_some(),
            "shows in the activity list"
        );
        assert!(h.query_by_label("Achievement unlocked: First Light").is_some());
        assert!(h.query_by_label("Achievement unlocked: Dog Star").is_some());
    }

    #[test]
    fn buttons_inside_the_scrolling_dialog_work() {
        let dir = tempfile::tempdir().unwrap();
        let mut h = app(dir.path());
        open_star(&mut h, "Vega");
        click(&mut h, "+  LOG SIGHTING");
        h.state_mut().sighting_form.as_mut().unwrap().date = "2000-01-01".into();
        h.run_steps(3);
        click(&mut h, "Now");
        assert_ne!(h.state().sighting_form.as_ref().unwrap().date, "2000-01-01");
    }

    #[test]
    fn bad_date_is_explained_and_nothing_is_saved() {
        let dir = tempfile::tempdir().unwrap();
        let mut h = app(dir.path());
        open_star(&mut h, "Vega");
        click(&mut h, "+  LOG SIGHTING");
        h.state_mut().sighting_form.as_mut().unwrap().date = "12/04/2026".into();
        click(&mut h, "SAVE");
        assert!(h.query_by_label_contains("isn't a date").is_some());
        assert!(h.state().sighting_form.is_some(), "dialog stays open");
        assert!(!dir.path().join(crate::model::DATA_FILE).exists());
    }

    #[test]
    fn cancel_throws_away_photos_added_in_the_dialog() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("sky.png");
        image::RgbImage::from_pixel(64, 48, image::Rgb([5, 10, 30]))
            .save(&src)
            .unwrap();
        let mut h = app(&dir.path().join("log"));
        open_star(&mut h, "Rigel");
        click(&mut h, "+  LOG SIGHTING");
        let ctx = h.ctx.clone();
        h.state_mut().import_into_form(&ctx, vec![src.clone()]);
        let name = h.state().sighting_form.as_ref().unwrap().images[0].clone();
        assert!(h.state().store.image_path(&name).exists());
        h.run_steps(3); // let the new photo row lay out, as a person would see it before clicking
        click(&mut h, "Cancel");
        assert!(!h.state().store.image_path(&name).exists());
        assert!(!h.state().store.thumb_path(&name).exists());
        assert!(src.exists(), "the user's own file is never touched");
    }

    #[test]
    fn delete_asks_first_then_removes() {
        let dir = tempfile::tempdir().unwrap();
        let mut h = app(dir.path());
        open_star(&mut h, "Polaris");
        click(&mut h, "+  LOG SIGHTING");
        click(&mut h, "SAVE");
        assert_eq!(saved(dir.path()).sightings.len(), 1);

        click(&mut h, "Delete");
        assert!(h.query_by_label("Delete this sighting?").is_some());
        click(&mut h, "Cancel");
        assert_eq!(h.state().store.data.sightings.len(), 1, "cancel keeps it");

        click(&mut h, "Delete");
        // Two "Delete" buttons now: the card's and the dialog's (drawn last).
        h.get_all_by_label("Delete").last().unwrap().click();
        h.run_steps(3);
        assert!(saved(dir.path()).sightings.is_empty());
    }

    #[test]
    fn search_and_filter_narrow_the_library() {
        let dir = tempfile::tempdir().unwrap();
        let mut h = app(dir.path());
        h.state_mut().search = "betel".into();
        h.run_steps(3);
        assert!(h.query_by_label("Betelgeuse").is_some());
        assert!(h.query_by_label("Sirius").is_none());

        h.state_mut().search.clear();
        click(&mut h, "SEEN");
        assert!(h.query_by_label("No stars match.").is_some(), "nothing seen yet");
    }

    #[test]
    fn add_a_custom_star_and_open_it() {
        let dir = tempfile::tempdir().unwrap();
        let mut h = app(dir.path());
        h.state_mut().search = "Albireo".into();
        h.run_steps(3);
        click(&mut h, "Add \"Albireo\" as a new star");
        assert_eq!(
            h.state().star_form.as_ref().unwrap().name,
            "Albireo",
            "name is prefilled from the search"
        );
        h.state_mut().star_form.as_mut().unwrap().magnitude = "abc".into();
        click(&mut h, "SAVE");
        assert!(h.query_by_label_contains("Magnitude must be a number").is_some());
        h.state_mut().star_form.as_mut().unwrap().magnitude = "3,1".into();
        click(&mut h, "SAVE");
        let data = saved(dir.path());
        assert_eq!(data.custom_stars.len(), 1);
        assert_eq!(data.custom_stars[0].magnitude, Some(3.1));
        assert!(
            h.query_by_label_contains("You haven't logged Albireo yet")
                .is_some()
        );
    }

    #[test]
    fn top_bar_switches_pages() {
        let dir = tempfile::tempdir().unwrap();
        let mut h = app(dir.path());
        tab(&mut h, "ACHIEVEMENTS");
        assert!(h.query_by_label("You've unlocked 0 of 13 (0%)").is_some());
        tab(&mut h, "JOURNAL");
        assert!(h.query_by_label("No sightings yet").is_some());
        tab(&mut h, "LIBRARY");
        assert!(h.query_by_label("Nothing logged yet").is_some());
    }

    #[test]
    fn corrupt_log_is_reported_on_start() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join(crate::model::DATA_FILE), "oops").unwrap();
        let h = app(dir.path());
        assert!(h.query_by_label("Your log file could not be read").is_some());
    }
}
