// main.js — Frostline Curling: the game loop, the live throw, the AI's turn,
// the screens (play / replay / ladder / compare) and the ?shot= presets the
// screenshots are taken from. One match, one seed, fully deterministic.

import { newMatch, throwerOf, SHEET, TEAMS } from './rules.js';
import { makeStone, stepStone, collideStones, speedOf } from './physics.js';
import { chooseShot } from './ai.js';
import { mulberry32 } from './random.js';
import { logHash } from './shots.js';
import {
  deliverThrow,
  resolveDeliveredStone,
  compareStrategies,
  loadLadder,
  recordMatch,
} from './standings.js';
import { isGuardZone } from './rules.js';
import {
  W,
  H,
  drawSheet,
  drawTrail,
  drawStone,
  drawBroom,
  drawAim,
  drawScoreboard,
  drawControls,
  drawReplayScreen,
  drawStandingsScreen,
  drawCompareScreen,
  drawTitleScreen,
} from './render.js';
import { bindInput } from './input.js';

const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed') || 42);
const shotParam = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const MAX_SPEED = 520; // px/s at 100% weight
const WEIGHT_PRESETS = { guard: 44, draw: 52, hit: 82 };

let match = newMatch(seedParam);
let rng = mulberry32(seedParam);
let ladder = loadLadder();
let compareResult = null;
let replayIndex = 0;

const ui = {
  screen: 'title',
  spin: 1,
  weight: 'draw',
  weightPct: WEIGHT_PRESETS.draw,
  aimAngle: 0,
  aiming: false,
  sweeping: false,
  throwing: false,
  frozen: false,
  message: 'Welcome to Frostline. Click the ice to start a match.',
};

// The stone currently sliding, while a throw is live.
let live = null; // { stone, shot, guardsBefore, ai }

function currentTeam() {
  return throwerOf(match);
}

function setMessage(text) {
  ui.message = text;
  statusEl.textContent = text;
}

function describeLastThrow() {
  const last = match.log[match.log.length - 1];
  if (!last) return '';
  const team = last.team === 'red' ? 'RED' : 'BLU';
  const where =
    last.result === 'hog'
      ? 'burned on the hog line'
      : last.result === 'guard'
        ? 'removed — free guard zone violation'
        : last.result === 'out'
          ? 'out of play'
          : 'at rest in the house' ;
  return `${team} ${last.kind} ${where}.`;
}

function updateTurnMessage() {
  if (match.over) {
    setMessage(
      `Final: RED ${match.total.red} – ${match.total.blue} BLU. ${TEAMS[match.winner].name} win the match!`,
    );
    return;
  }
  const team = currentTeam();
  if (!team) return;
  const who = team === 'red' ? 'Your throw (RED)' : 'Glacier Blues (BLU) to throw';
  setMessage(`${who} — end ${match.end}, stone ${match.throwsThisEnd + 1} of 16. ${describeLastThrow()}`);
}

// ---- throwing ----

function beginLiveThrow(shot, ai) {
  const team = throwerOf(match);
  if (!team) return false;
  const guardsBefore = match.stones
    .filter((s) => !s.removed && s.team !== team && isGuardZone(s))
    .map((s) => ({ stone: s, x: s.x, y: s.y }));
  const stone = makeStone(team, SHEET.cx, SHEET.hackY);
  stone.spin = shot.spin;
  stone.vx = Math.sin(shot.angle) * shot.speed;
  stone.vy = -Math.cos(shot.angle) * shot.speed;
  stone.moving = true;
  match.stones.push(stone);
  match.throwsThisEnd += 1;
  live = { stone, shot, guardsBefore, ai: !!ai };
  ui.throwing = true;
  return true;
}

// Step the live stone until it stops, then settle the rules for the throw.
function stepLive(dt) {
  if (!live) return;
  const sweeping = live.ai ? aiSweeping(live) : ui.sweeping;
  stepStone(live.stone, dt, sweeping);
  for (const s of match.stones) {
    if (s !== live.stone && !s.removed) collideStones(live.stone, s);
  }
  // A collision can set another stone moving; let it run out too.
  for (const s of match.stones) {
    if (s !== live.stone && s.moving) stepStone(s, dt, false);
  }
  const anyMoving = match.stones.some((s) => s.moving);
  if (!anyMoving) finishLiveThrow();
}

