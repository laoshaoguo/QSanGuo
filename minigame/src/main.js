import { Battlefield, path, pads, heroSpots } from './battlefield.js';
import { createMiniAudio } from './audio.js';
import {
  readJSON, writeJSON, todayKey, showRewarded, showInterstitial, shareGame, bindShare, loadPreviewFonts,
  REWARDED_AD_UNIT_ID, INTERSTITIAL_AD_UNIT_ID
} from './platform.js';

const screen = globalThis.__MG.screen;
const W = screen.width || 390;
const H = screen.height || 844;
screen.width = W;
screen.height = H;
const ctx = screen.getContext('2d');
const glCanvas = globalThis.__MG.glCanvas;
const audio = createMiniAudio();
bindShare();

const levels = ['桃园起兵','涿郡保卫','决战张角','汜水截击','虎牢破阵','洛阳护送','官渡前哨','乌巢夜袭','赤壁决战','葭萌关','定军山','汉中决战','猇亭布防','火烧连营','白帝退守','街亭布阵','祁山对峙','五丈原'];
const chapters = ['黄巾之乱','讨董勤王','群雄争锋','汉中争夺','夷陵鏖兵','北伐祁山'];
const chapterPack = ['', 'chapter2', 'chapter3', 'chapter4', 'chapter5', 'chapter6'];
const chapterPrefix = ['hj', 'td', 'qx', 'hz', 'yl', 'bf'];
const heroNames = { liu:'刘备', guan:'关羽', zhang:'张飞', sunjian:'孙坚', zhaoyun:'赵云', huangzhong:'黄忠', xingbao:'关兴·张苞', zhuge:'诸葛亮' };
const heroCosts = { liu:0, zhang:12, guan:20, sunjian:16, zhaoyun:24, huangzhong:28, xingbao:32, zhuge:36 };
const allHeroes = ['liu','guan','zhang','sunjian','zhaoyun','huangzhong','xingbao','zhuge'];
const towers = {
  arrow:{ name:'弓弩箭楼', cost:80, range:2.7, damage:16, delay:.65 },
  fire:{ name:'霹雳投石车', cost:110, range:2.4, damage:24, delay:1.1 },
  ice:{ name:'战鼓营寨', cost:110, range:2.6, damage:11, delay:.8 },
  lightning:{ name:'诸葛连弩台', cost:140, range:2.8, damage:25, delay:1.2 }
};
const segments = path.slice(1).map(([x,z], i) => {
  const [sx, sz] = path[i];
  const dx = x - sx, dz = z - sz;
  return { sx, sz, dx, dz, length: Math.hypot(dx, dz), heading: Math.atan2(-dx, -dz) };
});
const totalLength = segments.reduce((s, seg) => s + seg.length, 0);

const ROSTER_KEY = 'mengjiang_v26_roster';
const STARS_KEY = 'mengjiang_v22_stars';

function defaultRoster() {
  return { unlocked:{ liu:true, guan:false, zhang:false }, slots:['liu', null, null], tokens:0, likes:0, shares:0, ads:0, dailyToken:'', likesDay:'', sharesDay:'', adsDay:'' };
}
function loadRoster() {
  const saved = readJSON(ROSTER_KEY, null);
  if (!saved || typeof saved !== 'object') return defaultRoster();
  const base = defaultRoster();
  const unlocked = { ...base.unlocked, ...(saved.unlocked || {}), liu:true };
  return { ...base, ...saved, unlocked, tokens: Math.max(0, Number(saved.tokens) || 0) };
}

let roster = loadRoster();
let stars = readJSON(STARS_KEY, Array(levels.length).fill(0));
if (!Array.isArray(stars) || stars.length !== levels.length) stars = Array(levels.length).fill(0);

const portraits = {};
const hits = [];
let screenName = 'home';
let message = '先点地基，再选军械';
let field = null;
let loadingText = '';
let battleReady = false;
let adOverlay = null;
let selectedTower = 'arrow';

const game = {
  level: 0, stars, nextId: 0, time: 0, selected: 'arrow', selectedPad: -1,
  hp: 20, gold: 400, wave: 0, active: false, ended: false, paused: false,
  enemies: [], fallen: [], shots: [], towers: [], fx: [],
  skillCooldown: 0, focusCooldown: 0, focusUntil: 0, focusId: null,
  heroStrike: -100, guestStrike: -100, roarUntil: 0, slots: roster.slots,
  speed: 1, spawning: 0, spawnClock: 0
};

function saveRoster() { writeJSON(ROSTER_KEY, roster); }
function chapterOf(level) { return Math.min(5, Math.floor(level / 3)); }

