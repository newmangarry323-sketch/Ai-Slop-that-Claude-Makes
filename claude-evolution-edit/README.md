# Every Claude, one edit

A 60-second vertical (1080 x 1920, 60 fps) music edit: every Claude launch from the first one
on March 14, 2023 to Opus 5.6 and Sonnet 5.6 on December 21, 2026, cut to **S3RL feat. Sara,
"Trillium"**. Everything on screen is drawn by code, which Claude wrote: no footage, and nothing from an
image generator.

![Six frames from the edit](docs/frames.jpg)

> **Flashing.** This is a 175 BPM hardcore edit with a cut on every bar. See
> [Flashing](#flashing) before showing it to anyone who is sensitive to flicker.

## How it is put together

**The song decides the structure.** It runs at exactly 175 BPM, so one bar is 1.3714 s. The clip
starts eight bars before the second drop and plays to the song's own ending.

| Bars | In the music | On screen |
| --- | --- | --- |
| 0-6 | build | 2023: Claude, Claude 2, Instant 1.2, Claude 2.1 |
| 7 | everything stops | a trillium bud |
| 8-9 | **the drop** | it opens, one petal per kick. Three petals, three models: Claude 3 Haiku, Sonnet, Opus |
| 10-22 | drop | the rest of 2024 and 2025 |
| 23 | four separate stabs | 2 - 0 - 2 - 6 |
| 24-37 | second half of the drop | 2026: fourteen launches in fourteen bars |
| 38-39 | the kick drops out | all 29 launches as one starburst, one ray per sixteenth note |
| 40-43 | last hit, ringing out | the title page again, in flower |

**Every family has a colour and a form**, taken from what its name means. (Where a launch's own fact
makes a better picture, that wins: the 500-dot benchmark grid, the 30-hour clock, the cursor.)

* **Haiku** (lime): 17 pieces, in 5-7-5
* **Sonnet** (blue): 14 parts. Fourteen slats, ridgelines, star points, spokes, bands. The first one
  is a whole poem: 14 lines of short-LONG x 5, with the line endings coloured ABAB CDCD EFEF GG
* **Opus** (orange): orchestras, records, suns
* **Fable** (pink) and **Mythos** (black and gold): a two-headed court card, because Fable 5 and
  Mythos 5 are the same underlying model with different safeguards

**Some of the pictures are literal.** Claude 2's page really is 250 x 400 = 100,000 cells, one per
token of its context window. 40.6% on SWE-bench Verified is 203 lit dots out of 500. Thirty hours is
two and a half turns of a clock. Fermat's equation is drawn by exactly 1,000 dots, one per agent.

## Change it yourself

You do not need me for this part. Start here:

1. **Text, dates, facts, order:** [`src/timeline.ts`](src/timeline.ts). One line per launch, each with
   its source link. Save the file and the preview updates.
2. **Which shape goes with which launch, and how it enters:** [`src/scenes/index.ts`](src/scenes/index.ts).
   Try swapping two `form:` values or changing an `entry:`.
3. **Colours:** [`src/engine/palette.ts`](src/engine/palette.ts).
4. **The shapes:** [`src/scenes/forms.ts`](src/scenes/forms.ts). Each one is a small function of `b`, the
   number of beats since its window opened. That is the whole trick: nothing is keyframed, everything
   is arithmetic on the beat. Three helpers do most of the work (all in [`src/engine/math.ts`](src/engine/math.ts)):
   * `pulse(b)` is 1 on every beat and fades before the next
   * `hit(b - 2)` goes from 0 to 1 with a snap at beat 2
   * `span(b, 1, 3)` goes from 0 to 1 evenly between beats 1 and 3

Good first exercises: make the Opus 4.5 record spin backwards; give Haiku 4.5's flower a different
petal; add the next Claude launch (you will have to find a bar for it).

## Run it

You need [Node.js](https://nodejs.org) 20.19+ and [FFmpeg](https://ffmpeg.org), and your own copy of the song.
**The song is not in this repository**: it belongs to S3RL, this repository is public, and its licence
would give it away. You can buy it at <https://djs3rl.com/shop/Trillium>.

```sh
npm install
node tools/clip-audio.mjs "path/to/Trillium.mp3"   # writes public/clip.wav
npm run dev                                        # live preview in the browser
npm run render                                     # writes out/claude-evolution.mp4
```

In the preview, the coloured markers above the timeline are the launches: hover over one to see its name, click to
jump there.

Without the song everything still works, silently. On a machine without a graphics card, use
`npm run render -- --gl=swangle` and expect roughly a quarter of an hour on four CPU cores.

Two small tools for checking your changes:

```sh
node tools/preview/sheet.mjs sheet.png 32:40:0.5        # contact sheet of beats 32 to 40 (needs Playwright)
python tools/check-flashing.py out/claude-evolution.mp4  # how much of the picture flashes too often (needs numpy)
```

## Dates and facts

Dates are Anthropic's own: the [release notes](https://platform.claude.com/docs/en/release-notes/overview)
from June 2024 on, and the launch posts before that. Benchmark scores and comparisons are Anthropic's
claims about its own models, not independent tests.

| No. | Launch | Date | On screen | Source |
| --: | --- | --- | --- | --- |
| 1 | Claude (with Claude Instant) | 2023-03-14 | the first release | [introducing-claude](https://www.anthropic.com/news/introducing-claude) |
| 2 | Claude 2 | 2023-07-11 | 100K tokens per prompt | [claude-2](https://www.anthropic.com/news/claude-2) |
| 3 | Claude Instant 1.2 | 2023-08-09 | 86.7% on GSM8K | [releasing-claude-instant-1-2](https://www.anthropic.com/news/releasing-claude-instant-1-2) |
| 4 | Claude 2.1 | 2023-11-21 | 200K tokens | [claude-2-1](https://www.anthropic.com/news/claude-2-1) |
| 5 | Claude 3 (Opus, Sonnet; Haiku announced) | 2024-03-04 | three models, one family | [claude-3-family](https://www.anthropic.com/news/claude-3-family) |
| 6 | Claude 3 Haiku | 2024-03-13 | out nine days after Opus 3 | [claude-3-haiku](https://www.anthropic.com/news/claude-3-haiku) |
| 7 | Claude 3.5 Sonnet | 2024-06-20 | arrives with Artifacts | [release notes](https://platform.claude.com/docs/en/release-notes/overview), [claude-3-5-sonnet](https://www.anthropic.com/news/claude-3-5-sonnet) |
| 8 | Claude 3.5 Sonnet, upgraded | 2024-10-22 | the upgrade: computer use, beta | [3-5-models-and-computer-use](https://www.anthropic.com/news/3-5-models-and-computer-use) |
| 9 | Claude 3.5 Haiku | 2024-11-04 | 40.6% on SWE-bench Verified | [release notes](https://platform.claude.com/docs/en/release-notes/overview), [3-5-models-and-computer-use](https://www.anthropic.com/news/3-5-models-and-computer-use) |
| 10 | Claude 3.7 Sonnet | 2025-02-24 | one model, two ways to think | [claude-3-7-sonnet](https://www.anthropic.com/news/claude-3-7-sonnet), [release notes](https://platform.claude.com/docs/en/release-notes/overview) |
| 11 | Claude Opus 4 + Claude Sonnet 4 | 2025-05-22 | Opus 4: 72.5% on SWE-bench; Sonnet 4: 72.7% on SWE-bench | [claude-4](https://www.anthropic.com/news/claude-4) |
| 12 | Claude Opus 4.1 | 2025-08-05 | 74.5% on SWE-bench Verified | [claude-opus-4-1](https://www.anthropic.com/news/claude-opus-4-1) |
| 13 | Claude Sonnet 4.5 | 2025-09-29 | 30+ hours of sustained focus | [claude-sonnet-4-5](https://www.anthropic.com/news/claude-sonnet-4-5) |
| 14 | Claude Haiku 4.5 | 2025-10-15 | one-third the cost of Sonnet 4 | [claude-haiku-4-5](https://www.anthropic.com/news/claude-haiku-4-5) |
| 15 | Claude Opus 4.5 | 2025-11-24 | $5 in, $25 out per 1M tokens | [claude-opus-4-5](https://www.anthropic.com/news/claude-opus-4-5) |
| 16 | Claude Opus 4.6 | 2026-02-05 | first Opus with 1M context | [claude-opus-4-6](https://www.anthropic.com/news/claude-opus-4-6) |
| 17 | Claude Sonnet 4.6 | 2026-02-17 | 1M context, in beta | [claude-sonnet-4-6](https://www.anthropic.com/news/claude-sonnet-4-6) |
| 18 | Claude Mythos Preview | 2026-04-07 | invitation only | [glasswing](https://www.anthropic.com/glasswing), [release notes](https://platform.claude.com/docs/en/release-notes/overview) |
| 19 | Claude Opus 4.7 | 2026-04-16 | images up to 3.75 megapixels | [claude-opus-4-7](https://www.anthropic.com/news/claude-opus-4-7) |
| 20 | Claude Opus 4.8 | 2026-05-28 | 1M context by default | [claude-opus-4-8](https://www.anthropic.com/news/claude-opus-4-8), [release notes](https://platform.claude.com/docs/en/release-notes/overview) |
| 21 | Claude Fable 5 + Claude Mythos 5 | 2026-06-09 | same model, different safeguards | [claude-fable-5-mythos-5](https://www.anthropic.com/news/claude-fable-5-mythos-5) |
| 22 | Claude Sonnet 5 | 2026-06-30 | adaptive thinking on by default | [claude-sonnet-5](https://www.anthropic.com/news/claude-sonnet-5), [release notes](https://platform.claude.com/docs/en/release-notes/overview) |
| 23 | Claude Opus 5 | 2026-07-24 | half the price of Fable 5 | [claude-opus-5](https://www.anthropic.com/news/claude-opus-5) |
| 24 | Claude Fable 5.1 + Claude Mythos 5.1 | 2026-09-01 | text carries a watermark | [release notes](https://platform.claude.com/docs/en/release-notes/overview) |
| 25 | Claude Opus 5.5 | 2026-09-22 | tokens cost 20% less than Opus 5 | [claude-opus-5-5](https://www.anthropic.com/news/claude-opus-5-5) |
| 26 | Claude Sonnet 5.5 | 2026-09-28 | runs 30%+ faster than Sonnet 5 | [claude-sonnet-5-5](https://www.anthropic.com/news/claude-sonnet-5-5) |
| 27 | Claude Haiku 5.5 | 2026-10-07 | first Haiku with an effort setting | [claude-haiku-5-5](https://www.anthropic.com/news/claude-haiku-5-5) |
| 28 | Claude Fable 5.2 + Claude Mythos 5.2 | 2026-11-09 | 1,000 agents. 30 hours. Fermat, formalized. | [claude-fable-and-mythos-5-2](https://www.anthropic.com/claude-fable-and-mythos-5-2) |
| 29 | Claude Opus 5.6 + Claude Sonnet 5.6 | 2026-12-21 | the newest Claude | [claude-opus-5-6](https://www.anthropic.com/news/claude-opus-5-6) |

Claude Code's research preview (bar 16) is from the same post as [Claude 3.7 Sonnet](https://www.anthropic.com/news/claude-3-7-sonnet).

Two dates differ between Anthropic's own pages, and I used the release notes both times:

* **Claude 3.5 Sonnet**: June 20, 2024 in the release notes; the post is stamped June 21.
* **Fable 5.1 and Mythos 5.1**: September 1, 2026 in the release notes and on the
  [Claude Fable page](https://www.anthropic.com/claude/fable); the
  [announcement page](https://www.anthropic.com/claude-fable-and-mythos-5-1) now shows September 15.

**What counts as a launch:** a dated Anthropic announcement of a new model. Small point releases that only
appear as API names (Claude 1.1 to 1.3, Instant 1.1) are not counted separately; they are listed on the
[deprecations page](https://platform.claude.com/docs/en/about-claude/model-deprecations).
SWE-bench Verified has [500 problems](https://openai.com/index/introducing-swe-bench-verified/). A
[trillium](https://en.wikipedia.org/wiki/Trillium_grandiflorum) has three petals, three leaf-like
bracts and six stamens, and so does the one in the video.

## Flashing

**If you post this, put a flashing-lights warning on it.** The drums hit 2.9 times a second, and the
accessibility guideline [WCAG 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)
draws its line at three flashes a second.

I measured the finished file with [`tools/check-flashing.py`](tools/check-flashing.py). At the worst moment 17% of
the picture flashes more than three times in one second; in a typical second it is 1%, and there is no
saturated-red flashing. The first version measured 44%. Getting it down is why the petals unfold over one
another instead of spinning, why the digits of 2026 step down in brightness, and why the faces of Sonnet 4's
billboard differ in colour but not in brightness.

That is not a pass. WCAG's allowance is for a smaller area and depends on how close you sit, and this is a
home-made check, not a certified photosensitivity test.

## Credits

* Music: S3RL feat. Sara, "Trillium". Not included, all rights with the artist.
* Type: [Anybody](https://github.com/Etcetera-Type-Co/Anybody) and
  [Newsreader](https://github.com/productiontype/Newsreader), SIL Open Font License
  ([licences](src/engine/FONT-LICENSES.txt)).
* Claude's starburst and the Claude Code critter: outlines from [Simple Icons](https://simpleicons.org).
  The marks belong to Anthropic. This is a fan edit, not made or endorsed by Anthropic.
* Built with [Remotion](https://www.remotion.dev), which is
  [free for individuals and teams of up to three](https://www.remotion.dev/docs/license).