// The AI sweeps its own draw when the stone is still short of its target.
function aiSweeping(l) {
  const s = l.stone;
  if (!s.moving) return false;
  const targetY = l.shot.targetY;
  if (targetY === undefined) return false;
  return s.y > targetY + 40 && speedOf(s) < 120;
}

function finishLiveThrow() {
  const { stone, shot, guardsBefore } = live;
  live = null;
  ui.throwing = false;
  ui.sweeping = false;
  resolveDeliveredStone(match, stone, shot, guardsBefore);
  if (match.over) {
    ladder = recordMatch(match);
    updateTurnMessage();
    return;
  }
  updateTurnMessage();
  if (currentTeam() === 'blue') {
    setTimeout(aiThrow, 650);
  }
}

function playerThrow() {
  if (ui.screen !== 'play' || ui.throwing || live || match.over) return;
  if (currentTeam() !== 'red') return; // wait for the Blues
  const shot = {
    kind: ui.weight,
    angle: ui.aimAngle,
    speed: (ui.weightPct / 100) * MAX_SPEED,
    spin: ui.spin,
  };
  beginLiveThrow(shot, false);
  setMessage('Stone away! Hold Space to sweep.');
}

function aiThrow() {
  if (live || ui.throwing || match.over) return;
  if (currentTeam() !== 'blue') return;
  const shot = chooseShot(match, rng);
  beginLiveThrow(shot, true);
}

// Play the rest of the current end with both teams on AI (the Demo button).
function demoEnd() {
  if (live || ui.throwing) return;
  match.sweepPlan = () => false;
  while (throwerOf(match)) {
    deliverThrow(match, chooseShot(match, rng), rng);
  }
  match.sweepPlan = () => false;
  if (match.over) ladder = recordMatch(match);
  updateTurnMessage();
}

function newMatchWithSeed(seed) {
  match = newMatch(seed);
  match.sweepPlan = () => false;
  rng = mulberry32(seed);
  live = null;
  ui.throwing = false;
  ui.sweeping = false;
  ui.screen = 'play';
  ui.aimAngle = 0;
  updateTurnMessage();
}

// ---- screens ----

// Rebuild the sheet as it stood after log entry `index` (replay): the log
// holds every throw, so re-delivering them reproduces the sheet exactly.
function replayMatchAt(index) {
  const m = newMatch(match.seed);
  m.sweepPlan = () => false;
  m.noFinish = true; // keep the end's stones on the sheet for the replay
  for (let i = 0; i <= index && i < match.log.length; i++) {
    const e = match.log[i];
    deliverThrow(m, { kind: e.kind, angle: e.angle, speed: e.speed, spin: e.spin });
  }
  return m;
}

function showTab(name) {
  ui.screen = name;
  if (name === 'replay') {
    match.hash = logHash(match);
    replayIndex = Math.max(0, match.log.length - 1);
  }
  if (name === 'compare' && !compareResult) {
    compareResult = compareStrategies(8, 4200);
  }
  if (name === 'standings') ladder = loadLadder();
}

// ---- ?shot= presets (deterministic states for the screenshots) ----

function simulateAIvsAI(untilFn) {
  match.sweepPlan = () => false;
  let guard = 0;
  while (throwerOf(match) && !untilFn() && guard < 400) {
    deliverThrow(match, chooseShot(match, rng), rng);
    guard++;
  }
  match.sweepPlan = () => false;
}

