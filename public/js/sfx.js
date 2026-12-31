/**
 * SFX / ambient audio for Durak.
 * WebAudio only (no external assets). No autoplay before user interaction.
 */
let ctx = null;
let master = null;
let ambient = null;
let unlocked = false;
let muted = localStorage.getItem('durak_muted') === '1';
let getSettings = () => ({ soundVolume: 70, musicVolume: 0 });

export function initSfx(opts = {}) {
  if (typeof opts.getSettings === 'function') getSettings = opts.getSettings;
  // Unlock on first user gesture (browser autoplay policy).
  const unlock = () => {
    ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    unlocked = true;
    syncAmbient();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
    window.removeEventListener('touchstart', unlock);
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
  window.addEventListener('touchstart', unlock, { passive: true });
}

function ensure() {
  if (ctx) return ctx;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  ctx = new Ctx();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ctx.destination);
  return ctx;
}

function settings() {
  const s = getSettings() || {};
  return {
    sfx: Math.max(0, Math.min(1, (Number(s.soundVolume) || 0) / 100)),
    music: Math.max(0, Math.min(1, (Number(s.musicVolume) || 0) / 100)),
  };
}

function sfxVol() {
  const { sfx } = settings();
  return muted ? 0 : sfx;
}
function musicVol() {
  const { music } = settings();
  return muted ? 0 : music;
}

export function setMuted(v) {
  muted = !!v;
  localStorage.setItem('durak_muted', muted ? '1' : '0');
  if (master && ctx) {
    master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03);
  }
  syncAmbient();
  return muted;
}
export function toggleMuted() { return setMuted(!muted); }
export function isMuted() { return muted; }

export function onSettingsChanged() { syncAmbient(); }

function now() { ensure(); return ctx ? ctx.currentTime : 0; }

function tone({ freq = 440, endFreq, type = 'sine', dur = 0.12, gain = 0.08, when = 0, attack = 0.01, release = 0.06, pan = 0, detune = 0 }) {
  if (!ensure() || !ctx || !master) return;
  const vol = sfxVol();
  if (vol <= 0) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  osc.type = type;
  osc.frequency.setValueAtTime(freq * (1 + (Math.random() - 0.5) * 0.02), t0);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
  if (detune) osc.detune.value = detune;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain * vol), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  if (panner) { panner.pan.value = pan; g.connect(panner); panner.connect(master); } else { g.connect(master); }
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.12, gain = 0.06, when = 0, lp = 1800, hp = 120, attack = 0.008, release = 0.1, pan = 0 }) {
  if (!ensure() || !ctx || !master) return;
  const vol = sfxVol();
  if (vol <= 0) return;
  const t0 = ctx.currentTime + when;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const g = ctx.createGain();
  const lpf = ctx.createBiquadFilter();
  const hpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass'; lpf.frequency.setValueAtTime(lp, t0); lpf.frequency.exponentialRampToValueAtTime(Math.max(200, lp * 0.45), t0 + dur);
  hpf.type = 'highpass'; hpf.frequency.value = hp;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain * vol), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  src.connect(hpf); hpf.connect(lpf); lpf.connect(g);
  if (p) { p.pan.value = pan; g.connect(p); p.connect(master); } else { g.connect(master); }
  src.start(t0); src.stop(t0 + dur + 0.02);
}

