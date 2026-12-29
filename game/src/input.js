// input.js — mouse and keyboard for Frostline Curling.
// Drag on the ice to aim (from the hack toward the pointer), arrow keys nudge
// the aim and the weight, Space holds the broom, Enter throws.

import { SHEET } from './rules.js';
import { BUTTONS } from './render.js';

// The aim angle in radians: 0 is straight up the sheet (toward the house),
// positive bends right. A pointer at (x, y) gives atan2(dx, -(dy)).
export function angleForPoint(x, y) {
  return Math.atan2(x - SHEET.cx, -(y - SHEET.hackY));
}

export function pointInRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function buttonAt(x, y) {
  for (const [name, rect] of Object.entries(BUTTONS)) {
    if (pointInRect(x, y, rect)) return name;
  }
  return null;
}

// Wire the canvas and keys to a `ui` object. `actions` carries the callbacks
// the game loop provides: onThrow, onTab(name), onNewMatch, onDemoEnd,
// onWeight(name), onSpin(sign), onAimStart.
export function bindInput(canvas, ui, actions) {
  let dragging = false;

  const toLocal = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 800,
    };
  };

  canvas.addEventListener('pointerdown', (e) => {
    const p = toLocal(e);
    const btn = buttonAt(p.x, p.y);
    if (btn) {
      handleButton(btn);
      return;
    }
    if (ui.screen === 'title') {
      actions.onStart();
      return;
    }
    if (ui.screen === 'play' && !ui.throwing && p.x >= SHEET.left && p.x <= SHEET.right) {
      dragging = true;
      ui.aimAngle = angleForPoint(p.x, p.y);
      ui.aiming = true;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const p = toLocal(e);
    ui.aimAngle = angleForPoint(p.x, p.y);
  });

  const endDrag = () => {
    dragging = false;
    ui.aiming = false;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  function handleButton(name) {
    const playOnly = ['throwBtn', 'turnIn', 'turnOut', 'sweepBtn', 'weightGuard', 'weightDraw', 'weightHit'];
    if (playOnly.includes(name) && ui.screen !== 'play') return; // not drawn there
    if (name === 'throwBtn') actions.onThrow();
    else if (name === 'turnIn') actions.onSpin(1);
    else if (name === 'turnOut') actions.onSpin(-1);
    else if (name === 'sweepBtn') actions.onSweepToggle();
    else if (name === 'weightGuard') actions.onWeight('guard');
    else if (name === 'weightDraw') actions.onWeight('draw');
    else if (name === 'weightHit') actions.onWeight('hit');
    else if (name === 'tabPlay') actions.onTab('play');
    else if (name === 'tabReplay') actions.onTab('replay');
    else if (name === 'tabStandings') actions.onTab('standings');
    else if (name === 'tabCompare') actions.onTab('compare');
    else if (name === 'newMatch') actions.onNewMatch();
    else if (name === 'demoEnd') actions.onDemoEnd();
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) {
      if (e.code === 'Space') ui.sweeping = true;
      return;
    }
    if (e.code === 'ArrowLeft') {
      ui.aimAngle -= 0.008;
      e.preventDefault();
    } else if (e.code === 'ArrowRight') {
      ui.aimAngle += 0.008;
      e.preventDefault();
    } else if (e.code === 'ArrowUp') {
      actions.onWeightStep(2);
      e.preventDefault();
    } else if (e.code === 'ArrowDown') {
      actions.onWeightStep(-2);
      e.preventDefault();
    } else if (e.code === 'Space') {
      ui.sweeping = true;
      e.preventDefault();
    } else if (e.code === 'Enter') {
      actions.onThrow();
      e.preventDefault();
    } else if (e.code === 'KeyR') {
      actions.onTab('replay');
    } else if (e.code === 'KeyN') {
      actions.onNewMatch();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') ui.sweeping = false;
  });
}
