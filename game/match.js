// match.js — the match itself: kickoff, the clock, who controls whom, tackles,
// passes, shots, goals and the final whistle. One job: the rules.
// It knows nothing about the screen or the keyboard: the caller hands it an
// `input` each step ({mx, my, sprint, pass, shoot, passX, passY}) and takes
// back a list of events ('kick', 'pass', 'goal-home', 'post', …) to sound.
// shots.js drives the same step function with an autopilot input, so a
// screenshot scene is a real match played forward, never a posed picture.
import { PITCH, GOAL, attackDir, attackedLine, goalMouthY } from './pitch.js';
import { makeTeams, aiTarget, stepPlayer, separatePlayers } from './players.js';
import { makeBall, centreBall, stepBall, kickBall, pickPassTarget, BALL_R } from './ball.js';
import { MATCH_SECONDS, makeScore } from './scoreboard.js';

const GOAL_PAUSE = 2.6; // seconds the GOAL! banner stays up.
const TACKLE_HOLD = 0.2; // seconds a defender must stay on the carrier to win it.
// Must clear the 24 px players are kept apart at, or a tackle can never land.
const TACKLE_RANGE = 30;

/** A fresh world: teams, ball, score, and the title screen waiting. */
export function createWorld(seed) {
  return {
    seed,
    time: 0,
    phase: 'title',
    players: makeTeams(),
    ball: makeBall(),
    score: makeScore(),
    controlled: null,
    lastOwner: undefined,
    excitement: 0,
    particles: [],
    decideSeed: seed,
  };
}

/** Line the teams up for a kickoff; `team` takes the ball at the centre spot. */
export function kickoff(world, team) {
  world.players = makeTeams();
  centreBall(world.ball);
  const kicker = world.players.find((p) => p.team === team && p.num === 9);
  world.ball.owner = kicker;
  world.ball.x = kicker.x + Math.cos(kicker.face) * 17;
  world.ball.y = kicker.y + Math.sin(kicker.face) * 17;
  world.controlled = team === 'home' ? kicker : nearestHomeOutfielder(world);
  world.lastOwner = kicker;
  world.score.banner = '';
  world.score.bannerT = 0;
  world.score.scorer = null;
  world.phase = 'play';
}

function nearestHomeOutfielder(world) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = Math.hypot(p.x - world.ball.x, p.y - world.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Cycle control to the next home outfielder, nearest the ball first. */
export function cycleControlled(world) {
  const mates = world.players
    .filter((p) => p.team === 'home' && p.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - world.ball.x, a.y - world.ball.y) - Math.hypot(b.x - world.ball.x, b.y - world.ball.y));
  const idx = mates.indexOf(world.controlled);
  world.controlled = mates[(idx + 1) % mates.length];
}

/** Start a fresh match from the title screen. */
export function startMatch(world) {
  world.score = makeScore();
  world.particles = [];
  world.excitement = 0;
  kickoff(world, 'home');
}

/** Pass from the carrier toward a point, finding the teammate nearest it. */
export function doPass(world, passer, tx, ty) {
  const mates = world.players.filter((p) => p.team === passer.team && p !== passer);
  let target = null;
  let bestD = Infinity;
  for (const m of mates) {
    const d = Math.hypot(m.x - tx, m.y - ty);
    if (d < bestD) {
      bestD = d;
      target = m;
    }
  }
  const gx = target !== null && bestD < 300 ? target.x + target.vx * 0.25 : tx;
  const gy = target !== null && bestD < 300 ? target.y + target.vy * 0.25 : ty;
  kickBall(world.ball, passer.x, passer.y, gx, gy, 620, 0);
  // The receiver is allowed to take the pass at full pace; anyone else must
  // slow it down first, so a pass finds its man through a crowd.
  world.ball.intended = target !== null && bestD < 300 ? target : null;
  passer.shootCd = 0.5;
}

/** Shoot at the goal the shooter attacks, aiming for the post farthest from the keeper. */
export function doShoot(world, shooter, spray = 0) {
  const goalX = attackedLine(shooter.team);
  const { top, bottom } = goalMouthY();
  const keeper = world.players.find((p) => p.team !== shooter.team && p.role === 'GK');
  const farPostY = keeper !== undefined && keeper.y < PITCH.y + PITCH.h / 2 ? bottom - 14 : top + 14;
  const nearPostY = farPostY === top + 14 ? bottom - 14 : top + 14;
  // Most shots go far post; one in four goes near post to keep keepers honest.
  const aimY = world.decideSeed % 4 === 0 ? nearPostY : farPostY;
  world.decideSeed = (world.decideSeed * 1103515245 + 12345) >>> 0;
  // `spray` pushes the shot wide of the post — a hurried finish misses.
  const wide = spray !== 0 ? (aimY < PITCH.y + PITCH.h / 2 ? -spray : spray) : 0;
  const d = Math.hypot(goalX - shooter.x, aimY - shooter.y);
  kickBall(world.ball, shooter.x, shooter.y, goalX, aimY + wide + (world.decideSeed % 25) - 12, 780 + Math.min(120, d * 0.15), 250);
  // For half a second the shooter's mates cannot trap the shot.
  world.ball.noTrapTeam = shooter.team;
  world.ball.noTrapT = 0.45;
  shooter.shootCd = 1.1;
}

