//! Achievements, worked out from the log every time rather than stored, so
//! editing or deleting a sighting can never leave a stale "unlocked" behind.

use std::collections::{BTreeSet, HashMap};

use chrono::NaiveDateTime;

use crate::catalog::CATALOG;
use crate::model::{LogData, night_of};

#[derive(Debug, Clone, Copy)]
pub enum Goal {
    /// See every star in this list.
    Stars(&'static [&'static str]),
    /// See this many different stars.
    DistinctStars(usize),
    /// See every star in the built-in catalogue.
    WholeCatalog,
    /// Log this many sightings in total.
    Sightings(usize),
    /// Attach this many photos in total.
    Photos(usize),
    /// Observe on this many different nights.
    Nights(usize),
}

#[derive(Debug, Clone, Copy)]
pub struct Achievement {
    pub id: &'static str,
    pub title: &'static str,
    pub description: &'static str,
    pub goal: Goal,
}

pub const ACHIEVEMENTS: &[Achievement] = &[
    Achievement {
        id: "first-light",
        title: "First Light",
        description: "Log your first sighting.",
        goal: Goal::Sightings(1),
    },
    Achievement {
        id: "brightest",
        title: "Dog Star",
        description: "See Sirius, the brightest star in the night sky.",
        goal: Goal::Stars(&["sirius"]),
    },
    Achievement {
        id: "pole",
        title: "True North",
        description: "Find Polaris, the North Star.",
        goal: Goal::Stars(&["polaris"]),
    },
    Achievement {
        id: "belt",
        title: "Belt Buckle",
        description: "See all three stars of Orion's Belt.",
        goal: Goal::Stars(&["alnitak", "alnilam", "mintaka"]),
    },
    Achievement {
        id: "dipper",
        title: "Big Dipper",
        description: "See all seven stars of the Big Dipper.",
        goal: Goal::Stars(&["dubhe", "merak", "phecda", "megrez", "alioth", "mizar", "alkaid"]),
    },
    Achievement {
        id: "summer-triangle",
        title: "Summer Triangle",
        description: "See Vega, Deneb and Altair.",
        goal: Goal::Stars(&["vega", "deneb", "altair"]),
    },
    Achievement {
        id: "winter-triangle",
        title: "Winter Triangle",
        description: "See Sirius, Betelgeuse and Procyon.",
        goal: Goal::Stars(&["sirius", "betelgeuse", "procyon"]),
    },
    Achievement {
        id: "southern-cross",
        title: "Southern Cross",
        description: "See Acrux, Mimosa and Gacrux, the cross's three brightest stars.",
        goal: Goal::Stars(&["acrux", "mimosa", "gacrux"]),
    },
    Achievement {
        id: "ten",
        title: "Stargazer",
        description: "See 10 different stars.",
        goal: Goal::DistinctStars(10),
    },
    Achievement {
        id: "twentyfive",
        title: "Star Collector",
        description: "See 25 different stars.",
        goal: Goal::DistinctStars(25),
    },
    Achievement {
        id: "all",
        title: "Completionist",
        description: "See every star in the built-in catalogue.",
        goal: Goal::WholeCatalog,
    },
    Achievement {
        id: "photos",
        title: "Shutterbug",
        description: "Attach 10 photos to your sightings.",
        goal: Goal::Photos(10),
    },
    Achievement {
        id: "nights",
        title: "Regular",
        description: "Go out observing on 5 different nights.",
        goal: Goal::Nights(5),
    },
];

#[derive(Debug, Clone, PartialEq)]
pub struct Progress {
    pub current: usize,
    pub target: usize,
    /// When the goal was reached, worked out from the sighting times.
    pub unlocked_at: Option<NaiveDateTime>,
}

impl Progress {
    pub fn unlocked(&self) -> bool {
        self.unlocked_at.is_some()
    }
    pub fn fraction(&self) -> f32 {
        if self.target == 0 {
            1.0
        } else {
            (self.current as f32 / self.target as f32).min(1.0)
        }
    }
}

/// The moment the `n`th (1-based) item happened, given every item's time.
fn nth_time(mut times: Vec<NaiveDateTime>, n: usize) -> Option<NaiveDateTime> {
    if n == 0 || times.len() < n {
        return None;
    }
    times.sort();
    Some(times[n - 1])
}

