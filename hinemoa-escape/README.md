# Escape from Hinemoa Facility

A small top-down escape game in a single HTML file. Jamal is locked inside the
Hinemoa Facility. Use his whip to get past the security bots and break out
across three floors.

## Play

Open `index.html` in any modern browser. You don't need to install anything.

| Key | Action |
| --- | --- |
| WASD / arrow keys | Move |
| Space | Crack the whip (stuns a bot for 3 seconds, and can grab the keycard from a distance) |
| P | Pause |
| R | Restart from floor 1 |
| M | Sound on/off |

On each floor, get the yellow keycard. That unlocks the exit door. Bots patrol the
halls and chase you if you enter their vision cone (yellow, or red while
chasing). Red laser grids switch on and off. You have 3 lives, and your best
time is saved in the browser.

## Change it yourself

All the code is in `index.html` and is commented section by section. Things to try:

- **Make a new floor:** add an entry to `LEVELS`. Each map is 17 strings of 25
  characters. `#` is a wall, `S` the start, `K` the keycard, `E` the exit, `H` and `V`
  are robots, and `L` is a laser.
- **Tune the difficulty:** change `VIEW_DIST`, `VIEW_ANGLE`, `STUN_TIME`, or each
  level's `patrol` and `chase` speeds near the top of the script.
- **Add something new:** for example, a robot that patrols in a square, or a second
  keycard. Look at how `updateRobot` and `takeKey` work first.
