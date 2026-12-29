// ai.js — the Glacier Blues: a deterministic AI skip that reads the sheet and
// picks a shot. Same seed, same match, same shots — the replay hash proves it.
// A throw is { kind, angle, speed, spin }: released from the hack toward the
// aim point, with the turn (spin) that bends it onto the target.

import { SHEET, distanceToButton, inHouse, isGuardZone, throwerOf } from './rules.js';
import { STONE_R, FRICTION, CURL_ACCEL, speedForDistance } from './physics.js';
import { gaussian } from './random.js';

export const WEIGHTS = {
  guard: 1.02, // stops in the free guard zone
  draw: 1.0, // stops on the target
  hit: 1.55, // take-out pace: clears the target, rolls on a little
  peel: 1.9, // heavy peel, clears guard and stone together
};

// Estimate how far a stone curls sideways while travelling `dist` px at
// speed `v0` with the given spin: sideways drift ~ 0.5 * a * t^2, t = v0/a_f.
function curlDrift(dist, v0, spin) {
  const t = v0 / FRICTION;
  const avg = Math.min(1, v0 / 240) * 0.6;
  return 0.5 * CURL_ACCEL * t * t * avg * spin;
}

// Build a throw that aims to rest at (tx, ty): point the release at the
// target, shifted sideways against the expected curl, at draw speed for the
// distance (scaled by `weight`).
export function launchAt(tx, ty, weight, spin) {
  const fromX = SHEET.cx;
  const fromY = SHEET.hackY;
  const dx = tx - fromX;
  const dy = ty - fromY;
  const dist = Math.hypot(dx, dy);
  const v0 = speedForDistance(dist, false) * weight;
  const drift = curlDrift(dist, v0, spin);
  // Aim point shifted sideways (perpendicular to travel) against the curl.
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy; // perpendicular unit
  const py = ux;
  const aimX = tx - px * drift;
  const aimY = ty - py * drift;
  const angle = Math.atan2(aimX - fromX, -(aimY - fromY)); // 0 = straight up
  return { angle, speed: v0, spin, targetX: tx, targetY: ty };
}

function bestStone(stones, team) {
  let best = null;
  let bestD = Infinity;
  for (const s of stones) {
    if (s.removed || s.team !== team || !inHouse(s)) continue;
    const d = distanceToButton(s);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best ? { stone: best, dist: bestD } : null;
}

// Pick the AI's shot for the current sheet. `rng` is the match's seeded
// source, so the same position always draws the same call.
export function chooseShot(match, rng) {
  const team = throwerOf(match);
  const foe = team === 'red' ? 'blue' : 'red';
  const stones = match.stones.filter((s) => !s.removed);
  const ours = bestStone(stones, team);
  const theirs = bestStone(stones, foe);
  const spin = rng() < 0.5 ? 1 : -1;
  const errAngle = gaussian(rng) * 0.012; // ~0.7 deg of aim error
  const errSpeed = 1 + gaussian(rng) * 0.025;

  let plan;
  const throwsLeft = 16 - match.throwsThisEnd;
  if (theirs && (!ours || theirs.dist < ours.dist)) {
    // We are not shot: take the opponent's stone out if it sits hittable,
    // otherwise draw in front of it.
    const d = distanceToButton(theirs.stone);
    if (d < 150 && throwsLeft > 2) {
      plan = { kind: 'hit', tx: theirs.stone.x, ty: theirs.stone.y, weight: WEIGHTS.hit };
    } else {
      plan = { kind: 'draw', tx: theirs.stone.x + (rng() - 0.5) * 30, ty: theirs.stone.y + 25, weight: WEIGHTS.draw };
    }
  } else if (ours && match.throwsThisEnd < 6) {
    // We hold shot early in the end: put a guard up in the free guard zone.
    // Wide of the house (offset 140-170) so it is a guard, not a draw.
    const guardX = SHEET.cx + (rng() < 0.5 ? -1 : 1) * (140 + rng() * 30);
    plan = { kind: 'guard', tx: guardX, ty: SHEET.teeY + 110 + rng() * 40, weight: WEIGHTS.guard };
  } else {
    // Draw to the button, shaded to the side the opponent is not covering.
    const shade = theirs ? (theirs.stone.x < SHEET.cx ? 1 : -1) : (rng() < 0.5 ? -1 : 1);
    plan = {
      kind: 'draw',
      tx: SHEET.cx + shade * (20 + rng() * 30),
      ty: SHEET.teeY + (rng() - 0.5) * 30,
      weight: WEIGHTS.draw,
    };
  }
  // Never aim a guard at a stone sitting in the house: keep it in the zone.
  if (plan.kind === 'guard' && !isGuardZone({ x: plan.tx, y: plan.ty })) {
    plan.ty = SHEET.teeY + 120;
  }
  const t = launchAt(plan.tx, plan.ty, plan.weight, spin);
  t.kind = plan.kind;
  t.angle += errAngle;
  t.speed *= errSpeed;
  return t;
}

// A canned "strategy" for the compare screen: same chooser, different bias.
// 'draw-heavy' favours draws, 'hit-heavy' takes out whenever it can.
export function chooseShotBiased(match, rng, bias) {
  const base = chooseShot(match, rng);
  if (bias === 'hit-heavy' && base.kind === 'draw') {
    const foe = throwerOf(match) === 'red' ? 'blue' : 'red';
    const theirs = bestStone(match.stones.filter((s) => !s.removed), foe);
    if (theirs) {
      const t = launchAt(theirs.stone.x, theirs.stone.y, WEIGHTS.hit, base.spin);
      t.kind = 'hit';
      return t;
    }
  }
  if (bias === 'draw-heavy' && base.kind === 'hit') {
    const t = launchAt(SHEET.cx, SHEET.teeY, WEIGHTS.draw, base.spin);
    t.kind = 'draw';
    return t;
  }
  return base;
}

export { STONE_R };