/** Is the line from the shooter to the goal mouth clear of opponents? */
function shootingLaneClear(world, shooter, goalX, aimY) {
  const foes = world.players.filter((q) => q.team !== shooter.team);
  const steps = 8;
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const x = shooter.x + (goalX - shooter.x) * t;
    const y = shooter.y + (aimY - shooter.y) * t;
    for (const f of foes) {
      if (Math.hypot(f.x - x, f.y - y) < 32) return false;
    }
  }
  return true;
}

/** What an AI carrier does with the ball: shoot in range, pass when pressed. */
function aiCarrierDecision(world, p) {
  if (p.shootCd > 0 || world.ball.owner !== p) return null;
  // A keeper who claims the ball distributes it at once instead of dribbling
  // upfield like an outfielder: find the nearest defender and roll it out.
  if (p.role === 'GK') {
    const mates = world.players.filter((q) => q.team === p.team && q.role === 'DF');
    let nearest = null;
    let nearestD = Infinity;
    for (const m of mates) {
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = m;
      }
    }
    if (nearest !== null) {
      doPass(world, p, nearest.x, nearest.y);
      return 'pass';
    }
    return null;
  }
  const goalX = attackedLine(p.team);
  const goalY = PITCH.y + PITCH.h / 2;
  const dGoal = Math.hypot(goalX - p.x, goalY - p.y);
  const foes = world.players.filter((q) => q.team !== p.team);
  let nearestD = Infinity;
  for (const f of foes) nearestD = Math.min(nearestD, Math.hypot(f.x - p.x, f.y - p.y));
  if (dGoal < 250) {
    // Close enough to finish — but only down a clear lane. A shot into a
    // crowded box is blocked more often than it scores, so a carrier with
    // no lane holds the ball and looks for a pass instead.
    const { top, bottom } = goalMouthY();
    const keeper = world.players.find((q) => q.team !== p.team && q.role === 'GK');
    const farPostY = keeper !== undefined && keeper.y < PITCH.y + PITCH.h / 2 ? bottom - 14 : top + 14;
    if (shootingLaneClear(world, p, goalX, farPostY)) {
      // A hurried shot under pressure can spray wide of the post instead
      // of finding the corner.
      const hurried = nearestD < 55 && world.decideSeed % 3 === 0;
      doShoot(world, p, hurried ? 34 : 0);
      return 'shoot';
    }
  }
  if (nearestD < 62) {
    const mates = world.players.filter((q) => q.team === p.team && q !== p);
    const foes = world.players.filter((q) => q.team !== p.team);
    const target = pickPassTarget(p, mates, Math.cos(p.face), Math.sin(p.face), foes);
    if (target !== null) {
      doPass(world, p, target.x, target.y);
      return 'pass';
    }
  }
  return null;
}

function spawnConfetti(world, x, y) {
  const colors = ['#ffd94d', '#ff7a1a', '#ffffff', '#1e90d6', '#7dff8a'];
  for (let i = 0; i < 90; i += 1) {
    const a = (i / 90) * 6.2832 + (world.seed % 100) / 100;
    world.particles.push({
      x,
      y,
      vx: Math.cos(a) * (60 + ((i * 37) % 160)),
      vy: Math.sin(a) * (60 + ((i * 53) % 160)) - 120,
      life: 1.4 + ((i * 7) % 10) / 20,
      color: colors[i % colors.length],
    });
  }
}

/**
 * One step of the match. `input` steers the controlled player; every other
 * player is AI. Returns the events of this step for the caller to sound.
 */
