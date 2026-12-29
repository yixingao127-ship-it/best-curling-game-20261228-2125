// render.js — draws Frostline Curling: the sheet from above, the house, the
// stones, the brush trail, and the scoreboard. Everything is canvas 2D, no
// images, no network: the ice texture is seeded dots drawn once per frame.

import { SHEET, TEAMS, ENDS, stonesLeft } from './rules.js';
import { STONE_R } from './physics.js';
import { mulberry32 } from './random.js';

export const W = 1280;
export const H = 800;

// Pebble texture: fixed dots on the ice, same every frame.
const pebbleRng = mulberry32(20261229);
const PEBBLES = [];
for (let i = 0; i < 900; i++) {
  PEBBLES.push({
    x: SHEET.left + 4 + pebbleRng() * (SHEET.right - SHEET.left - 8),
    y: SHEET.top + 4 + pebbleRng() * (SHEET.bottom - SHEET.top - 8),
    r: 0.6 + pebbleRng() * 1.1,
    a: 0.05 + pebbleRng() * 0.08,
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawSheet(ctx) {
  // Rink surround.
  ctx.fillStyle = '#1d2b36';
  ctx.fillRect(0, 0, W, H);
  // Ice.
  const ice = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  ice.addColorStop(0, '#d7e9f2');
  ice.addColorStop(0.5, '#e8f3f8');
  ice.addColorStop(1, '#d2e6f0');
  ctx.fillStyle = ice;
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  // Pebble.
  ctx.fillStyle = '#ffffff';
  for (const p of PEBBLES) {
    ctx.globalAlpha = p.a;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Side boards.
  ctx.strokeStyle = '#8b98a3';
  ctx.lineWidth = 4;
  ctx.strokeRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  // Centre line.
  ctx.strokeStyle = 'rgba(36, 113, 163, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(SHEET.cx, SHEET.top);
  ctx.lineTo(SHEET.cx, SHEET.bottom);
  ctx.stroke();
  // Hog lines.
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 4;
  for (const y of [SHEET.hogNearY, SHEET.hogFarY]) {
    ctx.beginPath();
    ctx.moveTo(SHEET.left, y);
    ctx.lineTo(SHEET.right, y);
    ctx.stroke();
  }
  // Back line.
  ctx.strokeStyle = '#2471a3';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(SHEET.left, SHEET.backY);
  ctx.lineTo(SHEET.right, SHEET.backY);
  ctx.stroke();
  // Tee line.
  ctx.strokeStyle = 'rgba(36, 113, 163, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(SHEET.left, SHEET.teeY);
  ctx.lineTo(SHEET.right, SHEET.teeY);
  ctx.stroke();
  drawHouse(ctx);
  drawHack(ctx);
}

function drawHouse(ctx) {
  const [r12, r8, r4] = SHEET.houseR;
  const rings = [
    { r: r12, color: '#c0392b' },
    { r: r8, color: '#f4f6f7' },
    { r: r4, color: '#2471a3' },
  ];
  for (const ring of rings) {
    ctx.fillStyle = ring.color;
    ctx.beginPath();
    ctx.arc(SHEET.cx, SHEET.teeY, ring.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.arc(SHEET.cx, SHEET.teeY, SHEET.buttonR, 0, Math.PI * 2);
  ctx.fill();
  // Button dot.
  ctx.fillStyle = '#f4f6f7';
  ctx.beginPath();
  ctx.arc(SHEET.cx, SHEET.teeY, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawHack(ctx) {
  ctx.fillStyle = '#2c3e50';
  ctx.beginPath();
  ctx.ellipse(SHEET.cx - 26, SHEET.hackY, 16, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(SHEET.cx + 26, SHEET.hackY, 16, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eaf2f8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HACK', SHEET.cx, SHEET.hackY + 26);
  ctx.textAlign = 'left';
}

// The brush trail: the swept path a stone left behind, fading with age.
export function drawTrail(ctx, stone) {
  if (stone.trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 1; i < stone.trail.length; i++) {
    const a = (i / stone.trail.length) * 0.5;
    ctx.strokeStyle = `rgba(255, 255, 255, ${a.toFixed(2)})`;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(stone.trail[i - 1].x, stone.trail[i - 1].y);
    ctx.lineTo(stone.trail[i].x, stone.trail[i].y);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawStone(ctx, stone, highlight) {
  if (stone.removed) return;
  const team = TEAMS[stone.team];
  // Shadow.
  ctx.fillStyle = 'rgba(20, 40, 55, 0.25)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 2, stone.y + 3, STONE_R, STONE_R * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const g = ctx.createRadialGradient(stone.x - 5, stone.y - 6, 2, stone.x, stone.y, STONE_R);
  g.addColorStop(0, '#b9c4cc');
  g.addColorStop(0.7, '#8b98a3');
  g.addColorStop(1, '#5d6d7e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3d4a55';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Running band.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_R - 4, 0, Math.PI * 2);
  ctx.stroke();
  // Handle, coloured by team, pointing up the sheet.
  ctx.fillStyle = team.color;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (highlight) {
    ctx.strokeStyle = '#f1c40f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_R + 4, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// The broom, drawn sweeping just ahead of a moving stone.
export function drawBroom(ctx, stone) {
  const sp = Math.hypot(stone.vx, stone.vy);
  if (sp < 5) return;
  const nx = stone.vx / sp;
  const ny = stone.vy / sp;
  const bx = stone.x + nx * (STONE_R + 14);
  const by = stone.y + ny * (STONE_R + 14);
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(Math.atan2(ny, nx) + Math.PI / 2);
  // Broom head.
  ctx.fillStyle = '#f39c12';
  roundRect(ctx, -14, -6, 28, 12, 4);
  ctx.fill();
  ctx.fillStyle = '#7e5109';
  ctx.fillRect(-3, -26, 6, 22);
  ctx.restore();
}

// Aim line from the hack through the target, with the expected curl bend.
export function drawAim(ctx, angle, speed, spin, weightName) {
  const fromX = SHEET.cx;
  const fromY = SHEET.hackY;
  const len = Math.min(520, speed * 1.6);
  const steps = 24;
  ctx.save();
  ctx.strokeStyle = 'rgba(241, 196, 15, 0.9)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  let x = fromX;
  let y = fromY;
  let vx = Math.sin(angle);
  let vy = -Math.cos(angle);
  for (let i = 1; i <= steps; i++) {
    const t = (i / steps) * len;
    // Curl bends the dotted line sideways as it runs up the sheet.
    const bend = spin * 0.00012 * t * t;
    const px = fromX + vx * t - vy * bend;
    const py = fromY + vy * t + vx * bend;
    ctx.lineTo(px, py);
    x = px;
    y = py;
  }
  ctx.stroke();
  ctx.setLineDash([]);
  // Target ring.
  ctx.strokeStyle = '#f1c40f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const label = `${weightName} · ${spin > 0 ? 'in-turn cw' : 'out-turn ccw'}`;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 4;
  ctx.strokeText(label, x + 18, y + 5);
  ctx.fillStyle = '#1d2b36';
  ctx.fillText(label, x + 18, y + 5);
  ctx.restore();
}

// ---- right-hand scoreboard and controls ----

const PANEL = { x: 840, y: 30, w: 410, h: 740 };

export function drawScoreboard(ctx, match, message) {
  const { x, y, w } = PANEL;
  ctx.fillStyle = '#22303c';
  roundRect(ctx, x, y, w, 740, 12);
  ctx.fill();
  ctx.fillStyle = '#eaf2f8';
  ctx.textAlign = 'left';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('FROSTLINE CURLING', x + 20, y + 38);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#aeb6bf';
  ctx.fillText('Frostline Curling Club · Sheet 1 · Seed ' + match.seed, x + 20, y + 60);

  // Score boxes.
  const boxY = y + 78;
  for (const [i, team] of ['red', 'blue'].entries()) {
    const bx = x + 20 + i * 190;
    const t = TEAMS[team];
    ctx.fillStyle = t.color;
    roundRect(ctx, bx, boxY, 175, 92, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(t.short, bx + 12, boxY + 24);
    ctx.font = 'bold 40px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(match.total[team]), bx + 163, boxY + 68);
    ctx.textAlign = 'left';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`${stonesLeft(match, team)} stones left`, bx + 12, boxY + 82);
  }
  // End + hammer row.
  const rowY = boxY + 112;
  ctx.fillStyle = '#2e4053';
  roundRect(ctx, x + 20, rowY, 370, 44, 8);
  ctx.fill();
  ctx.fillStyle = '#f1c40f';
  ctx.font = 'bold 17px system-ui, sans-serif';
  const endLabel = match.over ? 'FINAL' : match.extraEnd ? `EXTRA END` : `END ${match.end} / ${ENDS}`;
  ctx.fillText(endLabel, x + 34, rowY + 29);
  ctx.fillStyle = '#eaf2f8';
  ctx.font = '15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  const hammer = match.over ? '' : `Hammer: ${TEAMS[match.hammer].short}`;
  ctx.fillText(hammer, x + 376, rowY + 28);
  ctx.textAlign = 'left';

  // Last end result.
  const resY = rowY + 62;
  ctx.fillStyle = '#aeb6bf';
  ctx.font = '13px system-ui, sans-serif';
  if (match.lastEndResult) {
    const r = match.lastEndResult;
    const line =
      r.winner === null
        ? `End ${r.end}: blank — no score, hammer stays`
        : `End ${r.end}: ${TEAMS[r.winner].short} scores ${r.points}`;
    ctx.fillText(line, x + 20, resY);
  } else {
    ctx.fillText('End 1: first to the button holds the hammer.', x + 20, resY);
  }
  // Message line.
  ctx.fillStyle = '#f9e79f';
  ctx.font = '14px system-ui, sans-serif';
  wrapText(ctx, message, x + 20, resY + 26, 370, 20);
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = String(text).split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, yy);
}

// Buttons drawn on the panel; main.js hit-tests the same rects.
export const BUTTONS = {
  throwBtn: { x: 860, y: 330, w: 370, h: 52 },
  turnIn: { x: 860, y: 396, w: 180, h: 44 },
  turnOut: { x: 1050, y: 396, w: 180, h: 44 },
  sweepBtn: { x: 860, y: 452, w: 370, h: 44 },
  weightGuard: { x: 860, y: 510, w: 116, h: 40 },
  weightDraw: { x: 986, y: 510, w: 116, h: 40 },
  weightHit: { x: 1112, y: 510, w: 118, h: 40 },
  tabPlay: { x: 860, y: 566, w: 88, h: 36 },
  tabReplay: { x: 956, y: 566, w: 88, h: 36 },
  tabStandings: { x: 1052, y: 566, w: 88, h: 36 },
  tabCompare: { x: 1148, y: 566, w: 82, h: 36 },
  newMatch: { x: 860, y: 616, w: 180, h: 40 },
  demoEnd: { x: 1050, y: 616, w: 180, h: 40 },
};

export function drawControls(ctx, ui) {
  const b = BUTTONS;
  const btn = (rect, label, active, disabled) => {
    ctx.fillStyle = disabled ? '#3a4a58' : active ? '#f1c40f' : '#2471a3';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    ctx.fillStyle = disabled ? '#7f8c8d' : active ? '#1d2b36' : '#ffffff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 6);
    ctx.textAlign = 'left';
  };
  // Throw controls only belong on the play screen; the other screens keep
  // the tabs and the footer, so their tables have the panel to themselves.
  if (ui.screen === 'play') {
    btn(b.throwBtn, ui.throwing ? 'DELIVERING…' : 'THROW  (Enter)', false, ui.throwing || ui.screen !== 'play');
    btn(b.turnIn, 'In-turn (cw)', ui.spin > 0, ui.screen !== 'play');
    btn(b.turnOut, 'Out-turn (ccw)', ui.spin < 0, ui.screen !== 'play');
    btn(b.sweepBtn, ui.sweeping ? 'SWEEPING — hold Space' : 'SWEEP  (hold Space)', ui.sweeping, ui.screen !== 'play');
    btn(b.weightGuard, 'Guard', ui.weight === 'guard', ui.screen !== 'play');
    btn(b.weightDraw, 'Draw', ui.weight === 'draw', ui.screen !== 'play');
    btn(b.weightHit, 'Hit', ui.weight === 'hit', ui.screen !== 'play');
  }
  // Tabs.
  const tab = (rect, label, active) => {
    ctx.fillStyle = active ? '#f1c40f' : '#2e4053';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 7);
    ctx.fill();
    ctx.fillStyle = active ? '#1d2b36' : '#d6dbdf';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + 23);
    ctx.textAlign = 'left';
  };
  tab(b.tabPlay, 'Play', ui.screen === 'play');
  tab(b.tabReplay, 'Replay', ui.screen === 'replay');
  tab(b.tabStandings, 'Ladder', ui.screen === 'standings');
  tab(b.tabCompare, 'Compare', ui.screen === 'compare');
  btn(b.newMatch, 'New match', false, false);
  btn(b.demoEnd, 'Demo an end', false, false);
  // Weight slider readout.
  ctx.fillStyle = '#aeb6bf';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`Weight ${Math.round(ui.weightPct)}% · aim ${(ui.aimAngle * 180 / Math.PI).toFixed(1)}° · drag on the ice to aim`, 860, 700);
  ctx.fillText('Keys: ← → aim · ↑ ↓ weight · Space sweep · Enter throw', 860, 722);
  ctx.fillText('Mouse: drag from the hack to set the line, click THROW.', 860, 744);
}

// ---- full screens ----

export function drawReplayScreen(ctx, match, index) {
  drawSheet(ctx);
  for (const s of match.stones) drawStone(ctx, s, false);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(20, 30, 40, 0.92)';
  roundRect(ctx, 840, 30, 410, 740, 12);
  ctx.fill();
  ctx.fillStyle = '#eaf2f8';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('REPLAY — SEED ' + match.seed, 860, 70);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#aeb6bf';
  ctx.fillText(`Shot log hash #${match.hash} · ${match.log.length} throws`, 860, 94);
  ctx.fillText('Same seed + same log = same sheet. Step with ← →.', 860, 114);
  const shown = match.log.slice(Math.max(0, index - 9), index + 1);
  ctx.font = '13px system-ui, sans-serif';
  let y = 150;
  for (const entry of shown) {
    const active = match.log.indexOf(entry) === index;
    ctx.fillStyle = active ? '#f1c40f' : '#d6dbdf';
    ctx.fillText(
      `${entry.end}.${entry.n} ${entry.team === 'red' ? 'RED' : 'BLU'} ${entry.kind} ${entry.spin > 0 ? 'in' : 'out'} → ${entry.result}`,
      860,
      y,
    );
    y += 24;
  }
  if (match.log.length === 0) {
    ctx.fillStyle = '#d6dbdf';
    ctx.fillText('No throws yet — play an end first.', 860, 150);
  }
  ctx.fillStyle = '#f9e79f';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`Showing throw ${Math.min(index + 1, match.log.length)} of ${match.log.length}.`, 860, 678);
}

export function drawStandingsScreen(ctx, ladder, match) {
  drawSheet(ctx);
  for (const s of match.stones) drawStone(ctx, s, false);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(20, 30, 40, 0.92)';
  roundRect(ctx, 840, 30, 410, 740, 12);
  ctx.fill();
  ctx.fillStyle = '#eaf2f8';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('CLUB LADDER', 860, 70);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#aeb6bf';
  ctx.fillText('Finished matches at Frostline, best first.', 860, 94);
  ctx.fillStyle = '#d6dbdf';
  let y = 140;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('#   RED  BLU  Winner   Seed', 860, y);
  y += 26;
  ctx.font = '13px system-ui, sans-serif';
  if (ladder.length === 0) {
    ctx.fillText('No finished matches yet — win one and it lands here.', 860, y);
  }
  ladder.slice(0, 12).forEach((row, i) => {
    ctx.fillStyle = i === 0 ? '#f1c40f' : '#d6dbdf';
    ctx.fillText(
      `${i + 1}.  ${row.red}  –  ${row.blue}   ${row.winner ? row.winner.toUpperCase() : 'tie'}   #${row.seed}`,
      860,
      y,
    );
    y += 24;
  });
  ctx.fillStyle = '#aeb6bf';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`This match: RED ${match.total.red} – ${match.total.blue} BLU, end ${match.end}.`, 860, 678);
}

export function drawCompareScreen(ctx, result) {
  drawSheet(ctx);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(20, 30, 40, 0.92)';
  roundRect(ctx, 840, 30, 410, 740, 12);
  ctx.fill();
  ctx.fillStyle = '#eaf2f8';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('STRATEGY COMPARE', 860, 70);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#aeb6bf';
  ctx.fillText('Same seeded ends, two skips: A draws, B hits.', 860, 94);
  ctx.fillStyle = '#f1c40f';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`A · Draw-heavy  ${result.winsA} ends`, 860, 140);
  ctx.fillStyle = '#85c1e9';
  ctx.fillText(`B · Hit-heavy   ${result.winsB} ends`, 860, 166);
  ctx.fillStyle = '#aeb6bf';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`${result.draws} ends tied · ${result.ends} seeded ends`, 860, 190);
  let y = 230;
  ctx.fillStyle = '#d6dbdf';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('End   A pts   B pts   Better', 860, y);
  y += 26;
  ctx.font = '13px system-ui, sans-serif';
  for (const row of result.rows.slice(0, 12)) {
    ctx.fillStyle = row.verdict === 'A' ? '#f1c40f' : row.verdict === 'B' ? '#85c1e9' : '#d6dbdf';
    ctx.fillText(`#${row.end}    ${row.aPoints}       ${row.bPoints}       ${row.verdict === 'draw' ? '—' : row.verdict}`, 860, y);
    y += 24;
  }
  ctx.fillStyle = '#aeb6bf';
  ctx.fillText('Winner: ' + (result.winsA > result.winsB ? 'A · Draw-heavy' : result.winsB > result.winsA ? 'B · Hit-heavy' : 'tied'), 860, 678);
}

export function drawTitleScreen(ctx) {
  drawSheet(ctx);
  ctx.fillStyle = 'rgba(20, 30, 40, 0.88)';
  ctx.fillRect(330, 240, 480, 260);
  ctx.fillStyle = '#f1c40f';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('FROSTLINE', 570, 320);
  ctx.fillText('CURLING', 570, 372);
  ctx.fillStyle = '#eaf2f8';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Eight ends. Sixteen stones. One hammer.', 570, 410);
  ctx.fillText('Click anywhere on the ice to start.', 570, 440);
  ctx.textAlign = 'left';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#aeb6bf';
  ctx.fillText('An original game — no borrowed names, art or music.', 570 - 150, 470);
}
