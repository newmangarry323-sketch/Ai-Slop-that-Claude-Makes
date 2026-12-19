# Liquid Glass demo (iOS 27 style)

A web page that copies the look of Apple's Liquid Glass as it is in iOS 27: a phone
screen of photos with floating glass controls, plus a settings panel to play with it.
It is plain HTML, CSS and JavaScript, with no libraries, no build step and no image files.

**Run it:** open `index.html` in Chrome, Edge or another Chromium browser.
Safari and Firefox work too, but without the bending (see "Browser support").

**Or on Windows:** download `LiquidGlass.exe` from the
[Liquid Glass release](https://github.com/newmangarry323-sketch/Ai-Slop-that-Claude-Makes/releases/tag/liquid-glass-v1.0.0).
It's one file with the whole page inside (see "The Windows app").

![Demo, light mode](docs/light.jpg)

![Demo, dark mode with displacement maps showing](docs/dark-maps.jpg)

## What's in it

| On screen | iOS design idea it shows |
|---|---|
| Glass toolbar, tab bar and search button over the photos | Glass is a separate layer for controls and navigation that floats over the content. The content is not glass. |
| **Ultra-clear ↔ Tinted** slider | New in iOS 27: "a new slider in Settings lets you personalize its appearance from ultra-clear to fully tinted" (Apple Support). |
| Bars use see-through glass, the panel uses frostier glass | The *clear* variant is for controls over photos and video. The *regular* variant is for text-heavy things like popovers and sidebars. |
| **Dim clear glass over photos** | Over bright content, clear glass can get a dark dimming layer at 35% opacity. |
| Hold a switch or the slider | Sliders and toggles take on a glass look only while you're touching them. |
| Bending only at the rim | Apple says iOS 27 has "more uniform refraction and improved contrast" for readability. Here the edge refracts and the middle stays flat, so labels stay readable. |
| Thin dark outline + bright rim, small shadow | Reported iOS 27 changes: a darker edge, brighter highlights and more defined borders. |
| Band behind the top bar while scrolling | The scroll edge effect blurs and fades the content behind the bar. |
| Dark mode glass is mid-grey, not black | Reported iOS 27 change: lighter glass in dark mode. |
| Tab bar shrinks when you scroll down | Tab bars collapse while you read and come back when you scroll up. This came with iOS 26; I didn't check it against a source for this demo. |
| Bars sit 23px in with a 32px radius | Concentric corners: 55px screen radius − 23px gap = 32px. |

The draggable lens is only a toy for seeing refraction. Apple's guidance is to keep glass
off the content layer, so a real app wouldn't have one.

## How the glass is made

Each glass element stacks these layers (see the "GLASS MATERIAL" section of `style.css`):

1. **`backdrop-filter`** changes what's *behind* the element: `url(#filter)` bends it,
   `blur()` frosts it, `saturate()` makes the colours stronger.
2. **`background-color`**: the tint. The slider sets `--intensity` from 0 to 1, and tint,
   blur and saturation are all worked out from it with `calc()`.
3. **`box-shadow`**: a 0.5px dark outline and a faint inner shadow that gives the glass thickness.
4. **`::before`**: a 1.25px gradient border, the bright rim. The mask trick
   (`mask-composite: exclude`) cuts out the middle so only the border shows.
5. **`::after`**: a soft highlight that follows your pointer.

### The bending (refraction)

This part is in `glass.js`, function `makeDisplacementMap`.

* For every pixel of the element it works out how far the pixel is from the edge,
  using the *signed distance function* of a rounded rectangle.
* Pixels in the rim (the outer `data-bezel` pixels) get an arrow pointing inward,
  strongest at the very edge (`t * t`). Everywhere else gets "no movement".
* The arrows are stored as colours: **red = sideways, green = up/down, 128 = don't move**.
  Turn on **Show displacement maps** to see them.
* That image goes into an SVG `<feDisplacementMap>`, which shifts each pixel of the
  backdrop by `scale × (colour − 0.5)`. The rim then shows content from further in,
  like the curved edge of a thick lens.

## Browser support

Tested in Chromium (desktop and an iPhone-sized window). Only Chromium-based browsers
apply an SVG `url()` filter inside `backdrop-filter`, so the page checks for Chromium and
turns refraction off elsewhere. You still get blur, tint, rims and everything else.
I didn't test it in Safari or Firefox; the fallback was checked by hiding the
Chromium check in a Chromium test.

## The Windows app

`windows/` holds a small Rust program (`src/main.rs`) that turns the page into `LiquidGlass.exe`:

* At compile time, `include_str!` copies `index.html`, `style.css` and `glass.js` into the
  program, and `build_page()` puts the CSS and JS inside the HTML. So the .exe is the only file.
* It opens a window with [tao](https://crates.io/crates/tao) and shows the page with
  [wry](https://crates.io/crates/wry), the web-view library Tauri is built on. On Windows,
  wry uses WebView2, the Chromium-based engine that comes with Windows 10 and 11, so the
  refraction works like it does in Edge.
* WebView2 keeps a cache folder, which the app puts in `%LOCALAPPDATA%\LiquidGlassDemo`
  instead of next to the .exe.

GitHub Actions builds it on a Windows machine
([`build-liquid-glass-exe.yml`](../.github/workflows/build-liquid-glass-exe.yml)). The build
uses Microsoft's compiler (MSVC), which links the WebView2 loader into the .exe, and
`windows/.cargo/config.toml` turns on `crt-static`, which builds in the C runtime. So it
needs neither `WebView2Loader.dll` nor the Visual C++ Redistributable. The test then runs the .exe alone in an empty folder and checks that the page
loaded and refraction is on. A commit with `[release]` in its message publishes the release.

To build it yourself on Windows: install Rust from https://rustup.rs, then run
`cargo build --release` in `windows/`. The .exe ends up in `windows/target/release/`.

## Things to try (learn by changing it)

1. In `style.css`, change `--tint` or `--blur` in `:root`. Which matters more for readability?
2. In `index.html`, give the tab bar `data-bezel="30"`. What happens to the icons near the edge?
3. In `makeDisplacementMap`, replace `strength = t * t` with `strength = t` or `Math.sqrt(t)`.
   Compare the edges with the displacement map view on.
4. Make the glass bend *outward* by changing `128 - nx * ...` to `128 + nx * ...`.
   Why does it look wrong?
5. Add your own glass button: give any element `data-glass` and a `border-radius`.

## Sources

Read in full for this demo (on Apple's developer site):

* Apple, Human Interface Guidelines, "Materials":
  https://developer.apple.com/design/human-interface-guidelines/materials.
  The source for controls-only glass, the regular and clear variants, the 35% dimming layer,
  glass sliders and toggles while active, and scroll edge effects. Its change log
  ends at September 9, 2025, so this is guidance still in force for iOS 27, not new in it.
* Apple Developer News, "Design kits for iOS, iPadOS, and macOS 27 are here" (June 23, 2026):
  https://developer.apple.com/news/?id=e2lxw9l1. Confirms "Updates to Liquid Glass" but doesn't list them.
* Apple, iOS 27 page: https://www.apple.com/os/ios/. Quote: "Updates to Liquid Glass ensure exceptional
  readability with more uniform refraction and improved contrast. … a new slider lets you easily
  customize how Liquid Glass looks, from ultraclear to fully tinted."
* Apple Support, About iOS 27 Updates: https://support.apple.com/en-us/149076. Quote: "Liquid Glass
  refinements improve overall readability, and a new slider in Settings lets you personalize its
  appearance from ultra-clear to fully tinted."

Seen only as search-result summaries. The pages couldn't be loaded from the build
environment, so check them yourself. Apple's own pages above don't mention these details:

* Tom's Guide: https://www.tomsguide.com/phones/iphones/ios-27-has-a-bunch-of-changes-including-a-refined-liquid-glass-design-but-how-much-has-changed-from-ios-26
* Tech Times: https://www.techtimes.com/articles/317975/20260608/apple-liquid-glass-ios-27-wwdc-2026-brings-refinements-developers-must-adopt-today.htm
* Liquid Glass Design blog: https://liquidglassdesign.com/blog/ios-27-liquid-glass-changes.
  The darker edge, brighter highlights, defined borders and lighter dark mode came from here,
  attributed to a MacRumors summary. That is second-hand.
* Design for Native: https://designfornative.com/what-designers-need-to-know-about-ios-27/

Windows app: the WebView2 loader is static only for MSVC builds. I checked that in the
source of the `webview2-com-sys` crate 0.39.1, which links `WebView2LoaderStatic` for
`target_env = "msvc"` and `WebView2Loader.dll` otherwise.

Web techniques (standard references, not re-checked for this demo):

* MDN, `backdrop-filter`: https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter
* MDN, `<feDisplacementMap>`: https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/feDisplacementMap
* Inigo Quilez, 2D distance functions (rounded box): https://iquilezles.org/articles/distfunctions2d/

This is a fan-made imitation for learning. It doesn't use Apple's code, icons or images.
