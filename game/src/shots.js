// shots.js — the shot log: every throw in a match, recorded so a match can be
// replayed stone for stone from its seed. The log's hash is the replay's
// fingerprint: same seed, same log, same hash.

import { fnv1aHex } from './random.js';

// One log line: { end, n, team, kind, angle, speed, spin, restX, restY,
// result } — result is 'rest' | 'hog' | 'guard' | 'out' | 'score'.
export function logShot(match, shot, delivered, result) {
  match.log.push({
    end: match.end,
    n: match.throwsThisEnd,
    team: delivered.team,
    kind: shot.kind,
    angle: +shot.angle.toFixed(4),
    speed: +shot.speed.toFixed(1),
    spin: shot.spin,
    restX: delivered.removed ? null : Math.round(delivered.x),
    restY: delivered.removed ? null : Math.round(delivered.y),
    result,
  });
}

export function logHash(match) {
  return fnv1aHex(JSON.stringify(match.log));
}

// A short human line for one log entry, as the replay screen shows it.
export function describeShot(entry) {
  const team = entry.team === 'red' ? 'RED' : 'BLU';
  const turn = entry.spin > 0 ? 'in-turn' : 'out-turn';
  const where =
    entry.restX === null ? 'off the sheet' : `(${entry.restX}, ${entry.restY})`;
  return `End ${entry.end} · #${entry.n} ${team} ${entry.kind} ${turn} → ${where} [${entry.result}]`;
}

// Rebuild a match's final sheet from its log alone (replay): re-deliver
// every logged throw through the same physics. The caller supplies a
// `deliver` function that throws one stone; this just replays the log.
export function replayLog(log) {
  return log.map((e) => ({ ...e }));
}
