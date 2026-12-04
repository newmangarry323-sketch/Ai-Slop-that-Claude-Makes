//! Built-in list of bright named stars.
//!
//! Names follow the IAU Working Group on Star Names (WGSN) list. Magnitudes are
//! approximate apparent visual (V) magnitudes as listed in common references
//! (Wikipedia's "List of brightest stars", which draws on SIMBAD and the Yale
//! Bright Star Catalogue). Sources disagree by a few hundredths, and several of
//! these stars are variable, so treat the numbers as a guide, not a measurement.
//! Lower magnitude = brighter. Anything not in this list can be added in the app.

/// One catalogue entry. `id` is stable and is what sightings point at, so
/// never renumber an existing entry; add new ones with a new id.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CatalogStar {
    pub id: &'static str,
    pub name: &'static str,
    pub designation: &'static str,
    pub constellation: &'static str,
    pub magnitude: f32,
    pub note: &'static str,
}

macro_rules! star {
    ($id:literal, $name:literal, $des:literal, $con:literal, $mag:literal, $note:literal) => {
        CatalogStar {
            id: $id,
            name: $name,
            designation: $des,
            constellation: $con,
            magnitude: $mag,
            note: $note,
        }
    };
}

pub const CATALOG: &[CatalogStar] = &[
    star!(
        "sirius",
        "Sirius",
        "α Canis Majoris",
        "Canis Major",
        -1.46,
        "Brightest star in the night sky."
    ),
    star!(
        "canopus",
        "Canopus",
        "α Carinae",
        "Carina",
        -0.74,
        "Second-brightest star; a southern-sky star."
    ),
    star!(
        "rigil-kentaurus",
        "Rigil Kentaurus",
        "α Centauri",
        "Centaurus",
        -0.27,
        "Magnitude is for the A+B pair combined. Southern sky."
    ),
    star!(
        "arcturus",
        "Arcturus",
        "α Boötis",
        "Boötes",
        -0.05,
        "Brightest star in the northern celestial hemisphere."
    ),
    star!(
        "vega",
        "Vega",
        "α Lyrae",
        "Lyra",
        0.03,
        "One corner of the Summer Triangle."
    ),
    star!("capella", "Capella", "α Aurigae", "Auriga", 0.08, ""),
    star!(
        "rigel",
        "Rigel",
        "β Orionis",
        "Orion",
        0.13,
        "Orion's bright blue-white foot."
    ),
    star!(
        "procyon",
        "Procyon",
        "α Canis Minoris",
        "Canis Minor",
        0.34,
        "One corner of the Winter Triangle."
    ),
    star!(
        "achernar",
        "Achernar",
        "α Eridani",
        "Eridanus",
        0.46,
        "Southern sky."
    ),
    star!(
        "betelgeuse",
        "Betelgeuse",
        "α Orionis",
        "Orion",
        0.50,
        "Red supergiant; variable, roughly 0.0 to 1.6."
    ),
    star!(
        "hadar",
        "Hadar",
        "β Centauri",
        "Centaurus",
        0.61,
        "Southern sky; points toward the Southern Cross."
    ),
    star!(
        "altair",
        "Altair",
        "α Aquilae",
        "Aquila",
        0.76,
        "One corner of the Summer Triangle."
    ),
    star!(
        "acrux",
        "Acrux",
        "α Crucis",
        "Crux",
        0.76,
        "Foot of the Southern Cross."
    ),
    star!(
        "aldebaran",
        "Aldebaran",
        "α Tauri",
        "Taurus",
        0.86,
        "The orange eye of the bull."
    ),
    star!(
        "antares",
        "Antares",
        "α Scorpii",
        "Scorpius",
        0.96,
        "Red supergiant; slightly variable."
    ),
    star!("spica", "Spica", "α Virginis", "Virgo", 0.97, ""),
    star!("pollux", "Pollux", "β Geminorum", "Gemini", 1.14, ""),
    star!(
        "fomalhaut",
        "Fomalhaut",
        "α Piscis Austrini",
        "Piscis Austrinus",
        1.16,
        ""
    ),
    star!(
        "deneb",
        "Deneb",
        "α Cygni",
        "Cygnus",
        1.25,
        "One corner of the Summer Triangle."
    ),
    star!(
        "mimosa",
        "Mimosa",
        "β Crucis",
        "Crux",
        1.25,
        "Part of the Southern Cross."
    ),
    star!("regulus", "Regulus", "α Leonis", "Leo", 1.35, ""),
    star!("adhara", "Adhara", "ε Canis Majoris", "Canis Major", 1.50, ""),
    star!("castor", "Castor", "α Geminorum", "Gemini", 1.58, ""),
    star!(
        "shaula",
        "Shaula",
        "λ Scorpii",
        "Scorpius",
        1.62,
        "The scorpion's sting."
    ),
    star!(
        "gacrux",
        "Gacrux",
        "γ Crucis",
        "Crux",
        1.64,
        "Top of the Southern Cross."
    ),
    star!(
        "bellatrix",
        "Bellatrix",
        "γ Orionis",
        "Orion",
        1.64,
        "Orion's shoulder."
    ),
    star!("elnath", "Elnath", "β Tauri", "Taurus", 1.65, ""),
    star!(
        "miaplacidus",
        "Miaplacidus",
        "β Carinae",
        "Carina",
        1.69,
        "Southern sky."
    ),
    star!(
        "alnilam",
        "Alnilam",
        "ε Orionis",
        "Orion",
        1.69,
        "Middle star of Orion's Belt."
    ),
    star!("alnair", "Alnair", "α Gruis", "Grus", 1.74, ""),
    star!(
        "alnitak",
        "Alnitak",
        "ζ Orionis",
        "Orion",
        1.74,
        "Eastern star of Orion's Belt (whole system)."
    ),
    star!(
        "alioth",
        "Alioth",
        "ε Ursae Majoris",
        "Ursa Major",
        1.77,
        "Big Dipper handle; brightest star in Ursa Major."
    ),
    star!(
        "dubhe",
        "Dubhe",
        "α Ursae Majoris",
        "Ursa Major",
        1.79,
        "Big Dipper bowl; a pointer to Polaris."
    ),
    star!("mirfak", "Mirfak", "α Persei", "Perseus", 1.79, ""),
    star!("wezen", "Wezen", "δ Canis Majoris", "Canis Major", 1.83, ""),
    star!("sargas", "Sargas", "θ Scorpii", "Scorpius", 1.84, ""),
    star!(
        "kaus-australis",
        "Kaus Australis",
        "ε Sagittarii",
        "Sagittarius",
        1.85,
        "Brightest star of the Teapot."
    ),
    star!("avior", "Avior", "ε Carinae", "Carina", 1.86, "Southern sky."),
    star!(
        "alkaid",
        "Alkaid",
        "η Ursae Majoris",
        "Ursa Major",
        1.86,
        "End of the Big Dipper's handle."
    ),
    star!("menkalinan", "Menkalinan", "β Aurigae", "Auriga", 1.90, ""),
    star!(
        "atria",
        "Atria",
        "α Trianguli Australis",
        "Triangulum Australe",
        1.91,
        "Southern sky."
    ),
    star!("alhena", "Alhena", "γ Geminorum", "Gemini", 1.92, ""),
    star!("peacock", "Peacock", "α Pavonis", "Pavo", 1.94, "Southern sky."),
    star!(
        "polaris",
        "Polaris",
        "α Ursae Minoris",
        "Ursa Minor",
        1.98,
        "The North Star; sits within a degree of the north celestial pole."
    ),
    star!("mirzam", "Mirzam", "β Canis Majoris", "Canis Major", 1.98, ""),
    star!("alphard", "Alphard", "α Hydrae", "Hydra", 1.98, ""),
    star!("hamal", "Hamal", "α Arietis", "Aries", 2.00, ""),
    star!(
        "mintaka",
        "Mintaka",
        "δ Orionis",
        "Orion",
        2.25,
        "Western star of Orion's Belt."
    ),
    star!(
        "mizar",
        "Mizar",
        "ζ Ursae Majoris",
        "Ursa Major",
        2.23,
        "Big Dipper handle; with Alcor forms a naked-eye double. Value is for Mizar A."
    ),
    star!(
        "merak",
        "Merak",
        "β Ursae Majoris",
        "Ursa Major",
        2.37,
        "Big Dipper bowl; a pointer to Polaris."
    ),
    star!(
        "phecda",
        "Phecda",
        "γ Ursae Majoris",
        "Ursa Major",
        2.44,
        "Big Dipper bowl."
    ),
    star!(
        "megrez",
        "Megrez",
        "δ Ursae Majoris",
        "Ursa Major",
        3.31,
        "Faintest of the Big Dipper's seven stars."
    ),
];

pub fn find(id: &str) -> Option<&'static CatalogStar> {
    CATALOG.iter().find(|s| s.id == id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn ids_are_unique() {
        let mut seen = HashSet::new();
        for s in CATALOG {
            assert!(seen.insert(s.id), "duplicate id {}", s.id);
        }
    }

    #[test]
    fn ids_are_lowercase_slugs() {
        for s in CATALOG {
            assert!(
                s.id.chars().all(|c| c.is_ascii_lowercase() || c == '-'),
                "bad id {}",
                s.id
            );
        }
    }
}
