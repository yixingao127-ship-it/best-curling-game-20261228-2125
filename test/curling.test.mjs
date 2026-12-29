// curling.test.mjs — tests for Frostline Curling's engine, rules and AI.
// Run: node test/curling.test.mjs  (Node 22, no dependencies)
import test from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, fnv1aHex } from '../game/src/random.js';
import {
  makeStone,
  stepStone,
  collideStones,
  settleStones,
  speedForDistance,
  speedOf,
  STONE_R,
} from '../game/src/physics.js';
import {
  SHEET,
  newMatch,
  throwerOf,
  scoreEnd,
  isGuardZone,
  applyHogLine,
  applyFreeGuardZone,
  finishEnd,
  stonesLeft,
} from '../game/src/rules.js';
import { chooseShot, launchAt } from '../game/src/ai.js';
import { deliverThrow, playSeededEnd, compareStrategies } from '../game/src/standings.js';
import { logHash } from '../game/src/shots.js';

// Run one stone from the hack with a speed and spin until it stops.
function slide(speed, spin = 1, sweeping = false) {
  const s = makeStone('red', SHEET.cx, SHEET.hackY);
  s.spin = spin;
  s.vx = 0;
  s.vy = -speed;
  s.moving = true;
  settleStones([s], () => sweeping);
  return s;
}

test('seeded rng: same seed, same stream', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
  assert.notEqual(mulberry32(42)(), mulberry32(43)());
});

test('log hash is stable', () => {
  assert.equal(fnv1aHex('abc'), fnv1aHex('abc'));
  assert.equal(fnv1aHex('abc').length, 8);
});

test('draw speed stops near its target distance', () => {
  const dist = SHEET.hackY - SHEET.teeY; // hack to button
  const v = speedForDistance(dist, false);
  const s = slide(v);
  // Friction model: v^2 = 2*a*d, so it should stop within a few px of the button.
  assert.ok(Math.abs(s.y - SHEET.teeY) < 6, `stopped at y=${s.y}, button at ${SHEET.teeY}`);
  assert.equal(s.moving, false);
});

test('curl bends the stone sideways, and mirrors with the turn', () => {
  const v = speedForDistance(SHEET.hackY - SHEET.teeY, false);
  const inTurn = slide(v, 1);
  const outTurn = slide(v, -1);
  assert.ok(inTurn.x - SHEET.cx > 5, `in-turn drift ${inTurn.x - SHEET.cx}`);
  assert.ok(SHEET.cx - outTurn.x > 5, `out-turn drift ${SHEET.cx - outTurn.x}`);
  assert.ok(Math.abs(inTurn.x - SHEET.cx + (outTurn.x - SHEET.cx)) < 4, 'drifts mirror');
});

test('sweeping carries the stone farther', () => {
  const v = speedForDistance(400, false);
  const plain = slide(v, 1, false);
  const swept = slide(v, 1, true);
  const dPlain = SHEET.hackY - plain.y;
  const dSwept = SHEET.hackY - swept.y;
  assert.ok(dSwept > dPlain + 20, `swept ${dSwept} vs plain ${dPlain}`);
  assert.ok(swept.trail.length > 0, 'sweep leaves a brush trail');
});

test('collision transfers momentum to the resting stone', () => {
  const a = makeStone('red', SHEET.cx, 500);
  a.vx = 0;
  a.vy = -150;
  a.moving = true;
  const b = makeStone('blue', SHEET.cx, 500 - STONE_R * 2 + 1);
  assert.equal(collideStones(a, b), true);
  // Head-on, equal mass: the striker hands most of its speed to the target.
  assert.ok(speedOf(b) > 100, `target speed ${speedOf(b)}`);
  assert.ok(speedOf(a) < speedOf(b), 'striker slower than target after the hit');
  assert.ok(Math.abs(a.x - SHEET.cx) < 1 && Math.abs(b.x - SHEET.cx) < 1, 'head-on stays on line');
  // And a full settle after a hit leaves both stones at rest, separated.
  settleStones([a, b], () => false);
  assert.equal(speedOf(a), 0);
  assert.equal(speedOf(b), 0);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= STONE_R * 2 - 0.01, 'stones rest separated');
});

test('scoring: only stones in the house count, closest team takes its count', () => {
  const near = (team, y) => {
    const s = makeStone(team, SHEET.cx, y);
    return s;
  };
  // Red 1 close, blue 1 farther: red scores 1.
  let r = scoreEnd([near('red', SHEET.teeY + 10), near('blue', SHEET.teeY + 80)]);
  assert.deepEqual(r, { winner: 'red', points: 1 });
  // Two red closer than blue's best: red scores 2.
  r = scoreEnd([near('red', SHEET.teeY + 10), near('red', SHEET.teeY + 30), near('blue', SHEET.teeY + 80)]);
  assert.deepEqual(r, { winner: 'red', points: 2 });
  // Nobody in the house: blank.
  r = scoreEnd([near('red', SHEET.teeY + 400), near('blue', SHEET.teeY + 420)]);
  assert.deepEqual(r, { winner: null, points: 0 });
});

