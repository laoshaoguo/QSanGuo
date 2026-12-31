// PLACEHOLDER test ad unit ids. Replace both before any real release.
// These are not WeChat-issued ids. The harness treats them as test placeholders.
export const REWARDED_AD_UNIT_ID = 'adunit-placeholder-rewarded-test';
export const INTERSTITIAL_AD_UNIT_ID = 'adunit-placeholder-interstitial-test';
export const BANNER_AD_UNIT_ID = 'adunit-placeholder-banner-test';
export const SHARE_IMAGE_URL = './share-cover.png';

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
let banner;
let gameClub;
let gameClubShown = false;

export function rewardedAd() {
  if (!privacyAgreed()) return null;
  if (!rewarded) {
    rewarded = wx.createRewardedVideoAd({ adUnitId: REWARDED_AD_UNIT_ID });
    rewarded.onError(err => console.warn('rewarded ad placeholder error', err));
  }
  return rewarded;
}

export function interstitialAd() {
  if (!privacyAgreed()) return null;
  if (!interstitial) {
    interstitial = wx.createInterstitialAd({ adUnitId: INTERSTITIAL_AD_UNIT_ID });
    interstitial.onError(err => console.warn('interstitial ad placeholder error', err));
  }
  return interstitial;
}

export function showRewarded() {
  if (!privacyAgreed()) return Promise.resolve(false);
  const ad = rewardedAd();
  if (!ad) return Promise.resolve(false);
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
  if (!privacyAgreed()) return Promise.resolve();
  const ad = interstitialAd();
  if (!ad) return Promise.resolve();
  return ad.show().catch(() => ad.load().then(() => ad.show()).catch(() => {}));
}

export function setBannerVisible(show) {
  if (!globalThis.__MG?.isWx || typeof wx === 'undefined' || !wx.createBannerAd) return;
  if (!show || !privacyAgreed()) {
    if (banner && banner.hide) banner.hide();
    return;
  }
  try {
    if (!banner) {
      const info = globalThis.__MG.info || {};
      const sw = info.windowWidth || 390;
      const sh = info.windowHeight || 844;
      const bw = Math.min(320, Math.max(300, sw - 24));
      banner = wx.createBannerAd({
        adUnitId: BANNER_AD_UNIT_ID,
        adIntervals: 30,
        style: { left: (sw - bw) / 2, top: sh - 96, width: bw }
      });
      banner.onResize && banner.onResize(res => {
        banner.style.top = sh - (res.height || 96) - 4;
        banner.style.left = (sw - (res.width || bw)) / 2;
      });
      banner.onError && banner.onError(err => console.warn('banner ad placeholder error', err));
    }
    banner.show && banner.show().catch(() => {});
  } catch {}
}

export function setGameClubVisible(show, rect) {
  if (!globalThis.__MG?.isWx || typeof wx === 'undefined' || !wx.createGameClubButton) return;
  if (!show) {
    if (gameClub && gameClubShown && gameClub.hide) gameClub.hide();
    gameClubShown = false;
    return;
  }
  try {
    const r = rect || { left: 160, top: 720, width: 92, height: 34 };
    if (!gameClub) {
      gameClub = wx.createGameClubButton({
        type: 'text',
        text: '',
        style: {
          left: Math.round(r.left),
          top: Math.round(r.top),
          width: Math.round(r.width),
          height: Math.round(r.height),
          backgroundColor: 'rgba(0,0,0,0)',
          borderColor: 'rgba(0,0,0,0)',
          borderWidth: 0,
          borderRadius: 17
        }
      });
    } else if (gameClub.style && !gameClubShown) {
      gameClub.style.left = Math.round(r.left);
      gameClub.style.top = Math.round(r.top);
      gameClub.style.width = Math.round(r.width);
      gameClub.style.height = Math.round(r.height);
    }
    if (!gameClubShown) {
      gameClubShown = true;
      gameClub.show && gameClub.show();
    }
  } catch {}
}