function applyShotPreset() {
  if (!shotParam) return;
  ui.screen = 'play';
  if (shotParam === 'aim') {
    // Red to throw first, so the aim line and weight are on screen.
    match.hammer = 'blue';
    ui.aimAngle = -0.02;
    ui.weight = 'draw';
    ui.weightPct = WEIGHT_PRESETS.draw;
    ui.spin = 1;
    setMessage('Your throw (RED) — end 1, stone 1 of 16. Drag on the ice to aim.');
    return;
  }
  if (shotParam === 'play') {
    // Two full ends, then nine stones of end 3, then freeze a draw mid-slide
    // with the broom on it: brush trail, hammer and score all on screen.
    simulateAIvsAI(() => match.end === 3 && match.throwsThisEnd >= 9);
    updateTurnMessage();
    const shot = chooseShot(match, rng);
    beginLiveThrow(shot, true);
    // Run the slide ~1.1 s in and freeze it there, sweeping.
    const dt = 1 / 120;
    for (let i = 0; i < 132; i++) {
      stepStone(live.stone, dt, true);
      for (const s of match.stones) {
        if (s !== live.stone && !s.removed) collideStones(live.stone, s);
      }
    }
    ui.sweeping = true;
    ui.frozen = true;
    const who = TEAMS[live.stone.team].short;
    setMessage(`End 3 — ${who} drawing to the button, sweeping hard. RED ${match.total.red} – BLU ${match.total.blue}.`);
    return;
  }
  if (shotParam === 'replay') {
    // One full end, kept on the ice: noFinish stops the 16th throw clearing it.
    match.noFinish = true;
    simulateAIvsAI(() => match.throwsThisEnd >= 16);
    match.hash = logHash(match);
    replayIndex = match.log.length - 1;
    ui.screen = 'replay';
    return;
  }
  if (shotParam === 'compare') {
    compareResult = compareStrategies(8, 4200);
    ui.screen = 'compare';
    return;
  }
  if (shotParam === 'standings') {
    simulateAIvsAI(() => match.over);
    ladder = recordMatch(match);
    ui.screen = 'standings';
  }
}

// ---- render ----

function render() {
  ctx.clearRect(0, 0, W, H);
  if (ui.screen === 'title') {
    drawTitleScreen(ctx);
    drawScoreboard(ctx, match, ui.message);
    drawControls(ctx, ui);
    return;
  }
  if (ui.screen === 'replay') {
    const m = replayMatchAt(replayIndex);
    m.hash = logHash(match);
    m.log = match.log;
    m.total = match.total;
    m.end = match.end;
    drawReplayScreen(ctx, m, replayIndex);
    drawControls(ctx, ui);
    return;
  }
  if (ui.screen === 'standings') {
    drawStandingsScreen(ctx, ladder, match);
    drawControls(ctx, ui);
    return;
  }
  if (ui.screen === 'compare') {
    drawCompareScreen(ctx, compareResult || compareStrategies(8, 4200));
    drawControls(ctx, ui);
    return;
  }
  // Play screen.
  drawSheet(ctx);
  for (const s of match.stones) drawTrail(ctx, s);
  for (const s of match.stones) {
    drawStone(ctx, s, live !== null && s === live.stone);
  }
  if (live && live.stone.moving && (ui.sweeping || live.ai)) {
    drawBroom(ctx, live.stone);
  }
  if (!ui.throwing && !match.over && currentTeam() === 'red') {
    drawAim(ctx, ui.aimAngle, (ui.weightPct / 100) * MAX_SPEED, ui.spin, ui.weight);
  }
  drawScoreboard(ctx, match, ui.message);
  drawControls(ctx, ui);
}

// ---- main loop ----

let lastT = 0;
let acc = 0;
function frame(t) {
  requestAnimationFrame(frame);
  if (ui.frozen) {
    render();
    return;
  }
  if (!lastT) lastT = t;
  let dt = (t - lastT) / 1000;
  lastT = t;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  const step = 1 / 120;
  let n = 0;
  while (acc >= step && n < 40) {
    if (live) stepLive(step);
    acc -= step;
    n++;
  }
  if (n === 40) acc = 0;
  render();
}

bindInput(canvas, ui, {
  onStart: () => {
    ui.screen = 'play';
    updateTurnMessage();
  },
  onThrow: playerThrow,
  onTab: showTab,
  onNewMatch: () => newMatchWithSeed(match.seed + 1),
  onDemoEnd: demoEnd,
  onWeight: (name) => {
    ui.weight = name;
    ui.weightPct = WEIGHT_PRESETS[name];
  },
  onWeightStep: (d) => {
    ui.weightPct = Math.max(5, Math.min(100, ui.weightPct + d));
    ui.weight = ui.weightPct < 48 ? 'guard' : ui.weightPct > 70 ? 'hit' : 'draw';
  },
  onSpin: (sign) => {
    ui.spin = sign;
  },
  onSweepToggle: () => {
    ui.sweeping = !ui.sweeping;
  },
});

applyShotPreset();
if (!shotParam) updateTurnMessage();
requestAnimationFrame(frame);

// Expose the match for the screenshot harness's console checks.
window.__frostline = { get match() { return match; }, get ui() { return ui; } };
