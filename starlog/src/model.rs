//! Data model and on-disk storage.
//!
//! Everything lives in one folder:
//!
//! ```text
//! <data dir>/
//!   starlog.json        every sighting and custom star
//!   images/             your original photos, copied in
//!   images/previews/    2048-pixel JPEG copies for the banner and photo viewer
//!   images/thumbs/      480-pixel JPEG copies for lists
//! ```
//!
//! The JSON file is written to a temporary file first and then renamed over the
//! old one, so a crash mid-save leaves the previous file intact.

use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use chrono::{Local, NaiveDate, NaiveDateTime};
use serde::{Deserialize, Serialize};

use crate::catalog::{self, CATALOG};

pub const DATA_FILE: &str = "starlog.json";
const FORMAT_VERSION: u32 = 1;
const THUMB_SIZE: u32 = 480;
const PREVIEW_SIZE: u32 = 2048;
pub const IMAGE_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "webp"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
pub enum Equipment {
    #[default]
    NakedEye,
    Binoculars,
    Telescope,
    Camera,
}

impl Equipment {
    pub const ALL: [Equipment; 4] = [
        Equipment::NakedEye,
        Equipment::Binoculars,
        Equipment::Telescope,
        Equipment::Camera,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Equipment::NakedEye => "Naked eye",
            Equipment::Binoculars => "Binoculars",
            Equipment::Telescope => "Telescope",
            Equipment::Camera => "Camera",
        }
    }
}

/// One time you saw one star.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Sighting {
    pub id: u64,
    pub star_id: String,
    /// Local wall-clock time of the observation, as the observer wrote it.
    pub seen_at: NaiveDateTime,
    #[serde(default)]
    pub location: String,
    #[serde(default)]
    pub equipment: Equipment,
    /// Bortle dark-sky class, 1 (darkest) to 9 (inner city), if recorded.
    #[serde(default)]
    pub bortle: Option<u8>,
    #[serde(default)]
    pub description: String,
    /// File names inside the `images/` folder.
    #[serde(default)]
    pub images: Vec<String>,
}

/// A star you added yourself because it is not in the built-in catalogue.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CustomStar {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub constellation: String,
    #[serde(default)]
    pub magnitude: Option<f32>,
    #[serde(default)]
    pub note: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LogData {
    pub version: u32,
    #[serde(default)]
    pub next_id: u64,
    #[serde(default)]
    pub custom_stars: Vec<CustomStar>,
    #[serde(default)]
    pub sightings: Vec<Sighting>,
}

impl Default for LogData {
    fn default() -> Self {
        Self {
            version: FORMAT_VERSION,
            next_id: 1,
            custom_stars: Vec::new(),
            sightings: Vec::new(),
        }
    }
}

/// A catalogue star or a custom star, seen through one shape.
#[derive(Debug, Clone, PartialEq)]
pub struct StarView {
    pub id: String,
    pub name: String,
    pub designation: String,
    pub constellation: String,
    pub magnitude: Option<f32>,
    pub note: String,
    pub custom: bool,
}

impl StarView {
    pub fn matches(&self, query: &str) -> bool {
        let q = query.trim().to_lowercase();
        if q.is_empty() {
            return true;
        }
        [&self.name, &self.designation, &self.constellation]
            .iter()
            .any(|field| field.to_lowercase().contains(&q))
    }
}

pub struct Store {
    dir: PathBuf,
    pub data: LogData,
}

/// What happened when the log was opened.
#[derive(Debug, PartialEq)]
pub enum OpenOutcome {
    Loaded,
    Fresh,
    /// The file could not be read as a log. It was moved to this path so nothing
    /// is lost, and an empty log was started.
    RecoveredFromCorrupt(PathBuf),
}

impl Store {
    /// Where the log lives: `STARLOG_DATA_DIR` if set, otherwise the platform's
    /// per-user data folder (e.g. `~/.local/share/starlog` on Linux,
    /// `%APPDATA%\Starlog\data` on Windows).
    pub fn default_dir() -> PathBuf {
        if let Some(dir) = std::env::var_os("STARLOG_DATA_DIR") {
            return PathBuf::from(dir);
        }
        directories::ProjectDirs::from("", "", "Starlog")
            .map(|d| d.data_dir().to_path_buf())
            .unwrap_or_else(|| PathBuf::from("starlog-data"))
    }

