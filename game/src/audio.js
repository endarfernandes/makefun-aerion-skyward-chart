// Synthesised sound only — no audio files. Wind, a slow pad loop, footsteps,
// sail cloth, anchor chimes. Everything starts on the first user gesture.

let ctx = null;
let master = null;
let muted = false;
let padTimer = 0;
let chordIndex = 0;

// A gentle open-sky progression: Cmaj9 – Am7 – Fmaj9 – G6, all soft triangles.
const CHORDS = [
  [130.81, 196.00, 246.94, 293.66],
  [110.00, 164.81, 196.00, 261.63],
  [87.31, 174.61, 220.00, 329.63],
  [98.00, 196.00, 246.94, 329.63],
];

function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  ctx = new AudioCtor();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.85;
  master.connect(ctx.destination);
  startWind();
}

function startWind() {
  const length = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;   // brown-ish, soft
    data[i] = last * 3.2;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 480;
  filter.Q.value = 0.45;
  const gain = ctx.createGain();
  gain.gain.value = 0.055;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 190;
  lfo.connect(lfoGain).connect(filter.frequency);
  source.connect(filter).connect(gain).connect(master);
  source.start();
  lfo.start();
}

function tone(freq, { type = 'sine', dur = 0.4, vol = 0.12, attack = 0.01, slideTo = null, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst({ dur = 0.18, vol = 0.08, freq = 900, q = 0.8, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  source.connect(filter).connect(gain).connect(master);
  source.start(t0);
}

// Called every frame by main; advances the pad loop on a slow clock.
function updateAudio(dt, sailing) {
  if (!ctx || muted) return;
  padTimer -= dt;
  if (padTimer <= 0) {
    padTimer = 6.5;
    const chord = CHORDS[chordIndex % CHORDS.length];
    chordIndex++;
    chord.forEach((freq, i) => tone(freq, { type: 'triangle', dur: 7.5, vol: 0.028, attack: 2.2, delay: i * 0.35 }));
    tone(chord[0] * 2, { type: 'sine', dur: 5, vol: 0.012, attack: 1.6, delay: 1.4 });
  }
  if (sailing && Math.random() < dt * 0.5) noiseBurst({ dur: 0.35, vol: 0.03, freq: 620, q: 0.5 });
}

function playFootstep(sprinting) {
  noiseBurst({ dur: 0.09, vol: sprinting ? 0.05 : 0.032, freq: 340, q: 0.7 });
}
function playSailFlap() { noiseBurst({ dur: 0.4, vol: 0.09, freq: 780, q: 0.45 }); }
function playUiClick() { tone(660, { type: 'triangle', dur: 0.09, vol: 0.05 }); }
function playFragment() {
  tone(1318.5, { dur: 0.5, vol: 0.07 });
  tone(1760, { dur: 0.7, vol: 0.05, delay: 0.09 });
}
function playDiscovery() {
  [523.25, 659.25, 783.99].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.9, vol: 0.06, delay: i * 0.13 }));
}
function playAnchorChime() {
  [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
    tone(f, { dur: 1.8, vol: 0.085, attack: 0.02, delay: i * 0.16 }));
  noiseBurst({ dur: 1.1, vol: 0.035, freq: 2400, q: 0.4 });
}
function playDialogueBlip() { tone(880, { type: 'triangle', dur: 0.07, vol: 0.03 }); }
function playDenied() { tone(196, { type: 'triangle', dur: 0.22, vol: 0.06, slideTo: 164 }); }

function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.85;
  return muted;
}
function isMuted() { return muted; }