function spriteRootsForLoaded() {
  const roots = {};
  for (const kind of allHeroes.concat(['normal','fast','armor','boss'])) roots[kind] = './subpackages/battle/sprites/';
  for (const role of ['normal','fast','armor','elite','boss']) roots['hj-' + role] = './subpackages/battle/sprites/';
  for (let c = 1; c < 6; c++) {
    const pack = chapterPack[c];
    const prefix = chapterPrefix[c];
    // roots are filled after the subpackage is loaded
    roots['__pack_' + pack] = './subpackages/' + pack + '/sprites/';
    void prefix;
  }
  return roots;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = globalThis.__MG.isWx ? globalThis.__MG.glCanvas.createImage() : new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function loadPortraits() {
  await Promise.all(allHeroes.map(async (kind) => {
    try { portraits[kind] = await loadImage('./sprites-home/' + kind + '-front.png'); }
    catch { portraits[kind] = null; }
  }));
}

function hit(x, y, w, h, action) { hits.push({ x, y, w, h, action }); }
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function fillRound(x, y, w, h, r, color) {
  roundRect(x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
}
function fillRoundGrad(x, y, w, h, r, stops) {
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  for (const [stop, color] of stops) grad.addColorStop(stop, color);
  roundRect(x, y, w, h, r);
  ctx.fillStyle = grad;
  ctx.fill();
}
function fillCircleGrad(x, y, radius, stops) {
  const grad = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.44, radius * 0.08, x, y, radius);
  for (const [stop, color] of stops) grad.addColorStop(stop, color);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
}
function heroMaxScroll() {
  const contentBottom = 306 + allHeroes.length * 116 + 28;
  return Math.max(0, contentBottom - H + 16);
}
const FONT = '"WenQuanYi Micro Hei", "PingFang SC", sans-serif';
const EMOJI = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
const chapterShort = ['黄巾', '讨董', '群雄', '汉中', '夷陵', '北伐'];
let heroScroll = 0;
let drag = null;

function text(str, x, y, size, color, align, weight) {
  ctx.fillStyle = color || '#173a2f';
  ctx.font = (weight || 700) + ' ' + size + 'px ' + FONT;
  if (weight === 'bold') ctx.font = 'bold ' + size + 'px ' + FONT;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function strokeRound(x, y, w, h, r, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width || 2;
  roundRect(x, y, w, h, r);
  ctx.stroke();
}
function drawSprite(img, dx, dy, dw, dh) {
  const scale = Math.min(dw / img.width, dh / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, dx + (dw - w) / 2, dy + (dh - h), w, h);
}
function icon(glyph, x, y, size) {
  ctx.font = size + 'px ' + EMOJI;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(glyph, x, y);
}
function homeLayout() {
  const short = H <= 700;
  const tall = H > 860;
  const pad = short ? 6 : 8;
  const titleSize = short ? 26 : Math.min(40, Math.max(28, W * 0.082));
  if (short) {
    return {
      short, tall, pad, titleSize, ribbon: false, bubble: false, sub: false,
      stageY: 36.3, stageH: 295, titleY: 48.3, titleH: 33.2, progressY: 93.1,
      chibiY: 104.7, chibiH: 72, chibiW: 143, speechY: 0, speechH: 0,
      hookY: 180.7, hookH: 44, playY: 224.7, playH: 44.4, routeBtnY: 273.2,
      routeY: 335.3, routeH: 172.7, headY: 367.3, previewY: 395.3, cardH: 47.3,
      modeY: 512, modeH: 50.3, inset: 10
    };
  }
  if (tall) {
    const scale = W / 430;
    return {
      short, tall, pad, titleSize, ribbon: true, bubble: true, sub: true,
      stageY: 40.3, stageH: 460.3, titleY: 80.6, titleH: 44.4, progressY: 136.6,
      ribbonY: 51.3, ribbonH: 21.2, ribbonW: 174.9,
      chibiY: 148.2, chibiH: 156, chibiW: 314.8 * scale, speechY: 310.2, speechH: 26.3,
      hookY: 342.5, hookH: 44, playY: 386.5, playH: 48, routeBtnY: 440.5,
      routeY: 506.6, routeH: 203.1, headY: 538.6, previewY: 566.6, cardH: 62.5,
      modeY: 715.7, modeH: 63.8, inset: 12
    };
  }
  const scale = W / 390;
  return {
    short, tall, pad, titleSize, ribbon: false, bubble: true, sub: true,
    stageY: 40.3, stageH: 382, titleY: 54.3, titleH: 40.4, progressY: 106.3,
    chibiY: 117.9, chibiH: 108, chibiW: 216.7 * scale, speechY: 231.9, speechH: 26.3,
    hookY: 264.2, hookH: 44, playY: 308.2, playH: 48, routeBtnY: 362.2,
    routeY: 428.3, routeH: 203.1, headY: 460.3, previewY: 488.3, cardH: 62.5,
    modeY: 637.4, modeH: 63.8, inset: 12
  };
}

function grantToken(kind) {
  const day = todayKey();
  const dayKey = kind + 'Day';
  if (roster[dayKey] === day) {
    message = '今日这项已经领过义军令了';
    return false;
  }
  roster[dayKey] = day;
  roster[kind] = (roster[kind] || 0) + 1;
  roster.tokens += 1;
  saveRoster();
  message = '义军令 +1，现在有 ' + roster.tokens + ' 枚';
  return true;
}

async function onShare() {
  audio.tap();
  globalThis.__MG_SHARE_CONFIRMED = false;
  if (!globalThis.__MG.isWx) {
    adOverlay = { kind: 'share', title: '分享（预览）', body: '确认分享后发放 1 枚义军令。正式环境走 wx.shareAppMessage。' };
    draw();
    return;
  }
  const ok = await shareGame('萌将守三国 · 桃园起兵');
  if (ok) grantToken('shares');
  else message = '分享未完成，义军令未发放';
  draw();
}

async function onRewarded() {
  audio.tap();
  if (!globalThis.__MG.isWx) {
    adOverlay = { kind: 'rewarded', title: '激励视频 · 测试占位', body: '广告位 ' + REWARDED_AD_UNIT_ID + '。看完才发义军令。' };
    draw();
    return;
  }
  const ended = await showRewarded();
  if (ended) grantToken('ads');
  else message = '广告未看完，义军令未发放';
  draw();
}

function unlockHero(kind) {
  const cost = heroCosts[kind] || 0;
  if (roster.unlocked[kind] || roster.tokens < cost) return;
  roster.tokens -= cost;
  roster.unlocked[kind] = true;
  const empty = roster.slots.indexOf(null);
  if (empty >= 0) roster.slots[empty] = kind;
  game.slots = roster.slots;
  saveRoster();
  message = heroNames[kind] + '已出山';
  audio.tap();
}

function drawHomeScene(x, y, w, h) {
  const sx = w / 360, sy = h / 176;
  ctx.save();
  roundRect(x, y, w, h, 18);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#fff1b0');
  sky.addColorStop(0.55, '#f3e7a4');
  sky.addColorStop(1, '#d7e08a');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#ffe082';
  ctx.beginPath(); ctx.arc(x + 292 * sx, y + 42 * sy, 24 * sx, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(x + 292 * sx, y + 42 * sy, 16 * sx, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(168,152,72,.34)';
  ctx.fillRect(x + 24 * sx, y + 78 * sy, 46 * sx, 44 * sy);
  ctx.beginPath(); ctx.moveTo(x + 18 * sx, y + 80 * sy); ctx.lineTo(x + 47 * sx, y + 56 * sy); ctx.lineTo(x + 76 * sx, y + 80 * sy); ctx.fill();
  ctx.fillRect(x + 288 * sx, y + 84 * sy, 44 * sx, 38 * sy);
  ctx.beginPath(); ctx.moveTo(x + 282 * sx, y + 86 * sy); ctx.lineTo(x + 310 * sx, y + 64 * sy); ctx.lineTo(x + 338 * sx, y + 86 * sy); ctx.fill();
  ctx.fillStyle = 'rgba(255,248,220,.85)';
  ctx.beginPath(); ctx.ellipse(x + 86 * sx, y + 34 * sy, 22 * sx, 9 * sy, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 230 * sx, y + 28 * sy, 18 * sx, 8 * sy, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e2d36a';
  ctx.beginPath(); ctx.moveTo(x, y + 136 * sy); ctx.quadraticCurveTo(x + 90 * sx, y + 112 * sy, x + 180 * sx, y + 132 * sy); ctx.quadraticCurveTo(x + 270 * sx, y + 148 * sy, x + w, y + 126 * sy); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.fill();
  ctx.fillStyle = '#c6b44a';
  ctx.beginPath(); ctx.moveTo(x, y + 148 * sy); ctx.quadraticCurveTo(x + 110 * sx, y + 130 * sy, x + 220 * sx, y + 146 * sy); ctx.quadraticCurveTo(x + 300 * sx, y + 156 * sy, x + w, y + 142 * sy); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.fill();
  ctx.strokeStyle = '#8a6230'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y + 26 * sy); ctx.quadraticCurveTo(x + 42 * sx, y + 32 * sy, x + 76 * sx, y + 18 * sy); ctx.stroke();
  ctx.fillStyle = '#f0c020';
  for (const [px, py, r] of [[24, 22, 6], [52, 24, 5], [72, 17, 6], [118, 48, 3.5], [256, 54, 3.5], [326, 30, 4]]) {
    ctx.beginPath(); ctx.arc(x + px * sx, y + py * sy, r * sx, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#8a6230';
  ctx.lineWidth = Math.max(1.2, 2 * sx);
  ctx.beginPath(); ctx.moveTo(x + 16 * sx, y + 154 * sy); ctx.lineTo(x + 16 * sx, y + 124 * sy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 28 * sx, y + 158 * sy); ctx.lineTo(x + 30 * sx, y + 128 * sy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 338 * sx, y + 150 * sy); ctx.lineTo(x + 336 * sx, y + 122 * sy); ctx.stroke();
  ctx.fillStyle = '#f0c020';
  ctx.beginPath(); ctx.ellipse(x + 16 * sx, y + 120 * sy, 4 * sx, 8 * sy, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 30 * sx, y + 124 * sy, 3.5 * sx, 7 * sy, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 336 * sx, y + 118 * sy, 4 * sx, 8 * sy, 0, 0, Math.PI * 2); ctx.fill();
  const figures = [
    ['zhang', 62, 168, 116, 148, 30, 106],
    ['guan', 292, 168, 104, 156, 28, 102],
    ['liu', 178, 170, 112, 154, 30, 0]
  ];
  for (const [kind, fx, fy, fw, fh, shadow, lockY] of figures) {
    const img = portraits[kind];
    const locked = kind !== 'liu' && !roster.unlocked[kind];
    ctx.fillStyle = 'rgba(106,90,40,.28)';
    ctx.beginPath();
    ctx.ellipse(x + fx * sx, y + (fy + 3) * sy, shadow * sx, 5.2 * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    const dx = x + (fx - fw / 2) * sx;
    const dy = y + (fy - fh) * sy;
    if (img) {
      ctx.save();
      if (locked) {
        ctx.globalAlpha = 0.38;
        ctx.filter = 'grayscale(0.9)';
      }
      drawSprite(img, dx, dy, fw * sx, fh * sy);
      ctx.restore();
    }
    if (locked) {
      const lockSize = Math.max(14, 22 * (w / 360));
      ctx.fillStyle = '#fff4d2';
      ctx.beginPath();
      ctx.arc(x + fx * sx, y + lockY * sy, lockSize * 0.62, 0, Math.PI * 2);
      ctx.fill();
      icon('🔒', x + fx * sx, y + lockY * sy, lockSize);
    }
  }
  ctx.restore();
  ctx.strokeStyle = '#e0b36a';
  ctx.lineWidth = 2.5;
  roundRect(x, y, w, h, 18);
  ctx.stroke();
}

function drawHome() {
  const L = homeLayout();
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1b4338');
  bg.addColorStop(0.55, '#14322a');
  bg.addColorStop(1, '#0e241f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const focus = Math.min(17, stars.findIndex(n => !n) < 0 ? 17 : stars.findIndex(n => !n));
  game.level = Math.max(0, focus);
  const starsTotal = stars.reduce((a, b) => a + b, 0);

  fillRound(L.pad, L.pad, 75.3, 26.3, 13, '#fff5d6');
  strokeRound(L.pad, L.pad, 75.3, 26.3, 13, '#e6b355', 2);
  icon('⭐', L.pad + 14, L.pad + 13.2, 13);
  text(starsTotal + ' / 54', L.pad + 28, L.pad + 13.2, 12, '#9e4710');
  fillRound(L.pad + 81.3, L.pad, 95.9, 26.3, 13, '#fff5d6');
  strokeRound(L.pad + 81.3, L.pad, 95.9, 26.3, 13, '#e6b355', 2);
  icon('⚔️', L.pad + 95.3, L.pad + 13.2, 13);
  text('伤害 +0%', L.pad + 109, L.pad + 13.2, 12, '#9e4710');
  fillRound(W - L.pad - 77.8, L.pad, 77.8, 26.3, 13, '#d7fbe5');
  strokeRound(W - L.pad - 77.8, L.pad, 77.8, 26.3, 13, '#7cd9a2', 2);
  if (battleReady) {
    icon('✅', W - L.pad - 64, L.pad + 13.2, 11);
    text('3D就绪', W - L.pad - 34, L.pad + 13.2, 11, '#164f33', 'center');
  } else text('载入中…', W - L.pad - 38.9, L.pad + 13.2, 11, '#164f33', 'center');

  const stageX = L.pad, stageY = L.stageY, stageW = W - L.pad * 2;
  fillRound(stageX, stageY, stageW, L.stageH, 22, '#fff6e4');
  ctx.strokeStyle = '#e3a74d'; ctx.lineWidth = 3;
  roundRect(stageX, stageY, stageW, L.stageH, 22); ctx.stroke();

  if (L.ribbon) {
    fillRound(W / 2 - L.ribbonW / 2, L.ribbonY, L.ribbonW, L.ribbonH, 10, '#e5525d');
    icon('🌸', W / 2 - 78, L.ribbonY + L.ribbonH / 2, 11);
    text('Q萌三国 · 三维沙盘塔防', W / 2, L.ribbonY + L.ribbonH / 2, 11, '#fff', 'center');
    icon('🌸', W / 2 + 78, L.ribbonY + L.ribbonH / 2, 11);
  }
  const glyphs = ['萌', '将', '守', '三', '国'];
  const tile = L.titleSize * 1.15;
  const gap = Math.min(10, Math.max(6, W * 0.02));
  const titleW = glyphs.length * tile + (glyphs.length - 1) * gap;
  let tx = (W - titleW) / 2;
  for (const g of glyphs) {
    fillRoundGrad(tx, L.titleY, tile, L.titleH, 10, [[0, '#fffef8'], [1, '#ffe3b0']]);
    strokeRound(tx, L.titleY, tile, L.titleH, 10, '#ffffff', 2);
    ctx.fillStyle = '#c2410c';
    ctx.font = '400 ' + L.titleSize + 'px QTitle, ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g, tx + tile / 2, L.titleY + L.titleH / 2);
    tx += tile + gap;
  }
  text('当前关卡：第 ' + (game.level + 1) + ' 关 · ' + levels[game.level], W / 2, L.progressY, 12, '#6e4522', 'center');

  const chibiX = (W - L.chibiW) / 2;
  drawHomeScene(chibiX, L.chibiY, L.chibiW, L.chibiH);
  if (L.bubble) {
    const speech = roster.unlocked.guan || roster.unlocked.zhang
      ? '“黄巾之乱 · 麦浪金黄，前往 ' + levels[game.level] + '~”'
      : '“主公！刘备已整装待发，收集义军令可请关羽、张飞出山~”';
    fillRound(stageX + 12, L.speechY, stageW - 24, L.speechH, 13, '#fff');
    strokeRound(stageX + 12, L.speechY, stageW - 24, L.speechH, 13, '#e6b35c', 2);
    text(speech, W / 2, L.speechY + L.speechH / 2, W < 380 ? 10 : 11.5, '#5c3112', 'center');
  }
  fillRound(stageX + 12, L.hookY, stageW - 24, L.hookH, 12, '#fff6df');
  strokeRound(stageX + 12, L.hookY, stageW - 24, L.hookH, 12, '#e2c27a', 1.5);
  text('首战：守住桃园拿第一星 · 今日可签到 · 0/7', W / 2, L.hookY + L.hookH / 2, L.short ? 11 : 12, '#6a3d12', 'center');
  hit(stageX + 12, L.hookY, stageW - 24, L.hookH, () => { screenName = 'heroes'; heroScroll = 0; });
  fillRound(stageX + 12, L.playY, stageW - 24, L.playH, 24, '#a84e07');
  fillRoundGrad(stageX + 12, L.playY, stageW - 24, L.playH - 5, 22, [[0, '#ffe066'], [0.56, '#ffa826'], [1, '#ef7b16']]);
  strokeRound(stageX + 12, L.playY, stageW - 24, L.playH - 5, 22, '#fff6c9', 2);
  const playLabel = stars.some(Boolean) ? '继续守城！' : '开始守城！';
  ctx.font = '800 16px ' + FONT;
  const playTextW = ctx.measureText(playLabel).width;
  const playIcon = 16;
  const playGroup = playIcon + 4 + playTextW;
  icon('⚔️', W / 2 - playGroup / 2 + playIcon / 2, L.playY + L.playH / 2 - 1, playIcon);
  text(playLabel, W / 2 - playGroup / 2 + playIcon + 4, L.playY + L.playH / 2 - 1, 16, '#472004', 'left', 800);
  hit(stageX + 12, L.playY, stageW - 24, L.playH, () => enterBattle());
  fillRound(stageX + 12, L.routeBtnY, stageW - 24, 44, 22, '#1d643f');
  fillRoundGrad(stageX + 12, L.routeBtnY, stageW - 24, 39, 20, [[0, '#58c78a'], [1, '#2f9660']]);
  strokeRound(stageX + 12, L.routeBtnY, stageW - 24, 39, 20, '#b9f3cf', 2);
  const routeLabel = '征战路线图（六章十八关）';
  const routeSize = W < 380 ? 11 : 13;
  ctx.font = '800 ' + routeSize + 'px ' + FONT;
  const routeTextW = ctx.measureText(routeLabel).width;
  const routeIcon = 14;
  const routeGroup = routeIcon + 4 + routeTextW;
  icon('🗺️', W / 2 - routeGroup / 2 + routeIcon / 2, L.routeBtnY + 21, routeIcon);
  text(routeLabel, W / 2 - routeGroup / 2 + routeIcon + 4, L.routeBtnY + 21, routeSize, '#fff', 'left', 800);
  hit(stageX + 12, L.routeBtnY, stageW - 24, 44, () => { message = '征战路线图稍后开放'; });

  fillRound(L.pad, L.routeY, W - L.pad * 2, L.routeH, 18, '#fff6e4');
  strokeRound(L.pad, L.routeY, W - L.pad * 2, L.routeH, 18, '#dda54e', 2.5);
  icon('🗺️', L.pad + 18, L.headY, 14);
  text('闯关路线', L.pad + 32, L.headY, 13, '#7c3f12');
  fillRound(W - L.pad - 96, L.headY - 22, 86, 44, 22, '#ffe6a8');
  strokeRound(W - L.pad - 96, L.headY - 22, 86, 44, 22, '#dfa244', 1.5);
  text('全部 18 关 ›', W - L.pad - 53, L.headY, 11.5, '#7a3f10', 'center', 800);

  const gapC = 6;
  const cardW = (W - L.pad * 2 - 20 - gapC * 2) / 3;
  for (let c = 0; c < 6; c++) {
    const col = c % 3, row = Math.floor(c / 3);
    const cx = L.pad + 10 + col * (cardW + gapC);
    const cy = L.previewY + row * (L.cardH + 6);
    const start = c * 3;
    const unlocked = start === 0 || stars[start - 1] > 0;
    const chapterStars = stars.slice(start, start + 3).reduce((a, b) => a + b, 0);
    fillRound(cx, cy, cardW, L.cardH, 12, unlocked ? (c === Math.floor(game.level / 3) ? '#ffe08a' : '#fff') : '#ede4d2');
    strokeRound(cx, cy, cardW, L.cardH, 12, unlocked ? (c === Math.floor(game.level / 3) ? '#ef9c24' : '#e7c27c') : '#cfc2ab', 2);
    ctx.fillStyle = unlocked ? '#d97a26' : '#988b76';
    ctx.beginPath(); ctx.arc(cx + cardW / 2, cy + (L.short ? 12 : 14), 9, 0, Math.PI * 2); ctx.fill();
    text(String(c + 1), cx + cardW / 2, cy + (L.short ? 12 : 14), 10, '#fff', 'center');
    text(chapterShort[c], cx + cardW / 2, cy + (L.short ? 32 : 34), 12, '#4f2c10', 'center');
    if (!L.short) {
      if (unlocked) text('★' + chapterStars + '/9', cx + cardW / 2, cy + 50, 10, '#a65c14', 'center');
      else icon('🔒', cx + cardW / 2, cy + 50, 12);
    }
  }

  const modeGap = 7;
  const modeW = (W - L.pad * 2 - modeGap * 3) / 4;
  const modes = [
    ['📅', '每日挑战', '通关领 180 铜钱', [[0, '#ffe5e3'], [1, '#ffc2bd']], '#ffaaa3', '#6b1d1a', () => { message = '每日挑战稍后开放'; }],
    ['⛺', '义军营地', '', [[0, '#defce9'], [1, '#b3f0cb']], '#8fe0b1', '#134a2d', () => { message = '义军营地稍后开放'; }],
    ['🏆', '排行榜', '', [[0, '#fff3cc'], [1, '#ffdf85']], '#f5c65c', '#5e3606', () => { message = '排行榜稍后开放'; }],
    ['⚔️', '桃园武将', '', [[0, '#efe4ff'], [1, '#d8c2ff']], '#c3a4fa', '#381e66', () => { screenName = 'heroes'; heroScroll = 0; }]
  ];
  modes.forEach((m, i) => {
    const x = L.pad + i * (modeW + modeGap);
    fillRoundGrad(x, L.modeY, modeW, L.modeH, 16, m[3]);
    strokeRound(x, L.modeY, modeW, L.modeH, 16, m[4], 2);
    icon(m[0], x + modeW / 2, L.modeY + (L.sub ? 16 : L.modeH / 2 - 8), L.short ? 16 : 18);
    text(m[1], x + modeW / 2, L.modeY + (L.sub ? 36 : L.modeH / 2 + 10), modeW < 90 ? 10 : 12, m[5], 'center', 'bold');
    if (L.sub && m[2]) text(m[2], x + modeW / 2, L.modeY + 52, 10, '#6b1d1a', 'center', 'bold');
    hit(x, L.modeY, modeW, L.modeH, m[6]);
  });
}

function drawHeroes() {
  heroScroll = Math.max(0, Math.min(heroMaxScroll(), heroScroll));
  ctx.fillStyle = '#0d1c18';
  ctx.fillRect(0, 0, W, H);
  fillRoundGrad(12, 14, 44, 36, 18, [[0, '#fff8e6'], [1, '#f3ddb0']]);
  strokeRound(12, 14, 44, 36, 18, '#e2bc72', 1.5);
  text('‹', 34, 32, 24, '#6a4314', 'center');
  hit(12, 14, 44, 36, () => { screenName = 'home'; });
  text('桃园义军', W / 2, 32, 20, '#fff0bd', 'center');

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 58, W, H - 58);
  ctx.clip();
  ctx.translate(0, -heroScroll);

  fillRound(16, 66, W - 32, 36, 12, 'rgba(223,176,92,.16)');
  text('义军令 ' + roster.tokens + ' · 每天签到、点赞、分享、看广告各 +1', 28, 84, 12, '#ffe9a8');

  const actions = [
    ['👍', '点赞 +1', 16, () => grantToken('likes')],
    ['📣', '分享 +1', 16 + (W - 48) / 3 + 8, () => onShare()],
    ['📺', '看广告 +1', 16 + 2 * ((W - 48) / 3 + 8), () => onRewarded()]
  ];
  const aw = (W - 48) / 3;
  actions.forEach((a, i) => {
    const x = 16 + i * (aw + 8);
    if (i === 2) fillRoundGrad(x, 112, aw, 44, 12, [[0, '#fae094'], [0.56, '#e4ac47'], [1, '#bc7e22']]);
    else fillRoundGrad(x, 112, aw, 44, 12, [[0, '#2b4e43'], [1, '#1d382f']]);
    icon(a[0], x + 16, 134, W < 380 ? 14 : 16);
    text(a[1], x + aw / 2 + 8, 134, W < 380 ? 11 : 12, i === 2 ? '#3d2513' : '#fff0bd', 'center');
    hit(x, 112 - heroScroll, aw, 44, a[3]);
  });

  fillRoundGrad(16, 166, W - 32, 44, 12, [[0, '#2b4e43'], [1, '#1d382f']]);
  icon('🗓️', 36, 188, 16);
  text(roster.dailyToken === todayKey() ? '今日已签到' : '每日签到 · 铜钱 + 义军令 +1', W / 2 + 8, 188, 13, '#fff0bd', 'center');
  hit(16, 166 - heroScroll, W - 32, 44, () => {
    if (roster.dailyToken === todayKey()) message = '今日已签到';
    else { roster.dailyToken = todayKey(); roster.tokens += 1; saveRoster(); message = '签到成功，义军令 +1'; }
  });

  text('开局只有刘备。张飞 12 枚，约 3 天；关羽 20 枚，约 5 天。', 20, 226, 11, '#b9ccc2');

  const slotW = (W - 48) / 3;
  ['城门', '要道', '转角'].forEach((name, i) => {
    const x = 16 + i * (slotW + 8);
    fillRound(x, 242, slotW, 52, 10, 'rgba(10,21,18,.62)');
    text(name, x + 10, 258, 12, '#fff0bd');
    const kind = roster.slots[i];
    text(kind ? heroNames[kind] : '空位', x + 10, 278, 12, '#f7eed6');
  });

  let y = 306;
  for (const kind of allHeroes) {
    fillRound(16, y, W - 32, 108, 12, 'rgba(10,21,18,.72)');
    const img = portraits[kind];
    const locked = !roster.unlocked[kind];
    if (img) {
      ctx.save();
      if (locked) {
        ctx.globalAlpha = 0.7;
        ctx.filter = 'grayscale(0.85)';
      }
      drawSprite(img, 24, y + 12, 64, 78);
      ctx.restore();
    }
    if (locked) icon('🔒', 56, y + 52, 18);
    const state = roster.unlocked[kind] ? ' · 已解锁' : ' · 未解锁';
    text(heroNames[kind] + state, 100, y + 22, 14, '#fff0bd');
    text(kind === 'liu' ? '开局即可上阵，坐镇城门。' : ('解锁需要 ' + heroCosts[kind] + ' 枚义军令'), 100, y + 44, 11, '#b9ccc2');
    text(kind === 'liu' ? '技能 · 集火令' : kind === 'guan' ? '技能 · 青龙斩' : kind === 'zhang' ? '技能 · 燕人怒吼' : '技能 · 客将技', 100, y + 64, 11, '#ffe9a8');
    if (locked) {
      const can = roster.tokens >= heroCosts[kind];
      if (can) fillRoundGrad(100, y + 76, W - 132, 24, 8, [[0, '#2b4e43'], [1, '#1d382f']]);
      else fillRound(100, y + 76, W - 132, 24, 8, '#3a4038');
      text(can ? '消耗 ' + heroCosts[kind] + ' 义军令解锁' : '还差 ' + (heroCosts[kind] - roster.tokens) + ' 枚义军令', 100 + (W - 132) / 2, y + 88, 11, '#fff', 'center');
      if (can) hit(100, y + 76 - heroScroll, W - 132, 24, () => unlockHero(kind));
    }
    y += 116;
  }
  text(message, W / 2, y + 8, 12, '#ffe9a8', 'center');
  ctx.restore();
}

function battleBox() {
  const top = 86;
  const bottom = H <= 700 ? 268 : 286;
  return { top, height: Math.max(160, H - top - bottom) };
}

function drawBattle() {
  const box = battleBox();
  ctx.fillStyle = '#cfe6a4';
  ctx.fillRect(0, 0, W, H);
  const padScreens = [];
  if (field && battleReady) {
    field.render(game, game.paused || game.ended ? 0 : 0.016);
    ctx.drawImage(glCanvas, 0, box.top, W, box.height);
    pads.forEach(([x, z], i) => {
      const [px, py] = field.project(x, 0.15, z);
      const sx = px / 100 * W;
      const sy = box.top + py / 100 * box.height;
      padScreens.push({ x: sx, y: sy });
      const built = game.towers.find(t => t.pad === i);
      ctx.beginPath();
      ctx.arc(sx, sy, 11, 0, Math.PI * 2);
      ctx.fillStyle = game.selectedPad === i ? '#f59e0b' : built ? '#166534' : 'rgba(255,255,255,.85)';
      ctx.fill();
      text(built ? 'Lv' + built.level : '+', sx, sy, 10, built ? '#fff' : '#173a2f', 'center');
      hit(sx - 16, sy - 16, 32, 32, () => { game.selectedPad = i; message = built ? '已选军械，可升级' : '已选地基，再点下方军械'; });
    });
  } else {
    text(loadingText || '正在载入战场…', W / 2, 320, 16, '#173a2f', 'center');
  }

  fillRound(8, 10, W - 16, 36, 12, '#1d382f');
  text('萌将守三国', 18, 28, 14, '#fff0bd');
  fillRoundGrad(W - 148, 14, 40, 28, 8, [[0, '#3d4a38'], [1, '#243024']]);
  text('声', W - 128, 28, 12, '#fff2cf', 'center');
  hit(W - 148, 14, 40, 28, () => audio.toggle());
  fillRoundGrad(W - 102, 14, 44, 28, 8, [[0, '#2b5043'], [1, '#1a352c']]);
  text('首页', W - 80, 28, 12, '#fff2cf', 'center');
  hit(W - 102, 14, 44, 28, () => leaveBattle());
  fillRoundGrad(W - 52, 14, 44, 28, 8, [[0, '#53312b'], [1, '#371e1b']]);
  text('重开', W - 30, 28, 12, '#ffe8d2', 'center');
  hit(W - 52, 14, 44, 28, () => resetBattle());

  const pillGap = 6;
  const hpW = Math.min(78, W * 0.22);
  const goldW = Math.min(100, W * 0.28);
  const waveW = Math.min(118, W - 24 - hpW - goldW - pillGap * 2);
  fillRound(12, 52, hpW, 28, 14, '#fff');
  icon('❤️', 26, 66, 13);
  text(String(game.hp), 48, 66, 13, '#9f1239');
  fillRound(12 + hpW + pillGap, 52, goldW, 28, 14, '#fff');
  text('军饷 ' + game.gold, 12 + hpW + pillGap + goldW / 2, 66, 12, '#92400e', 'center');
  fillRound(12 + hpW + goldW + pillGap * 2, 52, waveW, 28, 14, '#fff');
  icon('⚔️', 12 + hpW + goldW + pillGap * 2 + 14, 66, 13);
  text('第 ' + game.wave + ' / 5 波', 12 + hpW + goldW + pillGap * 2 + waveW / 2 + 6, 66, W < 380 ? 11 : 12, '#173a2f', 'center');

  if (field && battleReady) {
    for (const kind of roster.slots) {
      if (!kind) continue;
      const post = kind === 'liu' ? [4.55, -0.75] : kind === 'guan' ? [-0.8, 1] : kind === 'zhang' ? [-2.85, 3.35] : null;
      if (!post) continue;
      const [px, py] = field.project(post[0], 1.6, post[1]);
      let lx = px / 100 * W;
      let ly = box.top + py / 100 * box.height - 22;
      for (const pad of padScreens) {
        if (Math.abs(lx - pad.x) < 30 && Math.abs(ly - pad.y) < 24) {
          ly = pad.y - 30;
          if (lx > W - 42) lx = pad.x - 32;
        }
      }
      lx = Math.max(24, Math.min(W - 24, lx));
      ly = Math.max(box.top + 14, ly);
      fillRound(lx - 20, ly - 9, 40, 18, 9, '#fff8e6');
      text(heroNames[kind], lx, ly, 11, '#173a2f', 'center');
    }
  }

  const panelY = box.top + box.height + (H <= 700 ? 14 : 8);
  text(message, 16, panelY, 12, '#173a2f');

  const kinds = Object.keys(towers);
  const towerIcon = { arrow: '🏹', fire: '🪨', ice: '🥁', lightning: '⚡' };
  kinds.forEach((kind, i) => {
    const x = 12 + (i % 2) * ((W - 32) / 2 + 8);
    const y = panelY + 16 + Math.floor(i / 2) * 52;
    const tw = (W - 32) / 2;
    if (selectedTower === kind) fillRoundGrad(x, y, tw, 44, 12, [[0, '#fff3c4'], [1, '#ffd56a']]);
    else fillRound(x, y, tw, 44, 12, '#fffdf6');
    strokeRound(x, y, tw, 44, 12, selectedTower === kind ? '#ffffff' : '#ead7a6', 2);
    icon(towerIcon[kind], x + 18, y + 22, 16);
    text(towers[kind].name + ' ' + towers[kind].cost, x + tw / 2 + 8, y + 22, 12, '#4a3014', 'center');
    hit(x, y, tw, 44, () => buildOrSelect(kind));
  });

  const actionY = panelY + 124;
  const actionGap = 8;
  const actionW = (W - 24 - actionGap * 2) / 3;
  fillRoundGrad(12, actionY, actionW, 44, 14, [[0, '#ffbd4a'], [1, '#ff7a1a']]);
  strokeRound(12, actionY, actionW, 44, 14, '#ffe6ad', 2);
  text(game.active ? '交战中' : '迎战', 12 + actionW / 2, actionY + 22, 16, '#fff', 'center');
  hit(12, actionY, actionW, 44, () => beginWave());
  fillRound(12 + actionW + actionGap, actionY, actionW, 44, 14, '#fffdf6');
  strokeRound(12 + actionW + actionGap, actionY, actionW, 44, 14, '#ead7a6', 2);
  text('升级', 12 + actionW + actionGap + actionW / 2, actionY + 22, 16, '#3d2513', 'center');
  hit(12 + actionW + actionGap, actionY, actionW, 44, () => upgradeSelected());
  fillRound(12 + (actionW + actionGap) * 2, actionY, actionW, 44, 14, '#fffdf6');
  strokeRound(12 + (actionW + actionGap) * 2, actionY, actionW, 44, 14, '#ead7a6', 2);
  text('重开', 12 + (actionW + actionGap) * 2 + actionW / 2, actionY + 22, 16, '#3d2513', 'center');
  hit(12 + (actionW + actionGap) * 2, actionY, actionW, 44, () => resetBattle());

  const fabY = Math.min(H - 64, actionY + 52);
  fillCircleGrad(40, fabY + 28, 28, [[0, '#e7f1ff'], [0.55, '#3d7fd1'], [1, '#1a3f73']]);
  icon('🚩', 40, fabY + 20, 16);
  text('集火', 40, fabY + 42, 10, '#fff', 'center');
  hit(12, fabY, 56, 56, () => castFocus());
  fillCircleGrad(104, fabY + 28, 28, [[0, '#9dffd0'], [0.55, '#26a96c'], [1, '#0f5c3a']]);
  icon('🐉', 104, fabY + 20, 16);
  text(roster.slots.includes('guan') ? '青龙斩' : '未上阵', 104, fabY + 42, 10, '#fff', 'center');
  fillRound(W - 150, fabY + 10, 138, 36, 12, '#fff7ed');
  text('义军令 ' + roster.tokens, W - 81, fabY + 28, 12, '#9a3412', 'center');
}

function drawAd() {
  if (!adOverlay && !globalThis.__MG_AD) return;
  const overlay = adOverlay || { title: '测试广告', body: String(globalThis.__MG_AD && globalThis.__MG_AD.adUnitId) };
  ctx.fillStyle = 'rgba(15,23,42,.72)';
  ctx.fillRect(0, 0, W, H);
  fillRound(28, 250, 334, 280, 20, '#fff');
  text(overlay.title, W / 2, 290, 18, '#173a2f', 'center');
  wrapText(overlay.body, 52, 330, 286, 16, '#44403c');
  text('PLACEHOLDER', W / 2, 400, 12, '#b45309', 'center');
  fillRound(52, 440, 130, 44, 14, '#d6d3d1');
  text('关闭', 117, 462, 15, '#173a2f', 'center');
  hit(52, 440, 130, 44, () => finishOverlay(false));
  fillRound(208, 440, 130, 44, 14, '#ea580c');
  text(overlay.kind === 'share' ? '确认分享' : '看完', 273, 462, 15, '#fff', 'center');
  hit(208, 440, 130, 44, () => finishOverlay(true));
}

function wrapText(str, x, y, max, size, color) {
  ctx.font = '500 ' + size + 'px "WenQuanYi Micro Hei", sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  let line = '';
  let yy = y;
  for (const ch of str) {
    if (ctx.measureText(line + ch).width > max) {
      ctx.fillText(line, x, yy);
      line = ch;
      yy += size + 6;
    } else line += ch;
  }
  if (line) ctx.fillText(line, x, yy);
}

function finishOverlay(ok) {
  const kind = adOverlay && adOverlay.kind;
  adOverlay = null;
  if (globalThis.__MG_FINISH_AD) globalThis.__MG_FINISH_AD(ok);
  if (kind === 'share' && ok) {
    globalThis.__MG_SHARE_CONFIRMED = true;
    grantToken('shares');
  } else if (kind === 'rewarded' && ok) grantToken('ads');
  else if (kind) message = kind === 'share' ? '分享未完成，义军令未发放' : '广告未看完，义军令未发放';
  draw();
}

function draw() {
  hits.length = 0;
  if (screenName === 'home') drawHome();
  else if (screenName === 'heroes') drawHeroes();
  else drawBattle();
  drawAd();
}

function buildOrSelect(kind) {
  selectedTower = kind;
  game.selected = kind;
  if (game.selectedPad < 0) { message = '先点地图上的地基'; return; }
  if (game.towers.some(t => t.pad === game.selectedPad)) { message = '这块地基已有军械'; return; }
  const def = towers[kind];
  if (game.gold < def.cost) { message = '军饷不足'; return; }
  game.gold -= def.cost;
  game.towers.push({ pad: game.selectedPad, type: kind, level: 1, cool: 0, lastFire: -10, target: null });
  message = '已建造 ' + def.name;
  audio.tap();
}

function upgradeSelected() {
  const tower = game.towers.find(t => t.pad === game.selectedPad);
  if (!tower) { message = '先点一座已建军械'; return; }
  const cost = 40 * tower.level;
  if (game.gold < cost) { message = '军饷不足，升级需要 ' + cost; return; }
  game.gold -= cost;
  tower.level += 1;
  message = towers[tower.type].name + ' 升到 ' + tower.level + ' 级';
}

function castFocus() {
  if (game.focusCooldown > 0 || !game.enemies.length) { message = '集火令尚未就绪'; return; }
  const target = game.enemies[0];
  game.focusId = target.id;
  game.focusUntil = game.time + 4;
  game.focusCooldown = 12;
  game.fx.push({ t: 'focus' });
  message = '集火令：军械集火最近的敌军';
}

function beginWave() {
  if (game.active || game.ended || game.wave >= 5) return;
  game.wave += 1;
  game.spawning = 7 + game.wave * 2;
  game.spawnClock = 0;
  game.active = true;
  message = '第 ' + game.wave + ' 波来袭';
  audio.tap();
}

function resetBattle() {
  Object.assign(game, {
    time: 0, hp: 20, gold: 400, wave: 0, active: false, ended: false, paused: false,
    enemies: [], fallen: [], shots: [], towers: [], fx: [], selectedPad: -1,
    skillCooldown: 0, focusCooldown: 0, focusUntil: 0, spawning: 0, nextId: 0
  });
  message = '先点地基，再选军械';
}

function spawn() {
  const kind = game.spawning === 1 && game.wave === 5 ? 'boss' : game.spawning % 3 === 0 ? 'fast' : 'normal';
  const max = kind === 'boss' ? 440 : kind === 'fast' ? 42 : 65;
  game.enemies.push({ id: game.nextId++, kind, hp: max, max, d: 0, pos: [...path[0]], heading: segments[0].heading, slow: 0, hitAt: -100, elite: false });
}

function move(enemy, dt) {
  if (enemy.leaked) return game.time < enemy.leakUntil;
  enemy.slow = Math.max(0, enemy.slow - dt);
  const speed = { boss: .52, fast: 1.6, armor: .75, normal: 1 }[enemy.kind] || 1;
  enemy.d += dt * speed * (enemy.slow > 0 ? .45 : 1);
  if (enemy.d >= totalLength) {
    enemy.leaked = true;
    enemy.leakUntil = game.time + .68;
    enemy.pos = [...path[path.length - 1]];
    game.hp = Math.max(0, game.hp - (enemy.kind === 'boss' ? 7 : 1));
    audio.leak();
    return true;
  }
  let remaining = enemy.d;
  for (const seg of segments) {
    if (remaining <= seg.length) {
      const p = remaining / seg.length;
      enemy.pos = [seg.sx + seg.dx * p, seg.sz + seg.dz * p];
      enemy.heading = seg.heading;
      break;
    }
    remaining -= seg.length;
  }
  return true;
}

function update(dt) {
  if (!game.active || game.paused || game.ended) return;
  game.time += dt;
  game.focusCooldown = Math.max(0, game.focusCooldown - dt);
  if (game.focusUntil && game.time >= game.focusUntil) { game.focusUntil = 0; game.focusId = null; }
  if (game.spawning > 0) {
    game.spawnClock -= dt;
    if (game.spawnClock <= 0) {
      spawn();
      game.spawning -= 1;
      game.spawnClock = 0.7;
    }
  }
  game.fallen = game.fallen.filter(e => e.expires > game.time);
  game.shots = game.shots.filter(s => game.time - s.time < s.duration);
  game.enemies = game.enemies.filter(e => e.hp > 0 && move(e, dt));
  if (game.hp <= 0) {
    game.ended = true;
    game.active = false;
    message = '城寨失守';
    return;
  }
  for (const tower of game.towers) {
    tower.cool -= dt;
    if (tower.cool > 0) continue;
    const [x, z] = pads[tower.pad];
    const def = towers[tower.type];
    let best = null, bestD = def.range;
    const marked = game.focusUntil > game.time && game.enemies.find(e => e.id === game.focusId);
    for (const enemy of game.enemies) {
      const d = Math.hypot(enemy.pos[0] - x, enemy.pos[1] - z);
      if (marked && enemy === marked && d < def.range) { best = enemy; break; }
      if (d < bestD) { best = enemy; bestD = d; }
    }
    if (!best) continue;
    tower.cool = def.delay;
    tower.lastFire = game.time;
    best.hp = Math.max(0, best.hp - def.damage * (1 + 0.6 * (tower.level - 1)));
    best.hitAt = game.time;
    if (tower.type === 'ice') best.slow = 1.5;
    game.shots.push({ x, z, tx: best.pos[0], tz: best.pos[1], type: tower.type, time: game.time, duration: 0.4 });
    game.fx.push({ t: 'hit', x: best.pos[0], z: best.pos[1], amount: def.damage, kind: best.kind, kill: best.hp === 0 });
    audio.shot();
    if (best.hp === 0) {
      game.gold += best.kind === 'boss' ? 180 : 12;
      game.fallen.push({ ...best, expires: game.time + 1.05 });
      audio.hit();
    }
  }
  game.enemies = game.enemies.filter(e => e.hp > 0);
  if (game.active && game.spawning <= 0 && game.enemies.length === 0) {
    game.active = false;
    if (game.wave >= 5) {
      game.ended = true;
      stars[game.level] = Math.max(stars[game.level] || 0, game.hp >= 16 ? 3 : game.hp >= 8 ? 2 : 1);
      writeJSON(STARS_KEY, stars);
      message = '守住了 ' + levels[game.level];
      audio.win();
      showInterstitial();
    } else message = '这一波守住了，继续迎战';
  }
}

function loadSubpackage(name) {
  return new Promise((resolve, reject) => {
    wx.loadSubpackage({ name, success: resolve, fail: reject });
  });
}

let fieldLoad = null;
async function ensureField() {
  if (field && battleReady) return;
  if (fieldLoad) return fieldLoad;
  fieldLoad = (async () => {
    await loadSubpackage('battle');
    const chapter = chapterOf(game.level);
    if (chapter > 0) await loadSubpackage(chapterPack[chapter]);
    globalThis.__MG_ASSET_ROOT = './subpackages/battle/assets/';
    const roots = spriteRootsForLoaded();
    if (chapter > 0) {
      const prefix = chapterPrefix[chapter];
      for (const role of ['normal', 'fast', 'armor', 'elite', 'boss']) {
        roots[prefix + '-' + role] = './subpackages/' + chapterPack[chapter] + '/sprites/';
      }
    }
    globalThis.__MG_SPRITE_ROOTS = roots;
    if (!field) {
      loadingText = '正在载入三维战场…';
      if (screenName === 'battle') draw();
      const buttons = pads.map(() => {
        const node = document.createElement('button');
        node.hidden = false;
        node.style = { left: '0%', top: '0%', setProperty() {} };
        node.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 });
        return node;
      });
      const box = battleBox();
      glCanvas.width = W;
      glCanvas.height = box.height;
      glCanvas.clientWidth = W;
      glCanvas.clientHeight = box.height;
      field = new Battlefield(glCanvas, buttons, []);
      await field.load((n, total) => {
        loadingText = '载入模型 ' + n + ' / ' + total;
        if (screenName === 'battle') draw();
      });
      battleReady = true;
    }
    if (field.ensureChapterSprites) await field.ensureChapterSprites(chapter);
    field.setChapter && field.setChapter(chapter);
  })();
  try { await fieldLoad; }
  catch (err) { fieldLoad = null; throw err; }
}

async function enterBattle() {
  screenName = 'battle';
  resetBattle();
  game.slots = roster.slots;
  loadingText = '正在载入分包…';
  draw();
  try {
    await ensureField();
    loadingText = '';
    message = '先点地基，再选军械';
  } catch (err) {
    console.error(err);
    loadingText = '战场载入失败';
    globalThis.__MG_BATTLE_ERROR = String(err && (err.stack || err.message) || err);
    message = String(err && err.message || err);
  }
  draw();
}

function leaveBattle() {
  screenName = 'home';
  showInterstitial();
  draw();
}

function onTap(x, y) {
  audio.unlock();
  for (let i = hits.length - 1; i >= 0; i--) {
    const b = hits[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      b.action();
      draw();
      return;
    }
  }
}

function canvasPoint(clientX, clientY) {
  if (globalThis.__MG.isWx) return { x: clientX, y: clientY };
  const rect = screen.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * (W / rect.width),
    y: (clientY - rect.top) * (H / rect.height)
  };
}
function beginDrag(clientX, clientY) {
  const point = canvasPoint(clientX, clientY);
  drag = { x: point.x, y: point.y, scroll: heroScroll, moved: false, scrollable: screenName === 'heroes' && point.y >= 58 };
}
function moveDrag(clientX, clientY) {
  if (!drag || !drag.scrollable) return;
  const point = canvasPoint(clientX, clientY);
  const dy = drag.y - point.y;
  if (Math.abs(dy) > 6) drag.moved = true;
  if (!drag.moved) return;
  heroScroll = Math.max(0, Math.min(heroMaxScroll(), drag.scroll + dy));
  draw();
}
function endDrag(clientX, clientY) {
  if (!drag) return;
  const point = canvasPoint(clientX, clientY);
  const tapped = !drag.moved;
  drag = null;
  if (tapped) onTap(point.x, point.y);
}
function bindInput() {
  if (globalThis.__MG.isWx) {
    wx.onTouchStart(e => {
      const t = e.touches[0];
      beginDrag(t.clientX, t.clientY);
    });
    wx.onTouchMove(e => {
      const t = e.touches[0];
      if (t) moveDrag(t.clientX, t.clientY);
    });
    wx.onTouchEnd(e => {
      const t = (e.changedTouches && e.changedTouches[0]) || (drag ? { clientX: drag.x, clientY: drag.y } : null);
      if (t) endDrag(t.clientX, t.clientY);
      else drag = null;
    });
  } else {
    screen.addEventListener('pointerdown', e => beginDrag(e.clientX, e.clientY));
    screen.addEventListener('pointermove', e => moveDrag(e.clientX, e.clientY));
    screen.addEventListener('pointerup', e => endDrag(e.clientX, e.clientY));
    screen.addEventListener('pointercancel', () => { drag = null; });
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (screenName === 'battle') update(dt);
  draw();
  requestAnimationFrame(frame);
}

globalThis.__minigame = {
  get screen() { return screenName; },
  get ready() { return screenName !== 'battle' || battleReady || loadingText === '战场载入失败'; },
  get battleReady() { return battleReady; },
  openHeroes() { screenName = 'heroes'; heroScroll = 0; draw(); },
  scrollHeroesToEnd() { screenName = 'heroes'; heroScroll = heroMaxScroll(); draw(); },
  openHome() { screenName = 'home'; draw(); },
  enterBattle,
  beginWave,
  buildFirst() {
    game.selectedPad = 0;
    buildOrSelect('arrow');
    draw();
  },
  grantPreviewTokens(n) { roster.tokens = n; saveRoster(); draw(); },
  state() { return { screen: screenName, tokens: roster.tokens, wave: game.wave, enemies: game.enemies.length, towers: game.towers.length, hp: game.hp, message, loadingText, battleReady, heroScroll, heroMaxScroll: heroMaxScroll() }; }
};

bindInput();
Promise.all([loadPortraits(), loadPreviewFonts()]).then(async () => {
  message = '收集义军令，解锁关羽和张飞';
  draw();
  requestAnimationFrame(frame);
  ensureField().then(() => draw()).catch(err => {
    console.error(err);
    globalThis.__MG_BATTLE_ERROR = String(err && (err.stack || err.message) || err);
  });
  const shot = new URLSearchParams(location.search).get('shot');
  if (shot === 'heroes') {
    screenName = 'heroes';
    draw();
  } else if (shot === 'battle') {
    await enterBattle();
    game.selectedPad = 2;
    buildOrSelect('arrow');
    game.selectedPad = 4;
    buildOrSelect('fire');
    beginWave();
  }
}).catch(err => {
  message = '立绘载入失败';
  globalThis.__MG_BOOT_ERROR = String(err && (err.stack || err.message) || err);
  console.error(err);
  draw();
});
