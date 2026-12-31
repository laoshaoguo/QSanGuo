// Rich Chinese-themed PCM AudioBuffer sound engine for WeChat Mini Game & Web.
// Uses only createBuffer / createBufferSource / createGain so it works 100% on Android & iOS WeChat.
const MUTE_KEY = 'mengjiang_v25_mute';

export function createMiniAudio() {
  let muted = false;
  try { muted = globalThis.localStorage.getItem(MUTE_KEY) === '1'; } catch (_e) {}
  let ctx = null;
  let master = null;
  let bgmGain = null;
  let bgmSource = null;
  let bgmMode = 'home';
  let bgmPlayingMode = '';
  let sfxCache = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      if (typeof wx !== 'undefined' && wx.createWebAudioContext) ctx = wx.createWebAudioContext();
      else {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (!ctx) return null;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.36;
      bgmGain.connect(master);
    } catch (_e) {
      ctx = null;
    }
    return ctx;
  }

  function getSr() { return (ctx && ctx.sampleRate) || 22050; }

  function makeBuf(dur, fn) {
    const sr = getSr();
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const v = fn(i / sr, dur, i, sr);
      data[i] = v > 1 ? 1 : v < -1 ? -1 : v;
    }
    return buf;
  }

  function addPluck(data, sr, startTime, freq, dur, amp, bright) {
    if (!freq) return;
    const startIdx = Math.floor(startTime * sr);
    const count = Math.min(data.length - startIdx, Math.floor(dur * sr));
    if (count <= 0) return;
    const decay = bright ? 6.8 : 4.6;
    for (let i = 0; i < count; i++) {
      const t = i / sr;
      const env = (t < 0.006 ? t / 0.006 : 1) * Math.exp(-t * decay);
      const w = 2 * Math.PI * freq * t;
      const sig = Math.sin(w) * 0.62 + Math.sin(w * 2) * 0.26 + Math.sin(w * 3) * (bright ? 0.14 : 0.07);
      data[startIdx + i] += sig * env * amp;
    }
  }

  function addDrum(data, sr, startTime, f0, f1, dur, amp, snap) {
    const startIdx = Math.floor(startTime * sr);
    const count = Math.min(data.length - startIdx, Math.floor(dur * sr));
    if (count <= 0) return;
    let ph = 0;
    for (let i = 0; i < count; i++) {
      const t = i / sr;
      const p = t / dur;
      const freq = f0 * Math.pow(f1 / f0, Math.min(1, p * 2.2));
      ph += (2 * Math.PI * freq) / sr;
      const env = (t < 0.004 ? t / 0.004 : 1) * Math.exp(-t * (snap ? 14 : 8.5));
      const n = snap ? (Math.random() * 2 - 1) * Math.exp(-t * 45) * 0.35 : 0;
      data[startIdx + i] += (Math.sin(ph) * 0.85 + Math.sin(ph * 1.5) * 0.15 + n) * env * amp;
    }
  }

  function addHat(data, sr, startTime, dur, amp) {
    const startIdx = Math.floor(startTime * sr);
    const count = Math.min(data.length - startIdx, Math.floor(dur * sr));
    if (count <= 0) return;
    let prev = 0;
    for (let i = 0; i < count; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 38);
      const raw = Math.random() * 2 - 1;
      const hp = raw - prev * 0.85;
      prev = raw;
      data[startIdx + i] += hp * env * amp;
    }
  }

  function makeHomeBgm() {
    // Serene Chinese pentatonic guzheng & soft flute loop (11.52s)
    const step = 0.36;
    const mel = [
      587.33, 0, 659.25, 739.99, 880.0, 0, 739.99, 659.25,
      587.33, 440.0, 587.33, 0, 659.25, 739.99, 659.25, 0,
      880.0, 0, 987.77, 880.0, 739.99, 659.25, 587.33, 0,
      493.88, 587.33, 659.25, 587.33, 440.0, 0, 587.33, 0
    ];
    const bass = [293.66, 220.0, 246.94, 220.0, 293.66, 246.94, 220.0, 293.66];
    const sr = getSr();
    const len = Math.floor(sr * mel.length * step);
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < mel.length; i++) {
      if (mel[i]) addPluck(data, sr, i * step, mel[i], 0.52, 0.25, false);
      if (i % 4 === 0) addPluck(data, sr, i * step, bass[Math.floor(i / 4) % bass.length], 0.85, 0.22, false);
      if (i % 8 === 0) addDrum(data, sr, i * step, 120, 68, 0.22, 0.14, false);
    }
    return buf;
  }

  function makeBattleBgm() {
    // Energetic 132 BPM Three Kingdoms battle march: taiko drums + brisk pipa pentatonic + woodblock/cymbal (14.54s)
    const step = 0.227; // ~132 BPM eighth-note
    const mel = [
      // Phrase A: heroic rising theme
      587.33, 587.33, 739.99, 880.0, 987.77, 880.0, 739.99, 659.25,
      587.33, 659.25, 739.99, 587.33, 440.0, 0, 440.0, 587.33,
      // Phrase B: intense charge
      739.99, 739.99, 880.0, 1174.66, 987.77, 880.0, 739.99, 880.0,
      987.77, 880.0, 739.99, 659.25, 587.33, 0, 659.25, 739.99,
      // Phrase C: pipa gallop
      880.0, 880.0, 987.77, 880.0, 739.99, 739.99, 880.0, 739.99,
      659.25, 659.25, 739.99, 659.25, 587.33, 493.88, 440.0, 587.33,
      // Phrase D: triumphant cadence
      739.99, 880.0, 987.77, 1174.66, 1174.66, 987.77, 880.0, 739.99,
      659.25, 739.99, 880.0, 659.25, 587.33, 0, 0, 0
    ];
    const bassNotes = [146.83, 146.83, 110.0, 123.47, 146.83, 164.81, 110.0, 146.83];
    const sr = getSr();
    const len = Math.floor(sr * mel.length * step);
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    for (let i = 0; i < mel.length; i++) {
      const t = i * step;
      // Energetic Pipa main melody + octave accent on strong beats
      if (mel[i]) {
        addPluck(data, sr, t, mel[i], 0.3, 0.25, true);
        if (i % 4 === 0) addPluck(data, sr, t, mel[i] * 0.5, 0.32, 0.14, false);
      }
      // Driving Chinese war drum rhythm: BOOM - boom - ta - BOOM!
      const beat = i % 8;
      if (beat === 0) addDrum(data, sr, t, 138, 52, 0.24, 0.36, false);
      else if (beat === 3) addDrum(data, sr, t, 130, 56, 0.2, 0.28, false);
      else if (beat === 4) addDrum(data, sr, t, 195, 92, 0.14, 0.24, true);
      else if (beat === 6) addDrum(data, sr, t, 150, 60, 0.18, 0.22, false);
      // Crisp percussion / woodblock on off-beats
      if (i % 2 === 1) addHat(data, sr, t, 0.055, 0.09);
      // Deep battle bass pulse
      if (i % 8 === 0 || i % 8 === 4) {
        const b = bassNotes[Math.floor(i / 8) % bassNotes.length];
        addPluck(data, sr, t, b, 0.45, 0.24, false);
      }
    }
    // Soft clip limiter so battle BGM stays punchy and clean
    for (let i = 0; i < len; i++) {
      data[i] = Math.tanh(data[i] * 1.15) * 0.88;
    }
    return buf;
  }

  function buildCache() {
    if (sfxCache || !ctx) return;
    try {
      const sr = getSr();
      sfxCache = {
        // UI tap: crisp bamboo click
        tap: makeBuf(0.055, (t, d) => Math.sin(2 * Math.PI * (640 + t * 1800) * t) * Math.exp(-t * 48) * 0.24),
        // Arrow crossbow: taut string twang + airy zip
        shot_arrow: makeBuf(0.095, (t) => {
          const twang = Math.sin(2 * Math.PI * (520 - t * 2200) * t) * Math.exp(-t * 36) * 0.22;
          const zip = (Math.random() * 2 - 1) * Math.exp(-t * 28) * 0.14;
          return twang + zip;
        }),
        // Catapult fire: heavy wooden lever thump + low whoosh
        shot_fire: makeBuf(0.24, (t) => {
          const creak = Math.sin(2 * Math.PI * (145 + t * 180) * t) * Math.exp(-t * 14) * 0.26;
          const whoosh = (Math.random() * 2 - 1) * Math.sin(Math.min(1, t / 0.24) * Math.PI) * 0.22;
          return creak + whoosh;
        }),
        // War drum (ice): deep resonant drum strike + shimmering ring
        shot_ice: makeBuf(0.28, (t) => {
          const f = 148 * Math.exp(-t * 7) + 54;
          const boom = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 9.5) * 0.42;
          const chime = Math.sin(2 * Math.PI * 880 * t) * Math.exp(-t * 18) * 0.11;
          return boom + chime;
        }),
        // Zhuge repeating crossbow (lightning): snappy triple mechanical burst + electric zing
        shot_lightning: makeBuf(0.16, (t) => {
          const click = (t < 0.03 || (t > 0.045 && t < 0.075) || (t > 0.09 && t < 0.12)) ? 1 : 0.25;
          const zap = Math.sin(2 * Math.PI * (1350 - t * 4200) * t) * 0.2 + ((Math.sin(2 * Math.PI * 2400 * t) > 0 ? 1 : -1) * 0.07);
          return zap * click * Math.exp(-t * 14);
        }),
        // Hero weapon slash
        shot_hero: makeBuf(0.18, (t) => {
          const swoop = Math.sin(2 * Math.PI * (760 * Math.exp(-t * 6)) * t) * Math.exp(-t * 14) * 0.28;
          const air = (Math.random() * 2 - 1) * Math.exp(-t * 22) * 0.15;
          return swoop + air;
        }),
        // Impacts (harmonious, non-fatiguing)
        hit_arrow: makeBuf(0.055, (t) => Math.sin(2 * Math.PI * (280 - t * 1400) * t) * Math.exp(-t * 45) * 0.2),
        hit_fire: makeBuf(0.26, (t) => {
          const boom = Math.sin(2 * Math.PI * (96 * Math.exp(-t * 6) + 36) * t) * Math.exp(-t * 8) * 0.42;
          const crackle = (Math.random() * 2 - 1) * Math.exp(-t * 16) * 0.24;
          return boom + crackle;
        }),
        hit_ice: makeBuf(0.13, (t) => (Math.sin(2 * Math.PI * 1046.5 * t) * 0.16 + Math.sin(2 * Math.PI * 1567.98 * t) * 0.12) * Math.exp(-t * 22)),
        hit_lightning: makeBuf(0.11, (t) => (Math.sin(2 * Math.PI * (1180 - t * 5000) * t) * 0.18 + (Math.random() * 2 - 1) * 0.12) * Math.exp(-t * 26)),
        // Critical hit: gleaming metallic ping!
        crit: makeBuf(0.18, (t) => (Math.sin(2 * Math.PI * 1174.66 * t) * 0.22 + Math.sin(2 * Math.PI * 1760 * t) * 0.18) * Math.exp(-t * 16)),
        // Coin pickup: bright dual chime
        coin: makeBuf(0.22, (t) => {
          const a = Math.sin(2 * Math.PI * 1318.5 * t) * Math.exp(-t * 24) * 0.22;
          const b = t > 0.055 ? Math.sin(2 * Math.PI * 1760 * (t - 0.055)) * Math.exp(-(t - 0.055) * 18) * 0.26 : 0;
          return a + b;
        }),
        // Tower build: solid wood-stone thud + chime
        build: makeBuf(0.18, (t) => {
          const thud = Math.sin(2 * Math.PI * (170 * Math.exp(-t * 12) + 60) * t) * Math.exp(-t * 18) * 0.34;
          const ping = t > 0.04 ? Math.sin(2 * Math.PI * 659.25 * (t - 0.04)) * Math.exp(-(t - 0.04) * 20) * 0.2 : 0;
          return thud + ping;
        }),
        // Upgrade: ascending golden pentatonic arpeggio
        upgrade: makeBuf(0.36, (t) => {
          let out = 0;
          const notes = [587.33, 739.99, 880.0, 1174.66];
          for (let k = 0; k < notes.length; k++) {
            const dt = t - k * 0.06;
            if (dt > 0) out += Math.sin(2 * Math.PI * notes[k] * dt) * Math.exp(-dt * 14) * 0.2;
          }
          return out;
        }),
        // Boss arrival war horn
        boss: makeBuf(0.75, (t, d) => {
          const env = (t < 0.09 ? t / 0.09 : 1) * Math.pow(Math.max(0, 1 - t / d), 1.1);
          const f = 146.83 * (1 + Math.sin(t * 7) * 0.012);
          return (Math.sin(2 * Math.PI * f * t) * 0.55 + Math.sin(2 * Math.PI * f * 2 * t) * 0.3 + Math.sin(2 * Math.PI * f * 3 * t) * 0.15) * env * 0.42;
        }),
        // Gate breach thud
        leak: makeBuf(0.32, (t) => {
          const impact = Math.sin(2 * Math.PI * (115 * Math.exp(-t * 7) + 42) * t) * Math.exp(-t * 7.5) * 0.44;
          const crash = (Math.random() * 2 - 1) * Math.exp(-t * 14) * 0.24;
          return impact + crash;
        }),
        // Hero ultimate slash
        skill: makeBuf(0.42, (t) => {
          const blade = Math.sin(2 * Math.PI * (980 * Math.exp(-t * 3.8) + 220) * t) * Math.exp(-t * 6.5) * 0.34;
          const ring = Math.sin(2 * Math.PI * 1480 * t) * Math.exp(-t * 9) * 0.16;
          return blade + ring;
        }),
        // Focus order bronze gong
        order: makeBuf(0.38, (t) => (Math.sin(2 * Math.PI * 523.25 * t) * 0.24 + Math.sin(2 * Math.PI * 783.99 * t) * 0.22 + Math.sin(2 * Math.PI * 1046.5 * t) * 0.16) * Math.exp(-t * 8)),
        // Zhang Fei roar
        roar: makeBuf(0.45, (t) => (Math.sin(2 * Math.PI * (98 - t * 60) * t) * 0.35 + (Math.random() * 2 - 1) * 0.24) * Math.exp(-t * 5.2)),
        // Victory heroic 5-note Chinese fanfare
        victory: makeBuf(0.95, (t) => {
          const notes = [[0, 587.33], [0.11, 739.99], [0.22, 880.0], [0.34, 1174.66], [0.46, 1479.98]];
          let out = 0;
          for (let k = 0; k < notes.length; k++) {
            const dt = t - notes[k][0];
            if (dt > 0) out += (Math.sin(2 * Math.PI * notes[k][1] * dt) * 0.7 + Math.sin(2 * Math.PI * notes[k][1] * 2 * dt) * 0.25) * Math.exp(-dt * 4.2) * 0.24;
          }
          return out;
        }),
        // Defeat deep solemn gong
        defeat: makeBuf(0.95, (t) => {
          const gong = Math.sin(2 * Math.PI * 146.83 * t) * 0.36 + Math.sin(2 * Math.PI * 185.0 * t) * 0.24 + Math.sin(2 * Math.PI * 220.0 * t) * 0.2;
          return gong * Math.exp(-t * 2.6);
        }),
        bgm_home: makeHomeBgm(),
        bgm_battle: makeBattleBgm()
      };
      void sr;
    } catch (_e) {
      sfxCache = null;
    }
  }

  function playKey(key, rate) {
    if (muted || !ensure()) return;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    buildCache();
    if (!sfxCache || !sfxCache[key]) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = sfxCache[key];
      if (rate && src.playbackRate) src.playbackRate.value = rate;
      src.connect(master);
      src.start(0);
    } catch (_e) {}
  }

  function startBgm(mode) {
    const targetMode = mode || bgmMode || 'home';
    if (!ensure()) return;
    buildCache();
    const bufKey = targetMode === 'battle' ? 'bgm_battle' : 'bgm_home';
    if (!sfxCache || !sfxCache[bufKey]) return;
    if (bgmSource && bgmPlayingMode === targetMode) return;
    stopBgm();
    bgmMode = targetMode;
    try {
      const src = ctx.createBufferSource();
      src.buffer = sfxCache[bufKey];
      src.loop = true;
      src.connect(bgmGain);
      if (bgmGain) bgmGain.gain.value = targetMode === 'battle' ? 0.44 : 0.3;
      src.start(0);
      bgmSource = src;
      bgmPlayingMode = targetMode;
    } catch (_e) {}
  }

  function stopBgm() {
    if (!bgmSource) return;
    try { bgmSource.stop(0); } catch (_e) {}
    try { bgmSource.disconnect(); } catch (_e) {}
    bgmSource = null;
    bgmPlayingMode = '';
  }

  function setBgmMode(mode) {
    const next = mode === 'battle' ? 'battle' : 'home';
    bgmMode = next;
    if (bgmSource && bgmPlayingMode === next) return;
    if (ctx && !muted) startBgm(next);
  }

  function unlock() {
    if (typeof wx !== 'undefined' && wx.setInnerAudioOption) {
      try { wx.setInnerAudioOption({ obeyMuteSwitch: false }); } catch (_e) {}
    }
    const a = ensure();
    if (a && a.state === 'suspended' && a.resume) {
      try { a.resume(); } catch (_e) {}
    }
    startBgm(bgmMode);
  }

  return {
    unlock,
    setBgmMode,
    muted() { return muted; },
    setMuted(value) {
      muted = !!value;
      try { globalThis.localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (_e) {}
      if (master) master.gain.value = muted ? 0 : 0.9;
      if (!muted) unlock();
      return muted;
    },
    toggle() { return this.setMuted(!muted); },
    shot(kind) {
      if (kind === 'fire') playKey('shot_fire');
      else if (kind === 'ice') playKey('shot_ice');
      else if (kind === 'lightning') playKey('shot_lightning');
      else if (kind === 'hero') playKey('shot_hero');
      else playKey('shot_arrow');
    },
    hit(kind) {
      if (kind === 'fire') playKey('hit_fire');
      else if (kind === 'lightning') playKey('hit_lightning');
      else if (kind === 'ice') playKey('hit_ice');
      else playKey('hit_arrow');
    },
    crit() { playKey('crit'); },
    coin(combo) {
      const rate = Math.min(1.45, 1 + Math.max(0, (combo || 1) - 1) * 0.045);
      playKey('coin', rate);
    },
    build() { playKey('build'); },
    upgrade() { playKey('upgrade'); },
    boss() { playKey('boss'); },
    leak() { playKey('leak'); },
    skill() { playKey('skill'); },
    order() { playKey('order'); },
    roar() { playKey('roar'); },
    win() { playKey('victory'); },
    victory() { playKey('victory'); },
    defeat() { playKey('defeat'); },
    tap() { playKey('tap'); }
  };
}
