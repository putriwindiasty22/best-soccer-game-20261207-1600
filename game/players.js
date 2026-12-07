// players.js — the two teams: who they are, where they stand, how they move,
// how hard they can run, and what they look like. One job: players.
// Teams are invented: Ember Coast FC (home, ember orange) against North Tide
// Rovers (away, tide blue). Five a side: a keeper, two defenders, two forwards.
import { PITCH, attackDir, defendedLine } from './pitch.js';

export const TEAMS = {
  home: { name: 'Ember Coast', short: 'EMB', shirt: '#ff7a1a', trim: '#7a2d00', shorts: '#ffffff' },
  away: { name: 'North Tide', short: 'TID', shirt: '#1e90d6', trim: '#0b3d5c', shorts: '#101820' },
};

const FORMATION = [
  { role: 'GK', num: 1, fx: 0.05, fy: 0.5 },
  { role: 'DF', num: 2, fx: 0.26, fy: 0.26 },
  { role: 'DF', num: 3, fx: 0.26, fy: 0.74 },
  { role: 'FW', num: 9, fx: 0.56, fy: 0.3 },
  { role: 'FW', num: 10, fx: 0.56, fy: 0.7 },
];

export const PLAYER_R = 13;
const BASE_SPEED = 205; // px per second, before stamina and sprint.
const SPRINT_MULT = 1.5;
const STAMINA_DRAIN_SPRINT = 26;
const STAMINA_DRAIN_RUN = 3;
const STAMINA_REGEN = 16;

/** A fresh player on its formation spot. `attackRight` mirrors the formation. */
export function makePlayer(team, slot, attackRight) {
  const spot = FORMATION[slot];
  const fx = attackRight ? spot.fx : 1 - spot.fx;
  return {
    id: `${team}-${slot}`,
    team,
    role: spot.role,
    num: spot.num,
    x: PITCH.x + PITCH.w * fx,
    y: PITCH.y + PITCH.h * spot.fy,
    homeX: PITCH.x + PITCH.w * fx,
    homeY: PITCH.y + PITCH.h * spot.fy,
    vx: 0,
    vy: 0,
    face: attackRight ? 0 : Math.PI, // radians, 0 = facing right.
    stamina: 100,
    sprinting: false,
    tackleCd: 0,
    shootCd: 0,
    trapCd: 0,
    tackleHold: 0,
    targetX: PITCH.x + PITCH.w * fx,
    targetY: PITCH.y + PITCH.h * spot.fy,
  };
}

/** Both teams, home attacking right, away attacking left. */
export function makeTeams() {
  const players = [];
  for (let i = 0; i < 5; i += 1) players.push(makePlayer('home', i, true));
  for (let i = 0; i < 5; i += 1) players.push(makePlayer('away', i, false));
  return players;
}

