// Mini game audio using PCM AudioBuffers + BufferSource.
// WeChat's wx.createWebAudioContext() supports createBuffer / createBufferSource on iOS & Android
// real devices (whereas createOscillator is unsupported on mobile WeChat).
const MUTE_KEY = 'mengjiang_v25_mute';

export function createMiniAudio() {
  let muted = false;
  try { muted = globalThis.localStorage.getItem(MUTE_KEY) === '1'; } catch (_e) {}
  let ctx = null;
  let master = null;
  let bgmGain = null;
  let bgmSource = null;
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
      master.gain.value = muted ? 0 : 0.85;
      master.connect(ctx.destination);
      bgmGain = ctx.createGain();
      bgmGain.gain.value = 0.24;
      bgmGain.connect(master);
    } catch (_e) {
      ctx = null;
    }
    return ctx;
  }

  function makeBuf(dur, renderSample) {
    const sr = (ctx && ctx.sampleRate) || 22050;
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = renderSample(i / sr, dur, i);
    }
    return buf;
  }

  function makeSweep(f0, f1, dur, wave, vol) {
    let phase = 0;
    const sr = (ctx && ctx.sampleRate) || 22050;
    return makeBuf(dur, (t) => {
      const p = t / dur;
      const freq = f0 * Math.pow(Math.max(20, f1) / Math.max(20, f0), p);
      phase += (2 * Math.PI * freq) / sr;
      const env = (t < 0.008 ? t / 0.008 : 1) * Math.pow(Math.max(0, 1 - p), 1.45);
      let s = Math.sin(phase);
      if (wave === 'triangle') s = (2 / Math.PI) * Math.asin(Math.sin(phase));
      else if (wave === 'square') s = Math.sin(phase) >= 0 ? 0.7 : -0.7;
      else if (wave === 'saw') s = ((phase / Math.PI) % 2) - 1;
      else if (wave === 'noise') s = (Math.random() * 2 - 1) * 0.75 + Math.sin(phase) * 0.45;
      return s * env * vol;
    });
  }

  function makeChord(freqs, dur, vol) {
    return makeBuf(dur, (t) => {
      const p = t / dur;
      const env = (t < 0.015 ? t / 0.015 : 1) * Math.pow(Math.max(0, 1 - p), 1.3);
      let sum = 0;
      for (let k = 0; k < freqs.length; k++) {
        const w = 2 * Math.PI * freqs[k] * t;
        sum += Math.sin(w) * 0.65 + Math.sin(w * 2) * 0.25;
      }
      return (sum / freqs.length) * env * vol;
    });
  }

  function makeBgmBuffer() {
    // 10.88s cheerful Chinese D-major pentatonic guzheng/pipa loop (32 eighth-notes at 0.34s)
    const step = 0.34;
    const melody = [
      587.33, 659.25, 739.99, 880.0, 739.99, 659.25, 587.33, 0,
      440.0, 587.33, 659.25, 739.99, 659.25, 587.33, 440.0, 0,
      587.33, 739.99, 880.0, 987.77, 880.0, 739.99, 659.25, 587.33,
      493.88, 587.33, 659.25, 587.33, 440.0, 0, 587.33, 0
    ];
    const bass = [293.66, 0, 220.0, 0, 246.94, 0, 220.0, 0];
    const totalDur = melody.length * step;
    const sr = (ctx && ctx.sampleRate) || 22050;
    const len = Math.floor(sr * totalDur);
    const buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    function addPluck(startTime, freq, dur, amp) {
      if (!freq) return;
      const startIdx = Math.floor(startTime * sr);
      const count = Math.min(len - startIdx, Math.floor(dur * sr));
      for (let i = 0; i < count; i++) {
        const t = i / sr;
        const env = (t < 0.009 ? t / 0.009 : 1) * Math.exp(-t * 5.2);
        const w = 2 * Math.PI * freq * t;
        const sig = Math.sin(w) * 0.68 + Math.sin(w * 2) * 0.24 + Math.sin(w * 3) * 0.08;
        data[startIdx + i] += sig * env * amp;
      }
    }

    for (let i = 0; i < melody.length; i++) {
      addPluck(i * step, melody[i], 0.42, 0.28);
      if (i % 4 === 0) addPluck(i * step, bass[(i / 4) % bass.length], 0.65, 0.22);
    }
    return buf;
  }

  function buildCache() {
    if (sfxCache || !ctx) return;
    try {
      sfxCache = {
        tap: makeSweep(560, 740, 0.06, 'triangle', 0.22),
        shot_arrow: makeSweep(860, 340, 0.08, 'triangle', 0.24),
        shot_fire: makeSweep(190, 56, 0.22, 'noise', 0.34),
        shot_ice: makeSweep(155, 58, 0.24, 'sine', 0.38),
        shot_lightning: makeSweep(1480, 480, 0.11, 'square', 0.2),
        shot_hero: makeSweep(680, 240, 0.15, 'saw', 0.26),
        hit_fire: makeSweep(140, 44, 0.18, 'noise', 0.3),
        hit_lightning: makeSweep(980, 320, 0.08, 'square', 0.18),
        hit_ice: makeSweep(520, 210, 0.1, 'sine', 0.22),
        hit_arrow: makeSweep(260, 140, 0.06, 'triangle', 0.2),
        leak: makeSweep(140, 62, 0.24, 'saw', 0.32),
        skill: makeSweep(920, 280, 0.28, 'saw', 0.32),
        order: makeChord([523.25, 659.25, 783.99], 0.22, 0.28),
        roar: makeSweep(110, 46, 0.36, 'noise', 0.36),
        victory: makeChord([587.33, 739.99, 880.0, 1174.66], 0.55, 0.34),
        defeat: makeChord([220.0, 261.63, 311.13], 0.65, 0.34),
        bgm: makeBgmBuffer()
      };
    } catch (_e) {
      sfxCache = null;
    }
  }

  function playKey(key) {
    if (muted || !ensure()) return;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    buildCache();
    if (!sfxCache || !sfxCache[key]) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = sfxCache[key];
      src.connect(master);
      src.start(0);
    } catch (_e) {}
  }

  function startBgm() {
    if (bgmSource || !ensure()) return;
    buildCache();
    if (!sfxCache || !sfxCache.bgm) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = sfxCache.bgm;
      src.loop = true;
      src.connect(bgmGain);
      src.start(0);
      bgmSource = src;
    } catch (_e) {}
  }

  function unlock() {
    if (typeof wx !== 'undefined' && wx.setInnerAudioOption) {
      try { wx.setInnerAudioOption({ obeyMuteSwitch: false }); } catch (_e) {}
    }
    const a = ensure();
    if (a && a.state === 'suspended' && a.resume) {
      try { a.resume(); } catch (_e) {}
    }
    startBgm();
  }

  return {
    unlock,
    muted() { return muted; },
    setMuted(value) {
      muted = !!value;
      try { globalThis.localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (_e) {}
      if (master) master.gain.value = muted ? 0 : 0.85;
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
