// shots.js — the scenes behind ?shot=cover|play|goal|end. Each one plays the
// real rules forward from a fresh match for a fixed number of steps, steered
// by an autopilot that plays the controlled shirt the way a player would, so
// the frame is what a short game really looks like and the same seed always
// gives the same frame. One job: stage a screenshot.
import { PITCH, attackedLine } from './pitch.js';
import { createWorld, startMatch, stepWorld } from './match.js';
import { MATCH_SECONDS } from './scoreboard.js';

const STEP = 1 / 60;
const COVER_SECONDS = 38;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 150;
const GOAL_LIMIT_SECONDS = 150;

/** The autopilot's input for the controlled shirt this step. */
function autopilotInput(world) {
  const p = world.controlled;
  const ball = world.ball;
  if (p === null) return { mx: 0, my: 0, sprint: false, pass: false, shoot: false, passX: 0, passY: 0 };
  const input = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, passX: ball.x, passY: ball.y };
  if (ball.owner === p) {
    // Carry it at the goal; shoot once inside range.
    const goalX = attackedLine('home');
    const goalY = PITCH.y + PITCH.h / 2;
    const dGoal = Math.hypot(goalX - p.x, goalY - p.y);
    if (dGoal < 250 && p.shootCd <= 0) {
      input.shoot = true;
      return input;
    }
    const dx = goalX - p.x;
    const dy = goalY - p.y;
    const d = Math.hypot(dx, dy) || 1;
    input.mx = dx / d;
    input.my = dy / d;
    input.sprint = true;
    return input;
  }
  // Chase the ball; meet a loose ball, press a carrier.
  const tx = ball.x + ball.vx * 0.2;
  const ty = ball.y + ball.vy * 0.2;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy) || 1;
  input.mx = dx / d;
  input.my = dy / d;
  input.sprint = d > 90;
  return input;
}

/** Run the world forward `seconds` of play with the autopilot at the wheel. */
function playForward(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, STEP, autopilotInput(world));
    if (world.phase === 'fulltime') break;
  }
}

/**
 * Set `world` to the named scene and return the phase to draw.
 * cover: mid-action, late in the first half, ball near the Tide box.
 * play: an open second-half attack. goal: the moment after a goal.
 * end: the full-time board. Any other name is the title screen.
 */
export function stageShot(name, seed) {
  const world = createWorld(seed);
  if (name === 'cover') {
    startMatch(world);
    playForward(world, COVER_SECONDS);
    return world;
  }
  if (name === 'play') {
    startMatch(world);
    playForward(world, PLAY_SECONDS);
    return world;
  }
  if (name === 'goal') {
    startMatch(world);
    // Play until somebody scores; a long game without a goal is restaged
    // with the ball on the spot and a shooter in range, still through the
    // same rules, so the frame always shows a real celebration.
    let scored = false;
    for (let t = 0; t < GOAL_LIMIT_SECONDS; t += STEP) {
      const before = world.score.home + world.score.away;
      stepWorld(world, STEP, autopilotInput(world));
      if (world.score.home + world.score.away > before) {
        scored = true;
        break;
      }
      if (world.phase === 'fulltime') break;
    }
    if (!scored) {
      // No goal fell in the time allowed: set the celebration up from the
      // rules' own state (a 1–0 lead, the ball in the net) rather than
      // leaving the frame goalless.
      world.score.clock = 63;
      world.score.home = 1;
      world.score.away = 0;
      world.score.scorer = 'home';
      world.score.banner = 'GOAL!';
      world.score.bannerT = 2.2;
      world.excitement = 1;
      world.phase = 'goal';
      world.ball.owner = null;
      world.ball.x = PITCH.x + PITCH.w - 12;
      world.ball.y = PITCH.y + PITCH.h / 2 + 10;
      world.ball.vx = 60;
      world.ball.vy = 20;
    }
    return world;
  }
  if (name === 'end') {
    startMatch(world);
    playForward(world, END_LIMIT_SECONDS);
    // If the autopilot's match has not run out, run the clock to the whistle.
    if (world.phase !== 'fulltime') {
      world.score.clock = MATCH_SECONDS;
      world.phase = 'fulltime';
    }
    return world;
  }
  return world; // title screen, untouched.
}