test('hog line burns a stone that stops short of it', () => {
  const s = makeStone('red', SHEET.cx, SHEET.hogFarY + 50);
  assert.equal(applyHogLine(s), 'hog');
  assert.equal(s.removed, true);
  const ok = makeStone('red', SHEET.cx, SHEET.hogFarY - 10);
  assert.equal(applyHogLine(ok), null);
});

test('free guard zone: a guard taken out before the 5th stone is restored', () => {
  const match = newMatch(7);
  const guard = makeStone('blue', SHEET.cx + 150, SHEET.teeY + 120);
  assert.equal(isGuardZone(guard), true);
  match.stones.push(guard);
  match.throwsThisEnd = 2; // early in the end: guards protected
  const delivered = makeStone('red', SHEET.cx, SHEET.teeY);
  delivered.removed = false;
  // Simulate the guard being knocked out of play.
  guard.removed = true;
  const violated = applyFreeGuardZone(match, delivered, [{ stone: guard, x: SHEET.cx + 150, y: SHEET.teeY + 120 }]);
  assert.equal(violated, true);
  assert.equal(guard.removed, false);
  assert.equal(guard.x, SHEET.cx + 150);
  assert.equal(delivered.removed, true);
  // After the 5th stone the zone is open: no violation.
  const match2 = newMatch(7);
  const guard2 = makeStone('blue', SHEET.cx + 150, SHEET.teeY + 120);
  match2.stones.push(guard2);
  match2.throwsThisEnd = 6;
  guard2.removed = true;
  const delivered2 = makeStone('red', SHEET.cx, SHEET.teeY);
  assert.equal(applyFreeGuardZone(match2, delivered2, [{ stone: guard2, x: 0, y: 0 }]), false);
});

test('hammer: the scoring team loses it, a blank end keeps it', () => {
  const match = newMatch(7);
  assert.equal(match.hammer, 'red');
  match.stones.push(makeStone('red', SHEET.cx, SHEET.teeY + 10));
  match.stones.push(makeStone('blue', SHEET.cx, SHEET.teeY + 90));
  const r = finishEnd(match);
  assert.deepEqual({ winner: r.winner, points: r.points }, { winner: 'red', points: 1 });
  assert.equal(match.hammer, 'blue');
  assert.equal(match.total.red, 1);
  // Blank end: hammer stays with blue.
  finishEnd(match);
  assert.equal(match.hammer, 'blue');
  assert.equal(match.end, 3);
});

test('throw order: hammer team throws last', () => {
  const match = newMatch(7);
  assert.equal(throwerOf(match), 'blue'); // red holds hammer, blue leads off
  match.throwsThisEnd = 15;
  assert.equal(throwerOf(match), 'red'); // hammer throws stone 16
  match.throwsThisEnd = 16;
  assert.equal(throwerOf(match), null);
  assert.equal(stonesLeft(match, 'red'), 8);
});

test('AI is deterministic for a seed', () => {
  const m1 = newMatch(99);
  const m2 = newMatch(99);
  const s1 = chooseShot(m1, mulberry32(99));
  const s2 = chooseShot(m2, mulberry32(99));
  assert.deepEqual(s1, s2);
});

test('launchAt lands a draw within a stone of its target', () => {
  const match = newMatch(5);
  match.sweepPlan = () => false;
  const shot = launchAt(SHEET.cx + 20, SHEET.teeY, 1.0, 1);
  shot.kind = 'draw';
  deliverThrow(match, shot);
  const stone = match.stones[0];
  assert.equal(stone.removed, undefined);
  const d = Math.hypot(stone.x - (SHEET.cx + 20), stone.y - SHEET.teeY);
  assert.ok(d < STONE_R * 2 + 10, `rested ${d.toFixed(1)}px from target`);
});

test('a seeded end replays to the same log hash', () => {
  const a = playSeededEnd(1234, 'balanced', 'balanced');
  const b = playSeededEnd(1234, 'balanced', 'balanced');
  assert.equal(logHash(a.match), logHash(b.match));
  assert.deepEqual(a.result, b.result);
  assert.equal(a.match.log.length, 16);
});

test('strategy compare is deterministic', () => {
  const a = compareStrategies(4, 777);
  const b = compareStrategies(4, 777);
  assert.deepEqual(a, b);
  assert.equal(a.rows.length, 4);
});

test('a full AI match finishes and is deterministic', () => {
  const playFull = (seed) => {
    const match = newMatch(seed);
    match.sweepPlan = () => false;
    const rng = mulberry32(seed);
    let guard = 0;
    while (!match.over && guard < 400) {
      deliverThrow(match, chooseShot(match, rng), rng);
      guard++;
    }
    return match;
  };
  const a = playFull(2026);
  const b = playFull(2026);
  assert.equal(a.over, true);
  assert.equal(logHash(a), logHash(b));
  assert.deepEqual(a.total, b.total);
  assert.equal(a.log.length, a.end >= 8 ? 128 : 144);
});

test('collideStones ignores separated stones', () => {
  const a = makeStone('red', 100, 100);
  const b = makeStone('blue', 300, 300);
  assert.equal(collideStones(a, b), false);
});