/** Formation spot for a player, shifted toward the ball so the team stays compact. */
function supportSpot(p, ball) {
  const shift = (ball.x - (PITCH.x + PITCH.w / 2)) * 0.18;
  const shiftY = (ball.y - (PITCH.y + PITCH.h / 2)) * 0.22;
  return {
    x: Math.max(PITCH.x + 26, Math.min(PITCH.x + PITCH.w - 26, p.homeX + shift)),
    y: Math.max(PITCH.y + 26, Math.min(PITCH.y + PITCH.h - 26, p.homeY + shiftY)),
  };
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Decide where an AI player wants to be this frame. `world` carries the ball,
 * the score and the phase; the controlled player is steered by input instead.
 * Returns nothing; writes p.targetX/targetY and sets p.sprinting.
 */
export function aiTarget(p, world) {
  const { ball } = world;
  const mates = world.players.filter((q) => q.team === p.team && q !== p);
  const foes = world.players.filter((q) => q.team !== p.team);
  const carrier = ball.owner;
  const myBall = carrier === p;
  const teamHasBall = carrier !== null && carrier.team === p.team;
  const dir = attackDir(p.team);
  const goalX = defendedLine(p.team === 'home' ? 'away' : 'home');
  const goalY = PITCH.y + PITCH.h / 2;

  if (p.role === 'GK') {
    // Hold the line between the ball and the middle of the goal, stepping out
    // as the ball comes closer; dive out when a shot is on its way.
    const lineX = defendedLine(p.team);
    const stepOut = Math.max(0, 130 - dist(ball.x, ball.y, lineX, goalY) * 0.35);
    const t = { x: lineX + (p.team === 'home' ? stepOut : -stepOut), y: goalY + (ball.y - goalY) * 0.42 };
    // A free ball flying at the goal: cut across to where it will cross the
    // line instead of waiting on the spot where it was kicked.
    if (ball.owner === null && Math.abs(ball.vx) > 300) {
      const towardGoal = (p.team === 'home' && ball.vx < 0) || (p.team === 'away' && ball.vx > 0);
      const dLine = Math.abs(lineX - ball.x);
      if (towardGoal && dLine < 420) {
        const timeToLine = dLine / Math.abs(ball.vx);
        t.y = ball.y + ball.vy * Math.min(0.45, timeToLine);
        t.x = lineX + (p.team === 'home' ? 14 : -14);
        p.sprinting = true;
      }
    } else {
      p.sprinting = ball.owner === null && dist(ball.x, ball.y, lineX, goalY) < 190 && Math.abs(ball.vx) > 260;
    }
    t.y = Math.max(goalY - 105, Math.min(goalY + 105, t.y));
    p.targetX = t.x;
    p.targetY = t.y;
    return;
  }

  if (myBall) {
    // Carry it toward goal, bending away from the nearest defender.
    let tx = goalX - dir * 40;
    let ty = goalY + (p.y - goalY) * 0.35;
    let nearest = null;
    let nearestD = Infinity;
    for (const f of foes) {
      const d = dist(p.x, p.y, f.x, f.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = f;
      }
    }
    if (nearest !== null && nearestD < 110) {
      const away = Math.atan2(p.y - nearest.y, p.x - nearest.x);
      tx += Math.cos(away) * 70;
      ty += Math.sin(away) * 70;
    }
    p.targetX = tx;
    p.targetY = ty;
    p.sprinting = nearestD < 130;
    return;
  }

  if (teamHasBall) {
    // Support: push up into space ahead of the ball, one mate staying deeper.
    const spot = supportSpot(p, ball);
    const ahead = carrier !== null ? (carrier.x - p.x) * dir : 0;
    p.targetX = Math.max(PITCH.x + 30, Math.min(PITCH.x + PITCH.w - 30, spot.x + ahead * 0.35 + dir * 46));
    p.targetY = Math.max(PITCH.y + 30, Math.min(PITCH.y + PITCH.h - 30, spot.y + (carrier !== null ? (carrier.y - p.y) * 0.2 : 0)));
    p.sprinting = false;
    return;
  }

  // Defending: the closest outfielder presses the ball, the rest fall back.
  const outfield = world.players.filter((q) => q.team === p.team && q.role !== 'GK');
  const chasers = [...outfield].sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  const pressing = chasers[0] === p || (chasers[1] === p && dist(ball.x, ball.y, p.x, p.y) < 150);
  if (pressing) {
    // Cut the ball off where it is going, not where it is: lead it by its
    // velocity so a fast pass cannot simply run past the press.
    p.targetX = ball.x + ball.vx * 0.22;
    p.targetY = ball.y + ball.vy * 0.22;
    p.sprinting = dist(p.x, p.y, ball.x, ball.y) > 90;
  } else {
    const spot = supportSpot(p, ball);
    // Drop between the ball and our own goal.
    p.targetX = spot.x - dir * 40;
    p.targetY = spot.y;
    p.sprinting = false;
  }
}

/**
 * Move one player a step toward its target. Sprinting costs stamina; a tired
 * player runs slower, so sprinting is a choice, not a default. Carrying the
 * ball costs pace: a dribbler is always slower than a free runner, which is
 * what lets a sprinting defender catch up and tackle.
 */
export function stepPlayer(p, dt, hasBall = false) {
  const dx = p.targetX - p.x;
  const dy = p.targetY - p.y;
  const d = Math.hypot(dx, dy);
  const wantSprint = p.sprinting && p.stamina > 4 && d > 6;
  const speed = BASE_SPEED * (0.62 + 0.38 * (p.stamina / 100)) * (wantSprint ? SPRINT_MULT : 1) * (hasBall ? 0.85 : 1);
  if (d > 4) {
    p.vx = (dx / d) * speed;
    p.vy = (dy / d) * speed;
    p.face = Math.atan2(dy, dx);
  } else {
    p.vx *= 0.8;
    p.vy *= 0.8;
  }
  p.x = Math.max(PITCH.x - 24, Math.min(PITCH.x + PITCH.w + 24, p.x + p.vx * dt));
  p.y = Math.max(PITCH.y - 24, Math.min(PITCH.y + PITCH.h + 24, p.y + p.vy * dt));
  if (wantSprint) p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN_SPRINT * dt);
  else if (d > 4) p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN_RUN * dt);
  else p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt);
  p.tackleCd = Math.max(0, p.tackleCd - dt);
  p.shootCd = Math.max(0, p.shootCd - dt);
  p.trapCd = Math.max(0, p.trapCd - dt);
}

/** Keep two players from standing inside each other. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

/** Draw one player: shadow, shirt, number, facing tick, stamina ring when tired. */
export function drawPlayer(ctx, p, controlled) {
  const team = TEAMS[p.team];
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 9, 12, 5, 0, 0, 6.2832);
  ctx.fill();
  if (controlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 5, 0, 6.2832);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 14);
    ctx.lineTo(p.x - 6, p.y - PLAYER_R - 22);
    ctx.lineTo(p.x + 6, p.y - PLAYER_R - 22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = team.shirt;
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, 6.2832);
  ctx.fill();
  ctx.stroke();
  // Facing tick: where the player is running.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.face) * (PLAYER_R - 2), p.y + Math.sin(p.face) * (PLAYER_R - 2));
  ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER_R + 5), p.y + Math.sin(p.face) * (PLAYER_R + 5));
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  // A tired player shows a thin stamina ring.
  if (p.stamina < 45) {
    ctx.strokeStyle = p.stamina < 20 ? '#ff4444' : '#ffcc33';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 2, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * 6.2832);
    ctx.stroke();
  }
}
