// main.js — the page's wiring: keyboard and mouse in, the world stepped, the
// pitch painted. One job: run the game in the browser.
// The match rules live in match.js; this file only connects them to the page.
import { CANVAS, drawPitch } from './pitch.js';
import { TEAMS, drawPlayer } from './players.js';
import { drawBall } from './ball.js';
import { createWorld, startMatch, cycleControlled, stepWorld, drawParticles } from './match.js';
import { drawScoreboard, drawStaminaBar, drawBanner, drawTitle, drawFullTime, drawControlsHint } from './scoreboard.js';
import { kickSound, whistleSound, cheerSound, postSound, toggleMute } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = CANVAS.w;
canvas.height = CANVAS.h;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;

// A ?shot= scene is staged before the first paint, so a headless screenshot
// catches the finished frame; a plain visit opens the title screen.
const world = shotName !== null ? stageShot(shotName, seed) : createWorld(seed);

const keys = new Set();
let clickPass = null; // {x, y} in canvas pixels, consumed on the next step.
let pendingShoot = false; // an X press waiting for the next step.
let announced = '';

function canvasPoint(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * CANVAS.w,
    y: ((clientY - rect.top) / rect.height) * CANVAS.h,
  };
}

function moveInput() {
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  return {
    mx: (right ? 1 : 0) - (left ? 1 : 0),
    my: (down ? 1 : 0) - (up ? 1 : 0),
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    pass: false,
    shoot: false,
    passX: 0,
    passY: 0,
  };
}

function soundEvents(events) {
  if (shotName !== null) return; // screenshots stay silent.
  for (const e of events) {
    if (e === 'pass' || e === 'tackle') kickSound(0.3);
    else if (e === 'shoot') kickSound(1);
    else if (e === 'goal') cheerSound();
    else if (e === 'post') postSound();
    else if (e === 'whistle-fulltime') whistleSound(2);
  }
}

function announce(text) {
  if (text === announced) return;
  announced = text;
  statusEl.textContent = text;
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Enter' && world.phase === 'title') {
    startMatch(world);
    whistleSound(1);
  } else if (e.code === 'KeyR' && (world.phase === 'fulltime' || world.phase === 'play')) {
    startMatch(world);
    whistleSound(1);
  } else if (e.code === 'Tab' && world.phase === 'play') {
    cycleControlled(world);
  } else if (e.code === 'KeyM') {
    toggleMute();
  } else if (e.code === 'Space' && world.phase === 'play' && world.ball.owner === world.controlled) {
    const c = world.controlled;
    clickPass = { x: c.x + Math.cos(c.face) * 200, y: c.y + Math.sin(c.face) * 200 };
  } else if (e.code === 'KeyX' && world.phase === 'play' && world.ball.owner === world.controlled) {
    pendingShoot = true;
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('mousedown', (e) => {
  const pt = canvasPoint(e.clientX, e.clientY);
  if (world.phase === 'title') {
    startMatch(world);
    whistleSound(1);
    return;
  }
  if (world.phase === 'fulltime') {
    startMatch(world);
    whistleSound(1);
    return;
  }
  if (world.phase === 'play' && world.ball.owner === world.controlled) {
    clickPass = pt; // click where the pass should go.
  }
});

function render() {
  drawPitch(ctx, world.time, world.excitement);
  for (const p of world.players) drawPlayer(ctx, p, p === world.controlled && world.phase === 'play');
  drawBall(ctx, world.ball);
  drawParticles(ctx, world);
  drawScoreboard(ctx, world.score);
  if (world.phase === 'play' || world.phase === 'goal') drawStaminaBar(ctx, world.controlled);
  drawBanner(ctx, world.score, world.time);
  if (world.phase === 'title') drawTitle(ctx);
  else if (world.phase === 'fulltime') drawFullTime(ctx, world.score);
  else drawControlsHint(ctx);
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  const input = moveInput();
  if (clickPass !== null) {
    input.pass = true;
    input.passX = clickPass.x;
    input.passY = clickPass.y;
    clickPass = null;
  }
  if (pendingShoot) {
    input.shoot = true;
    pendingShoot = false;
  }
  const events = stepWorld(world, dt, input);
  soundEvents(events);
  if (world.phase === 'play') {
    const c = world.controlled;
    announce(
      `${TEAMS.home.name} ${world.score.home}, ${TEAMS.away.name} ${world.score.away}. ` +
        `You control number ${c !== null ? c.num : '?'}${world.ball.owner === c ? ', on the ball' : ''}.`,
    );
  } else if (world.phase === 'fulltime') {
    announce(`Full time. ${TEAMS.home.name} ${world.score.home}, ${TEAMS.away.name} ${world.score.away}.`);
  }
  render();
  requestAnimationFrame(frame);
}

let last = performance.now();
// Paint once immediately so a screenshot taken on load sees the staged scene.
render();
requestAnimationFrame(frame);
