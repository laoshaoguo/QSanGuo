// WeChat mini game adapter. Loaded before the game bundle.
// Provides the browser objects Three.js and the copied battlefield still touch,
// and routes storage, audio, ads and share through wx.
(function (root) {
  const isWx = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
  const screen = isWx ? wx.createCanvas() : (root.__MG_SCREEN || null);
  if (!screen) throw new Error('mini game screen canvas missing');

  const info = isWx && wx.getSystemInfoSync ? wx.getSystemInfoSync() : {
    windowWidth: screen.clientWidth || 390,
    windowHeight: screen.clientHeight || 844,
    pixelRatio: root.devicePixelRatio || 1
  };

  function makeCanvas(width, height) {
    const canvas = isWx ? wx.createCanvas() : root.document.createElement('canvas');
    if (width) canvas.width = width;
    if (height) canvas.height = height;
    return canvas;
  }

  // First wx.createCanvas is the on-screen canvas. Extra canvases are offscreen.
  const glCanvas = makeCanvas(Math.floor((info.windowWidth || 390) * (info.pixelRatio || 1)), Math.floor((info.windowHeight || 844) * (info.pixelRatio || 1)));
  glCanvas.clientWidth = info.windowWidth || 390;
  glCanvas.clientHeight = info.windowHeight || 844;

  const listeners = new Map();
  function addListener(target, type, fn) {
    if (!listeners.has(target)) listeners.set(target, {});
    const bag = listeners.get(target);
    (bag[type] ||= []).push(fn);
  }
  function emit(target, type, event) {
    const bag = listeners.get(target);
    if (!bag || !bag[type]) return;
    for (const fn of bag[type].slice()) fn(event);
  }

  glCanvas.addEventListener = (type, fn) => addListener(glCanvas, type, fn);
  glCanvas.removeEventListener = () => {};
  glCanvas.getBoundingClientRect = () => ({
    left: 0, top: 0, width: glCanvas.clientWidth, height: glCanvas.clientHeight,
    right: glCanvas.clientWidth, bottom: glCanvas.clientHeight
  });
  glCanvas.setPointerCapture = () => {};

  const nodes = new Map();
  function fakeNode(tag) {
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      style: { setProperty(k, v) { this[k] = v; }, left: '0%', top: '0%' },
      classList: {
        _s: new Set(),
        add(c) { this._s.add(c); },
        remove(c) { this._s.delete(c); },
        toggle(c, on) { if (on === false) this._s.delete(c); else if (on === true) this._s.add(c); else if (this._s.has(c)) this._s.delete(c); else this._s.add(c); },
        contains(c) { return this._s.has(c); }
      },
      dataset: {},
      children: [],
      hidden: false,
      textContent: '',
      parentElement: null,
      className: '',
      id: '',
      append(...kids) { for (const kid of kids) { if (kid) { kid.parentElement = node; node.children.push(kid); } } },
      appendChild(kid) { node.append(kid); return kid; },
      setAttribute() {},
      querySelector(sel) {
        const want = sel.replace('.', '');
        const walk = (n) => {
          if (!n || !n.children) return null;
          for (const c of n.children) {
            if ((c.className || '').split(/\s+/).includes(want) || c.tagName === want.toUpperCase()) return c;
            const hit = walk(c);
            if (hit) return hit;
          }
          return null;
        };
        return walk(node);
      },
      getBoundingClientRect() {
        const left = parseFloat(node.style.left) || 0;
        const top = parseFloat(node.style.top) || 0;
        return { left, top, right: left + 8, bottom: top + 8, width: 8, height: 8 };
      }
    };
    Object.defineProperty(node, 'innerHTML', {
      set(html) {
        node.children = [];
        const re = /<(\w+)([^>]*)>/g;
        let m;
        while ((m = re.exec(html))) {
          const child = fakeNode(m[1]);
          const cls = /class="([^"]+)"/.exec(m[2] || '');
          if (cls) child.className = cls[1];
          node.append(child);
        }
      },
      get() { return ''; }
    });
    return node;
  }

  const scene = fakeNode('div');
  scene.id = 'scene';
  const parent = fakeNode('div');
  parent.append(scene);
  if (isWx) {
    glCanvas.parentElement = parent;
  } else {
    const holder = root.document.createElement('div');
    holder.id = 'mg-offscreen-holder';
    holder.style.cssText = 'position:fixed;left:-9999px;top:0;width:390px;height:470px;';
    root.document.body.appendChild(holder);
    holder.appendChild(glCanvas);
  }

  const doc = {
    hidden: false,
    body: fakeNode('body'),
    createElement(tag) {
      if (String(tag).toLowerCase() === 'canvas') return makeCanvas(4, 4);
      return fakeNode(tag);
    },
    getElementById(id) {
      if (id === 'scene') return scene;
      if (nodes.has(id)) return nodes.get(id);
      if (String(id).startsWith('unit-')) {
        const node = fakeNode('span');
        node.id = id;
        nodes.set(id, node);
        return node;
      }
      return null;
    },
    querySelector() { return null; },
    addEventListener() {}
  };

  function MiniImage() {
    const img = isWx ? glCanvas.createImage() : new root.Image();
    return img;
  }

  const nativeStorage = root.localStorage;
  const storage = {
    getItem(key) {
      try {
        if (isWx) {
          const v = wx.getStorageSync(key);
          return v === '' || v === undefined || v === null ? null : String(v);
        }
        return nativeStorage.getItem(key);
      } catch { return null; }
    },
    setItem(key, value) {
      try {
        if (isWx) wx.setStorageSync(key, String(value));
        else nativeStorage.setItem(key, String(value));
      } catch {}
    }
  };

  const nativeRaf = root.requestAnimationFrame ? root.requestAnimationFrame.bind(root) : (fn) => setTimeout(fn, 16);
  const raf = (isWx && glCanvas.requestAnimationFrame)
    ? (fn) => glCanvas.requestAnimationFrame(fn)
    : nativeRaf;

  const locationObj = root.location || { search: '', href: '' };
  if (!locationObj.search) locationObj.search = '';

  if (!root.window) root.window = root;
  if (!root.self) root.self = root;
  root.document = isWx ? doc : wrapDocument(root.document, doc);
  root.Image = isWx ? MiniImage : root.Image;
  if (!root.navigator) root.navigator = { userAgent: 'wechat-minigame', hardwareConcurrency: 4, deviceMemory: 4 };
  if (!root.location) root.location = locationObj;
  root.devicePixelRatio = info.pixelRatio || 1;
  root.innerWidth = info.windowWidth || 390;
  root.innerHeight = info.windowHeight || 844;
  root.matchMedia = root.matchMedia || ((q) => ({ matches: /coarse/.test(q), addListener() {}, addEventListener() {} }));
  root.requestAnimationFrame = raf;
  root.performance = root.performance || { now: () => Date.now() };
  root.localStorage = storage;
  root.__MG = {
    isWx,
    screen,
    glCanvas,
    info,
    storage,
    emitTouch(type, x, y) {
      emit(glCanvas, type, { pointerId: 1, clientX: x, clientY: y, isPrimary: true, button: 0, isTrusted: false });
    }
  };

  function wrapDocument(real, shim) {
    return {
      hidden: false,
      body: real.body,
      createElement(tag) {
        if (String(tag).toLowerCase() === 'canvas') return real.createElement('canvas');
        return shim.createElement(tag);
      },
      getElementById(id) { return shim.getElementById(id); },
      querySelector() { return null; },
      addEventListener() {}
    };
  }

  if (!isWx) {
    root.wx = root.wx || createHarnessWx(root, storage);
  }

  function createHarnessWx(g, store) {
    const mem = {};
    return {
      createCanvas() { return g.document.createElement('canvas'); },
      getSystemInfoSync() {
        return { windowWidth: g.innerWidth, windowHeight: g.innerHeight, pixelRatio: g.devicePixelRatio || 1 };
      },
      getStorageSync(key) { return store.getItem(key); },
      setStorageSync(key, value) { store.setItem(key, value); },
      setStorage(opts) { store.setItem(opts.key, opts.data); opts.success && opts.success(); },
      getStorage(opts) { const data = store.getItem(opts.key); opts.success && opts.success({ data }); },
      loadSubpackage(opts) {
        setTimeout(() => opts.success && opts.success(), 0);
        return { onProgressUpdate() {} };
      },
      createInnerAudioContext() {
        return { src: '', play() {}, stop() {}, destroy() {}, onEnded() {}, onError() {} };
      },
      createWebAudioContext() {
        const AC = g.AudioContext || g.webkitAudioContext;
        return AC ? new AC() : null;
      },
      createRewardedVideoAd(opts) {
        return harnessAd('rewarded', opts.adUnitId);
      },
      createInterstitialAd(opts) {
        return harnessAd('interstitial', opts.adUnitId);
      },
      shareAppMessage(opts) {
        g.__MG_LAST_SHARE = opts;
        if (g.__MG_SHARE_HOOK) g.__MG_SHARE_HOOK(opts);
      },
      onShareAppMessage(fn) { g.__MG_SHARE_FACTORY = fn; },
      showShareMenu() {},
      getPrivacySetting(opts) {
        const agreed = store.getItem('mengjiang_privacy_agreed') === '1';
        opts && opts.success && opts.success({
          needAuthorization: !agreed,
          privacyContractName: '《萌将守三国用户隐私保护指引》'
        });
      },
      onNeedPrivacyAuthorization(fn) { g.__MG_PRIVACY_RESOLVE_HOOK = fn; },
      requirePrivacyAuthorize(opts) {
        if (store.getItem('mengjiang_privacy_agreed') === '1') {
          opts && opts.success && opts.success({});
          opts && opts.complete && opts.complete({});
          return;
        }
        const resolve = (payload) => {
          g.__MG_PRIVACY_LAST = payload;
          if (payload && payload.event === 'agree') {
            store.setItem('mengjiang_privacy_agreed', '1');
            opts && opts.success && opts.success({});
          } else if (payload && payload.event === 'disagree') {
            opts && opts.fail && opts.fail({ errMsg: 'requirePrivacyAuthorize:fail privacy permission is not authorized' });
          }
          if (payload && (payload.event === 'agree' || payload.event === 'disagree')) {
            opts && opts.complete && opts.complete({});
          }
        };
        if (g.__MG_PRIVACY_RESOLVE_HOOK) g.__MG_PRIVACY_RESOLVE_HOOK(resolve, { referrer: 'requirePrivacyAuthorize' });
        else {
          opts && opts.fail && opts.fail({ errMsg: 'requirePrivacyAuthorize:fail please implement the privacy pop-up feature' });
          opts && opts.complete && opts.complete({});
        }
      },
      openPrivacyContract(opts) {
        g.__MG_PRIVACY_CONTRACT_OPENED = true;
        opts && opts.success && opts.success({});
        opts && opts.complete && opts.complete({});
      },
      onTouchStart(fn) { g.__MG_TOUCH_START = fn; },
      onTouchMove(fn) { g.__MG_TOUCH_MOVE = fn; },
      onTouchEnd(fn) { g.__MG_TOUCH_END = fn; }
    };
  }

  function harnessAd(kind, adUnitId) {
    const close = [];
    const err = [];
    return {
      adUnitId,
      placeholder: true,
      onClose(fn) { close.push(fn); },
      onError(fn) { err.push(fn); },
      onLoad() {},
      load() { return Promise.resolve(); },
      show() {
        root.__MG_AD = { kind, adUnitId, placeholder: true };
        return new Promise((resolve) => {
          root.__MG_FINISH_AD = (ended) => {
            const res = kind === 'rewarded' ? { isEnded: !!ended } : {};
            close.forEach(fn => fn(res));
            root.__MG_AD = null;
            resolve();
          };
        });
      }
    };
  }
})(typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis);
