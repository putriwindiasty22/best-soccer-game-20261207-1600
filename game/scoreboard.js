// scoreboard.js — the match's numbers and words: the score, the clock, the
// half, the GOAL! banner and the full-time board. One job: say where the
// match stands. Everything here is drawn on the canvas so it shows in
// screenshots exactly as a player sees it.
import { CANVAS } from './pitch.js';
import { TEAMS } from './players.js';

export const MATCH_SECONDS = 120; // a full match lasts two real minutes.
export const MATCH_MINUTES = 90;

/** Fresh match state. */
export function makeScore() {
  return { home: 0, away: 0, clock: 0, phase: 'title', banner: '', bannerT: 0, scorer: null };
}

/** Match minutes shown on the clock, 0..90, from real seconds played. */
export function matchMinute(clock) {
  return Math.min(MATCH_MINUTES, Math.floor((clock / MATCH_SECONDS) * MATCH_MINUTES));
}

/** "1ST HALF" before 45', "2ND HALF" after. */
export function halfLabel(clock) {
  return matchMinute(clock) < 45 ? '1ST HALF' : '2ND HALF';
}

/** The clock as a player reads it: 67' with the half beside it. */
export function clockText(clock) {
  return `${matchMinute(clock)}'`;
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

/** The scoreboard bar across the top: teams, score, clock, half. */
export function drawScoreboard(ctx, score) {
  const w = 480;
  const h = 62;
  const x = (CANVAS.w - w) / 2;
  const y = 12;
  ctx.fillStyle = 'rgba(10,16,22,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(halfLabel(score.clock), x + w / 2, y + 11);

  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAMS.home.shirt;
  ctx.fillText(TEAMS.home.short, x + 132, y + 33);
  ctx.textAlign = 'left';
  ctx.fillStyle = TEAMS.away.shirt;
  ctx.fillText(TEAMS.away.short, x + w - 132, y + 33);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 25px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${score.home} – ${score.away}`, x + w / 2, y + 33);

  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(clockText(score.clock), x + w / 2, y + 53);
}

/** The GOAL! banner that fills the pitch for a couple of seconds. */
export function drawBanner(ctx, score, time) {
  if (score.bannerT <= 0 || score.banner === '') return;
  const pop = score.bannerT > 2.2 ? (2.6 - score.bannerT) / 0.4 : 1;
  const scale = Math.min(1, Math.max(0.6, pop));
  ctx.save();
  ctx.translate(CANVAS.w / 2, 330);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, score.bannerT);
  ctx.font = 'bold 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#10202e';
  ctx.strokeText(score.banner, 0, 0);
  ctx.fillStyle = score.banner === 'GOAL!' ? '#ffd94d' : '#ffffff';
  ctx.fillText(score.banner, 0, 0);
  if (score.scorer !== null) {
    ctx.font = 'bold 24px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${TEAMS[score.scorer].name} score — ${score.home} – ${score.away}`, 0, 66);
  }
  ctx.restore();
}

/** Title screen: the cup, the fixture, the controls. */
export function drawTitle(ctx) {
  ctx.fillStyle = 'rgba(8,14,20,0.72)';
  ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('H A R B O U R   C U P  ·  5 - A - S I D E', CANVAS.w / 2, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('EMBER COAST CUP', CANVAS.w / 2, 228);
  ctx.font = '28px sans-serif';
  ctx.fillStyle = TEAMS.home.shirt;
  ctx.fillText('Ember Coast FC', CANVAS.w / 2 - 190, 300);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('vs', CANVAS.w / 2, 300);
  ctx.fillStyle = TEAMS.away.shirt;
  ctx.fillText('North Tide Rovers', CANVAS.w / 2 + 205, 300);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '18px sans-serif';
  ctx.fillText('You play Ember Coast, in orange. Two real minutes, ninety match minutes.', CANVAS.w / 2, 352);
  ctx.fillText('Press ENTER or click to kick off', CANVAS.w / 2, 386);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText('Move  WASD / Arrows      Sprint  Shift      Pass  Space / Click      Shoot  X', CANVAS.w / 2, 440);
  ctx.fillText('Stamina drains when you sprint — a tired player runs slower.', CANVAS.w / 2, 468);
  ctx.fillText('Walls keep the ball in play. First to the final whistle wins the cup.', CANVAS.w / 2, 496);
}

/** Full-time board: the final score and the way back in. */
export function drawFullTime(ctx, score) {
  ctx.fillStyle = 'rgba(8,14,20,0.78)';
  ctx.fillRect(0, 0, CANVAS.w, CANVAS.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('H A R B O U R   C U P', CANVAS.w / 2, 180);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('FULL TIME', CANVAS.w / 2, 240);
  ctx.font = 'bold 40px sans-serif';
  const winner =
    score.home > score.away ? `${TEAMS.home.name} win the cup!` : score.away > score.home ? `${TEAMS.away.name} win the cup!` : 'Honours shared — a draw.';
  ctx.fillText(`${TEAMS.home.name}  ${score.home} – ${score.away}  ${TEAMS.away.name}`, CANVAS.w / 2, 316);
  ctx.font = '26px sans-serif';
  ctx.fillStyle = '#ffd94d';
  ctx.fillText(winner, CANVAS.w / 2, 372);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '18px sans-serif';
  ctx.fillText('Press R to play again', CANVAS.w / 2, 428);
}

/** The controlled player's stamina, as a thin bar under the scoreboard. */
export function drawStaminaBar(ctx, player) {
  if (player === null) return;
  const w = 150;
  const h = 8;
  const x = (CANVAS.w - w) / 2;
  const y = 80;
  ctx.fillStyle = 'rgba(10,16,22,0.7)';
  roundRect(ctx, x - 4, y - 4, w + 8, h + 8, 5);
  ctx.fill();
  ctx.fillStyle = player.stamina < 20 ? '#ff4444' : player.stamina < 45 ? '#ffcc33' : '#7dff8a';
  const fw = Math.max(0, (w * player.stamina) / 100);
  if (fw > 0) {
    roundRect(ctx, x, y, fw, h, 4);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`STAMINA  #${player.num}`, x + w + 10, y + h / 2);
}

/** Controls hint along the bottom, so a new player is never lost. */
export function drawControlsHint(ctx) {
  ctx.fillStyle = 'rgba(10,16,22,0.55)';
  ctx.fillRect(0, CANVAS.h - 26, CANVAS.w, 26);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD / Arrows move · Shift sprint · Space pass · X shoot · Click to pass · R restart', CANVAS.w / 2, CANVAS.h - 13);
}
