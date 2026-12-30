# Arma Reforger edit: clip cutter

Cuts your video clips to the last 37 seconds of "Nightcore - Rockefeller Street": eight quiet bars,
one silent beat, then the final drop. 36 cuts, all on the beat, at 60 fps.

No song or footage is included here. Bring your own files.

```sh
pip install numpy opencv-python-headless     # and install ffmpeg
python cut.py song.mp3 clips/                # vertical, writes out/edit.mp4
python cut.py song.mp3 clips/ --wide         # 1920 x 1080
```

It finds the shots in your clips, puts still moments in the quiet part and busy ones in the drop,
and skips black frames and plain title cards. It cannot tell what a shot *shows*, so check its choices.

## Make it yours

1. Run it once. It writes `out/cuts.txt`: one line per cut, with the second and the clip it used.
2. Watch your clips, change any line to a moment you like better, and save it as `my-cuts.txt`.
3. `python cut.py song.mp3 clips/ --cuts my-cuts.txt`

The rhythm is the `CUTS` list at the top of `cut.py`, counted in beats (4 to a bar, 162.5 per minute).
Beat 32 is the drop. Try splitting `(40, 44)` into `(40, 42)` and `(42, 44)` and see how it feels.

## Before posting

* The timing fits this exact upload of the song (2:27). For another version, change `BPM` and `SONG_START`.
* The song and the trailers belong to their owners. Read Bohemia Interactive's
  [game content usage rules](https://www.bistudio.com/community/game-content-usage-rules).
* It cuts fast, and trailers have explosions: consider a flashing-lights warning.

Fan project, not made or endorsed by Bohemia Interactive.
