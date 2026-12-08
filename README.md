# Stormharbour Cup

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/duckey11/best-soccer-game-20261207-1600-r3/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/duckey11/best-soccer-game-20261207-1600-r3/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

A complete 11v11 soccer game in the rain, played in a desktop browser from
static files with no network requests. One night match at Stormharbour, a small
harbour-side stadium: floodlights, standing water, a lighthouse and a ship at
anchor behind the far stand.

Harbour Lights (teal and amber) host Cliffside Rovers (coral and white) for two
45-minute halves, extra-time golden goal, and a best-of-five penalty shootout
if it is still level. The match can end: full time brings a result screen with
goalscorers, shots, possession and man of the match.

## How it plays

- Arrows / WASD move the active player, click the pitch to run there
- Space or X passes, click the pitch for a through ball
- Hold S or C to charge a shot, steer with left / right, release to strike
- D or V slide tackles (from behind it is a foul, sometimes a yellow card)
- Shift sprints and drains stamina, Tab / Q / E switch player
- 1 / 2 / 3 change formation at half time or a dead ball
- P pauses, M mutes, T runs a demo match, H shows the controls

## What is in the game

- Passing, through balls, first-touch control in puddles, pressing and stamina
- Shots with power and curl, shots off the woodwork, diving goalkeepers
- Corners, free kicks with a wall, penalties, throw-ins, goal kicks
- Simple offside with a flag and a line, fouls, yellow cards, 60th-minute subs
- Three weather phases: drizzle, heavy second-half rain, clearing extra time
- Wind that bends long balls and crosses, shown on the scoreboard
- A crowd that roars, groans and does the wave, umbrellas up in heavy rain
- Synthesised WebAudio only: whistle, boot on ball, post clang, crowd, rain

## Play it

```sh
node serve.ts
# open http://127.0.0.1:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library. No build step, no network.

## Layout

- `game/index.html` - the page
- `game/src/boot.js` - canvas setup, game loop, state machine
- `game/src/pitch.js` - the wet pitch, markings, puddles
- `game/src/players.js` - the clubs, kits, movement, stamina, AI
- `game/src/ball.js` - ball physics, spin, curl, puddle drag
- `game/src/match.js` - clock, halves, score, extra time, penalties
- `game/src/controls.js` - keyboard and mouse input
- `game/src/weather.js` - rain, wind, floodlights, lightning
- `game/src/crowd.js` - supporters, umbrellas, roar, the wave
- `game/src/commentary.js` - the text commentator
- `game/src/sound.js` - synthesised WebAudio sounds
- `game/src/render.js` - draw order, scoreboard, banners, overlays
- `game/src/setpieces.js` - corners, free kicks, penalties, throw-ins
- `main.ts`, `serve.ts`, `shots.json` at the root
- `vendor/makefun-game.ts` - the kit library, unchanged

Original game: fictional clubs, original art and sounds, no real names or
identities. MIT licensed.