export function shareGame(title) {
  if (!privacyAgreed()) return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok) => { if (!settled) { settled = true; resolve(ok); } };
    try {
      wx.shareAppMessage({
        title: title || '桃园守城记 · 一起来守城',
        imageUrl: SHARE_IMAGE_URL,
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
  if (!privacyAgreed()) return;
  if (wx.showShareMenu) wx.showShareMenu({ withShareTicket: false });
  if (wx.onShareAppMessage) {
    wx.onShareAppMessage(() => ({ title: '桃园守城记 · 一起来守城', imageUrl: SHARE_IMAGE_URL }));
  }
}

const PRIVACY_KEY = 'mengjiang_privacy_agreed';
let privacyReady = false;
let privacyResolve = null;
let privacyWaiters = [];

export function privacyAgreed() { return privacyReady; }

function setPrivacyAgreed(value) {
  privacyReady = !!value;
  try { storage().setItem(PRIVACY_KEY, privacyReady ? '1' : '0'); } catch {}
}

function settlePrivacy(ok) {
  const waiters = privacyWaiters;
  privacyWaiters = [];
  privacyResolve = null;
  for (const waiter of waiters) waiter(!!ok);
}

export function onPrivacyPopup(show) {
  if (typeof wx === 'undefined' || !wx.onNeedPrivacyAuthorization) return;
  wx.onNeedPrivacyAuthorization(resolve => {
    privacyResolve = resolve;
    resolve({ event: 'exposureAuthorization' });
    show();
  });
}

export function reportPrivacyChoice(agreed, buttonId) {
  if (privacyResolve) {
    // Mini game guide (2026-04-09): agree after a real click with event 'agree'.
    // The API page also lists buttonId for the mini program agree button, which mini games do not have.
    if (agreed) privacyResolve({ event: 'agree', buttonId: buttonId || 'agree-btn' });
    else privacyResolve({ event: 'disagree' });
  }
  setPrivacyAgreed(agreed);
  settlePrivacy(agreed);
}

export function readPrivacySetting() {
  return new Promise(resolve => {
    if (typeof wx === 'undefined' || !wx.getPrivacySetting) {
      let local = false;
      try { local = storage().getItem(PRIVACY_KEY) === '1'; } catch {}
      setPrivacyAgreed(local);
      resolve({ needAuthorization: !local, privacyContractName: '《用户隐私保护指引》' });
      return;
    }
    wx.getPrivacySetting({
      success(res) {
        const need = !!(res && res.needAuthorization);
        setPrivacyAgreed(!need);
        resolve({
          needAuthorization: need,
          privacyContractName: (res && res.privacyContractName) || '《用户隐私保护指引》'
        });
      },
      fail() {
        setPrivacyAgreed(false);
        resolve({ needAuthorization: true, privacyContractName: '《用户隐私保护指引》' });
      }
    });
  });
}

export function requirePrivacyAuthorize() {
  return new Promise(resolve => {
    if (privacyReady) { resolve(true); return; }
    privacyWaiters.push(resolve);
    if (typeof wx !== 'undefined' && wx.requirePrivacyAuthorize) {
      wx.requirePrivacyAuthorize({
        success() { setPrivacyAgreed(true); settlePrivacy(true); },
        fail() { settlePrivacy(false); }
      });
      return;
    }
    // Older base libraries have no privacy APIs. The canvas popup still asks.
  });
}

export function openPrivacyContract() {
  return new Promise(resolve => {
    if (typeof wx !== 'undefined' && wx.openPrivacyContract) {
      wx.openPrivacyContract({
        success: () => resolve(true),
        fail: () => resolve(false)
      });
      return;
    }
    resolve(false);
  });
}

export function ensurePrivacy() {
  if (privacyReady) return Promise.resolve(true);
  return requirePrivacyAuthorize();
}