pub fn progress(goal: Goal, data: &LogData) -> Progress {
    // Earliest time each star was first seen.
    let mut first_seen: HashMap<&str, NaiveDateTime> = HashMap::new();
    for s in &data.sightings {
        first_seen
            .entry(s.star_id.as_str())
            .and_modify(|t| *t = (*t).min(s.seen_at))
            .or_insert(s.seen_at);
    }

    match goal {
        Goal::Stars(ids) => {
            let times: Vec<_> = ids.iter().filter_map(|id| first_seen.get(id).copied()).collect();
            let current = times.len();
            let unlocked_at = (current == ids.len()).then(|| times.into_iter().max()).flatten();
            Progress {
                current,
                target: ids.len(),
                unlocked_at,
            }
        }
        Goal::WholeCatalog => {
            let ids: Vec<&str> = CATALOG.iter().map(|c| c.id).collect();
            let times: Vec<_> = ids.iter().filter_map(|id| first_seen.get(id).copied()).collect();
            let current = times.len();
            let unlocked_at = (current == ids.len()).then(|| times.into_iter().max()).flatten();
            Progress {
                current,
                target: ids.len(),
                unlocked_at,
            }
        }
        Goal::DistinctStars(n) => {
            let times: Vec<_> = first_seen.values().copied().collect();
            Progress {
                current: times.len().min(n),
                target: n,
                unlocked_at: nth_time(times, n),
            }
        }
        Goal::Sightings(n) => {
            let times: Vec<_> = data.sightings.iter().map(|s| s.seen_at).collect();
            Progress {
                current: times.len().min(n),
                target: n,
                unlocked_at: nth_time(times, n),
            }
        }
        Goal::Photos(n) => {
            let times: Vec<_> = data
                .sightings
                .iter()
                .flat_map(|s| std::iter::repeat_n(s.seen_at, s.images.len()))
                .collect();
            Progress {
                current: times.len().min(n),
                target: n,
                unlocked_at: nth_time(times, n),
            }
        }
        Goal::Nights(n) => {
            let mut first_per_night: HashMap<chrono::NaiveDate, NaiveDateTime> = HashMap::new();
            for s in &data.sightings {
                first_per_night
                    .entry(night_of(s.seen_at))
                    .and_modify(|t| *t = (*t).min(s.seen_at))
                    .or_insert(s.seen_at);
            }
            let times: Vec<_> = first_per_night.into_values().collect();
            Progress {
                current: times.len().min(n),
                target: n,
                unlocked_at: nth_time(times, n),
            }
        }
    }
}

pub fn unlocked_ids(data: &LogData) -> BTreeSet<&'static str> {
    ACHIEVEMENTS
        .iter()
        .filter(|a| progress(a.goal, data).unlocked())
        .map(|a| a.id)
        .collect()
}

/// Achievements whose star list includes this star, for the star's page.
pub fn involving(star_id: &str) -> Vec<&'static Achievement> {
    ACHIEVEMENTS
        .iter()
        .filter(|a| matches!(a.goal, Goal::Stars(ids) if ids.contains(&star_id)))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog;
    use crate::model::{Equipment, Sighting};
    use chrono::NaiveDate;

    fn log(entries: &[(&str, u32, u32, usize)]) -> LogData {
        let mut data = LogData::default();
        for (i, (star, day, hour, photos)) in entries.iter().enumerate() {
            data.sightings.push(Sighting {
                id: i as u64 + 1,
                star_id: star.to_string(),
                seen_at: NaiveDate::from_ymd_opt(2026, 1, *day)
                    .unwrap()
                    .and_hms_opt(*hour, 0, 0)
                    .unwrap(),
                location: String::new(),
                equipment: Equipment::NakedEye,
                bortle: None,
                description: String::new(),
                images: (0..*photos).map(|p| format!("p{i}-{p}.jpg")).collect(),
            });
        }
        data
    }

    #[test]
    fn every_star_named_in_an_achievement_is_in_the_catalog() {
        for a in ACHIEVEMENTS {
            if let Goal::Stars(ids) = a.goal {
                for id in ids {
                    assert!(catalog::find(id).is_some(), "{} names unknown star {id}", a.id);
                }
            }
        }
    }

    #[test]
    fn belt_unlocks_when_last_belt_star_is_first_seen() {
        let data = log(&[
            ("alnitak", 3, 21, 0),
            ("alnilam", 3, 21, 0),
            ("alnilam", 9, 21, 0),
            ("mintaka", 5, 22, 0),
        ]);
        let p = progress(Goal::Stars(&["alnitak", "alnilam", "mintaka"]), &data);
        assert_eq!(p.current, 3);
        assert_eq!(
            p.unlocked_at.unwrap().date(),
            NaiveDate::from_ymd_opt(2026, 1, 5).unwrap()
        );
    }

    #[test]
    fn partial_set_is_locked_with_progress() {
        let data = log(&[("vega", 3, 21, 0)]);
        let p = progress(Goal::Stars(&["vega", "deneb", "altair"]), &data);
        assert_eq!((p.current, p.target, p.unlocked()), (1, 3, false));
    }

    #[test]
    fn repeat_sightings_do_not_count_as_new_stars() {
        let data = log(&[("vega", 1, 21, 0), ("vega", 2, 21, 0), ("vega", 3, 21, 0)]);
        assert_eq!(progress(Goal::DistinctStars(10), &data).current, 1);
        assert_eq!(progress(Goal::Sightings(1), &data).current, 1);
    }

    #[test]
    fn nights_use_noon_to_noon() {
        // 22:00 on the 1st and 02:00 on the 2nd are the same night.
        let data = log(&[("vega", 1, 22, 0), ("deneb", 2, 2, 0), ("altair", 2, 22, 0)]);
        assert_eq!(progress(Goal::Nights(5), &data).current, 2);
    }

    #[test]
    fn photos_count_across_sightings() {
        let data = log(&[("vega", 1, 22, 4), ("deneb", 2, 22, 6)]);
        let p = progress(Goal::Photos(10), &data);
        assert!(p.unlocked());
        assert_eq!(
            p.unlocked_at.unwrap().date(),
            NaiveDate::from_ymd_opt(2026, 1, 2).unwrap()
        );
    }
}