    pub fn open(dir: impl Into<PathBuf>) -> Result<(Store, OpenOutcome), String> {
        let dir = dir.into();
        for sub in ["thumbs", "previews"] {
            fs::create_dir_all(dir.join("images").join(sub))
                .map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
        }
        let path = dir.join(DATA_FILE);
        let (data, outcome) = match fs::read_to_string(&path) {
            Ok(text) => match serde_json::from_str::<LogData>(&text) {
                Ok(data) => (data, OpenOutcome::Loaded),
                Err(_) => {
                    let stamp = Local::now().format("%Y%m%d-%H%M%S");
                    let aside = dir.join(format!("starlog.corrupt-{stamp}.json"));
                    fs::rename(&path, &aside).map_err(|e| {
                        format!(
                            "{} is unreadable and could not be moved aside: {e}",
                            path.display()
                        )
                    })?;
                    (LogData::default(), OpenOutcome::RecoveredFromCorrupt(aside))
                }
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => (LogData::default(), OpenOutcome::Fresh),
            Err(e) => return Err(format!("Could not read {}: {e}", path.display())),
        };
        let mut store = Store { dir, data };
        store.repair_next_id();
        Ok((store, outcome))
    }

    /// Makes sure `next_id` is above every id in use, in case the file was edited by hand.
    fn repair_next_id(&mut self) {
        let max_sighting = self.data.sightings.iter().map(|s| s.id).max().unwrap_or(0);
        let max_custom = self
            .data
            .custom_stars
            .iter()
            .filter_map(|c| c.id.strip_prefix("custom-")?.parse::<u64>().ok())
            .max()
            .unwrap_or(0);
        self.data.next_id = self.data.next_id.max(max_sighting.max(max_custom) + 1);
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    pub fn save(&self) -> Result<(), String> {
        let path = self.dir.join(DATA_FILE);
        let tmp = self.dir.join(format!("{DATA_FILE}.tmp"));
        let json = serde_json::to_string_pretty(&self.data).map_err(|e| e.to_string())?;
        let write = || -> std::io::Result<()> {
            let mut f = fs::File::create(&tmp)?;
            f.write_all(json.as_bytes())?;
            f.sync_all()?;
            fs::rename(&tmp, &path)
        };
        write().map_err(|e| format!("Could not save {}: {e}", path.display()))
    }

    pub fn take_id(&mut self) -> u64 {
        let id = self.data.next_id;
        self.data.next_id += 1;
        id
    }

    // ----- stars -----

    pub fn all_stars(&self) -> Vec<StarView> {
        let mut stars: Vec<StarView> = CATALOG
            .iter()
            .map(|c| StarView {
                id: c.id.to_string(),
                name: c.name.to_string(),
                designation: c.designation.to_string(),
                constellation: c.constellation.to_string(),
                magnitude: Some(c.magnitude),
                note: c.note.to_string(),
                custom: false,
            })
            .collect();
        stars.extend(self.data.custom_stars.iter().map(|c| StarView {
            id: c.id.clone(),
            name: c.name.clone(),
            designation: String::new(),
            constellation: if c.constellation.trim().is_empty() {
                "Other".to_string()
            } else {
                c.constellation.trim().to_string()
            },
            magnitude: c.magnitude,
            note: c.note.clone(),
            custom: true,
        }));
        stars
    }

    pub fn star(&self, id: &str) -> Option<StarView> {
        self.all_stars().into_iter().find(|s| s.id == id)
    }

    pub fn star_name(&self, id: &str) -> String {
        if let Some(c) = catalog::find(id) {
            return c.name.to_string();
        }
        self.data
            .custom_stars
            .iter()
            .find(|c| c.id == id)
            .map(|c| c.name.clone())
            .unwrap_or_else(|| format!("Unknown star ({id})"))
    }

    pub fn add_custom_star(&mut self, mut star: CustomStar) -> String {
        star.id = format!("custom-{}", self.take_id());
        let id = star.id.clone();
        self.data.custom_stars.push(star);
        id
    }

    pub fn update_custom_star(&mut self, star: CustomStar) {
        if let Some(existing) = self.data.custom_stars.iter_mut().find(|c| c.id == star.id) {
            *existing = star;
        }
    }

    /// Removes a custom star and every sighting of it, including photos.
    pub fn delete_custom_star(&mut self, id: &str) {
        let ids: Vec<u64> = self.sightings_of(id).iter().map(|s| s.id).collect();
        for sid in ids {
            self.delete_sighting(sid);
        }
        self.data.custom_stars.retain(|c| c.id != id);
    }

    // ----- sightings -----

    pub fn seen_star_ids(&self) -> HashSet<String> {
        self.data.sightings.iter().map(|s| s.star_id.clone()).collect()
    }

    /// Sightings of one star, newest first.
    pub fn sightings_of(&self, star_id: &str) -> Vec<&Sighting> {
        let mut list: Vec<&Sighting> = self
            .data
            .sightings
            .iter()
            .filter(|s| s.star_id == star_id)
            .collect();
        list.sort_by(|a, b| b.seen_at.cmp(&a.seen_at).then(b.id.cmp(&a.id)));
        list
    }

    /// All sightings grouped by observing night, newest night first.
    /// A night runs from noon to noon, so 1 a.m. counts as the evening before.
    pub fn sightings_by_night(&self) -> Vec<(NaiveDate, Vec<&Sighting>)> {
        let mut nights: BTreeMap<NaiveDate, Vec<&Sighting>> = BTreeMap::new();
        for s in &self.data.sightings {
            nights.entry(night_of(s.seen_at)).or_default().push(s);
        }
        let mut out: Vec<_> = nights.into_iter().rev().collect();
        for (_, list) in &mut out {
            list.sort_by(|a, b| b.seen_at.cmp(&a.seen_at).then(b.id.cmp(&a.id)));
        }
        out
    }

    /// Adds or replaces a sighting (matched by id).
    pub fn upsert_sighting(&mut self, sighting: Sighting) {
        match self.data.sightings.iter_mut().find(|s| s.id == sighting.id) {
            Some(existing) => *existing = sighting,
            None => self.data.sightings.push(sighting),
        }
    }

    pub fn delete_sighting(&mut self, id: u64) {
        if let Some(pos) = self.data.sightings.iter().position(|s| s.id == id) {
            let removed = self.data.sightings.remove(pos);
            for name in &removed.images {
                self.delete_image_files(name);
            }
        }
    }

    // ----- images -----

    pub fn image_path(&self, name: &str) -> PathBuf {
        self.dir.join("images").join(name)
    }

    fn derived_path(&self, name: &str, folder: &str) -> PathBuf {
        let stem = Path::new(name).file_stem().unwrap_or_default().to_string_lossy();
        self.dir.join("images").join(folder).join(format!("{stem}.jpg"))
    }

    pub fn thumb_path(&self, name: &str) -> PathBuf {
        self.derived_path(name, "thumbs")
    }

    pub fn preview_path(&self, name: &str) -> PathBuf {
        self.derived_path(name, "previews")
    }

    /// Copies a photo into the log folder and makes a thumbnail.
    /// Returns the stored file name. The original file is not changed.
    pub fn import_image(&mut self, src: &Path) -> Result<String, String> {
        let ext = src
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .filter(|e| IMAGE_EXTENSIONS.contains(&e.as_str()))
            .ok_or_else(|| {
                format!(
                    "{} is not a supported photo (use {}).",
                    src.display(),
                    IMAGE_EXTENSIONS.join(", ")
                )
            })?;
        let img = image::open(src).map_err(|e| format!("Could not open {}: {e}", src.display()))?;
        let name = format!("photo-{}.{ext}", self.take_id());
        let dest = self.image_path(&name);
        fs::copy(src, &dest).map_err(|e| format!("Could not copy {}: {e}", src.display()))?;
        let preview = shrink_to_fit(&img, PREVIEW_SIZE);
        let thumb = shrink_to_fit(&preview, THUMB_SIZE);
        // JPEG has no transparency, so flatten to RGB before saving.
        let (preview, thumb) = (preview.into_rgb8(), thumb.into_rgb8());
        let written = preview
            .save(self.preview_path(&name))
            .and_then(|_| thumb.save(self.thumb_path(&name)));
        if let Err(e) = written {
            self.delete_image_files(&name);
            return Err(format!(
                "Could not write smaller copies of {}: {e}",
                src.display()
            ));
        }
        Ok(name)
    }

    pub fn delete_image_files(&self, name: &str) {
        let _ = fs::remove_file(self.image_path(name));
        let _ = fs::remove_file(self.thumb_path(name));
        let _ = fs::remove_file(self.preview_path(name));
    }

    /// Total number of photos attached across all sightings.
    pub fn photo_count(&self) -> usize {
        self.data.sightings.iter().map(|s| s.images.len()).sum()
    }
}

/// Shrinks an image to fit in a `max`×`max` square, keeping its shape.
/// Images that already fit are returned unchanged (never enlarged).
fn shrink_to_fit(img: &image::DynamicImage, max: u32) -> image::DynamicImage {
    if img.width() <= max && img.height() <= max {
        img.clone()
    } else {
        img.thumbnail(max, max)
    }
}

/// The observing night a moment belongs to: before noon counts as the previous evening.
pub fn night_of(t: NaiveDateTime) -> NaiveDate {
    (t - chrono::Duration::hours(12)).date()
}

/// Short descriptions of each Bortle class, after John E. Bortle,
/// "Introducing the Bortle Dark-Sky Scale", Sky & Telescope, February 2001.
pub fn bortle_label(class: u8) -> &'static str {
    match class {
        1 => "Excellent dark-sky site",
        2 => "Typical truly dark site",
        3 => "Rural sky",
        4 => "Rural/suburban transition",
        5 => "Suburban sky",
        6 => "Bright suburban sky",
        7 => "Suburban/urban transition",
        8 => "City sky",
        9 => "Inner-city sky",
        _ => "",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;

    fn at(y: i32, m: u32, d: u32, h: u32, min: u32) -> NaiveDateTime {
        NaiveDate::from_ymd_opt(y, m, d)
            .unwrap()
            .and_hms_opt(h, min, 0)
            .unwrap()
    }

    fn sighting(store: &mut Store, star: &str, t: NaiveDateTime) -> Sighting {
        Sighting {
            id: store.take_id(),
            star_id: star.into(),
            seen_at: t,
            location: "Back garden".into(),
            equipment: Equipment::NakedEye,
            bortle: Some(5),
            description: "Clear".into(),
            images: vec![],
        }
    }

    #[test]
    fn save_then_reopen_round_trips() {
        let dir = tempfile::tempdir().unwrap();
        let (mut store, outcome) = Store::open(dir.path()).unwrap();
        assert_eq!(outcome, OpenOutcome::Fresh);
        let s = sighting(&mut store, "vega", at(2026, 8, 1, 22, 30));
        store.upsert_sighting(s.clone());
        let custom = store.add_custom_star(CustomStar {
            id: String::new(),
            name: "Albireo".into(),
            constellation: "Cygnus".into(),
            magnitude: Some(3.1),
            note: String::new(),
        });
        store.save().unwrap();

        let (reopened, outcome) = Store::open(dir.path()).unwrap();
        assert_eq!(outcome, OpenOutcome::Loaded);
        assert_eq!(reopened.data, store.data);
        assert_eq!(reopened.star_name(&custom), "Albireo");
        assert!(!dir.path().join("starlog.json.tmp").exists());
    }

    #[test]
    fn corrupt_file_is_moved_aside_not_overwritten() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join(DATA_FILE), "{ not json").unwrap();
        let (store, outcome) = Store::open(dir.path()).unwrap();
        let OpenOutcome::RecoveredFromCorrupt(aside) = outcome else {
            panic!("expected recovery, got {outcome:?}");
        };
        assert_eq!(fs::read_to_string(aside).unwrap(), "{ not json");
        assert!(store.data.sightings.is_empty());
    }

