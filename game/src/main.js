// The page's one loop: input, the clock, the screens. It draws the maze, the HUD, the
// wing-clear card and the finish sheet, and it can freeze on a staged scene for a shot.

import { STAGE, LAYOUT, PALETTE, TOOLS } from './config.js';
import { createRun, clearWing, nextWing } from './run.js';
import { stepPlayer, stepToward, updatePlayer, stepsToExit } from './player.js';
import { useTool, updateTools } from './tools.js';
import { updateWrongTurn } from './wrongTurn.js';
import { syncKeeper } from './keeper.js';
import { drawWarning, drawProof, drawWrongTurn } from './wrongTurn.js';
import { drawMaze, mazeMetrics, cellRect } from './render.js';
import { drawHud, drawNotice } from './hud.js';
import { drawWingClear, drawFinish } from './finish.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';
import { chooseRoute } from './routeFork.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 20261212) || 20261212;

let run = null;
let sound = null;
let last = 0;
let pressTimer = 0;
let held = null;
let pointerTarget = null;
let pointerTimer = 0;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(STAGE.width * dpr);
  canvas.height = Math.round(STAGE.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function startRun(startSeed = seed) {
  run = createRun(startSeed);
  run.sound = (name) => sound?.[name]?.();
  sound = createSound();
}

function updateExit() {
  run.exitSteps = stepsToExit(run);
}

function advance(dt) {
  if (!run || run.status !== 'play') return;
  run.now += dt;
  run.elapsed += dt;
  updatePlayer(run.player, dt);
  updateWrongTurn(run.wrong, dt, run.now);
  updateTools(run.tools, run, run.now);
  syncKeeper(run.keeper, run.wing, run.player.index);
  updateExit();
  if (run.noticeUntil < run.now) run.notice = '';
  if (run.reachedExit) {
    clearWing(run);
    run.sound?.('win');
  }
}

function step(dir) {
  if (!run || run.status !== 'play') return;
  stepPlayer(run, dir);
  updateExit();
  if (run.wrong.flash > 0.9) run.sound?.('wrong');
  if (run.reachedExit) {
    clearWing(run);
    run.sound?.('win');
  }
}

function draw() {
  ctx.clearRect(0, 0, STAGE.width, STAGE.height);
  ctx.fillStyle = PALETTE.parchmentShade;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  if (!run) return;
  if (run.status === 'finish') {
    drawFinish(ctx, run);
    return;
  }
  drawMaze(ctx, run);
  drawHud(ctx, run);
  drawNotice(ctx, run);
  // The consequence on the sheet: the penalty tag and its flash, under the ledger card.
  drawWrongTurn(ctx, run.wrong, (index) => cellRect(run.wing, index), STAGE, run.now, run.wing);
  if (run.wrong.warning) {
    // Drawn over the maze frame so it reads like a note pinned to the sheet.
    const metrics = mazeMetrics(run.wing);
    drawWarning(ctx, run.wrong, { x: metrics.x, y: metrics.y, width: metrics.width });
  }
  if (run.wrong.proof) {
    // The proof is a board stamp, not a modal: one line of exact seconds on the sheet's
    // bottom-left corner, so the maze stays readable while the consequence speaks.
    const metrics = mazeMetrics(run.wing);
    const h = 24;
    drawProof(ctx, run.wrong.proof, {
      x: metrics.x + 6,
      y: metrics.y + metrics.height - h - 6,
      width: Math.min(metrics.width - 12, 268),
      height: h,
    });
  }
  if (run.status === 'wingClear') drawWingClear(ctx, run);
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  if (held) {
    pressTimer -= dt;
    if (pressTimer <= 0) {
      step(held);
      pressTimer = 0.11;
    }
  }
  if (pointerTarget !== null) {
    pointerTimer -= dt;
    if (pointerTimer <= 0) {
      stepToward(run, pointerTarget);
      updateExit();
      pointerTimer = 0.13;
    }
  }
  advance(dt);
  draw();
  window.requestAnimationFrame(frame);
}

const KEYS = {
  ArrowUp: 'n', ArrowRight: 'e', ArrowDown: 's', ArrowLeft: 'w',
  w: 'n', d: 'e', s: 's', a: 'w', W: 'n', D: 'e', S: 's', A: 'w',
};

window.addEventListener('keydown', (event) => {
  if (!run) return;
  if (KEYS[event.key]) {
    event.preventDefault();
    held = KEYS[event.key];
    pressTimer = 0;
    step(held);
    return;
  }
  if (event.key === 'f' || event.key === 'F' || event.key === 'g' || event.key === 'G') {
    if (run.fork && !run.fork.chosen) chooseRoute(run, event.key.toLowerCase() === 'f' ? 'a' : 'b');
    updateExit();
    return;
  }
  if (event.key >= '1' && event.key <= '5') {
    useTool(run, Number(event.key));
    updateExit();
    return;
  }
  if (event.key === 'Enter') {
    if (run.status === 'wingClear') nextWing(run);
    else if (run.status === 'finish') startRun();
    return;
  }
  if (event.key === 'r' || event.key === 'R') {
    startRun();
  }
});

window.addEventListener('keyup', (event) => {
  if (KEYS[event.key]) held = null;
});

function stagePoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * STAGE.width,
    y: ((event.clientY - rect.top) / rect.height) * STAGE.height,
  };
}

canvas.addEventListener('pointerdown', (event) => {
  if (!run) return;
  const point = stagePoint(event);
  // The hotbar first: a click on a slot spends that tool.
  const hotbarY = STAGE.height - LAYOUT.hotbarHeight - LAYOUT.footerHeight;
  if (point.y >= hotbarY && point.y <= hotbarY + LAYOUT.hotbarHeight) {
    const metrics = mazeMetrics(run.wing);
    const slot = Math.floor((point.x - metrics.x) / (metrics.width / TOOLS.length));
    if (slot >= 0 && slot < TOOLS.length) useTool(run, slot + 1);
    return;
  }
  // Otherwise walk toward the clicked corridor.
  const metrics = mazeMetrics(run.wing);
  const cx = Math.floor((point.x - metrics.x) / metrics.cell);
  const cy = Math.floor((point.y - metrics.y) / metrics.cell);
  if (cx < 0 || cy < 0 || cx >= run.wing.cols || cy >= run.wing.rows) return;
  pointerTarget = cy * run.wing.cols + cx;
  pointerTimer = 0;
});

window.addEventListener('pointerup', () => {
  pointerTarget = null;
});

window.addEventListener('resize', () => {
  resize();
  draw();
});

resize();
if (shotName) {
  const staged = stageShot(shotName, seed);
  run = staged.run;
  run.sound = null;
  draw();
} else {
  startRun();
  window.requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });
}
