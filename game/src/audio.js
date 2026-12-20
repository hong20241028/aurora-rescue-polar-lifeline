// audio.js — synthesized WebAudio only: rotor thump and turbine whine that
// track collective, wind rush with airspeed, winch whirr, rescue chime,
// pad beeper and a soft aurora-night pad chord on the title screen.
let ctx = null, master = null, rotorOsc = null, rotorGain = null;
let windSrc = null, windGain = null, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { return; }
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);

  // Rotor: low saw through a slow amplitude chop.
  rotorOsc = ctx.createOscillator();
  rotorOsc.type = 'sawtooth';
  rotorOsc.frequency.value = 38;
  const rotorFilter = ctx.createBiquadFilter();
  rotorFilter.type = 'lowpass'; rotorFilter.frequency.value = 320;
  rotorGain = ctx.createGain(); rotorGain.gain.value = 0;
  const chop = ctx.createOscillator(); chop.frequency.value = 11;
  const chopGain = ctx.createGain(); chopGain.gain.value = 0.012;
  chop.connect(chopGain); chopGain.connect(rotorGain.gain);
  rotorOsc.connect(rotorFilter); rotorFilter.connect(rotorGain); rotorGain.connect(master);
  rotorOsc.start(); chop.start();

  // Wind: looped filtered noise.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  windSrc = ctx.createBufferSource(); windSrc.buffer = buf; windSrc.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
  windGain = ctx.createGain(); windGain.gain.value = 0;
  windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
  windSrc.start();
}

export function updateAudio(s, speed) {
  if (!ctx) return;
  const t = ctx.currentTime;
  rotorGain.gain.setTargetAtTime(s.rotor * 0.055, t, 0.1);
  rotorOsc.frequency.setTargetAtTime(30 + s.rotor * 22, t, 0.1);
  windGain.gain.setTargetAtTime(Math.min(0.09, speed * 0.0016), t, 0.15);
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  rescue() { tone(660, 0.18, 'sine', 0.14); tone(880, 0.28, 'sine', 0.14, 0.12); tone(1320, 0.4, 'sine', 0.1, 0.26); },
  deliver() { tone(523, 0.2, 'triangle', 0.16); tone(784, 0.34, 'triangle', 0.16, 0.14); },
  combo() { tone(990, 0.12, 'square', 0.05); tone(1480, 0.18, 'square', 0.05, 0.07); },
  warn() { tone(220, 0.22, 'square', 0.08); tone(220, 0.22, 'square', 0.08, 0.28); },
  thud() { tone(70, 0.35, 'sine', 0.3, 0, 38); },
  winch() { tone(1400, 0.5, 'sawtooth', 0.02, 0, 900); },
  title() { [262, 392, 494, 659].forEach((f, i) => tone(f, 1.6, 'sine', 0.05, i * 0.22)); },
};

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }
