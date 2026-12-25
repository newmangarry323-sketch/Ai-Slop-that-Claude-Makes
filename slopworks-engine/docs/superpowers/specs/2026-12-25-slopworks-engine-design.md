# Slopworks Engine and Slopcraft Z: design

## What was asked for

1. "make me a game engine similar to unity"
2. After seeing the proposed design: "make a test game / also make it 3d and similar
   to minecraft java in the basics e.g all cubes / maybe take inspiration from castleminerz"

So: a small Unity-style 3D engine with an editor, and a block-world survival game made
*with that engine* that proves it works and is fun to open.

The person who asked wants to be able to carry on without an AI. That shapes the
whole thing: scripts are C# (so what you learn carries over to Unity), the engine has
no hidden libraries, errors explain themselves, and the guide teaches.

## Goals

- **Editor** that feels familiar to a Unity user: Hierarchy, Scene and Game views,
  Inspector, Project, Console, move/rotate/scale handles, undo, saving, Play/Pause/Step.
- **C# scripts** with Unity's names. Public fields appear in the Inspector. Unsupported
  or wrong code gives an error with file, line and a hint.
- **Play mode**: physics, collisions, lights, shadows, sound, keyboard and mouse,
  on-screen text. Changes made while playing are undone on Stop.
- **Build** button: one HTML file that runs in a browser.
- **Windows program** as one `.exe` (same approach as the Liquid Glass demo), and the
  same editor in a browser.
- **Slopcraft Z**, the test game (below), written entirely in C# project scripts that
  can be read and changed in the editor.
- **Guide**: build a first small game yourself, how the engine works, things to change.

## Not in version 1

Phone and console builds, multiplayer, animated (skinned) characters, terrain
sculpting, an asset store, visual scripting, 2D sprites.

## What would make this a failure even if it technically works

- The game is a tech demo with nothing to do in it.
- Scripts fail silently, or with errors that don't say where.
- You need this session, or an AI, to change anything.
- Copying Minecraft's or CastleMiner Z's art, names or sounds. Mechanics are inspired
  by both; every texture, model and sound is made here by code.

## Constraints

- Works from a single file, offline, with nothing to install.
- Runs in a Chromium-based browser and in WebView2; other browsers should work.
  Needs WebGL 2, which MDN lists as widely available since September 2021 [1].
- No runtime libraries. TypeScript, esbuild and Rust are used only to build it.
- Public-domain repo (Unlicense): nothing in it may carry a conflicting licence.
- "Similar to Unity" means familiar names and workflow, written from scratch. Not
  affiliated with Unity, Minecraft or CastleMiner Z, and the README says so.

## Approaches considered

| Way to build it | For | Against |
|---|---|---|
| **A. Web technology, packed as an .exe** (picked) | Same program in a browser and on Windows; games export as one file; everything can be tested here in a real browser; the repo already ships one app this way | C# has to be translated by a compiler written for this project, so it covers the everyday language, not all of it |
| B. Native C#/.NET editor | Real C#, closest to Unity | Big downloads, no browser export without far more work, and the Windows editor could not be tested in this environment |
| C. Native Rust or C++ | Fastest | Scripting language still has to be embedded, slowest to anything you can see |

A was offered in chat and accepted. For scripts the choice was C# syntax over plain
JavaScript because "what you learn carries over" was the stated reason.

### Which language runs the heavy work

Asked for during the build: "can you use a language faster than C and JS". No general
language is meaningfully faster than C, so the question became how close to C a browser can
get. One block-world job (3D noise, light flood fill, mesh with corner shading, one
16×16×128 chunk) written four times and timed on the build machine:

| Language | Time per chunk | Against C |
|---|---|---|
| C, gcc -O3 | 0.79 ms | 1× |
| Rust | 0.81 ms | about the same |
| Rust as WebAssembly, in V8 | 0.94 ms | 1.2× |
| JavaScript, in V8 | 1.43 ms | 1.8× |

So noise, the block world and physics are written in Rust and compiled to WebAssembly.
Published measurements agree in direction: WebAssembly averaged 45% (Firefox) and 55%
(Chrome) slower than native code over SPEC CPU [11]. Scripts stay C#, which is what makes
the engine feel like Unity. The editor's panels stay TypeScript: they wait for clicks, so
speed gains nothing there.

## The engine

