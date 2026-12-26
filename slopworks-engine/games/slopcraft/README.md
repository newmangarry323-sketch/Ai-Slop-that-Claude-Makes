# Slopcraft Z

The test game of the Slopworks Engine: a survival game in first person in which everything is made of
cubes. The basics are like in Minecraft (dig, build, craft, light, caves, night), the rest was inspired by
CastleMiner Z (guns, a stream of zombies in the night, land that gets more dangerous the further you go, a dragon).
All pictures, models and sounds were made for this game by the code in [`tools/`](../../tools) and by the
number recipes in [`Resources/Sounds`](Resources/Sounds). Nothing is copied from either game.

**Play:** open [`release/SlopcraftZ.html`](../../release/SlopcraftZ.html) in a browser. It is one file and needs no
internet. It wants a keyboard, a mouse, and a graphics card that can do WebGL 2.

## Three ways to play

| | |
|---|---|
| **Survival** | You start with nothing. When you die you wake up at the start and keep your things. Saved every 15 seconds and when you leave. |
| **Endurance** | One life, a new world every time, more creatures. You start with a pistol. What counts is how far you get and how many days you last. |
| **Creative** | Every block and thing for free, flying (press Space twice), nothing hurts. Creatures are off until you switch them on in the pause menu. |

## Keys

| | |
|---|---|
| W A S D, mouse | walk, look around |
| Space / Left Shift / C | jump and swim up / run / sneak: you don't fall off edges |
| Left mouse button | dig, hit, shoot, throw a grenade |
| Right mouse button | place a block, aim, use a bandage, light a blast charge |
| 1 to 9, mouse wheel | choose what is in the hand |
| E | bag and crafting |
| R / Q | reload / throw one away |
| Esc or P / F3 | pause / show where you are, and pictures per second |

## The first day

The line in the upper left corner leads through this too.

1. Hold the left button on the trunk of a tree until it breaks. Three or four logs are enough to begin with.
2. Press E. On the right is everything that can be made: planks, sticks, then a wooden pickaxe.
3. Dig into a hill for stone and make a stone pickaxe. Coal is black dots in the rock; with sticks it makes torches.
4. Creatures come where it is dark: at night on the land, at any time in caves. Torches keep them from appearing nearby.
5. Before it gets dark, build walls of **stone**. Zombies break earth and wood, but not stone.
   Only brutes do. They can come from the second day on, or in the zones further out.
6. Iron ore and coal make iron. Six iron and two planks make a pistol, one iron and one coal make 16 bullets.

A whole day takes ten minutes, and about four and a half of them are night. In the third night the dragon comes.

## The land

| Zone | From (metres from the start) | What is there |
|---|---|---|
| Meadow | 0 | trees, lakes, ruins with crates |
| Desert | 220 | sandstone, cactuses |
| Mountains | 480 | high and steep, much stone |
| Snow | 760 | ice, pines |
| Scorched land | 1050 | ash, basalt, lava, the strongest creatures |

Deeper is better: gold and crystals are only found far down, and the deepest caves are filled with lava.

## Where to find what

Everything is plain text except pictures (`.png`), models (`.glb`) and the font. You can change it with the Slopworks
editor (open the sample *Slopcraft Z*) or with any text editor.

| Folder | |
|---|---|
| `Scripts/` | The rules of the game in C#. Start with `GameManager.cs`; `Items.cs`, `Recipes.cs`, `Loot.cs` and `Zones.cs` are mostly lists |
| `Blocks/World.blocks` | All kinds of blocks: pictures, hardness, light, which tool helps |
| `Scenes/` | `Title.scene` and `World.scene`: which objects there are, and all their numbers |
| `Prefabs/` | The creatures and what they shoot |
| `Resources/` | Things that scripts load by name: sounds, effects, pictures of items and menus |

## Things to try changing

Each of these is one small change. Make it, then press Play in the editor, or build the game again:

```bash
node tools/build.mjs game slopcraft
```

(in the folder `slopworks-engine`; the result is `dist/SlopcraftZ.html`)

1. **A pistol with 100 shots.** `Scripts/Items.cs`, the line with `"Pistol"`: `clip = 12` becomes `clip = 100`.
2. **A new recipe.** `Scripts/Recipes.cs`, inside `Load`: add the line `Add("1 Crate", "8 Planks");`.
   What happens if you misspell a name? Look at the console.
3. **Jump over houses.** `Scenes/World.scene`, search for `jumpHeight`: `1.25` becomes `4`. (In the editor: select *Player*.)
4. **Quick days.** `Scenes/World.scene`, search for `dayLength`: `600` becomes `60`.
5. **A desert next door.** `Scripts/Zones.cs`: the `220` of the desert becomes `60`.
6. **No caves.** `Scripts/TerrainGenerator.cs`, inside `Generate`: put `//` in front of `Caves(chunk);`.
   Then do the same with the other lines, one after the other, to see what each of them does.
7. **Fast zombies.** `Prefabs/Zombie.prefab`: `"speed": 2.3` becomes `6`.

Harder: a new kind of block (an entry in `World.blocks` plus a picture), a new gun (one line in `Items.cs`, one recipe,
one picture in `Resources/Items`), a new zone (one line in `Zones.cs` and one `case` in `TerrainGenerator.cs`).

## What was left out

Water and lava don't spread, sand doesn't fall, and there are no doors, chests, armour, animals, hunger or other
players. There is one saved world for Survival and one for Creative. If you want one of these, the guide in
[`docs/`](../../docs) shows how scripts work, and most of them are a good exercise.

## Sources

Numbers that are meant to feel like Minecraft come from the Minecraft Wiki: speed, size and jump height of the player
([Player](https://minecraft.wiki/w/Player), [Sprinting](https://minecraft.wiki/w/Sprinting)), how long blocks take to
break ([Breaking](https://minecraft.wiki/w/Breaking)), how light spreads ([Light](https://minecraft.wiki/w/Light)).
Ideas from CastleMiner Z: its [page on Steam](https://store.steampowered.com/app/253430/CastleMiner_Z/), and a list of
[its zones](https://naguide.com/castleminer-z-the-worlds-zones).