    #[test]
    fn next_id_skips_ids_already_in_file() {
        let dir = tempfile::tempdir().unwrap();
        let mut data = LogData::default();
        data.sightings.push(Sighting {
            id: 41,
            star_id: "vega".into(),
            seen_at: at(2026, 1, 1, 20, 0),
            location: String::new(),
            equipment: Equipment::NakedEye,
            bortle: None,
            description: String::new(),
            images: vec![],
        });
        fs::write(dir.path().join(DATA_FILE), serde_json::to_string(&data).unwrap()).unwrap();
        let (mut store, _) = Store::open(dir.path()).unwrap();
        assert_eq!(store.take_id(), 42);
    }

    #[test]
    fn early_morning_belongs_to_previous_night() {
        assert_eq!(
            night_of(at(2026, 3, 2, 1, 15)),
            NaiveDate::from_ymd_opt(2026, 3, 1).unwrap()
        );
        assert_eq!(
            night_of(at(2026, 3, 2, 21, 0)),
            NaiveDate::from_ymd_opt(2026, 3, 2).unwrap()
        );
    }

    #[test]
    fn import_copies_photo_and_makes_thumbnail_then_delete_removes_both() {
        let dir = tempfile::tempdir().unwrap();
        let src_dir = tempfile::tempdir().unwrap();
        let src = src_dir.path().join("night.png");
        image::RgbImage::from_pixel(1200, 800, image::Rgb([10, 20, 40]))
            .save(&src)
            .unwrap();

        let (mut store, _) = Store::open(dir.path()).unwrap();
        let name = store.import_image(&src).unwrap();
        assert!(store.image_path(&name).exists());
        let thumb = image::open(store.thumb_path(&name)).unwrap();
        assert!(thumb.width() <= THUMB_SIZE && thumb.height() <= THUMB_SIZE);
        assert!(store.preview_path(&name).exists());
        assert!(src.exists(), "original must be left alone");

        let mut s = sighting(&mut store, "sirius", at(2026, 1, 5, 21, 0));
        s.images.push(name.clone());
        let id = s.id;
        store.upsert_sighting(s);
        store.delete_sighting(id);
        assert!(!store.image_path(&name).exists());
        assert!(!store.thumb_path(&name).exists());
        assert!(!store.preview_path(&name).exists());
    }