- **World model**: GameObjects in a tree, components on them, scenes, prefabs. Left-handed,
  Y up, Z forward, metres, like Unity. `Awake`, `OnEnable`, `Start`, `FixedUpdate`, `Update`,
  `LateUpdate`, `OnCollision*`, `OnTrigger*`, `OnGUI`, coroutines. Fixed step 0.02 s,
  Unity's documented default [2].
- **Graphics**: WebGL 2, sun with cascaded shadows, point and spot lights, metal/smooth
  materials, sky with sun, moon, stars and clouds, fog, bloom, particles.
- **Physics**: boxes, spheres, capsules; rigid bodies that stack; triggers; raycasts; a
  character controller. Written here, in Rust.
- **Block world**: `VoxelWorld`, a component like any other, with its insides in Rust. Chunks, light that floods
  from the sky and from lamps, corner shading, water, collisions. A *block set* asset lists
  the blocks; you can add one in the Inspector without code.
- **Sound**: imported files, or small sound recipes edited with sliders.
- **UI**: Text, Image and Button components, plus `OnGUI` for scripts.
- **C#**: compiler from C# to JavaScript with type checking. Line numbers in errors match
  the C# file. A script stuck in an endless loop is stopped, not the editor.

## Slopcraft Z

All cubes, first person.

**Basics, from Minecraft Java.** Walk about 4.3 m/s, sprint about 5.6 m/s, jump about 1.25
blocks, body 0.6 × 1.8 blocks [3][4]. Break and place blocks. Breaking time is hardness × 1.5
seconds with the right tool and × 5 without [5]. Nine-slot hotbar, inventory, crafting, tools
in tiers, caves and ores, trees, water, day and night, light levels 0–15 that drop by one per
block [6]. Monsters need darkness.

**Flavour, from CastleMiner Z.** Its store page describes co-op survival horror in a block
world with crafted modern weapons against zombies and dragons, an Endurance mode where the
world is random and death is permanent, and a Creative mode with the threat removed [7].
A guide to it says its zones always come in the same order [8]. Slopcraft Z takes: guns and
ammunition you craft, zombies at night, danger that grows with distance and days, zones in
rings around the start, a dragon whose drops make explosives [9], and three modes:

| Mode | Death | World | Enemies |
|---|---|---|---|
| Survival | respawn at the start | saved | yes |
| Endurance | game over, score is distance and days | random, not saved | yes, harder |
| Creative | none, you can fly | saved | off (can be switched on) |

Rules that matter:

- A full day lasts 10 minutes (Minecraft's is 20 [10]); a test game should reach night soon.
- Zones by distance: meadow, desert, mountains, snow, scorched land.
- Zombies break weak blocks (dirt, wood) that are in their way, so walls of stone matter.
- Crafting is a list of recipes, no grid to memorise.
- Single player only.

## Calls made without asking

- Name: Slopworks Engine; the game is Slopcraft Z.
- No hunger bar; health comes back when you haven't been hurt for a while.
- Everything lives in `slopworks-engine/`. Ready-to-open HTML files are committed, as the
  Minecraft mod's jar and SkarletOS's ISO were.

## Left to the builder

File layout, shader maths, solver details, exact numbers for weapons, ores and enemies,
colours and sounds.

## Sources

Sites 1–11 were read as search summaries; most are blocked from the build environment.

1. [MDN: WebGL2RenderingContext](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext)
2. [Unity Manual: Set fixed timestep](https://docs.unity3d.com/6000.2/Documentation/Manual/physics-optimization-cpu-frequency.html)
3. [Minecraft Wiki: Player](https://minecraft.wiki/w/Player)
4. [Minecraft Wiki: Sprinting](https://minecraft.wiki/w/Sprinting)
5. [Minecraft Wiki: Breaking](https://minecraft.wiki/w/Breaking)
6. [Minecraft Wiki: Light](https://minecraft.wiki/w/Light)
7. [Steam: CastleMiner Z](https://store.steampowered.com/app/253430/CastleMiner_Z/)
8. [NaGuide: CastleMiner Z, the world's zones](https://naguide.com/castleminer-z-the-worlds-zones)
9. [CastleMiner Z Wiki: Crafting](https://castleminerz.fandom.com/wiki/Crafting)
10. [Minecraft Wiki: Mob spawning](https://minecraft.wiki/w/Mob_spawning)
11. [Jangda et al., Not So Fast: Analyzing the Performance of WebAssembly vs. Native Code, USENIX ATC 2019](https://www.usenix.org/conference/atc19/presentation/jangda)
