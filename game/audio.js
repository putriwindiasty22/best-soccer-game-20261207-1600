// audio.js — every sound the game makes, synthesised with WebAudio: no audio
// files, no network, nothing to load. One job: sound.
// A crowd cheer is filtered noise that swells; a kick is a low thump; the
// whistle is two tones a referee would blow. All of it is created lazily on
// the first sound, so a page that never plays never opens an AudioContext.
let ctx = null;
let muted = false;

function audio() {
  if (ctx === null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC === undefined) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** A short thump when a foot meets the ball. Harder kicks thump lower. */
export function kickSound(power) {
  if (muted) return;
  const ac = audio();
  if (ac === null) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150 + power * 60, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(55, ac.currentTime + 0.09);
  gain.gain.setValueAtTime(0.25, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.12);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + 0.13);
}

/** The referee's whistle: one blast, or two for full time. */
export function whistleSound(blasts) {
  if (muted) return;
  const ac = audio();
  if (ac === null) return;
  for (let b = 0; b < blasts; b += 1) {
    const start = ac.currentTime + b * 0.28;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2350, start);
    osc.frequency.linearRampToValueAtTime(2150, start + 0.2);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
    gain.gain.setValueAtTime(0.12, start + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(start);
    osc.stop(start + 0.23);
  }
}

/** The crowd roars: noise through a band-pass, swelling and fading. */
export function cheerSound() {
  if (muted) return;
  const ac = audio();
  if (ac === null) return;
  const len = Math.floor(ac.sampleRate * 1.6);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.6;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.32, ac.currentTime + 0.25);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 1.6);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start();
}

/** The clang of a shot off the woodwork: a short metallic ring. */
export function postSound() {
  if (muted) return;
  const ac = audio();
  if (ac === null) return;
  for (const freq of [620, 930]) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.16, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + 0.31);
  }
}

/** M toggles sound on and off. */
export function toggleMute() {
  muted = !muted;
  return muted;
}
