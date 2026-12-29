// standings.js — the club ladder and the strategy comparison.
// The ladder is the match history kept in the browser (localStorage): every
// finished match, best first. The compare screen plays the same seeded ends
// twice — once with each strategy — and reports which one wins more ends.

import { newMatch, throwerOf, finishEnd, applyHogLine, applyFreeGuardZone, isGuardZone, SHEET } from './rules.js';
import { makeStone, settleStones, STONE_R } from './physics.js';
import { chooseShotBiased } from './ai.js';
import { mulberry32 } from './random.js';
import { logShot } from './shots.js';

const LADDER_KEY = 'frostline-curling-ladder-v1';

// Settle one delivered stone after it stops: hog line, free guard zone and
// out-of-bounds, then log it and close the end when the 16th stone rests.
// `guardsBefore` is the list of opponent guards (with positions) captured
// before the throw. Returns the result string for the log.
export function resolveDeliveredStone(match, stone, shot, guardsBefore) {
  let result = 'rest';
  const hog = applyHogLine(stone);
  if (hog) result = 'hog';
  const violation = applyFreeGuardZone(match, stone, guardsBefore);
  if (violation) result = 'guard';
  for (const s of match.stones) {
    if (s.removed) continue;
    if (s.x - STONE_R < SHEET.left || s.x + STONE_R > SHEET.right || s.y - STONE_R < SHEET.backY || s.y + STONE_R > SHEET.bottom) {
      s.removed = true;
      if (s === stone) result = 'out';
    }
  }
  logShot(match, shot, stone, result);
  // Replay rebuilds set noFinish so the end's final sheet stays on the ice.
  if (match.throwsThisEnd >= 16 && !match.noFinish) finishEnd(match);
  return result;
}

// Deliver one throw into a match object (shared by live play, the AI and
// the compare simulation). Returns the result string for the log.
export function deliverThrow(match, shot, rng) {
  const team = throwerOf(match);
  if (!team) return null;
  const guardsBefore = match.stones
    .filter((s) => !s.removed && s.team !== team && isGuardZone(s))
    .map((s) => ({ stone: s, x: s.x, y: s.y }));
  const stone = makeStone(team, SHEET.cx, SHEET.hackY);
  stone.spin = shot.spin;
  // Release from the hack along the aim angle.
  stone.vx = Math.sin(shot.angle) * shot.speed;
  stone.vy = -Math.cos(shot.angle) * shot.speed;
  stone.moving = true;
  match.stones.push(stone);
  match.throwsThisEnd += 1;
  // Sweeping is decided by the caller through match.sweepPlan: a function
  // (stone) => boolean. Live play sweeps while the player holds the broom;
  // the AI sweeps when the stone is short of its target.
  const sweeping = match.sweepPlan ? match.sweepPlan : () => false;
  settleStones(match.stones, (s) => s === stone && sweeping(s));
  return resolveDeliveredStone(match, stone, shot, guardsBefore);
}

// Play one whole end with both teams on AI, from a seed. Returns the end
// result { winner, points } and the finished match object.
export function playSeededEnd(seed, redBias, blueBias) {
  const rng = mulberry32(seed);
  const match = newMatch(seed);
  match.sweepPlan = () => false;
  while (!match.lastEndResult) {
    const team = throwerOf(match);
    const bias = team === 'red' ? redBias : blueBias;
    const shot = chooseShotBiased(match, rng, bias);
    deliverThrow(match, shot, rng);
  }
  return { result: match.lastEndResult, match };
}

// Compare two strategies over `ends` seeded ends: each end is played twice
// (once per strategy as red) so the sheet is identical. Returns a table.
export function compareStrategies(ends, seedBase) {
  const rows = [];
  let winsA = 0;
  let winsB = 0;
  let draws = 0;
  for (let i = 0; i < ends; i++) {
    const seed = seedBase + i * 101;
    const a = playSeededEnd(seed, 'draw-heavy', 'balanced');
    const b = playSeededEnd(seed, 'hit-heavy', 'balanced');
    const pa = a.result.winner === 'red' ? a.result.points : 0;
    const pb = b.result.winner === 'red' ? b.result.points : 0;
    let verdict = 'draw';
    if (pa > pb) { verdict = 'A'; winsA++; }
    else if (pb > pa) { verdict = 'B'; winsB++; }
    else draws++;
    rows.push({ seed, end: i + 1, aPoints: pa, bPoints: pb, verdict });
  }
  return { rows, winsA, winsB, draws, ends };
}

// ---- the club ladder (localStorage) ----

export function loadLadder() {
  try {
    const raw = localStorage.getItem(LADDER_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function recordMatch(match) {
  const ladder = loadLadder();
  ladder.push({
    seed: match.seed,
    when: new Date().toISOString(),
    red: match.total.red,
    blue: match.total.blue,
    winner: match.winner,
    ends: match.end,
  });
  ladder.sort((a, b) => b.red - a.red || a.blue - b.blue);
  try {
    localStorage.setItem(LADDER_KEY, JSON.stringify(ladder.slice(0, 20)));
  } catch {
    // Storage full or unavailable: the ladder is a nice-to-have.
  }
  return ladder.slice(0, 20);
}