export function play(name = 'play') {
  if (!ensure() || sfxVol() <= 0) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  switch (name) {
    case 'play': // card placed on table
      noise({ dur: 0.11, gain: 0.085, lp: 2600, hp: 350, attack: 0.002, release: 0.1 });
      noise({ dur: 0.16, gain: 0.03, lp: 900, hp: 120, attack: 0.01, release: 0.16, when: 0.01 });
      tone({ freq: 150, endFreq: 75, type: 'triangle', dur: 0.1, gain: 0.045, attack: 0.006 });
      break;
    case 'slide': // card sliding
      noise({ dur: 0.18, gain: 0.035, lp: 1400, hp: 500, attack: 0.02, release: 0.16 });
      tone({ freq: 260, endFreq: 180, type: 'triangle', dur: 0.1, gain: 0.015, attack: 0.02 });
      break;
    case 'defend':
      noise({ dur: 0.1, gain: 0.06, lp: 2600, hp: 350, attack: 0.003 });
      tone({ freq: 640, endFreq: 320, type: 'sine', dur: 0.11, gain: 0.05, attack: 0.005 });
      tone({ freq: 980, endFreq: 520, type: 'sine', dur: 0.06, gain: 0.018, when: 0.01, attack: 0.003 });
      break;
    case 'take':
      [0, 0.07, 0.14].forEach((when, i) => {
        noise({ dur: 0.12, gain: 0.045 - i * 0.008, lp: 1600 - i * 150, hp: 180, when, attack: 0.01 });
        tone({ freq: 170 - i * 18, endFreq: 80, type: 'triangle', dur: 0.1, gain: 0.03, when });
      });
      break;
    case 'deal':
      noise({ dur: 0.08, gain: 0.055, lp: 3200, hp: 700, attack: 0.001, release: 0.07 });
      tone({ freq: 320 + Math.random()*60, endFreq: 180, type: 'triangle', dur: 0.05, gain: 0.014, attack: 0.002 });
      break;
    case 'draw':
      noise({ dur: 0.1, gain: 0.05, lp: 2400, hp: 500, attack: 0.003, release: 0.1 });
      tone({ freq: 260 + Math.random()*40, endFreq: 160, type: 'triangle', dur: 0.07, gain: 0.016, attack: 0.004 });
      break;
    case 'shuffle':
      [0, 0.05, 0.1, 0.16, 0.22].forEach((when, i) => {
        noise({ dur: 0.06, gain: 0.03 - i * 0.003, lp: 2400 - i * 100, hp: 700, when, attack: 0.002, release: 0.05, pan: (i - 2) * 0.08 });
      });
      break;
    case 'pass':
      tone({ freq: 420, endFreq: 260, type: 'sine', dur: 0.16, gain: 0.035, attack: 0.01 });
      noise({ dur: 0.08, gain: 0.015, lp: 1200, hp: 300, attack: 0.01 });
      break;
    case 'click':
      tone({ freq: 720, endFreq: 420, type: 'sine', dur: 0.04, gain: 0.025, attack: 0.002, release: 0.03 });
      break;
    case 'turn':
      tone({ freq: 520, endFreq: 780, type: 'sine', dur: 0.12, gain: 0.03, attack: 0.01 });
      tone({ freq: 780, endFreq: 1040, type: 'sine', dur: 0.1, gain: 0.02, when: 0.08, attack: 0.01 });
      break;
    case 'start':
      [330, 440, 554].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.18, gain: 0.028, when: i * 0.07, attack: 0.01 }));
      noise({ dur: 0.2, gain: 0.02, lp: 1600, hp: 300, when: 0.02 });
      break;
    case 'win':
      [440, 554, 659, 880].forEach((f, i) => tone({ freq: f, type: 'sine', dur: 0.28, gain: 0.04, when: i * 0.09, attack: 0.01, release: 0.18 }));
      [880, 1108].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.35, gain: 0.012, when: 0.36 + i * 0.08, attack: 0.02 }));
      break;
    case 'lose':
      [280, 220, 165].forEach((f, i) => tone({ freq: f, endFreq: f * 0.85, type: 'triangle', dur: 0.28, gain: 0.03, when: i * 0.1, attack: 0.01 }));
      break;
    case 'error':
      tone({ freq: 180, endFreq: 120, type: 'sawtooth', dur: 0.12, gain: 0.03, attack: 0.005 });
      break;
    default:
      noise({ dur: 0.1, gain: 0.04, lp: 1800, hp: 250 });
  }
}

export function playSequence(name, count = 3, gap = 0.085) {
  for (let i = 0; i < count; i++) setTimeout(() => play(name), i * gap * 1000);
}

// ---------- Ambient music (very quiet, optional) ----------
function syncAmbient() {
  const vol = musicVol();
  if (!unlocked || !ensure() || !ctx) return;
  if (vol <= 0 || muted) {
    stopAmbient();
    return;
  }
  startAmbient(vol);
}

function startAmbient(vol) {
  // ambient disabled (user request: remove humming)
  stopAmbient();
  return;
  if (!ctx || !master) return;
  if (ambient) {
    ambient.gain.gain.setTargetAtTime(Math.min(0.05, vol * 0.06), ctx.currentTime, 0.3);
    return;
  }
  const gain = ctx.createGain();
  gain.gain.value = 0.0001;
  gain.connect(master);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  filter.connect(gain);

  const notes = [130.81, 164.81, 196, 246.94]; // C3 E3 G3 B3
  const oscs = notes.map((f, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = i % 2 === 0 ? 'sine' : 'triangle';
    o.frequency.value = f;
    o.detune.value = (i - 1.5) * 4;
    g.gain.value = 0.0001;
    o.connect(g); g.connect(filter);
    o.start();
    // slow swell
    const t = ctx.currentTime;
    g.gain.setTargetAtTime(0.18 / notes.length, t + i * 0.4, 1.2);
    return { o, g };
  });

  // subtle LFO on filter
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.type = 'sine'; lfo.frequency.value = 0.08;
  lfoGain.gain.value = 120;
  lfo.connect(lfoGain); lfoGain.connect(filter.frequency);
  lfo.start();

  ambient = { gain, filter, oscs, lfo, lfoGain };
  gain.gain.setTargetAtTime(Math.min(0.05, vol * 0.06), ctx.currentTime, 1.2);
}

function stopAmbient() {
  if (!ambient || !ctx) return;
  const { gain, oscs, lfo } = ambient;
  gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
  const old = ambient;
  ambient = null;
  setTimeout(() => {
    try { old.oscs.forEach(({ o }) => o.stop()); old.lfo.stop(); } catch {}
  }, 800);
}
