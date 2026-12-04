# Starlog

A desktop app, written in Rust, for keeping a log of the stars you've seen in the
night sky. Each sighting records when and where you saw the star, what you saw it
with, how dark the sky was, your notes, and any photos. The look borrows from the
Steam desktop client: your stars sit in a library like games, there's one big green
button, and there are achievements.

![A star's page: banner, green LOG SIGHTING button, and the sightings list](docs/screenshots/02-star-page.png)

| Library home | Logging a sighting |
|---|---|
| ![Library home with recent sightings](docs/screenshots/01-library-home.png) | ![The log-a-sighting dialog](docs/screenshots/03-log-sighting.png) |
| **Achievements** | **Journal** |
| ![Achievements page](docs/screenshots/05-achievements.png) | ![Journal grouped by night](docs/screenshots/06-journal.png) |

*Screenshots are rendered by CI from a demo log. Its "photos" are generated
images, not real astrophotography.*

## Features

* **Library** of 52 bright named stars, grouped by constellation, with search and
  *All / Seen / Not seen* filters. Stars you haven't logged are greyed out, the way
  Steam greys out games that aren't installed.
* **Add your own stars** with the **+** button if a star isn't in the list.
* **Star pages** with a banner (your latest photo of the star, or generated artwork),
  a green **LOG SIGHTING** button, and *sightings / first seen / last seen / magnitude*
  figures, like the bar under a game's banner in Steam.
* **Sightings**: date and time, place, naked eye / binoculars / telescope / camera,
  an optional [Bortle class](#sources) for sky darkness, notes, and photos.
* **Photos** (JPEG, PNG, WebP) are added with a file picker, by dropping files on the
  window, or by pasting a path. Starlog copies them into its own folder, so moving
  or deleting your originals later doesn't break the log.
* **Journal** of every sighting grouped by night. A night runs from noon to noon, so
  a 1 a.m. sighting belongs to the evening before.
* **13 achievements**, such as all three stars of Orion's Belt, the Big Dipper, the
  Summer Triangle, or 25 different stars. A pop-up appears in the corner when you
  unlock one.

## Running it

You need Rust 1.85 or newer. Install it from <https://rustup.rs>. Then:

```bash
cd starlog
cargo run --release
```

On Linux you also need the usual desktop libraries, which most desktops already
have: `libxkbcommon-x11` (X11) or `libxkbcommon` (Wayland), and OpenGL. The **Add
photos…** button uses your desktop's file-chooser portal. If it does nothing, drop
the files on the window or paste their paths instead.

Ready-made builds for Windows, Linux and macOS are made by the
[Build Starlog workflow](../.github/workflows/build-starlog.yml). Open a run on the
Actions tab and download `starlog-Windows`, `starlog-Linux` or `starlog-macOS`.

### Where your log is kept

| System  | Folder |
|---------|--------|
| Windows | `%APPDATA%\Starlog\data` |
| Linux   | `~/.local/share/starlog` |
| macOS   | `~/Library/Application Support/Starlog` |

The library's home page shows the exact path. Set `STARLOG_DATA_DIR` to use a
different folder. Inside it:

```text
starlog.json        every sighting and custom star (plain JSON, readable in any editor)
images/             your photos, copied in at full size
images/previews/    copies up to 2048 px, for the banner and photo viewer
images/thumbs/      copies up to 480 px, for lists
```

To back up your log, copy the whole folder. Saves go to a temporary file that is
then renamed over the old one, so a crash during a save can't leave a half-written
file. If `starlog.json` can't be read, Starlog renames it to
`starlog.corrupt-<date>.json` instead of overwriting it, and tells you.

## How the Steam look was built

Valve doesn't publish a style guide for the Steam client, so this is an
interpretation. These are the ideas it borrows:

| In Steam | In Starlog |
|---|---|
| Dark blue-grey surfaces; one light-blue accent for anything you can interact with | `theme.rs`: `#1B2838` canvas, `#171A21` top bar, `#66C0F4` accent, `#C7D5E0` text |
| Top bar with uppercase sections (STORE, LIBRARY, COMMUNITY) | LIBRARY, JOURNAL, ACHIEVEMENTS |
| Left sidebar listing games in collapsible collections; uninstalled games greyed out | Stars grouped by constellation; stars you haven't seen are greyed out |
| Library home with shelves of portrait cover art ("capsules") | *Recent sightings* and *Brightest stars you haven't logged* shelves |
| Game page: big hero image, then a bar with a green **PLAY** button and play-time stats | Star page: hero banner, then a green **LOG SIGHTING** button and sighting stats |
| Achievements: locked ones in grey with progress bars, unlock date on unlocked ones | The same, worked out from your log |
| Notifications slide in at the bottom right | Pop-ups for achievements and errors |

## How the code works

| File | What it does |
|---|---|
| `src/main.rs` | Opens the log, then starts the window with [eframe](https://docs.rs/eframe). |
| `src/catalog.rs` | The built-in list of stars. |
| `src/model.rs` | The data types (`Sighting`, `CustomStar`), loading and saving JSON with [serde](https://serde.rs), and copying photos in. |
| `src/achievements.rs` | Achievement rules. Progress is worked out from the log each time it's needed rather than stored, so deleting a sighting can't leave an achievement unlocked by mistake. |
| `src/theme.rs` | Colours, font sizes and widget styling. |
| `src/app.rs` | Every screen and dialog. |

The interface uses [egui](https://docs.rs/egui), an *immediate-mode* GUI library:
the whole window is redrawn from your data every frame, so there are no widget
objects to keep in sync with the data. Drawing code only reads the log. Clicks are
collected as `Action` values and applied after the frame has been drawn, which is
how the code gets along with Rust's borrowing rules.

### Tests

```bash
cargo test
```

There are 28 tests. The model and achievement tests check saving and reloading,
recovering from a corrupt file, photo import and clean-up, and achievement rules.
The UI tests in `app.rs` use [egui_kittest](https://docs.rs/egui_kittest) to run the
real interface without a window: they find buttons by name, click them, and check
what happens. They caught two symbols that egui's built-in font can't draw before
anyone saw them as empty boxes.

`cargo test --features screenshots screenshots` renders the screenshots above. It
needs a GPU or Mesa's software Vulkan driver, and the photos in it are generated
images, not real astrophotography.

## Things to try changing

Exercises for learning your way around the code, roughly easiest first:

1. **Add a star to the catalogue.** Add a line to `CATALOG` in `src/catalog.rs` for
   Alcor, Mizar's naked-eye companion. Look up its designation and magnitude
   yourself, then run `cargo test`. The `ids_are_unique` test shows why the `id`
   must be new.
2. **Change the accent colour** in `src/theme.rs` and see where it shows up.
3. **Add an achievement** in `src/achievements.rs`, such as seeing all the stars in
   one constellation. `every_star_named_in_an_achievement_is_in_the_catalog` will
   catch typos in star ids.
4. **Add a field to `Sighting`**, such as the temperature. Give it
   `#[serde(default)]` so older `starlog.json` files still load (why do they need
   it?), then add it to the dialog in `sighting_dialog` and the card in
   `sighting_card`.
5. **Sort the journal by star** instead of by night. Look at `sightings_by_night`
   in `src/model.rs`.

## Sources

* Star names follow the IAU Working Group on Star Names:
  [WGSN page](https://www.pas.rochester.edu/~emamajek/WGSN/) and
  [List of proper names of stars](https://en.wikipedia.org/wiki/List_of_proper_names_of_stars).
* Magnitudes are approximate apparent visual magnitudes, taken from
  [List of brightest stars](https://en.wikipedia.org/wiki/List_of_brightest_stars)
  (Wikipedia, which draws on SIMBAD and the Yale Bright Star Catalogue) and checked
  against [UNLV's brightest-stars table](https://www.physics.unlv.edu/~jeffery/astro/star/star_table_brightest_apparent.html),
  [Big Dipper](https://en.wikipedia.org/wiki/Big_Dipper) and
  [Orion's Belt](https://en.wikipedia.org/wiki/Orion%27s_Belt). Sources differ by a
  few hundredths, and Betelgeuse, Antares and Alnilam are variable stars.
* Bortle scale: John E. Bortle, "Introducing the Bortle Dark-Sky Scale",
  *Sky & Telescope*, February 2001. Summarised at
  [Bortle scale](https://en.wikipedia.org/wiki/Bortle_scale).
* Steam colours: Valve publishes no official palette. The values are the ones
  commonly given by colour references such as
  [colorpickercode.com](https://colorpickercode.com/color-palette/brand-palettes/steam/).
* Steam's library layout (home shelves, collections, game pages):
  [PC Gamer's first look at the 2019 library redesign](https://www.pcgamer.com/new-steam-design-2019/) and
  [Engadget's coverage](https://www.engadget.com/2019/09/04/steam-library-update-september-2019-micro-trailers-events/).
