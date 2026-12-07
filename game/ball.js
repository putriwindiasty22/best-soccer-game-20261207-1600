// ball.js — the ball: how it rolls, flies, bounces off posts, finds feet,
// and crosses the line. One job: the ball.
// A shot rises: the ball carries a height `z` with its own gravity, so a shot
// lifts off the grass and drops again; its shadow stays on the ground.
import { PITCH, GOAL, goalMouthY, goalPosts } from './pitch.js';
import { PLAYER_R } from './players.js';

export const BALL_R = 7;
const GRAVITY = 900; // px/s^2 pulling a lifted ball back to the grass.
const ROLL_FRICTION = 1.6; // exponential damping per second on the ground.
const AIR_FRICTION = 0.25;
const CROSSBAR_Z = 46; // a ball higher than this sails over the goal frame.
const TRAP_SPEED = 430; // a ball faster than this cannot be trapped cleanly.

export function makeBall() {
  return { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, spin: 0, intended: null, noTrapTeam: null, noTrapT: 0 };
}

/** Put the ball at the centre spot, still, owned by nobody. */
export function centreBall(ball) {
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
}

function clampBallToPitch(ball) {
  const { top, bottom } = goalMouthY();
  const inMouth = ball.y > top && ball.y < bottom;
  // Side walls rebound the ball (street-cup rules: no throw-ins, play on);
  // the goal mouths stay open so a shot can cross the line.
  if (ball.x < PITCH.x) {
    if (inMouth && ball.z < CROSSBAR_Z) return 'left-goal';
    ball.x = PITCH.x;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > PITCH.x + PITCH.w) {
    if (inMouth && ball.z < CROSSBAR_Z) return 'right-goal';
    ball.x = PITCH.x + PITCH.w;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  if (ball.y < PITCH.y) {
    ball.y = PITCH.y;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return null;
}

/** Bounce off a goal post; returns true when a post was hit. */
function bouncePosts(ball) {
  let hit = false;
  for (const side of ['left', 'right']) {
    for (const post of goalPosts(side)) {
      const dx = ball.x - post.x;
      const dy = ball.y - post.y;
      const d = Math.hypot(dx, dy);
      const min = BALL_R + GOAL.post;
      if (d > 0.01 && d < min && ball.z < CROSSBAR_Z) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.7;
          ball.vy *= 0.7;
        }
        ball.x = post.x + nx * min;
        ball.y = post.y + ny * min;
        hit = true;
      }
    }
  }
  return hit;
}

/**
 * Step the ball one frame. When it is owned it rides at its carrier's feet;
 * when it is free it rolls, flies, bounces and can be trapped.
 * Returns 'home-goal' | 'away-goal' | 'post' | null.
 */
export function stepBall(ball, players, dt) {
  if (ball.owner !== null) {
    const p = ball.owner;
    ball.x = p.x + Math.cos(p.face) * 17;
    ball.y = p.y + Math.sin(p.face) * 17;
    ball.z = 0;
    ball.vx = p.vx;
    ball.vy = p.vy;
    ball.spin += dt * 4;
    return null;
  }
  const damp = Math.exp(-(ball.z > 1 ? AIR_FRICTION : ROLL_FRICTION) * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.noTrapT > 0) ball.noTrapT -= dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 90) ball.vz = -ball.vz * 0.42;
      else ball.vz = 0;
    }
  }
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.05;
  const goal = clampBallToPitch(ball);
  if (goal === 'left-goal') return 'away-goal';
  if (goal === 'right-goal') return 'home-goal';
  let post = false;
  if (ball.z < CROSSBAR_Z) post = bouncePosts(ball);
  // Trapping: a slow ball at a player's feet is theirs; a fast one is only
  // slowed, so a hard pass can run through a crowd. Two exceptions: the
  // keeper dives on anything in reach — that is the last line of defence —
  // and the player a pass was meant for can take it at full pace.
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const p of players) {
    if (p.trapCd > 0) continue;
    // Just after a shot, the shooter's own team cannot trap the ball: a
    // struck shot is too hard to take down, and a mate standing in the lane
    // must not kill his own team's finish.
    if (ball.noTrapT > 0 && p.team === ball.noTrapTeam) continue;
    const d = Math.hypot(ball.x - p.x, ball.y - p.y);
    const reach = p.role === 'GK' ? PLAYER_R + 12 : PLAYER_R + 8;
    // A keeper can reach up and claim a ball an outfielder would have to let
    // bounce; that is what keeps rising shots from sailing straight in.
    const catchHeight = p.role === 'GK' ? 40 : 26;
    const trapLimit = p.role === 'GK' ? Infinity : p === ball.intended ? 700 : TRAP_SPEED;
    if (d < reach && ball.z < catchHeight) {
      if (speed < trapLimit) {
        ball.owner = p;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.z = 0;
        return null;
      }
      ball.vx *= 0.72;
      ball.vy *= 0.72;
      p.trapCd = 0.35;
    }
  }
  return post ? 'post' : null;
}

/** Kick the ball from `from` toward a point, on the ground or lifted. */
export function kickBall(ball, fromX, fromY, toX, toY, speed, lift) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = lift;
  ball.z = 0.5;
  ball.intended = null;
  ball.noTrapTeam = null;
  ball.noTrapT = 0;
}

/** Choose the teammate a ground pass should find, given a direction to play in. */
export function pickPassTarget(carrier, mates, dirX, dirY, foes = []) {
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - carrier.x;
    const dy = m.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 26 || d > 520) continue;
    const align = (dx * dirX + dy * dirY) / d; // 1 = straight along the direction.
    // A team-mate with an opponent on his shoulder is a turnover waiting to
    // happen: prefer the pass to the man in space.
    let nearestFoe = Infinity;
    for (const f of foes) nearestFoe = Math.min(nearestFoe, Math.hypot(f.x - m.x, f.y - m.y));
    const space = Math.min(1.2, nearestFoe / 120);
    const score = align * 2 - d / 520 + space;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

/** Draw the ball: shadow on the grass, ball above it by its height. */
export function drawBall(ctx, ball) {
  const liftPx = ball.z * 0.55;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 5, 8 - Math.min(3, ball.z * 0.02), 3.5, 0, 0, 6.2832);
  ctx.fill();
  const by = ball.y - liftPx;
  const r = BALL_R + Math.min(2.5, ball.z * 0.02);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#20242a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ball.x, by, r, 0, 6.2832);
  ctx.fill();
  ctx.stroke();
  // Spots that turn as the ball rolls, so it reads at speed.
  ctx.fillStyle = '#20242a';
  const a = ball.spin;
  for (let i = 0; i < 3; i += 1) {
    const ang = a + (i * 2.0944);
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(ang) * r * 0.45, by + Math.sin(ang) * r * 0.45, 1.7, 0, 6.2832);
    ctx.fill();
  }
}
