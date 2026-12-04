//! Renders screenshots of the app with a demo log, for the README.
//!
//! Needs a GPU or a software Vulkan driver (Mesa's lavapipe works):
//!
//! ```sh
//! cargo test --features screenshots screenshots -- --nocapture
//! ```
//!
//! The photos in the demo log are generated here (a gradient with random dots),
//! not real astrophotography.

use super::*;
use crate::model::{CustomStar, Equipment, Sighting, Store};
use egui_kittest::Harness;
use egui_kittest::kittest::Queryable as _;
use std::path::Path;

fn fake_photo(path: &Path, seed: &str) {
    let (w, h) = (1600u32, 1067u32);
    let mut img = image::RgbImage::from_fn(w, h, |_, y| {
        let t = y as f32 / h as f32;
        image::Rgb([
            (6.0 + 20.0 * t) as u8,
            (12.0 + 30.0 * t) as u8,
            (30.0 + 40.0 * t) as u8,
        ])
    });
    for i in 0..1200 {
        let x = (hash01(seed, i * 3) * w as f32) as i32;
        let y = (hash01(seed, i * 3 + 1) * h as f32 * 0.85) as i32;
        let b = hash01(seed, i * 3 + 2).powi(3);
        let r = (b * 3.0) as i32;
        let c = (150.0 + 105.0 * b) as u8;
        for dy in -r..=r {
            for dx in -r..=r {
                let (px, py) = (x + dx, y + dy);
                if dx * dx + dy * dy <= r * r && px >= 0 && py >= 0 && (px as u32) < w && (py as u32) < h {
                    img.put_pixel(px as u32, py as u32, image::Rgb([c, c, c.saturating_add(20)]));
                }
            }
        }
    }
    // A dark treeline along the bottom.
    for x in 0..w {
        let top = (h as f32 * (0.86 - 0.08 * hash01(seed, 100_000 + x / 40))) as u32;
        for y in top..h {
            img.put_pixel(x, y, image::Rgb([4, 6, 8]));
        }
    }
    img.save(path).unwrap();
}

fn demo_store(dir: &Path, photos: &Path) -> Store {
    let (mut store, _) = Store::open(dir).unwrap();
    let albireo = store.add_custom_star(CustomStar {
        id: String::new(),
        name: "Albireo".into(),
        constellation: "Cygnus".into(),
        magnitude: Some(3.1),
        note: "Gold and blue double star; a small telescope splits it.".into(),
    });
    let photo = |store: &mut Store, seed: &str| {
        let p = photos.join(format!("{seed}.png"));
        fake_photo(&p, seed);
        store.import_image(&p).unwrap()
    };
    let entries: Vec<(&str, &str, &str, Equipment, u8, &str, Vec<String>)> = vec![
        (
            "sirius",
            "2026-01-12 21:40",
            "Back garden",
            Equipment::NakedEye,
            6,
            "Low in the south-east, flashing colours as it twinkled.",
            vec![photo(&mut store, "a")],
        ),
        (
            "betelgeuse",
            "2026-01-12 21:55",
            "Back garden",
            Equipment::NakedEye,
            6,
            "Clearly orange next to Rigel.",
            vec![],
        ),
        (
            "rigel",
            "2026-01-12 21:56",
            "Back garden",
            Equipment::NakedEye,
            6,
            "",
            vec![],
        ),
        (
            "alnitak",
            "2026-01-12 22:05",
            "Back garden",
            Equipment::Binoculars,
            6,
            "All three belt stars fit in the binocular view.",
            vec![],
        ),
        (
            "alnilam",
            "2026-01-12 22:05",
            "Back garden",
            Equipment::Binoculars,
            6,
            "",
            vec![],
        ),
        (
            "mintaka",
            "2026-01-12 22:06",
            "Back garden",
            Equipment::Binoculars,
            6,
            "",
            vec![],
        ),
        (
            "rigel",
            "2026-02-20 20:15",
            "Hill car park",
            Equipment::Camera,
            3,
            "Thin cloud early on, then very clear. 15-second exposures on a tripod.",
            vec![photo(&mut store, "b"), photo(&mut store, "c")],
        ),
        (
            "polaris",
            "2026-03-03 23:30",
            "Hill car park",
            Equipment::NakedEye,
            3,
            "Found it from the Big Dipper's pointer stars.",
            vec![],
        ),
        (
            "vega",
            "2026-07-18 23:10",
            "Campsite",
            Equipment::NakedEye,
            2,
            "Almost overhead. Milky Way visible.",
            vec![photo(&mut store, "d")],
        ),
        (
            "deneb",
            "2026-07-18 23:12",
            "Campsite",
            Equipment::NakedEye,
            2,
            "",
            vec![],
        ),
        (
            "altair",
            "2026-07-18 23:14",
            "Campsite",
            Equipment::NakedEye,
            2,
            "Summer Triangle complete.",
            vec![],
        ),
        (
            albireo.as_str(),
            "2026-07-19 00:40",
            "Campsite",
            Equipment::Telescope,
            2,
            "Gold and blue pair at 40x.",
            vec![],
        ),
    ];
    for (star, when, place, eq, bortle, notes, images) in entries {
        let (date, time) = when.split_once(' ').unwrap();
        let id = store.take_id();
        store.upsert_sighting(Sighting {
            id,
            star_id: star.to_string(),
            seen_at: parse_when(date, time).unwrap(),
            location: place.into(),
            equipment: eq,
            bortle: Some(bortle),
            description: notes.into(),
            images,
        });
    }
    store.save().unwrap();
    store
}

