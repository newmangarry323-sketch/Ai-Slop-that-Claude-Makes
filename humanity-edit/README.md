# Humanity, in 128 seconds

A beat-synced edit of the whole human story, from the first cells to the Artemis II crew looking back at Earth. It runs 2:08 at 30 fps and covers 102 moments in 171 shots, including 39 3D scenes built for the film. There are two versions with the same cut: widescreen (1920×1080) and phone (1080×1920).

**The finished video is not in this repository.** The song ("VLONE" by Salem Slut) is copyrighted, so only the code, the cut list and the sources are here.

| File | What it is |
|---|---|
| [`edit/timeline.py`](edit/timeline.py) | **The cut itself.** Every shot, caption and camera move, one line per moment |
| [`edit/engine.py`](edit/engine.py) | Turns the timeline into frames: camera, colour, type, beat pulses |
| [`blend/`](blend) | The 3D scenes (Blender/Cycles, all Python) |
| [`SOURCES.md`](SOURCES.md) | Every caption, with the pages it was checked against |
| [`CREDITS.md`](CREDITS.md) | Every photo, painting, scan and model, with author and licence |

## How the edit works (so you can make your own)

You can do all of this by hand in DaVinci Resolve or CapCut. The idea matters more than the software.

1. **Find the tempo.** This song is 150 beats per minute, so one beat is 60 ÷ 150 = **0.4 seconds**.
2. **Pick a frame rate that divides evenly.** At 30 fps a beat is exactly 12 frames, so a cut never drifts off the kick drum. At 24 fps it would be 9.6 frames, and every cut would be slightly wrong.
3. **Mark the sections before choosing a single picture.** This track changes every 32 beats (12.8 s). Each change got a new chapter: deep time, early humans, empires, exploration, the World Wars, the atomic age, the space age, today.
4. **Save your best moments for the drops.** They land at 0:51.2 and 1:55.2. The first became World War I, the second the Artemis II launch.
5. **Cut to black just before a drop.** Five black frames (0.17 s) make the next picture hit much harder than any effect.
6. **In the drops, cut on the bass, not on the beat.** The bass is syncopated, so the cuts follow it at half-beats 0, 3, 6, 10, 13, 16, 19, 22, 26 and 30.
7. **Let the pace tell the story.** Billions of years get long shots, and the 20th century gets the fast ones.

### Making the phone version (9:16)

Cropping a widescreen film to 9:16 throws away two thirds of the picture. The phone version is re-framed instead:

1. **Know what the app covers.** Meta's [guide for Reels](https://www.facebook.com/business/ads-guide/update/image/instagram-reels) says to keep text out of the top 14%, the bottom 35% and 6% at each side. All captions here stay inside that area (`python edit/qa_safe.py` checks it), and subjects sit in the upper half.
2. **Give photos a window, not a crop.** Photos and paintings fill the top 64% of the screen, so about 58% of a 3:2 painting's width stays visible instead of 37%. Below that they melt into a blurred continuation. A very tall picture fills the whole screen.
3. **Re-shoot the 3D scenes.** Every 3D scene was rendered again with its own upright camera. Some were rearranged: the cell divides from top to bottom, the pyramid haulers are seen along the rope, and the aircraft are stacked by height.
4. **Make the type bigger, and check it is readable.** Long dates break onto two lines instead of shrinking. A soft dark halo keeps the contrast between letters and picture at 3:1 or better, the [accessibility guideline](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) for large text.

![Frames from the phone version](docs/contact-sheet-phone.jpg)

To try it by hand in CapCut or DaVinci Resolve, set the project to 9:16, scale each photo until its *subject* fills the upper half, then put a blurred copy of the same photo behind it.

### Try it

Open `edit/timeline.py`. A moment looks like this:

```python
event(2, '1969', 'MY CAPTION', [S(I('photo'), 4, (.5, .5, 1.0), (.5, .4, 1.2))])
```

It lasts 2 beats and holds one shot of 4 half-beats. The camera moves from the centre of the picture (`.5, .5`) at normal size (`1.0`) to slightly higher (`.5, .4`) at 1.2× zoom. The film stops with an error if the beats don't add up to the length of the song.

Three exercises, easiest first:

1. Change the end zoom of one shot from `1.2` to `1.6` and render only that shot. What does a faster move do to the mood?
2. Swap two shots inside one event. Does the story still read?
3. Replace one event with a moment you think is missing. Find two independent sources first and add them to `tools/make_sources.py`, which refuses to run without them.

## Choices worth knowing

- **What is real and what is not.** A small label in every shot (bottom right, or under the caption on phones) says what you are looking at: `PHOTO`, `PAINTING`, `3D SCAN`, `3D RECONSTRUCTION`. Reconstructions are never passed off as footage, and paintings show how a later artist imagined an event.
- **The people in the 3D scenes** use real motion capture of people walking, running and climbing. Their faces are generic and depict nobody.
- **The crowd at the end** has exactly 8,300 figures, one per million people alive. They start in everyday colours. As the camera climbs, those colours turn into the photo of Earth taken by the Artemis II crew.
- **The edit includes its own maker.** The 2023 scene shows a language model reading the request that started this project ("make an edit of all of ...") and predicting the next word. It lights up on the third beat of the shot.
- **It loops.** The Earth in the last frame has the same size and position as the cell in the first.
- **War and loss** have red dates. Hiroshima and 9/11 are cut without flashes, shakes or zoom punches.

## Rendering it yourself

You need Python 3 with `numpy`, `opencv-python`, `Pillow`, `scipy` and `fonttools`, FFmpeg, and `bpy` 5.3 for the 3D scenes. Put your media in one folder and point `HUM` at it:

```sh
export HUM=/path/to/media-folder
python tools/get_media.py                                             # downloads the stills listed in tools/media.txt
python tools/prepare_media.py                                         # makes the few derived pictures
python blend/scenes_b.py haulers 1280x720 all 1 "$HUM/r3d" .42 4      # one 3D scene: name, size, frames, step, output, quality, threads
python edit/render.py film.mp4 your-song.mp3                          # the whole film
SIZE=1080x1920 python edit/render.py phone.mp4 your-song.mp3          # the phone version; its 3D frames are rendered at 720x1280 into $HUM/r3dv
SIZE=1080x1920 python edit/qa_safe.py                                 # phone version: is every caption clear of the app's buttons?
python edit/qa_sync.py                                                # is every cut on the music?
python edit/qa_final.py film.mp4 your-song.mp3                        # frame count, sound offset, black or frozen frames
python edit/qa_flash.py film.mp4                                      # photosensitivity: no more than 3 flashes a second
```

The Smithsonian scans, NASA models, fonts, motion-capture files and elevation tiles are not included; `CREDITS.md` links to each one. The scripts expect them inside the `HUM` folder:

| Folder | Contents |
|---|---|
| `si3d/` | Smithsonian `.glb` scans, named as in the scenes (`trike_full.glb`, `guang_full.glb`, ...) |
| `nasa3d/` | `lm.glb`, `iss.glb`, `webb.glb`, `ing.glb`, decompressed with [glTF-Transform](https://gltf-transform.dev/) because Blender's module cannot read Draco files |
| `ext/` | clones of `nasa-3d-resources`, `mpfb2` and `cmu-mocap` |
| `dem/` | terrain tiles around Mount Everest, zoom 12 |
| `fonts/` | the typefaces listed in `CREDITS.md` as `.ttf` |

The contact sheets in `docs/` contain crops of the credited pictures, so the credits in `CREDITS.md` apply to them too. The code is covered by the repository's licence.
