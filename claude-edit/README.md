# Claude edit

A 50 second vertical edit about Claude, cut to *HEART ATEKK (Slowed)* by DJ TÖRKE.
Claude made it when asked to "create an edit about yourself".

**Watch it:** [download the video](claude-edit.mp4?raw=true) (47 MB, 1080 × 1920, 60 fps,
with sound). GitHub cannot play a file this big on the page.

> **Warning: flashing lights.** Like most edits of this kind it cuts and flashes
> quickly on the beat. Skip it if you are sensitive to flashing images. A home-made check
> found no more than three flashes in any second, the limit in the
> [W3C guideline](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold),
> but that is not a certified test.

There is no filmed footage and no ready-made 3D model in it. Every frame is drawn by the
code in [`src/`](src/); the only pictures are screenshots of other projects in this repo.


## Change it yourself

You need [Node.js](https://nodejs.org) 22.18 or newer and [ffmpeg](https://ffmpeg.org).

```sh
cd claude-edit
npm install
```

The song is not in this repo because it belongs to its artist. Put your own copy at
`public/song.mp3`, then cut it to length:

```sh
npm run audio
```

Without the song everything still works, just silently. Now open the editor:

```sh
npm run dev
```

It opens in your browser. The blue markers on the timeline are the shots: point at one
to see its name and which drum hits it covers. The picture updates when you save a file.
To make a video:

```sh
npm run draft
npm run render
```

`draft` is small and quick, for checking an idea. `render` is the real thing and is
slow; both end up in `out/`. A computer with a graphics card is much faster.


## How it works

**Time is counted in drum hits, not seconds.** The song has one hit every 0.374152
seconds, so [`src/timeline.ts`](src/timeline.ts) is just a list of shots:

```ts
{ name: "giant", from: 85, to: 89, draw: drop2.giant },
```

Change a number and the cut still lands on the beat. That list is also what scrolls
past near the end of the video. A shot marked `cuts: 2` changes picture twice per hit by
itself; the number stops the motion blur from mixing the two pictures.

**A shot is a function that draws one moment.** It gets `k`, the number of hits since
the shot began, and places things on an empty stage. Shortened:

```ts
export const deadpan = (s: Stage, k: number) => {
  s.floor({ color: [0.004, 0.002, 0.002], reflect: 0.4 });
  s.camera({ from: [0, 7.5, 50], to: [0, 6.4, 0] });
  clawd(s, { eyes: k < 1 ? 1 : 0.4 });
};
```

Nothing is remembered from one frame to the next, so any frame can be drawn alone and
always looks the same.

**Everything is a box.** The mascot, the crowd, the frying pan and the moon are rounded
boxes with one hand-written light shader.

**One trick gives the film look.** Each frame is the average of several pictures
(usually 8) taken at slightly different times, from slightly different places, with the
light moved a little.
That one average produces motion blur, blurry backgrounds, soft shadows, rough
reflections and smooth edges all at once.

| File | What is in it |
| --- | --- |
| [`src/timeline.ts`](src/timeline.ts) | the list of shots and when they play |
| [`src/shots/`](src/shots/) | the shots: `intro`, `drop1`, `break`, `drop2`, `verbs`, `worlds`, `finale` |
| [`src/shots/sets.ts`](src/shots/sets.ts) | things shots share: the camera shake, flashes, rooms, debris |
| [`src/clawd.ts`](src/clawd.ts) | the mascot and its poses |
| [`src/song.json`](src/song.json) | the tempo, and which parts of the song are used |
| [`src/engine/`](src/engine/) | the renderer: stage, light, text, glow and film |


## Things to try

Roughly from easy to hard. Have a guess at what will happen before you save.

1. In `src/shots/drop1.ts`, find `"Claude"` and make it say something else.
2. In `src/engine/math.ts`, change `orange` in `PALETTE`.
3. In `src/shots/sets.ts`, `beat` is the jolt on every hit. Double the shake. When does
   it stop looking good?
4. In `src/engine/engine.ts`, `samples` defaults to 8. Set it to 1 to see what the
   averaging was doing.
5. Add `s.post.look = 5` at the end of any shot. The other looks are 1 to 4.
6. Near the end the mascot walks through 16 worlds. Build a 17th in `src/shots/worlds.ts`:
   a world is a backdrop, a floor and some lamps. Swap it for one you like less.
7. Write a new spinner gag in `src/shots/verbs.ts`: copy `vibing`, rename it, and add it
   to the `VERBS` list.
8. Use another song. Measure its tempo first: tap along to a long stretch, then divide
   the time by the number of taps. In `src/song.json` that is `secondsPerHit`; `firstHit`
   is when the first drum sounds, and `slices` are the parts to keep, counted in hits.


## Is what it says true?

| On screen | Where it comes from |
| --- | --- |
| "I wrote an operating system", "no Linux underneath" | [SkarletOS](../skarletos/) in this repo. The Debian edition does use Linux; this is about the other one. |
| "A Minecraft mod", "a media player" | [`rust-building-mod/`](../rust-building-mod/) and [`cadence/`](../cadence/), with their real screenshots |
| "A welder", "a 90s PC" | [`roblox-welder/`](../roblox-welder/) and [`roblox-dialup-pc/`](../roblox-dialup-pc/). There are no screenshots of these, so the pictures are illustrations. |
| "Claude can make mistakes." | Text shown in Claude Code. [Anthropic explains why it happens](https://support.claude.com/en/articles/8525154-claude-is-providing-incorrect-or-misleading-responses-what-s-going-on). |
| "You're absolutely right!" | A habit people complained about enough to [make the news](https://www.theregister.com/2025/08/13/claude_codes_copious_coddling_confounds/) |
| "I run in parallel" | Claude Code can run several [subagents](https://code.claude.com/docs/en/sub-agents) at the same time |
| Pondering…, Moonwalking…, Sautéing… and the rest | Real words from Claude Code's "thinking" spinner |
| "Cooked for 50s" | How Claude Code says how long a job took. 50 seconds is the length of this edit. |


## Credits

* **Song:** *HEART ATEKK (Slowed)* by DJ TÖRKE, ℗ void
  ([YouTube](https://www.youtube.com/watch?v=0aJmOsxkNJ8)). It is used here in a fan edit
  and is **not** covered by this repo's licence. If you post the video, use the song from
  the app's own music library where you can.
* **Fonts:** Jacquard 24, Archivo, Newsreader and JetBrains Mono, under the
  [SIL Open Font License](public/fonts/LICENSES.txt).
* **Made with** [Remotion](https://www.remotion.dev) and [three.js](https://threejs.org).
  Remotion is free for individuals and small teams, but
  [larger companies need a licence](https://www.remotion.dev/docs/license).
* Claude, Claude Code and the mascot belong to Anthropic. This is a fan edit, not an
  official video.
