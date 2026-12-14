const MUTE_KEY = 'mengjiang_v25_mute';

export function createAudio(storage) {
  let muted = false;
  try { muted = storage()?.getItem(MUTE_KEY) === '1'; } catch {}
  let ctx, master, bed, noiseBuf, capture, recorder, sink, recorded;
  const last = {};
  const heard = [];
  function mark(name) { heard.push(name); if (heard.length>48) heard.shift(); }

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : .9;
    master.connect(ctx.destination);
    return ctx;
  }

  function now() { return ctx.currentTime; }

  function gain(peak, dur) {
    const g = ctx.createGain();
    const t = now();
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + .012);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    g.connect(master);
    window.setTimeout(() => { try { g.disconnect(); } catch {} }, (dur + .05) * 1000);
    return g;
  }

  function tone(freq, dur, type, peak, slide) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now());
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), now() + dur);
    osc.connect(gain(peak, dur));
    osc.start();
    osc.stop(now() + dur + .02);
  }

  function noise(dur, peak, freq, q) {
    if (!ctx) return;
    if (!noiseBuf) {
      const len = Math.floor(ctx.sampleRate * .5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    src.connect(filter);
    filter.connect(gain(peak, dur));
    src.start();
    src.stop(now() + dur);
  }

  function ready(kind, gap) {
    if (!ensure() || muted) return false;
    if (ctx.state === 'suspended') return false;
    const t = performance.now();
    if (gap && last[kind] && t - last[kind] < gap) return false;
    last[kind] = t;
    return true;
  }

  function bedOn(on) {
    if (!ensure() || muted || ctx.state === 'suspended') {
      if (bed && !on) stopBed();
      return;
    }
    if (on && !bed) {
      const g = ctx.createGain();
      g.gain.value = .007;
      g.connect(master);
      const low = ctx.createOscillator();
      const high = ctx.createOscillator();
      low.type = 'sine';
      high.type = 'triangle';
      low.frequency.value = 174.6;
      high.frequency.value = 261.6;
      low.connect(g);
      high.connect(g);
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = .12;
      depth.gain.value = .002;
      lfo.connect(depth);
      depth.connect(g.gain);
      low.start(); high.start(); lfo.start();
      bed = {g, low, high, lfo};
    } else if (!on) stopBed();
  }

  function stopBed() {
    if (!bed) return;
    try { bed.low.stop(); bed.high.stop(); bed.lfo.stop(); bed.g.disconnect(); } catch {}
    bed = null;
  }

  return {
    get muted() { return muted; },
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume();
    },
    setMuted(value) {
      muted = !!value;
      if (master) master.gain.setTargetAtTime(muted ? 0 : .9, master.context.currentTime, .02);
      if (muted) stopBed();
      try { storage()?.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
    },
    ambience: bedOn,
    shot(type) {
      if (!ready('shot:'+type, type === 'arrow' ? 45 : 70)) return;
      mark(type==='arrow' ? 'arrow' : type);
      if (type === 'fire') { noise(.1, .22, 180, .7); tone(96, .12, 'sine', .18, 60); }
      else if (type === 'lightning') { tone(520, .08, 'square', .11, 180); noise(.05, .1, 1800, 2); }
      else if (type === 'ice') { tone(1568, .14, 'sine', .08); tone(2093, .1, 'sine', .05); }
      else if (type === 'hero') tone(740, .05, 'triangle', .06);
      else { noise(.035, .12, 2400, 1.4); tone(1040, .06, 'triangle', .14, 620); }
    },
    skill() {
      if (!ready('skill', 200)) return;
      mark('skill');
      noise(.12, .16, 900, .6);
      tone(880, .16, 'sawtooth', .07, 440);
      window.setTimeout(() => { if (!muted && ctx) tone(587, .18, 'triangle', .08); }, 90);
    },
    order() {
      if (!ready('order', 200)) return;
      mark('order');
      tone(523, .12, 'square', .1);
      window.setTimeout(() => { if (!muted && ctx) tone(784, .16, 'square', .1); }, 90);
    },
    roar() {
      if (!ready('roar', 250)) return;
      mark('roar');
      noise(.38, .22, 140, .5);
      tone(82, .32, 'sawtooth', .08, 48);
    },
    hit() {
      if (!ready('hit', 80)) return;
      mark('hit');
      noise(.03, .1, 2200, 1.2);
    },
    leak(boss) {
      if (!ready('leak', 140)) return;
      mark(boss ? 'leak-boss' : 'leak');
      tone(boss ? 110 : 196, .22, 'sine', boss ? .2 : .12, 55);
      noise(.08, boss ? .12 : .06, 240, .8);
    },
    heard() { return heard.slice(); },
    recordStart() {
      const c = ensure();
      if (!c || !master) return false;
      recorded = [];
      recorder = c.createScriptProcessor(2048, 1, 1);
      sink = c.createGain();
      sink.gain.value = 0;
      master.connect(recorder);
      recorder.connect(sink);
      sink.connect(c.destination);
      recorder.onaudioprocess = event => recorded.push(Float32Array.from(event.inputBuffer.getChannelData(0)));
      return c.state;
    },
    recordStop() {
      if (recorder) { try { recorder.disconnect(); sink.disconnect(); } catch {} recorder = null; }
      if (!recorded?.length || !ctx) return null;
      const total = recorded.reduce((n, chunk) => n + chunk.length, 0);
      const pcm = new Float32Array(total);
      let offset = 0;
      for (const chunk of recorded) { pcm.set(chunk, offset); offset += chunk.length; }
      const rate = ctx.sampleRate;
      const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
      const text = (at, value) => { for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i)); };
      text(0, 'RIFF'); view.setUint32(4, 36 + pcm.length * 2, true); text(8, 'WAVEfmt ');
      view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
      text(36, 'data'); view.setUint32(40, pcm.length * 2, true);
      for (let i = 0; i < pcm.length; i++) {
        const sample = Math.max(-1, Math.min(1, pcm[i]));
        view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      }
      let binary = '';
      const bytes = new Uint8Array(view.buffer);
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(binary);
    },
    output() {
      if (!ensure() || !master) return null;
      if (!capture) {
        capture = ctx.createMediaStreamDestination();
        master.connect(capture);
      }
      return capture.stream;
    },
    victory() {
      if (!ready('end', 400)) return;
      mark('victory');
      [523, 659, 784, 1046].forEach((freq, i) => window.setTimeout(() => { if (!muted && ctx) tone(freq, .16, 'triangle', .1); }, i * 110));
    },
    defeat() {
      if (!ready('end', 400)) return;
      mark('defeat');
      [392, 311, 196].forEach((freq, i) => window.setTimeout(() => { if (!muted && ctx) tone(freq, .2, 'sine', .1); }, i * 150));
    }
  };
}
