# Frostline Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/yixingao127-ship-it/best-curling-game-20261228-2125/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/yixingao127-ship-it/best-curling-game-20261228-2125/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

An original top-down curling game for make.fun's **best curling game** bounty
(`best-curling-game-20261228-2125`). Eight ends, sixteen stones, one hammer —
played with mouse and keyboard in a desktop browser, from static files only.

## How to play

Open `game/index.html` through any static server (or `node serve.ts`, then
http://localhost:8080). You are the **Frostline Reds**; the **Glacier Blues**
are a deterministic AI skip.

- **Aim:** drag on the ice from the hack, or ← → to nudge the aim line.
- **Weight:** Guard / Draw / Hit presets, or ↑ ↓ to fine-tune the slider.
  The dotted line shows where the stone is headed, bending with the turn.
- **Turn:** In-turn (clockwise) or Out-turn buttons — the stone curls toward
  the turn.
- **Throw:** THROW button or Enter. While the stone slides, hold **Space**
  (or the SWEEP button) to sweep: the broom carries the stone farther and
  straightens its curl. The swept path stays on the ice as a brush trail.
- **Demo an end:** both teams play the rest of the end on AI.

## The rules, as played

- 8 ends, 8 stones per team per end. The hammer team throws last; the team
  that scores loses the hammer, a blank end keeps it. Tied after 8 ends, one
  extra end decides it.
- Scoring counts only stones inside the house: the team closest to the button
  scores one for each of its stones closer than the opponent's best.
- Hog line: a delivered stone must cross the far hog line or it is burned.
- Free guard zone: before the 5th stone of an end, an opponent's guard may
  not be taken out — a violation restores the guard and removes the delivered
  stone.
- A stone that leaves the sheet (side or back line) is out of play.

## Screens

- **Play** — the sheet, the scoreboard (end, hammer, score, stones left).
- **Replay** — the shot log for the match's seed, with its hash. The same
  seed replays to the same sheet, stone for stone.
- **Ladder** — finished matches at the club, best first (kept in the browser).
- **Compare** — the same 8 seeded ends played by two skips: a draw-heavy
  strategy against a hit-heavy one, end by end.

## Determinism

One seed drives the AI, the ice pebble and every throw. The physics runs on a
fixed 1/120 s timestep, so a match replays byte-identically: two runs of the
same seed produce the same shot log and the same hash. `node test/curling.test.mjs`
(17 checks) covers the slide, curl, sweep, collisions, scoring, hog line,
free guard zone, hammer and full-match replay.

## Layout

```
game/
  index.html          page + canvas
  styles.css          page chrome only
  src/
    random.js         seeded rng + log hash
    physics.js        slide, friction, curl, sweep, collisions
    rules.js          ends, hammer, scoring, hog line, guard zone
    ai.js             the Glacier Blues skip + launch math
    shots.js          the shot log + replay descriptions
    standings.js      live throws, seeded ends, compare, ladder
    render.js         the sheet, stones, brush trail, scoreboard
    input.js          mouse + keyboard
    main.js           game loop, screens, ?shot= presets
main.ts               hands the entry in (copies game/ + screenshots/, writes dossier.json)
vendor/makefun-game.ts  make.fun's dossier library, unchanged
screenshots/         four real renders of the running game
```

`main.ts` is Node 22, standard library only. Build the dossier locally with:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Credits

An original game: own rules implementation, own art (canvas-drawn ice, rings
and stones), own names (Frostline Reds, Glacier Blues). No borrowed assets,
no network requests — everything the game loads is a file under `game/`.