/// Steps the app for a while so background image decoding can finish.
fn settle(h: &mut Harness<'_, StarlogApp>) {
    for _ in 0..40 {
        h.step();
        std::thread::sleep(std::time::Duration::from_millis(25));
    }
}

fn shoot(h: &mut Harness<'_, StarlogApp>, name: &str) {
    settle(h);
    let out = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("target")
        .join("screenshots");
    std::fs::create_dir_all(&out).unwrap();
    let path = out.join(format!("{name}.png"));
    h.render().expect("render").save(&path).unwrap();
    eprintln!("wrote {}", path.display());
}

fn click(h: &mut Harness<'_, StarlogApp>, label: &str) {
    h.get_all_by_label(label)
        .next()
        .unwrap_or_else(|| panic!("no {label}"))
        .click();
    settle(h);
}

#[test]
fn screenshots() {
    let tmp = tempfile::tempdir().unwrap();
    std::fs::create_dir_all(tmp.path().join("src")).unwrap();
    let store = demo_store(&tmp.path().join("log"), &tmp.path().join("src"));
    let mut h = Harness::builder()
        .with_size(vec2(1280.0, 800.0))
        .with_pixels_per_point(1.5)
        .wgpu()
        .build_eframe(move |cc| {
            egui_extras::install_image_loaders(&cc.egui_ctx);
            theme::apply(&cc.egui_ctx);
            StarlogApp::new(store, OpenOutcome::Loaded)
        });

    shoot(&mut h, "01-library-home");

    h.state_mut().selected = Some("rigel".into());
    shoot(&mut h, "02-star-page");

    click(&mut h, "+  LOG SIGHTING");
    h.state_mut().sighting_form.as_mut().unwrap().description =
        "Bright and steady, blue-white. Orion's Belt just above.".into();
    shoot(&mut h, "03-log-sighting");
    click(&mut h, "Cancel");

    h.state_mut().selected = Some("canopus".into());
    shoot(&mut h, "04-unseen-star");

    click(&mut h, "ACHIEVEMENTS");
    // Taller, so the locked achievements with progress bars are in the picture too.
    h.set_size(vec2(1280.0, 1180.0));
    shoot(&mut h, "05-achievements");
    h.set_size(vec2(1280.0, 800.0));

    click(&mut h, "JOURNAL");
    shoot(&mut h, "06-journal");
}
