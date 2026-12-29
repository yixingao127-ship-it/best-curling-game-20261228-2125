// rules.js — the match: ends, hammer, scoring, hog line and free guard zone.
// Geometry is canvas pixels. The sheet runs top (house) to bottom (hack);
// stones are delivered upward, so y decreases as a stone travels.

import { STONE_R } from './physics.js';

export const SHEET = {
  left: 330,
  right: 810,
  top: 30,
  bottom: 770,
  cx: 570, // sheet centre x
  teeY: 165, // button / tee-line y
  hackY: 700, // hack y (delivery starts here)
  hogNearY: 600, // near hog line (release side)
  hogFarY: 330, // far hog line: a delivered stone must cross it
  backY: 60, // back line
  houseR: [170, 115, 60], // 12ft / 8ft / 4ft rings, stylised
  buttonR: 18,
};

export const TEAMS = {
  red: { name: 'Frostline Reds', short: 'RED', color: '#c0392b', dark: '#8e2318' },
  blue: { name: 'Glacier Blues', short: 'BLU', color: '#2471a3', dark: '#174a6b' },
};

export const ENDS = 8;
export const STONES_PER_END = 8;

// A stone in the free guard zone: between the far hog line and the tee line,
// outside the house. Guards may not be taken out before the 5th stone.
export function isGuardZone(stone) {
  if (stone.y >= SHEET.hogFarY || stone.y <= SHEET.teeY) return false;
  const d = Math.hypot(stone.x - SHEET.cx, stone.y - SHEET.teeY);
  return d > SHEET.houseR[0];
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.cx, stone.y - SHEET.teeY);
}

export function inHouse(stone) {
  return distanceToButton(stone) <= SHEET.houseR[0] + STONE_R;
}

export function outOfPlay(stone) {
  return (
    stone.x - STONE_R < SHEET.left ||
    stone.x + STONE_R > SHEET.right ||
    stone.y - STONE_R < SHEET.backY ||
    stone.y + STONE_R > SHEET.bottom
  );
}

// Score one end: the team with a stone closest to the button counts every
// one of its stones closer than the opponent's closest. Returns
// { winner: 'red'|'blue'|null, points }.
export function scoreEnd(stones) {
  // Only stones inside the house can score.
  const inPlay = stones.filter((s) => !s.removed && inHouse(s));
  if (inPlay.length === 0) return { winner: null, points: 0 };
  const byTeam = { red: [], blue: [] };
  for (const s of inPlay) byTeam[s.team].push(distanceToButton(s));
  byTeam.red.sort((a, b) => a - b);
  byTeam.blue.sort((a, b) => a - b);
  if (byTeam.red.length === 0) return { winner: 'blue', points: byTeam.blue.length };
  if (byTeam.blue.length === 0) return { winner: 'red', points: byTeam.red.length };
  const redBest = byTeam.red[0];
  const blueBest = byTeam.blue[0];
  if (Math.abs(redBest - blueBest) < 0.001) return { winner: null, points: 0 };
  if (redBest < blueBest) {
    return { winner: 'red', points: byTeam.red.filter((d) => d < blueBest).length };
  }
  return { winner: 'blue', points: byTeam.blue.filter((d) => d < redBest).length };
}

export function newMatch(seed) {
  return {
    seed,
    end: 1,
    total: { red: 0, blue: 0 },
    // Per-end running score, so the scoreboard can show the end's points.
    endScore: { red: 0, blue: 0 },
    hammer: 'red', // red holds the hammer in end 1
    throwsThisEnd: 0, // stones delivered this end (0..16)
    stones: [], // stones resting on the sheet this end
    log: [], // shot log for replay: {end, team, kind, x, y, result}
    lastEndResult: null, // {winner, points} of the finished end
    over: false,
    winner: null,
    extraEnd: false,
  };
}

// Whose turn is it? Stones alternate; the hammer team throws last (stone 16).
export function throwerOf(match) {
  const n = match.throwsThisEnd;
  if (n >= STONES_PER_END * 2) return null;
  const hammer = match.hammer;
  const other = hammer === 'red' ? 'blue' : 'red';
  // Hammer team throws stones 2,4,...,16; the other team 1,3,...,15.
  return n % 2 === 0 ? other : hammer;
}

export function stonesLeft(match, team) {
  const delivered = match.stones.filter((s) => s.team === team).length;
  return STONES_PER_END - delivered;
}

// Apply the hog-line rule to a delivered stone that has come to rest:
// it must have crossed the far hog line, or it is burned (removed).
// Returns 'hog' when burned, null otherwise.
export function applyHogLine(stone) {
  if (stone.y > SHEET.hogFarY) {
    stone.removed = true;
    return 'hog';
  }
  return null;
}

// Free-guard-zone violation: before the 5th stone of the end, an opponent's
// guard may not be removed from play. If `delivered` knocked `guard` out,
// restore the guard and remove the delivered stone. Returns true on violation.
export function applyFreeGuardZone(match, delivered, guardsBefore) {
  if (match.throwsThisEnd >= 5) return false; // 5th stone onwards: open play
  for (const g of guardsBefore) {
    const now = match.stones.find((s) => s === g.stone);
    if (now && (now.removed || outOfPlay(now))) {
      // Restore the guard, burn the delivered stone.
      now.removed = false;
      now.x = g.x;
      now.y = g.y;
      now.vx = 0;
      now.vy = 0;
      now.moving = false;
      delivered.removed = true;
      return true;
    }
  }
  return false;
}

// Finish an end: score it, update totals, set the next hammer, start a new
// end (or finish the match). Returns the end result.
export function finishEnd(match) {
  const result = scoreEnd(match.stones);
  match.lastEndResult = { ...result, end: match.end };
  if (result.winner) {
    match.total[result.winner] += result.points;
    match.endScore[result.winner] = result.points;
    // The scoring team loses the hammer.
    match.hammer = result.winner === 'red' ? 'blue' : 'red';
  } else {
    match.endScore = { red: 0, blue: 0 };
    // Blank end: hammer stays.
  }
  match.stones = [];
  match.throwsThisEnd = 0;
  if (match.end >= ENDS) {
    if (match.total.red === match.total.blue) {
      // Tied after 8: one extra end, hammer to the team that did not score last.
      match.extraEnd = true;
      match.end = ENDS + 1;
    } else {
      match.over = true;
      match.winner = match.total.red > match.total.blue ? 'red' : 'blue';
      return result;
    }
  } else {
    match.end += 1;
  }
  match.endScore = { red: 0, blue: 0 };
  return result;
}
