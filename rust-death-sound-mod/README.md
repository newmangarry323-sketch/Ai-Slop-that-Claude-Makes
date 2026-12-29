# Rust Death Sound

A **Fabric** mod for **Minecraft 26.3** that replaces the player death sound with the headshot sound
from Rust. It applies to you and to every other player you hear die. Mobs keep their own sounds.

It is separate from the Rust Building mod; use either one or both.

## Install

1. Install [Fabric Loader](https://fabricmc.net/use/installer/) for Minecraft 26.3.
2. Put [Fabric API](https://modrinth.com/mod/fabric-api) for 26.3 and `rust-death-sound-1.0.0.jar`
   in `.minecraft/mods`.

It is client-side only: it works on any server, and only people who install it hear the new sound.

## How it works

There is no Java code in the mod. Minecraft plays the sound event `minecraft:entity.player.death`
whenever a player dies, and `sounds.json` files say which audio files an event uses:

| File (in `src/main/resources`) | What it does |
|---|---|
| `assets/minecraft/sounds.json` | Points the event at our file. `"replace": true` drops the vanilla sounds; without it ours would only be added to the random pick. |
| `assets/rustdeathsound/sounds/headshot.ogg` | The sound. It must be Ogg Vorbis, and **mono**: Minecraft does not fade stereo sounds with distance. |
| `fabric.mod.json` | The mod's name, version and requirements. Fabric API is what loads a mod's `assets`. |

The game varies the pitch a little on each death, as it does for the vanilla sound.

### Use a different sound

Convert it, replace the file, and rebuild:

```bash
ffmpeg -i your-sound.mp3 -map 0:a -ac 1 -c:a libvorbis -q:a 6 src/main/resources/assets/rustdeathsound/sounds/headshot.ogg
```

## Build and test

Needs Java 25. The jar lands in `build/libs`.

```bash
./gradlew build
```

This starts the real game, plays another player's death and kills the test player, and checks which
sound file the sound engine picks:

```bash
./gradlew runClientGameTest
```

## Licence

The mod files are under the [Unlicense](LICENSE). The audio is not: it is a sound from Rust, by
Facepunch Studios, taken from [this upload](https://www.youtube.com/watch?v=b17HYZrlNiU), and it stays
their property.
