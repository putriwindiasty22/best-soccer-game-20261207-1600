// pitch.js — geometry of the ground and everything painted on it that never moves:
// the grass, the marked lines, both goals, the stands and the crowd.
// One job: know where things are, and draw the static ground.
export const CANVAS = { w: 1280, h: 720 };

// The playing surface, inside the stands and below the scoreboard bar.
export const PITCH = { x: 70, y: 104, w: 1140, h: 540 };

// A goal mouth is centred on the pitch's middle line; the goal box sticks out
// beyond the touchline so a scored ball has somewhere to land.
export const GOAL = { mouth: 150, depth: 30, post: 5 };

export const HOME_END = 'right'; // Ember Coast attacks the right-hand goal.
export const AWAY_END = 'left';

/** Y range of the goal mouth, centred on the pitch. */
export function goalMouthY() {
  const mid = PITCH.y + PITCH.h / 2;
  return { top: mid - GOAL.mouth / 2, bottom: mid + GOAL.mouth / 2 };
}

/** The two posts of one goal, as circles the ball can bounce off. */
export function goalPosts(side) {
  const { top, bottom } = goalMouthY();
  const x = side === 'left' ? PITCH.x : PITCH.x + PITCH.w;
  return [
    { x, y: top },
    { x, y: bottom },
  ];
}

/** X of the goal line a team defends: home defends the left line. */
export function defendedLine(team) {
  return team === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}

/** X of the goal line a team attacks. */
export function attackedLine(team) {
  return team === 'home' ? PITCH.x + PITCH.w : PITCH.x;
}

/** Sign pointing from a team's own half toward the goal it attacks (+1 right, -1 left). */
export function attackDir(team) {
  return team === 'home' ? 1 : -1;
}

// Crowd dots are fixed at build time so every frame (and every screenshot) agrees.
function crowdDots(seed) {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const dots = [];
  const palette = ['#e8dcc8', '#d8c8a8', '#c8b898', '#f0e8d8', '#b8a888', '#e0d0b0'];
  // Stands run along the top and bottom edges of the ground.
  for (const band of [
    { y0: 8, y1: 88 },
    { y0: 656, y1: 712 },
  ]) {
    for (let x = 20; x < CANVAS.w - 20; x += 13) {
      for (let y = band.y0 + 6; y < band.y1 - 4; y += 11) {
        if (rnd() < 0.82) {
          dots.push({ x: x + rnd() * 8, y: y + rnd() * 5, c: palette[(rnd() * palette.length) | 0], p: rnd() * 6.28 });
        }
      }
    }
  }
  return dots;
}

const DOTS = crowdDots(20261207);

/**
 * Paint the ground: stands and crowd, mown stripes, marked areas, goals.
 * `excitement` (0..1) makes the crowd bounce; `time` is the animation clock.
 */
export function drawPitch(ctx, time, excitement) {
  // Stands.
  ctx.fillStyle = '#232a33';
  ctx.fillRect(0, 0, CANVAS.w, 96);
  ctx.fillRect(0, 652, CANVAS.w, 68);
  ctx.fillStyle = '#2e3742';
  ctx.fillRect(0, 92, CANVAS.w, 4);
  ctx.fillRect(0, 652, CANVAS.w, 4);

  // The crowd, bouncing harder the more excited it is.
  for (const d of DOTS) {
    const bounce = excitement > 0.05 ? Math.abs(Math.sin(time * 9 + d.p)) * excitement * 5 : 0;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y - bounce, 3.1, 0, 6.2832);
    ctx.fill();
  }

  // Hoardings with invented local sponsors (original names, no real brands).
  ctx.fillStyle = '#f5efe0';
  ctx.fillRect(PITCH.x - 4, PITCH.y - 14, PITCH.w + 8, 10);
  ctx.fillStyle = '#123a5c';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EMBER COLA  ·  TIDE BANK  ·  HARBOUR BAKEHOUSE  ·  NORTH LIGHT FERRIES', PITCH.x + PITCH.w / 2, PITCH.y - 9);

  // Grass, mown in alternating stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#379145';
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }

  // Chalk lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 72, 0, 6.2832);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4, 0, 6.2832);
  ctx.fill();

  // Corner arcs, quarter circles turning into the pitch from each corner.
  const corners = [
    { cx: PITCH.x, cy: PITCH.y, a0: 0, a1: Math.PI / 2 },
    { cx: PITCH.x + PITCH.w, cy: PITCH.y, a0: Math.PI / 2, a1: Math.PI },
    { cx: PITCH.x, cy: PITCH.y + PITCH.h, a0: -Math.PI / 2, a1: 0 },
    { cx: PITCH.x + PITCH.w, cy: PITCH.y + PITCH.h, a0: Math.PI, a1: (Math.PI * 3) / 2 },
  ];
  for (const c of corners) {
    ctx.beginPath();
    ctx.arc(c.cx, c.cy, 14, c.a0, c.a1);
    ctx.stroke();
  }

  // Penalty areas and six-yard boxes, both ends.
  for (const side of ['left', 'right']) {
    const x0 = side === 'left' ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 'left' ? 1 : -1;
    ctx.strokeRect(x0, PITCH.y + 110, 150 * dir, 320);
    ctx.strokeRect(x0, PITCH.y + 200, 62 * dir, 140);
    ctx.beginPath();
    ctx.arc(x0 + 105 * dir, PITCH.y + PITCH.h / 2, 3.5, 0, 6.2832);
    ctx.fill();
  }

  // Goals: white frames and netting beyond each touchline.
  const { top, bottom } = goalMouthY();
  for (const side of ['left', 'right']) {
    const x0 = side === 'left' ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 'left' ? -1 : 1;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(x0, x0 + GOAL.depth * dir), top, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(Math.min(x0, x0 + GOAL.depth * dir), top, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let gy = top + 12; gy < bottom; gy += 12) {
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0 + GOAL.depth * dir, gy);
      ctx.stroke();
    }
  }
}
