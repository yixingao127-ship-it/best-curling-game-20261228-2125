// physics.js — the stone's slide: friction, curl, sweeping and collisions.
// One fixed timestep (1/120 s) so a match is deterministic for a given seed.
// Units are canvas pixels; the sheet is drawn 480 px wide, 740 px tall.

export const STONE_R = 16; // stone radius in px
export const FRICTION = 55; // base deceleration, px/s^2
export const FRICTION_SWEEP = 36; // deceleration while sweeping
export const CURL_ACCEL = 3.2; // lateral accel at full speed, px/s^2
export const CURL_SWEEP = 1.0; // curl while sweeping (sweep straightens)
export const RESTITUTION = 0.92; // stone-on-stone bounce
export const STOP_SPEED = 2; // below this the stone is at rest, px/s

// A stone: { x, y, vx, vy, spin (+1 in-turn, -1 out-turn), team, moving,
//            swept (distance swept), trail: [{x,y}...] brush trail points }
export function makeStone(team, x, y) {
  return {
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 1,
    moving: false,
    swept: 0,
    trail: [],
  };
}

export function speedOf(s) {
  return Math.hypot(s.vx, s.vy);
}

// Advance one stone one timestep. `sweeping` is true while a broom is on the
// ice ahead of it. Curl bends the path sideways: the sign follows the turn.
export function stepStone(s, dt, sweeping) {
  if (!s.moving) return;
  const sp = speedOf(s);
  if (sp <= STOP_SPEED) {
    s.vx = 0;
    s.vy = 0;
    s.moving = false;
    return;
  }
  const decel = sweeping ? FRICTION_SWEEP : FRICTION;
  const curl = sweeping ? CURL_SWEEP : CURL_ACCEL;
  // Friction acts against the direction of travel.
  const fx = (-s.vx / sp) * decel;
  const fy = (-s.vy / sp) * decel;
  // Curl acts sideways to travel, strongest at speed, fading as it slows.
  const curlScale = Math.min(1, sp / 240);
  const cx = (-s.vy / sp) * s.spin * curl * curlScale;
  const cy = (s.vx / sp) * s.spin * curl * curlScale;
  s.vx += (fx + cx) * dt;
  s.vy += (fy + cy) * dt;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  if (sweeping) {
    s.swept += sp * dt;
    if (s.trail.length === 0 || Math.hypot(s.x - s.trail[s.trail.length - 1].x, s.y - s.trail[s.trail.length - 1].y) > 6) {
      s.trail.push({ x: s.x, y: s.y });
    }
  }
  if (speedOf(s) <= STOP_SPEED) {
    s.vx = 0;
    s.vy = 0;
    s.moving = false;
  }
}

// Resolve one elastic collision between two stones (equal mass). Returns
// true when the stones touched. Positional separation keeps them from
// overlapping; velocity is exchanged along the line of centres.
export function collideStones(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = STONE_R * 2;
  if (dist >= min || dist === 0) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = (min - dist) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const along = rvx * nx + rvy * ny;
  if (along >= 0) return true; // already separating
  const impulse = (-(1 + RESTITUTION) * along) / 2;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  if (speedOf(a) > STOP_SPEED) a.moving = true;
  if (speedOf(b) > STOP_SPEED) b.moving = true;
  return true;
}

// Step every moving stone, then resolve every pair collision, until all rest.
// Returns the number of physics steps taken.
export function settleStones(stones, isSweeping) {
  const dt = 1 / 120;
  let steps = 0;
  for (;;) {
    let anyMoving = false;
    for (const s of stones) {
      if (s.moving) {
        stepStone(s, dt, isSweeping(s));
        anyMoving = true;
      }
    }
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        collideStones(stones[i], stones[j]);
      }
    }
    steps++;
    if (!anyMoving) break;
    if (steps > 120 * 60) break; // safety: 60 s of ice time
  }
  return steps;
}

// Initial speed (px/s) for a stone released at `from` to stop at `to`,
// assuming no sweep and no collision: v = sqrt(2 * a * d).
export function speedForDistance(dist, sweeping) {
  const a = sweeping ? FRICTION_SWEEP : FRICTION;
  return Math.sqrt(2 * a * Math.max(0, dist));
}
