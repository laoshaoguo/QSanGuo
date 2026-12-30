// Mini game audio. Prefers wx WebAudio; falls back to short tones via InnerAudioContext is not used
// because the original game synthesizes beeps. WebAudio is available in the harness and in
// current WeChat base libraries through wx.createWebAudioContext.
const MUTE_KEY = 'mengjiang_v25_mute';

export function createMiniAudio() {
  let muted = false;
  try { muted = globalThis.localStorage.getItem(MUTE_KEY) === '1'; } catch {}
  let ctx;
  let master;
  let bgmTimer = null;
  let bgmStep = 0;
  // Cheerful Chinese pentatonic melody (D major pentatonic: D4 E4 F#4 A4 B4 D5 E5 F#5 A5)
  const melody = [
    587.33, 659.25, 739.99, 880.0, 739.99, 659.25, 587.33, 0,
    440.0, 587.33, 659.25, 739.99, 659.25, 587.33, 440.0, 0,
    587.33, 739.99, 880.0, 987.77, 880.0, 739.99, 659.25, 587.33,
    493.88, 587.33, 659.25, 587.33, 440.0, 0, 587.33, 0
  ];
  const bass = [293.66, 0, 220.0, 0, 246.94, 0, 220.0, 0];

  function pluck(freq, dur, vol, type) {
    if (!ctx || muted || ctx.state !== 'running' || !freq) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function startBgm() {
    if (bgmTimer) return;
    bgmTimer = setInterval(() => {
      if (!ctx || muted || ctx.state !== 'running') return;
      const note = melody[bgmStep % melody.length];
      if (note) pluck(note, 0.32, 0.026, 'triangle');
      const b = bass[bgmStep % bass.length];
      if (b) pluck(b, 0.42, 0.018, 'sine');
      bgmStep = (bgmStep + 1) % melody.length;
    }, 340);
  }

  function ensure() {
    if (ctx) return ctx;
    if (typeof wx !== 'undefined' && wx.createWebAudioContext) ctx = wx.createWebAudioContext();
    else {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (!ctx) return null;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);
    return ctx;
  }

  function unlock() {
    const audio = ensure();
    if (audio && audio.state === 'suspended' && audio.resume) audio.resume();
    startBgm();
  }

  function beep(freq, dur, type, peak) {
    if (!ensure() || muted) return;
    if (ctx.state === 'suspended') return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak || 0.08, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(t + dur + 0.02);
  }

  function sweep(f0, f1, dur, type, peak, delay) {
    if (!ensure() || muted) return;
    if (ctx.state === 'suspended') return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + (delay || 0);
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak || 0.06, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock,
    muted() { return muted; },
    setMuted(value) {
      muted = !!value;
      try { globalThis.localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
      if (master) master.gain.value = muted ? 0 : 0.8;
      return muted;
    },
    toggle() { return this.setMuted(!muted); },
    shot(kind) {
      if (kind === 'fire') {
        sweep(170, 62, 0.19, 'sawtooth', 0.075);
        sweep(120, 48, 0.16, 'triangle', 0.06, 0.03);
      } else if (kind === 'ice') {
        sweep(145, 58, 0.22, 'sine', 0.095);
        sweep(290, 120, 0.1, 'triangle', 0.045);
      } else if (kind === 'lightning') {
        sweep(1240, 520, 0.065, 'sawtooth', 0.055);
        sweep(1520, 680, 0.07, 'square', 0.048, 0.045);
      } else if (kind === 'hero') {
        sweep(620, 260, 0.12, 'sawtooth', 0.065);
      } else {
        sweep(780, 340, 0.075, 'triangle', 0.055);
      }
    },
    hit(kind) {
      if (kind === 'fire') sweep(130, 48, 0.14, 'sawtooth', 0.065);
      else if (kind === 'lightning') sweep(960, 340, 0.06, 'square', 0.045);
      else if (kind === 'ice') sweep(460, 220, 0.08, 'sine', 0.045);
      else beep(210, 0.055, 'triangle', 0.045);
    },
    leak() { beep(110, 0.16, 'sawtooth', 0.06); },
    skill() { beep(880, 0.16, 'sawtooth', 0.07); },
    order() { beep(523, 0.12, 'square', 0.08); },
    roar() { beep(82, 0.28, 'sawtooth', 0.08); },
    win() { beep(660, 0.18, 'sine', 0.07); },
    victory() { beep(784, 0.2, 'triangle', 0.08); },
    defeat() { beep(196, 0.24, 'sine', 0.08); },
    tap() { beep(520, 0.05, 'sine', 0.04); }
  };
}
