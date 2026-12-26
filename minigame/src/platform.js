// PLACEHOLDER test ad unit ids. Replace both before any real release.
// These are not WeChat-issued ids. The harness treats them as test placeholders.
export const REWARDED_AD_UNIT_ID = 'adunit-placeholder-rewarded-test';
export const INTERSTITIAL_AD_UNIT_ID = 'adunit-placeholder-interstitial-test';

const storage = () => globalThis.localStorage;

export function readJSON(key, fallback) {
  try {
    const raw = storage().getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value) {
  try { storage().setItem(key, JSON.stringify(value)); } catch {}
}

export function todayKey() {
  return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
}

export const RANK_API = 'https://mengjiang-friend-rank-api.serenecharm3.chatgpt.site/api';

export function rankRequest(path, options = {}) {
  const url = RANK_API + path;
  const body = options.body;
  if (typeof fetch === 'function' && !globalThis.__MG?.isWx) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => controller && controller.abort(), 9000);
    return fetch(url, {
      method: options.method || 'GET',
      body,
      signal: controller ? controller.signal : undefined,
      headers: body ? { 'content-type': 'application/json' } : undefined
    }).then(async response => {
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || '排行榜服务暂时不可用');
      return data;
    }).finally(() => clearTimeout(timer));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('联网排行暂时不可用')), 9000);
    try {
      wx.request({
        url,
        method: options.method || 'GET',
        data: body ? JSON.parse(body) : undefined,
        header: body ? { 'content-type': 'application/json' } : {},
        success(res) {
          clearTimeout(timer);
          const data = res.data && typeof res.data === 'object' ? res.data : {};
          if (res.statusCode >= 400) reject(new Error(data.error || '排行榜服务暂时不可用'));
          else resolve(data);
        },
        fail() {
          clearTimeout(timer);
          reject(new Error('无法连接联网排行榜，请检查网络'));
        }
      });
    } catch (err) {
      clearTimeout(timer);
      reject(err);
    }
  });
}

let rewarded;
let interstitial;

export function rewardedAd() {
  if (!rewarded) {
    rewarded = wx.createRewardedVideoAd({ adUnitId: REWARDED_AD_UNIT_ID });
    rewarded.onError(err => console.warn('rewarded ad placeholder error', err));
  }
  return rewarded;
}

export function interstitialAd() {
  if (!interstitial) {
    interstitial = wx.createInterstitialAd({ adUnitId: INTERSTITIAL_AD_UNIT_ID });
    interstitial.onError(err => console.warn('interstitial ad placeholder error', err));
  }
  return interstitial;
}

export function showRewarded() {
  const ad = rewardedAd();
  return new Promise((resolve) => {
    const onClose = (res) => {
      ad.offClose && ad.offClose(onClose);
      resolve(!!(res && res.isEnded));
    };
    ad.onClose(onClose);
    ad.show().catch(() => ad.load().then(() => ad.show()).catch(() => resolve(false)));
  });
}

export function showInterstitial() {
  const ad = interstitialAd();
  return ad.show().catch(() => ad.load().then(() => ad.show()).catch(() => {}));
}

export function shareGame(title) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok) => { if (!settled) { settled = true; resolve(ok); } };
    try {
      wx.shareAppMessage({
        title: title || '萌将守三国',
        imageUrl: '',
        success: () => done(true),
        fail: () => done(false)
      });
    } catch {
      done(false);
    }
    // WeChat share has no reliable success callback on every base library.
    // The harness resolves through success. On device, the share menu opening is not proof of a completed share,
    // so the caller also accepts the explicit harness hook.
    if (!globalThis.__MG || !globalThis.__MG.isWx) {
      // harness shareAppMessage calls success via the hook below if the preview confirms it
    }
    setTimeout(() => { if (!globalThis.__MG?.isWx) done(!!globalThis.__MG_SHARE_CONFIRMED); }, 30);
  });
}

export async function loadPreviewFonts() {
  if (typeof FontFace === 'undefined' || !globalThis.document?.fonts) return;
  try {
    const face = new FontFace('QTitle', 'url(./fonts/zcool-kuaile-title.woff2)');
    await face.load();
    globalThis.document.fonts.add(face);
  } catch {}
}

export function bindShare() {
  if (wx.showShareMenu) wx.showShareMenu({ withShareTicket: false });
  if (wx.onShareAppMessage) {
    wx.onShareAppMessage(() => ({ title: '萌将守三国 · 一起来守城' }));
  }
}