    #[test]
    fn import_rejects_non_images() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("notes.txt");
        fs::write(&src, "hello").unwrap();
        let (mut store, _) = Store::open(dir.path().join("log")).unwrap();
        assert!(store.import_image(&src).is_err());

        let fake = dir.path().join("fake.jpg");
        fs::write(&fake, "not really a jpeg").unwrap();
        assert!(store.import_image(&fake).is_err());
        assert_eq!(
            fs::read_dir(store.dir().join("images")).unwrap().count(),
            2,
            "only thumbs/ and previews/ remain"
        );
    }

    #[test]
    fn deleting_custom_star_removes_its_sightings() {
        let dir = tempfile::tempdir().unwrap();
        let (mut store, _) = Store::open(dir.path()).unwrap();
        let id = store.add_custom_star(CustomStar {
            id: String::new(),
            name: "Alcor".into(),
            constellation: "Ursa Major".into(),
            magnitude: None,
            note: String::new(),
        });
        let s = sighting(&mut store, &id, at(2026, 4, 1, 22, 0));
        store.upsert_sighting(s);
        let v = sighting(&mut store, "vega", at(2026, 4, 1, 22, 5));
        store.upsert_sighting(v);
        store.delete_custom_star(&id);
        assert!(store.data.custom_stars.is_empty());
        assert_eq!(store.data.sightings.len(), 1);
        assert_eq!(store.data.sightings[0].star_id, "vega");
    }

    #[test]
    fn search_matches_name_designation_and_constellation() {
        let dir = tempfile::tempdir().unwrap();
        let (store, _) = Store::open(dir.path()).unwrap();
        let stars = store.all_stars();
        let hits = |q: &str| {
            stars
                .iter()
                .filter(|s| s.matches(q))
                .map(|s| s.name.clone())
                .collect::<Vec<_>>()
        };
        assert_eq!(hits("BETEL"), vec!["Betelgeuse"]);
        assert!(hits("orion").contains(&"Rigel".to_string()));
        assert!(hits("α Lyrae").contains(&"Vega".to_string()));
        assert_eq!(hits("").len(), stars.len());
    }
}