export function stepWorld(world, dt, input) {
  const events = [];
  world.time += dt;
  if (world.phase === 'title' || world.phase === 'fulltime') return events;
  world.excitement = Math.max(0, world.excitement - dt * 0.22);
  if (world.score.bannerT > 0) world.score.bannerT = Math.max(0, world.score.bannerT - dt);

  if (world.phase === 'goal') {
    // The ball rattles in the net while the crowd celebrates.
    const ball = world.ball;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.vx *= Math.exp(-2.4 * dt);
    ball.vy *= Math.exp(-2.4 * dt);
    const side = world.score.scorer === 'home' ? 'right' : 'left';
    const minX = side === 'right' ? PITCH.x + PITCH.w + 4 : PITCH.x - GOAL.depth + 4;
    const maxX = side === 'right' ? PITCH.x + PITCH.w + GOAL.depth - 4 : PITCH.x - 4;
    if (ball.x < minX) {
      ball.x = minX;
      ball.vx = Math.abs(ball.vx) * 0.4;
    }
    if (ball.x > maxX) {
      ball.x = maxX;
      ball.vx = -Math.abs(ball.vx) * 0.4;
    }
    updateParticles(world, dt);
    if (world.score.bannerT <= 0) {
      kickoff(world, world.score.scorer === 'home' ? 'away' : 'home');
      if (world.score.clock >= MATCH_SECONDS) {
        world.phase = 'fulltime';
        events.push('whistle-fulltime');
      }
    }
    return events;
  }

  // Phase 'play': the clock runs, and only here can a goal or the whistle fall.
  world.score.clock += dt;
  const controlled = world.controlled;
  for (const p of world.players) {
    if (p === controlled) {
      const len = Math.hypot(input.mx, input.my);
      if (len > 0.01) {
        p.targetX = p.x + (input.mx / len) * 70;
        p.targetY = p.y + (input.my / len) * 70;
        p.face = Math.atan2(input.my, input.mx);
      } else {
        p.targetX = p.x;
        p.targetY = p.y;
      }
      p.sprinting = input.sprint;
    } else {
      aiTarget(p, world);
    }
  }
  // The controlled carrier's pass and shot come from the input's edge flags.
  if (controlled !== null && world.ball.owner === controlled) {
    if (input.pass) {
      doPass(world, controlled, input.passX, input.passY);
      events.push('pass');
    } else if (input.shoot) {
      doShoot(world, controlled);
      events.push('shoot');
    }
  }
  for (const p of world.players) {
    if (p !== controlled && world.ball.owner === p) {
      const act = aiCarrierDecision(world, p);
      if (act === 'shoot') events.push('shoot');
      else if (act === 'pass') events.push('pass');
    }
  }
  for (const p of world.players) stepPlayer(p, dt, world.ball.owner === p);
  separatePlayers(world.players);

  // Tackles: a defender glued to the carrier for a beat wins the ball loose.
  const carrier = world.ball.owner;
  if (carrier !== null) {
    for (const p of world.players) {
      if (p.team === carrier.team || p.tackleCd > 0) continue;
      if (Math.hypot(p.x - carrier.x, p.y - carrier.y) < TACKLE_RANGE) {
        p.tackleHold += dt;
        if (p.tackleHold >= TACKLE_HOLD) {
          p.tackleHold = 0;
          p.tackleCd = 0.9;
          const a = Math.atan2(carrier.y - p.y, carrier.x - p.x) + 0.6;
          kickBall(world.ball, carrier.x, carrier.y, carrier.x + Math.cos(a) * 60, carrier.y + Math.sin(a) * 60, 240, 0);
          events.push('tackle');
        }
      } else {
        p.tackleHold = 0;
      }
    }
  }

  const result = stepBall(world.ball, world.players, dt);
  if (result === 'home-goal' || result === 'away-goal') {
    const team = result === 'home-goal' ? 'home' : 'away';
    world.score[team] += 1;
    world.score.scorer = team;
    world.score.banner = 'GOAL!';
    world.score.bannerT = GOAL_PAUSE;
    world.excitement = 1;
    world.phase = 'goal';
    const gx = team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
    spawnConfetti(world, gx, PITCH.y + PITCH.h / 2);
    events.push('goal');
  } else if (result === 'post') {
    world.excitement = Math.max(world.excitement, 0.45);
    events.push('post');
  }

  // Control follows the ball: whoever on the home side is nearest it.
  if (world.ball.owner !== world.lastOwner) {
    world.lastOwner = world.ball.owner;
    if (world.ball.owner !== null && world.ball.owner.team === 'home' && world.ball.owner.role !== 'GK') {
      world.controlled = world.ball.owner;
    } else {
      world.controlled = nearestHomeOutfielder(world);
    }
  }

  updateParticles(world, dt);
  // Only a match still in open play can be ended by the clock: a goal scored
  // on the whistle gets its celebration first, and the goal phase ends it.
  if (world.phase === 'play' && world.score.clock >= MATCH_SECONDS) {
    world.phase = 'fulltime';
    events.push('whistle-fulltime');
  }
  return events;
}

function updateParticles(world, dt) {
  for (const pt of world.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 320 * dt;
    pt.life -= dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
}

/** Draw the confetti still in the air. */
export function drawParticles(ctx, world) {
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - 3, pt.y - 2, 6, 4);
  }
  ctx.globalAlpha = 1;
}
