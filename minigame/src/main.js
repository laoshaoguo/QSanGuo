import { Battlefield, path, pads, heroSpots } from './battlefield.js';
import { createMiniAudio } from './audio.js';
import { createProgression, retreatTasks, chestRewards, seasonPrize } from './progression.js';
import {
  readJSON, writeJSON, todayKey, showRewarded, shareGame, bindShare, loadPreviewFonts,
  rankRequest, REWARDED_AD_UNIT_ID, privacyAgreed, onPrivacyPopup, reportPrivacyChoice,
  readPrivacySetting, requirePrivacyAuthorize, openPrivacyContract
} from './platform.js';
import { AGE_NOTICE, PRIVACY_AGREE_BUTTON_ID } from './compliance.js';

const screen = globalThis.__MG.screen;
const info = globalThis.__MG.info || {};
const W = Math.round(info.windowWidth || screen.clientWidth || screen.width || 390);
const H = Math.round(info.windowHeight || screen.clientHeight || screen.height || 844);
const DPR = Math.min(2, Math.max(1, info.pixelRatio || globalThis.devicePixelRatio || 1));
const SAFE_TOP = globalThis.__MG.safeTop || 0;
screen.width = Math.round(W * DPR);
screen.height = Math.round(H * DPR);
const ctx = screen.getContext('2d');
const glCanvas = globalThis.__MG.glCanvas;
const audio = createMiniAudio();
let privacyPopup = null;
let privacyDeclined = false;
let ageNoticeOpen = false;
let privacyContractName = '《用户隐私保护指引》';

const levels = ['桃园起兵','涿郡保卫','决战张角','汜水截击','虎牢破阵','洛阳护送','官渡前哨','乌巢夜袭','赤壁决战','葭萌关','定军山','汉中决战','猇亭布防','火烧连营','白帝退守','街亭布阵','祁山对峙','五丈原'];
const levelDescriptions = ['刘关张起兵，守住第一道防线。','黄巾军猛攻涿郡，敌军数量增加。','张角亲率精锐来袭。','轻骑抢关，战鼓减速能截住骑队。','重甲先锋开路，用投石车集火。','骑兵与重甲逐波交替，留好技能。','甲士结阵推进，注意密集队列。','夜袭斥候出兵极快，守住转角。','精锐与快骑混编，末波双首领压阵。','奇数波轻骑奔袭，偶数波甲士推进。','每两波出现一名先锋首领，留意斥候回报。','前锋快骑冲阵，终波三名首领分批进军。','连营初成，步卒与轻骑混出，先把江岸守住。','重甲结阵压来，投石溅射比单射划算。','末波两名首领，青龙斩留到他们靠近。','轻骑绕关，战鼓卡在弯道上。','甲士一波比一波厚，升级军械再迎战。','终波三名首领分批进军，连弩与青龙斩一起留着。'];
const chapters = ['黄巾之乱','讨董勤王','群雄争锋','汉中争夺','夷陵鏖兵','北伐祁山'];
const chapterTags = ['黄巾之乱 · 涿郡起兵', '讨董勤王 · 关隘鏖战', '群雄争锋 · 决战千里', '汉中争夺 · 北伐前哨', '夷陵鏖兵 · 连营火起', '北伐祁山 · 陇右对峙'];
const chapterShort = ['黄巾', '讨董', '群雄', '汉中', '夷陵', '北伐'];
const homeMoods = ['麦浪金黄', '尘土攻城', '暮色连营', '山雾栈道', '连营火起', '祁山飞雪'];
const difficulties = [
  { name: '普通', hp: 1, speed: 1, interval: 1 },
  { name: '困难', hp: 1.25, speed: 1.08, interval: .9 },
  { name: '噩梦', hp: 1.55, speed: 1.16, interval: .78 }
];
const dailyRules = [
  { name: '黄巾急袭', description: '敌军行军速度提高 20%，初始军饷 380。', speed: 1.2, hp: 1, gold: 380, durability: 20 },
  { name: '精锐压境', description: '敌军生命提高 25%，初始军饷 460。', speed: 1, hp: 1.25, gold: 460, durability: 20 },
  { name: '孤城求援', description: '城寨耐久降至 14，敌军生命提高 10%，初始军饷 500。', speed: 1, hp: 1.1, gold: 500, durability: 14 }
];
const chapterPack = ['', 'chapter2', 'chapter3', 'chapter4', 'chapter5', 'chapter6'];
const chapterPrefix = ['hj', 'td', 'qx', 'hz', 'yl', 'bf'];
const heroNames = { liu: '刘备', guan: '关羽', zhang: '张飞', sunjian: '孙坚', zhaoyun: '赵云', huangzhong: '黄忠', xingbao: '关兴·张苞', zhuge: '诸葛亮' };
const heroRoles = { liu: '仁德鼓舞 · 集火令', guan: '青龙斩 · 主将', zhang: '燕人怒吼 · 先锋', sunjian: '猛虎突袭 · 客将', zhaoyun: '七进七出 · 枪阵', huangzhong: '百步穿杨 · 远射', xingbao: '将门合击 · 双璧', zhuge: '八阵图 · 谋主' };
const featuredHeroes = {
  sunjian: { chapter: 1, cost: 16, skill: '猛虎突袭', blurb: '讨董客将。本章可免费上阵；16 枚义军令，或本章三关都打出三星，即可永久解锁。' },
  zhaoyun: { chapter: 2, cost: 24, skill: '七进七出', blurb: '群雄援将。本章可免费上阵；24 枚义军令，或本章三关都打出三星，即可永久解锁。' },
  huangzhong: { chapter: 3, cost: 28, skill: '百步穿杨', blurb: '汉中老将。本章可免费上阵；28 枚义军令，或本章三关都打出三星，即可永久解锁。' },
  xingbao: { chapter: 4, cost: 32, skill: '将门合击', blurb: '夷陵双璧。本章可免费上阵；32 枚义军令，或本章三关都打出三星，即可永久解锁。' },
  zhuge: { chapter: 5, cost: 36, skill: '八阵图', blurb: '北伐军师。本章可免费上阵；36 枚义军令，或本章三关都打出三星，即可永久解锁。' }
};
const allHeroes = ['liu', 'guan', 'zhang', 'sunjian', 'zhaoyun', 'huangzhong', 'xingbao', 'zhuge'];
const slotNames = ['城门', '要道', '转角'];
const slotPosts = [heroSpots.liu, heroSpots.guan, heroSpots.zhang];
const heroCosts = { liu: 0, zhang: 12, guan: 20, sunjian: 16, zhaoyun: 24, huangzhong: 28, xingbao: 32, zhuge: 36 };
const towers = {
  arrow: { name: '弓弩箭楼', cost: 80, range: 2.7, damage: 16, delay: .65 },
  fire: { name: '霹雳投石车', cost: 110, range: 2.4, damage: 24, delay: 1.1 },
  ice: { name: '战鼓营寨', cost: 110, range: 2.6, damage: 11, delay: .8 },
  lightning: { name: '诸葛连弩台', cost: 140, range: 2.8, damage: 25, delay: 1.2 }
};
const towerIcon = { arrow: '🏹', fire: '🪨', ice: '🥁', lightning: '⚡' };
const towerShort = { arrow: '弓弩箭楼', fire: '霹雳投石', ice: '战鼓营寨', lightning: '诸葛连弩' };
const towerRole = { arrow: '速射', fire: '溅射', ice: '减速', lightning: '高伤' };
const chapterKindNames = [
  { normal: '黄巾步卒', fast: '黄巾快兵', armor: '黄巾力士', boss: '张角' },
  { normal: '西凉步卒', fast: '西凉铁骑', armor: '董卓甲士', boss: '董卓' },
  { normal: '诸侯矛兵', fast: '诸侯弓手', armor: '诸侯盾卫', boss: '袁绍' },
  { normal: '曹军矛兵', fast: '曹军轻骑', armor: '曹军盾兵', boss: '夏侯渊' },
  { normal: '吴军船兵', fast: '吴军火兵', armor: '吴军盾卫', boss: '陆逊' },
  { normal: '魏军矛兵', fast: '魏军弩手', armor: '魏军重甲', boss: '司马懿' }
];
const supplyOptions = [
  ['粮车到账', '军饷 +80', () => { gainGold(80); }],
  ['擂鼓助战', '下一波军械伤害 +30%', () => { game.volley = 1.3; }],
  ['抢修城门', '恢复 4 耐久', () => { game.hp = Math.min(20, game.hp + 4); }]
];
const boons = [
  ['军械伤害 +15%', () => { game.towerDamage *= 1.15; }],
  ['城寨恢复 5 耐久', () => { game.hp = Math.min(20, game.hp + 5); }],
  ['青龙斩冷却缩短 2 秒', () => { game.quickSkill = Math.min(10, game.quickSkill + 2); }],
  ['获得 180 军饷', () => { gainGold(180); }]
];
const segments = path.slice(1).map(([x, z], i) => {
  const [sx, sz] = path[i];
  const dx = x - sx, dz = z - sz;
  return { sx, sz, dx, dz, length: Math.hypot(dx, dz), heading: Math.atan2(-dx, -dz) };
});
const totalLength = segments.reduce((s, seg) => s + seg.length, 0);

const ROSTER_KEY = 'mengjiang_v26_roster';
const STARS_KEY = 'mengjiang_v22_stars';
const HINT_KEY = 'mengjiang_v25_hint';
const GIFT_KEY = 'mengjiang_v25_chapter_gift';
const NAME_KEY = 'mengjiang_v24_player_name';
const ID_KEY = 'mengjiang_v24_player_id';
const DAILY_BEST_KEY = 'mengjiang_v24_daily_personal_best';
const progression = createProgression(() => globalThis.localStorage, 'mengjiang_v25_camp', todayKey);

function defaultRoster() {
  return { unlocked: { liu: true, guan: false, zhang: false }, slots: ['liu', null, null], tokens: 0, likes: 0, shares: 0, ads: 0, dailyToken: '', likesDay: '', sharesDay: '', adsDay: '' };
}
function loadRoster() {
  const saved = readJSON(ROSTER_KEY, null);
  if (!saved || typeof saved !== 'object') return defaultRoster();
  const unlocked = { liu: true, guan: !!saved.unlocked?.guan, zhang: !!saved.unlocked?.zhang };
  for (const kind of Object.keys(featuredHeroes)) unlocked[kind] = !!saved.unlocked?.[kind];
  const slots = [0, 1, 2].map(i => {
    const kind = saved.slots?.[i];
    return unlocked[kind] || featuredHeroes[kind] ? kind : null;
  });
  if (!slots.includes('liu')) {
    const empty = slots.indexOf(null);
    slots[empty < 0 ? 0 : empty] = 'liu';
  }
  return {
    unlocked, slots,
    tokens: Math.max(0, Number(saved.tokens) || 0),
    likes: Math.max(0, Number(saved.likes) || 0),
    shares: Math.max(0, Number(saved.shares) || 0),
    ads: Math.max(0, Number(saved.ads) || 0),
    dailyToken: typeof saved.dailyToken === 'string' ? saved.dailyToken : '',
    likesDay: typeof saved.likesDay === 'string' ? saved.likesDay : '',
    sharesDay: typeof saved.sharesDay === 'string' ? saved.sharesDay : '',
    adsDay: typeof saved.adsDay === 'string' ? saved.adsDay : ''
  };
}

let roster = loadRoster();
let stars = readJSON(STARS_KEY, Array(levels.length).fill(0));
if (!Array.isArray(stars) || stars.length !== levels.length) stars = Array(levels.length).fill(0);
stars = stars.map(n => Number.isInteger(n) ? Math.max(0, Math.min(3, n)) : 0);

const portraits = {};
const hits = [];
const pops = [];
let screenName = 'home';
let message = '先点地基，再选军械';
let field = null;
let loadingText = '';
let battleReady = false;
let adOverlay = null;
let selectedTower = 'arrow';
let pageScroll = 0;
let slotPick = -1;
let heroesReturn = 'home';
let reward = null;
let boonChoices = null;
let rankMode = 'campaign';
let rankState = { loading: false, error: '', title: '', entries: [], personal: null, week: '', closed: false };
let nextPurse = 0;
let drag = null;

const game = {
  level: 0, difficulty: 0, stars, nextId: 0, time: 0, selected: 'arrow', selectedPad: -1,
  daily: false, dailyRule: null, dailyDate: null, endless: false,
  hp: 20, gold: 400, wave: 0, active: false, ended: false, paused: false,
  enemies: [], fallen: [], shots: [], towers: [], fx: [],
  skillCooldown: 0, focusCooldown: 0, focusUntil: 0, focusId: null,
  heroStrike: -100, guestStrike: -100, roarUntil: 0, slots: roster.slots,
  speed: 1, spawning: 0, spawnClock: 0, kills: 0, combo: 0, comboUntil: 0,
  volley: 1, claimedWave: 0, pendingBoon: false, towerDamage: 1, quickSkill: 0,
  guestCooldown: 0, guestAttack: 0, heroCooldown: 0, roarCooldown: 0,
  earned: 0, revived: false, goldDoubled: false,
  heroTraining: [{ level: 1, gear: 0, skill: 0 }, { level: 1, gear: 0, skill: 0 }, { level: 1, gear: 0, skill: 0 }]
};

function saveRoster() { writeJSON(ROSTER_KEY, roster); }
function saveStars() { writeJSON(STARS_KEY, stars); game.stars = stars; }
function campaignMode() { return !game.daily && !game.endless; }
function rules() { return difficulties[campaignMode() ? game.difficulty : 0]; }
function chapterOf(level) { return Math.min(5, Math.floor(level / 3)); }
function currentChapter() { return campaignMode() ? chapterOf(game.level) : 0; }
function campaignWaves(level) {
  const scaled = 5 + Math.floor(level / 3);
  return level < 12 ? scaled : Math.min(9, scaled);
}
function waveLimit() { return game.endless ? Infinity : game.daily ? 5 : campaignWaves(game.level); }
function frontierLevel() {
  const firstOpen = stars.findIndex((s, i) => !s && (i === 0 || stars[i - 1] > 0));
  return firstOpen >= 0 ? firstOpen : levels.length - 1;
}
function heroGrowthPoints() { return Math.min(9, stars.reduce((total, n) => total + n, 0)); }
function heroDeployed(kind) { return roster.slots.includes(kind); }
function heroPost(kind) {
  const slot = roster.slots.indexOf(kind);
  return slot < 0 ? null : slotPosts[slot];
}
function heroReady(kind) {
  if (!kind) return false;
  if (roster.unlocked[kind]) return true;
  const feat = featuredHeroes[kind];
  return !!(feat && campaignMode() && currentChapter() === feat.chapter);
}
function syncRoster() {
  game.slots = [...roster.slots];
  game.unlocked = { ...roster.unlocked };
}
function pruneFeaturedSlots() {
  let changed = false;
  roster.slots = roster.slots.map(kind => {
    if (kind && !heroReady(kind)) { changed = true; return null; }
    return kind;
  });
  if (!roster.slots.includes('liu')) {
    const empty = roster.slots.indexOf(null);
    roster.slots[empty < 0 ? 0 : empty] = 'liu';
    changed = true;
  }
  if (changed) saveRoster();
  syncRoster();
}
function firstSession() {
  try { return globalThis.localStorage.getItem(HINT_KEY) !== '1'; } catch { return false; }
}
function markFirstSession() {
  try { globalThis.localStorage.setItem(HINT_KEY, '1'); } catch {}
}
function placementLine() {
  const camera = '横向拖动转视角，双指缩放。';
  if (game.daily) return '先点地基，再选军械，迎战今日挑战。' + camera;
  if (firstSession()) return (heroDeployed('guan') ? '首战目标：守住三波。先点地基，再选军械，然后点青龙斩。' : '首战目标：守住桃园。先点地基，再选军械，刘备会下令集火。') + camera;
  if (campaignMode() && (stars[game.level] || 0) < 3) return '本关三星：守城后耐久留到 16。先点地基，再选军械。' + camera;
  return '先点地基，再选军械。' + camera;
}
function starScore() { return game.hp >= 16 ? 3 : game.hp >= 9 ? 2 : 1; }
function starGoalLine(score) {
  if (score >= 3) return '三星达成：剩余耐久 ' + game.hp + '（≥16）。';
  if (score === 2) return '二星（剩余耐久 ' + game.hp + '）。耐久留到 16 可拿三星。';
  return '一星（剩余耐久 ' + game.hp + '）。耐久留到 9 拿二星，16 拿三星。';
}
function nextRewardLine() {
  const save = progression.read();
  const claimed = save.lastClaim >= save.day || save.loginDay >= 7;
  const streak = claimed ? '签到 ' + Math.min(7, save.loginDay) + '/7' : '今日可签到 · ' + save.loginDay + '/7';
  if (!stars.some(Boolean)) return '首战：守住桃园拿第一星 · ' + streak;
  if (!roster.unlocked.zhang) return '张飞还差 ' + Math.max(0, heroCosts.zhang - roster.tokens) + ' 枚义军令 · ' + streak;
  if (!roster.unlocked.guan) return '关羽还差 ' + Math.max(0, heroCosts.guan - roster.tokens) + ' 枚义军令 · ' + streak;
  const nextFeat = Object.keys(featuredHeroes).find(kind => !roster.unlocked[kind]);
  if (nextFeat) return heroNames[nextFeat] + '还差 ' + Math.max(0, heroCosts[nextFeat] - roster.tokens) + ' 枚义军令 · ' + streak;
  const short = stars.findIndex(n => n > 0 && n < 3);
  if (short >= 0) return levels[short] + ' 还差三星 · ' + streak;
  return '名将已齐 · ' + streak;
}
function heroDamage(amount) {
  const guan = game.heroTraining[1];
  const bonus = (guan.level - 1) * .025 + guan.gear * .04 + (amount === 130 ? guan.skill * .08 : 0);
  return Math.round(amount * (1 + (game.daily ? 0 : heroGrowthPoints() * .04) + bonus));
}
function dailyRuleFor(day = todayKey()) {
  const [year, month, date] = day.split('-').map(Number);
  const index = Math.floor(Date.UTC(year, month - 1, date) / 86400000) % dailyRules.length;
  return dailyRules[index];
}
function getPlayerId() {
  try {
    let id = globalThis.localStorage.getItem(ID_KEY);
    if (!id) {
      id = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
      globalThis.localStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch {
    return 'previewplayer000000000000000001';
  }
}
function getPlayerName() {
  const fallback = '义军-' + getPlayerId().replace(/[^a-z0-9]/ig, '').slice(-4).toUpperCase();
  let saved = '';
  try { saved = globalThis.localStorage.getItem(NAME_KEY) || ''; } catch {}
  return (saved || fallback).replace(/[<>]/g, '').trim().slice(0, 12) || fallback;
}
function setPlayerName(name) {
  if (!privacyAgreed()) return getPlayerName();
  const clean = String(name || '').replace(/[<>]/g, '').trim().slice(0, 12) || getPlayerName();
  try { globalThis.localStorage.setItem(NAME_KEY, clean); } catch {}
  return clean;
}
function requestPrivacyAgain() {
  privacyDeclined = false;
  privacyPopup = { contractName: privacyContractName };
  draw();
  requirePrivacyAuthorize().then(ok => {
    privacyPopup = null;
    privacyDeclined = !ok;
    if (ok) bindShare();
    draw();
  });
}
function gainGold(amount) {
  game.gold += amount;
  game.earned = (game.earned || 0) + amount;
}
function stageLabel() {
  if (game.daily) return '每日挑战 · ' + (game.dailyRule?.name || '今日');
  if (game.endless) return '无尽守城';
  return '第' + (game.level + 1) + '关 · ' + levels[game.level] + ' · ' + rules().name;
}
function chapterGiftAmount() {
  if (game.daily || game.endless || (game.level % 3) !== 2) return 0;
  const claimed = readJSON(GIFT_KEY, []);
  return Array.isArray(claimed) && claimed.includes(Math.floor(game.level / 3)) ? 0 : 120;
}
function takeChapterGift() {
  const amount = chapterGiftAmount();
  if (!amount) return 0;
  const claimed = readJSON(GIFT_KEY, []);
  claimed.push(Math.floor(game.level / 3));
  writeJSON(GIFT_KEY, claimed);
  return amount;
}

function spriteRootsForChapter(chapter) {
  const roots = {};
  for (const kind of allHeroes.concat(['normal', 'fast', 'armor', 'boss'])) roots[kind] = './subpackages/battle/sprites/';
  for (const role of ['normal', 'fast', 'armor', 'elite', 'boss']) roots['hj-' + role] = './subpackages/battle/sprites/';
  if (chapter > 0) {
    const prefix = chapterPrefix[chapter];
    for (const role of ['normal', 'fast', 'armor', 'elite', 'boss']) {
      roots[prefix + '-' + role] = './subpackages/' + chapterPack[chapter] + '/sprites/';
    }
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
function fillRound(x, y, w, h, r, color, stroke, lineWidth) {
  roundRect(x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth || 1;
    ctx.stroke();
  }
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
const FONT = '"WenQuanYi Micro Hei", "PingFang SC", sans-serif';
const EMOJI = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';

function text(str, x, y, size, color, align, weight) {
  ctx.fillStyle = color || '#173a2f';
  ctx.font = (weight || 700) + ' ' + size + 'px ' + FONT;
  if (weight === 'bold') ctx.font = 'bold ' + size + 'px ' + FONT;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(str), x, y);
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
function wrapText(str, x, y, max, size, color) {
  ctx.font = '500 ' + size + 'px ' + FONT;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let line = '';
  let yy = y;
  for (const ch of String(str)) {
    if (ctx.measureText(line + ch).width > max) {
      ctx.fillText(line, x, yy);
      line = ch;
      yy += size + 6;
    } else line += ch;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}
function wrapTextTight(str, x, y, max, size, color) {
  ctx.font = '500 ' + size + 'px ' + FONT;
  const lines = [];
  let line = '';
  for (const ch of String(str)) {
    if (line && ctx.measureText(line + ch).width > max) {
      lines.push(line);
      line = ch;
    } else line += ch;
  }
  if (line) lines.push(line);
  if (lines.length > 1 && lines[lines.length - 1].length <= 2) {
    lines[lines.length - 2] += lines.pop();
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let yy = y;
  for (const item of lines) {
    ctx.fillText(item, x, yy);
    yy += size + 6;
  }
  return yy - (size + 6);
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
function scrollLimit(contentBottom) { return Math.max(0, contentBottom - H + 16); }
function heroMaxScroll() { return scrollLimit(430 + allHeroes.length * 168 + 48); }

function collectClaimed(kind) { return roster[kind + 'Day'] === todayKey(); }
function grantCollect(kind) {
  const names = { likes: '点赞', shares: '分享', ads: '看广告' };
  if (collectClaimed(kind)) {
    message = '今日' + names[kind] + '已经领过义军令了。';
    return false;
  }
  roster[kind + 'Day'] = todayKey();
  roster.tokens += 1;
  roster[kind] = (roster[kind] || 0) + 1;
  saveRoster();
  message = names[kind] + '已记下，义军令 +1。现在有 ' + roster.tokens + ' 枚。';
  return true;
}
function grantDailyToken() {
  const day = todayKey();
  if (roster.dailyToken === day) return false;
  roster.dailyToken = day;
  roster.tokens += 1;
  saveRoster();
  return true;
}
function checkIn() {
  if (!progression.login()) {
    message = '今日签到已经领过了。';
    return false;
  }
  grantDailyToken();
  message = '每日签到完成，铜钱已入账，义军令 +1。现在有 ' + roster.tokens + ' 枚。';
  return true;
}
async function onShare() {
  audio.tap();
  if (!privacyAgreed()) { requestPrivacyAgain(); return; }
  if (collectClaimed('shares')) { message = '今日分享已经领过义军令了。'; draw(); return; }
  globalThis.__MG_SHARE_CONFIRMED = false;
  if (!globalThis.__MG.isWx) {
    adOverlay = { kind: 'share', title: '分享（预览）', body: '确认分享后发放 1 枚义军令。正式环境走 wx.shareAppMessage。' };
    draw();
    return;
  }
  const ok = await shareGame('萌将守三国 · 桃园起兵');
  if (ok) grantCollect('shares');
  else message = '分享未完成，义军令未发放';
  draw();
}
async function onRewarded(kind) {
  audio.tap();
  if (!privacyAgreed()) { requestPrivacyAgain(); return; }
  if (kind === 'ads' && collectClaimed('ads')) { message = '今日看广告已经领过义军令了。'; draw(); return; }
  if (!globalThis.__MG.isWx) {
    adOverlay = { kind: kind || 'rewarded', title: '激励视频 · 测试占位', body: '广告位 ' + REWARDED_AD_UNIT_ID + '。看完才发奖励。' };
    draw();
    return;
  }
  const ended = await showRewarded();
  finishRewardAd(kind, ended);
  draw();
}
function finishRewardAd(kind, ended) {
  if (!ended) { message = '广告未看完，奖励未发放'; return; }
  if (kind === 'ads') grantCollect('ads');
  else if (kind === 'revive') grantRevive();
  else if (kind === 'double') grantDouble();
}
function unlockHero(kind) {
  const cost = heroCosts[kind] || 0;
  if (kind === 'liu' || roster.unlocked[kind] || roster.tokens < cost) return;
  roster.tokens -= cost;
  roster.unlocked[kind] = true;
  const empty = roster.slots.indexOf(null);
  if (empty >= 0) roster.slots[empty] = kind;
  syncRoster();
  saveRoster();
  message = heroNames[kind] + '已出山。可在武将槽里调整上阵。';
  audio.tap();
}
function assignSlot(slot, kind) {
  if (kind && !heroReady(kind)) return;
  const previous = roster.slots[slot];
  const other = kind ? roster.slots.indexOf(kind) : -1;
  roster.slots[slot] = kind || null;
  if (other >= 0 && other !== slot) roster.slots[other] = previous;
  if (!roster.slots.includes('liu') && roster.unlocked.liu) {
    const empty = roster.slots.indexOf(null);
    roster.slots[empty < 0 ? 0 : empty] = 'liu';
  }
  saveRoster();
  syncRoster();
  slotPick = -1;
  if (heroesReturn === 'battle') {
    screenName = 'battle';
    heroesReturn = 'home';
    message = slotNames[slot] + '：已安排 ' + (kind ? heroNames[kind] : '空位');
  }
}
function unlockFeaturedByStars(level) {
  const chapter = Math.floor(level / 3);
  const kind = Object.keys(featuredHeroes).find(id => featuredHeroes[id].chapter === chapter);
  if (!kind || roster.unlocked[kind]) return;
  const chapterStars = stars.slice(chapter * 3, chapter * 3 + 3);
  if (chapterStars.length < 3 || chapterStars.some(n => n < 3)) return;
  roster.unlocked[kind] = true;
  saveRoster();
  message = heroNames[kind] + '因本章三星通关，永久加入义军。';
}

function drawHeader(title, back) {
  ctx.fillStyle = '#0d1c18';
  ctx.fillRect(0, 0, W, H);
  fillRoundGrad(12, 14, 44, 36, 18, [[0, '#fff8e6'], [1, '#f3ddb0']]);
  strokeRound(12, 14, 44, 36, 18, '#e2bc72', 1.5);
  text('‹', 34, 32, 24, '#6a4314', 'center');
  hit(12, 14, 44, 36, back);
  text(title, W / 2, 32, 20, '#fff0bd', 'center');
}
function beginScrollClip() {
  pageScroll = Math.max(0, pageScroll);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 58, W, H - 58);
  ctx.clip();
  ctx.translate(0, -pageScroll);
}
function scrollHit(x, y, w, h, action) {
  if (y + h < 58 + pageScroll || y > H + pageScroll) return;
  hit(x, y - pageScroll, w, h, action);
}

const homePalettes = [
  { sky: ['#fff1b0', '#f3e7a4', '#d7e08a'], hillA: '#e2d36a', hillB: '#c6b44a', sun: '#ffe082', sunCore: '#fff3b0', cloud: 'rgba(255,248,220,.85)', petal: '#f0c020', far: 'rgba(168,152,72,.34)', branch: '#8a6230', shadow: 'rgba(106,90,40,.28)' },
  { sky: ['#e8dcc8', '#c8bba6', '#b4a278'], hillA: '#cbb892', hillB: '#a89068', sun: '#f0e2cc', sunCore: '#f7efe2', cloud: 'rgba(239,230,216,.85)', petal: '#d8c8a0', far: 'rgba(141,133,120,.34)', branch: '#6a5844', shadow: 'rgba(106,88,64,.28)' },
  { sky: ['#5c6a98', '#c48a78', '#f0a878'], hillA: '#8aaa58', hillB: '#6e8a40', sun: '#ffb070', sunCore: '#ffd0a4', cloud: 'rgba(240,208,192,.85)', petal: '#e09060', far: 'rgba(122,88,112,.34)', branch: '#6a4028', shadow: 'rgba(74,56,40,.28)' },
  { sky: ['#d5e0e4', '#b7c8d2', '#9eb0b4'], hillA: '#b4b8ae', hillB: '#8aa088', sun: '#e7eeea', sunCore: '#f4f7f8', cloud: 'rgba(244,247,248,.85)', petal: '#d0d8dc', far: 'rgba(138,147,144,.34)', branch: '#6a7874', shadow: 'rgba(90,104,88,.28)' },
  { sky: ['#d05028', '#f08838', '#ffc070'], hillA: '#a07848', hillB: '#8a6840', sun: '#ff6a1a', sunCore: '#ffe08a', cloud: 'rgba(240,192,160,.85)', petal: '#ff6a28', far: 'rgba(106,64,48,.34)', branch: '#4a3028', shadow: 'rgba(58,36,24,.28)' },
  { sky: ['#eef3f4', '#d5e6f0', '#c5d4dc'], hillA: '#e7eef2', hillB: '#d5dee4', sun: '#f7f8f8', sunCore: '#ffffff', cloud: 'rgba(255,255,255,.85)', petal: '#f4f7f8', far: 'rgba(154,163,166,.34)', branch: '#8a9898', shadow: 'rgba(138,152,152,.28)' }
];
function drawHomeMood(chapter, x, y, sx, sy) {
  if (chapter === 0) {
    ctx.strokeStyle = homePalettes[0].branch;
    ctx.lineWidth = Math.max(1.2, 2 * sx);
    ctx.beginPath(); ctx.moveTo(x + 16 * sx, y + 154 * sy); ctx.lineTo(x + 16 * sx, y + 124 * sy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 28 * sx, y + 158 * sy); ctx.lineTo(x + 30 * sx, y + 128 * sy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 338 * sx, y + 150 * sy); ctx.lineTo(x + 336 * sx, y + 122 * sy); ctx.stroke();
    ctx.fillStyle = homePalettes[0].petal;
    ctx.beginPath(); ctx.ellipse(x + 16 * sx, y + 120 * sy, 4 * sx, 8 * sy, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 30 * sx, y + 124 * sy, 3.5 * sx, 7 * sy, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 336 * sx, y + 118 * sy, 4 * sx, 8 * sy, 0, 0, Math.PI * 2); ctx.fill();
  } else if (chapter === 1) {
    ctx.fillStyle = 'rgba(239,230,216,.85)';
    ctx.beginPath(); ctx.ellipse(x + 48 * sx, y + 162 * sy, 26 * sx, 8 * sy, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 180 * sx, y + 166 * sy, 34 * sx, 7 * sy, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 300 * sx, y + 162 * sy, 28 * sx, 8 * sy, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6a4228';
    ctx.fillRect(x + 8 * sx, y + 118 * sy, 4 * sx, 28 * sy);
    ctx.fillStyle = '#a82828';
    ctx.beginPath(); ctx.moveTo(x + 12 * sx, y + 120 * sy); ctx.lineTo(x + 28 * sx, y + 126 * sy); ctx.lineTo(x + 12 * sx, y + 134 * sy); ctx.fill();
  } else if (chapter === 2) {
    ctx.fillStyle = '#c4a06a';
    ctx.beginPath(); ctx.moveTo(x + 18 * sx, y + 150 * sy); ctx.lineTo(x + 34 * sx, y + 122 * sy); ctx.lineTo(x + 50 * sx, y + 150 * sy); ctx.fill();
    ctx.fillStyle = '#e0c090';
    ctx.beginPath(); ctx.moveTo(x + 40 * sx, y + 154 * sy); ctx.lineTo(x + 54 * sx, y + 130 * sy); ctx.lineTo(x + 68 * sx, y + 154 * sy); ctx.fill();
    ctx.fillStyle = '#5a3218';
    ctx.beginPath(); ctx.ellipse(x + 58 * sx, y + 156 * sy, 8 * sx, 3 * sy, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7a22';
    ctx.beginPath(); ctx.moveTo(x + 58 * sx, y + 154 * sy); ctx.lineTo(x + 54 * sx, y + 142 * sy); ctx.lineTo(x + 62 * sx, y + 142 * sy); ctx.fill();
  } else if (chapter === 3) {
    ctx.fillStyle = '#8a9390';
    ctx.beginPath(); ctx.moveTo(x + 300 * sx, y + 132 * sy); ctx.lineTo(x + 324 * sx, y + 78 * sy); ctx.lineTo(x + 348 * sx, y + 132 * sy); ctx.fill();
    ctx.fillStyle = '#f7f8f8';
    ctx.beginPath(); ctx.moveTo(x + 312 * sx, y + 96 * sy); ctx.lineTo(x + 324 * sx, y + 74 * sy); ctx.lineTo(x + 336 * sx, y + 96 * sy); ctx.fill();
    ctx.fillStyle = 'rgba(244,247,248,.72)';
    ctx.beginPath(); ctx.ellipse(x + 70 * sx, y + 58 * sy, 46 * sx, 10 * sy, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 180 * sx, y + 48 * sy, 54 * sx, 9 * sy, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 250 * sx, y + 66 * sy, 40 * sx, 8 * sy, 0, 0, Math.PI * 2); ctx.fill();
  } else if (chapter === 4) {
    ctx.fillStyle = '#ff6a1a';
    ctx.beginPath(); ctx.moveTo(x + 22 * sx, y + 154 * sy); ctx.lineTo(x + 30 * sx, y + 128 * sy); ctx.lineTo(x + 38 * sx, y + 154 * sy); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 346 * sx, y + 156 * sy); ctx.lineTo(x + 352 * sx, y + 128 * sy); ctx.lineTo(x + 358 * sx, y + 156 * sy); ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath(); ctx.moveTo(x + 28 * sx, y + 148 * sy); ctx.lineTo(x + 32 * sx, y + 132 * sy); ctx.lineTo(x + 36 * sx, y + 148 * sy); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 348 * sx, y + 148 * sy); ctx.lineTo(x + 352 * sx, y + 132 * sy); ctx.lineTo(x + 356 * sx, y + 148 * sy); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(247,248,248,.9)';
    ctx.beginPath(); ctx.moveTo(x, y + 128 * sy); ctx.quadraticCurveTo(x + 90 * sx, y + 112 * sy, x + 180 * sx, y + 126 * sy); ctx.quadraticCurveTo(x + 270 * sx, y + 132 * sy, x + 360 * sx, y + 120 * sy); ctx.lineTo(x + 360 * sx, y + 138 * sy); ctx.quadraticCurveTo(x + 180 * sx, y + 132 * sy, x, y + 142 * sy); ctx.fill();
    ctx.fillStyle = '#f7f8f8';
    for (const [px, py, r] of [[48, 40, 3], [120, 28, 2.4], [200, 46, 2.8], [250, 24, 2.2]]) {
      ctx.beginPath(); ctx.arc(x + px * sx, y + py * sy, r * sx, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#9aa3a6';
    ctx.fillRect(x + 8 * sx, y + 124 * sy, 8 * sx, 28 * sy);
    ctx.fillRect(x + 34 * sx, y + 124 * sy, 8 * sx, 28 * sy);
    ctx.fillRect(x + 8 * sx, y + 124 * sy, 34 * sx, 5 * sy);
  }
}
function drawHomeScene(x, y, w, h, chapter) {
  const sx = w / 360, sy = h / 176;
  const pal = homePalettes[Math.max(0, Math.min(5, chapter | 0))];
  ctx.save();
  roundRect(x, y, w, h, 18);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, pal.sky[0]);
  sky.addColorStop(0.55, pal.sky[1]);
  sky.addColorStop(1, pal.sky[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(x + 292 * sx, y + 42 * sy, 24 * sx, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.sunCore;
  ctx.beginPath(); ctx.arc(x + 292 * sx, y + 42 * sy, 16 * sx, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.far;
  ctx.fillRect(x + 24 * sx, y + 78 * sy, 46 * sx, 44 * sy);
  ctx.beginPath(); ctx.moveTo(x + 18 * sx, y + 80 * sy); ctx.lineTo(x + 47 * sx, y + 56 * sy); ctx.lineTo(x + 76 * sx, y + 80 * sy); ctx.fill();
  ctx.fillRect(x + 288 * sx, y + 84 * sy, 44 * sx, 38 * sy);
  ctx.beginPath(); ctx.moveTo(x + 282 * sx, y + 86 * sy); ctx.lineTo(x + 310 * sx, y + 64 * sy); ctx.lineTo(x + 338 * sx, y + 86 * sy); ctx.fill();
  ctx.fillStyle = pal.cloud;
  ctx.beginPath(); ctx.ellipse(x + 86 * sx, y + 34 * sy, 22 * sx, 9 * sy, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 230 * sx, y + 28 * sy, 18 * sx, 8 * sy, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.hillA;
  ctx.beginPath(); ctx.moveTo(x, y + 136 * sy); ctx.quadraticCurveTo(x + 90 * sx, y + 112 * sy, x + 180 * sx, y + 132 * sy); ctx.quadraticCurveTo(x + 270 * sx, y + 148 * sy, x + w, y + 126 * sy); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.fill();
  ctx.fillStyle = pal.hillB;
  ctx.beginPath(); ctx.moveTo(x, y + 148 * sy); ctx.quadraticCurveTo(x + 110 * sx, y + 130 * sy, x + 220 * sx, y + 146 * sy); ctx.quadraticCurveTo(x + 300 * sx, y + 156 * sy, x + w, y + 142 * sy); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.fill();
  ctx.strokeStyle = pal.branch; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y + 26 * sy); ctx.quadraticCurveTo(x + 42 * sx, y + 32 * sy, x + 76 * sx, y + 18 * sy); ctx.stroke();
  ctx.fillStyle = pal.petal;
  for (const [px, py, r] of [[24, 22, 6], [52, 24, 5], [72, 17, 6], [118, 48, 3.5], [256, 54, 3.5], [326, 30, 4]]) {
    ctx.beginPath(); ctx.arc(x + px * sx, y + py * sy, r * sx, 0, Math.PI * 2); ctx.fill();
  }
  drawHomeMood(chapter | 0, x, y, sx, sy);
  const figures = [
    ['zhang', 62, 168, 116, 148, 30, 106],
    ['guan', 292, 168, 104, 156, 28, 102],
    ['liu', 178, 170, 112, 154, 30, 0]
  ];
  for (const [kind, fx, fy, fw, fh, shadow, lockY] of figures) {
    const img = portraits[kind];
    const locked = kind !== 'liu' && !roster.unlocked[kind];
    ctx.fillStyle = pal.shadow;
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

function openScreen(name) {
  screenName = name;
  pageScroll = 0;
  slotPick = -1;
  if (name === 'heroes') heroesReturn = 'home';
  if (name === 'rank') loadRanks(rankMode);
}

function drawHome() {
  const L = homeLayout();
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#1b4338');
  bg.addColorStop(0.55, '#14322a');
  bg.addColorStop(1, '#0e241f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const focus = frontierLevel();
  const starsTotal = stars.reduce((a, b) => a + b, 0);
  const cleared = stars.filter(Boolean).length;
  const chapterIndex = chapterOf(focus);
  const paid = progression.read().dailyPaid === todayKey();

  fillRound(L.pad, L.pad, 75.3, 26.3, 13, '#fff5d6');
  strokeRound(L.pad, L.pad, 75.3, 26.3, 13, '#e6b355', 2);
  icon('⭐', L.pad + 14, L.pad + 13.2, 13);
  text(starsTotal + ' / 54', L.pad + 28, L.pad + 13.2, 12, '#9e4710');
  fillRound(L.pad + 81.3, L.pad, 108, 26.3, 13, '#fff5d6');
  strokeRound(L.pad + 81.3, L.pad, 108, 26.3, 13, '#e6b355', 2);
  icon('⚔️', L.pad + 95.3, L.pad + 13.2, 13);
  text('伤害 +' + (heroGrowthPoints() * 4) + '%', L.pad + 109, L.pad + 13.2, 12, '#9e4710');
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
  text('当前关卡：第 ' + (focus + 1) + ' 关 · ' + levels[focus], W / 2, L.progressY, 12, '#6e4522', 'center');

  const chibiX = (W - L.chibiW) / 2;
  drawHomeScene(chibiX, L.chibiY, L.chibiW, L.chibiH, chapterIndex);
  if (L.bubble) {
    const speech = !roster.unlocked.guan && !roster.unlocked.zhang
      ? '“主公！刘备已整装待发，收集义军令可请关羽、张飞出山~”'
      : '“' + chapters[chapterIndex] + ' · ' + homeMoods[chapterIndex] + '，前往 ' + levels[focus] + '~”';
    fillRound(stageX + 12, L.speechY, stageW - 24, L.speechH, 13, '#fff');
    strokeRound(stageX + 12, L.speechY, stageW - 24, L.speechH, 13, '#e6b35c', 2);
    text(speech, W / 2, L.speechY + L.speechH / 2, W < 380 ? 10 : 11.5, '#5c3112', 'center');
  }
  fillRound(stageX + 12, L.hookY, stageW - 24, L.hookH, 12, '#fff6df');
  strokeRound(stageX + 12, L.hookY, stageW - 24, L.hookH, 12, '#e2c27a', 1.5);
  text(nextRewardLine(), W / 2, L.hookY + L.hookH / 2, L.short ? 11 : 12, '#6a3d12', 'center');
  hit(stageX + 12, L.hookY, stageW - 24, L.hookH, () => {
    if (!roster.unlocked.zhang || !roster.unlocked.guan) openScreen('heroes');
    else openScreen('camp');
  });
  fillRound(stageX + 12, L.playY, stageW - 24, L.playH, 24, '#a84e07');
  fillRoundGrad(stageX + 12, L.playY, stageW - 24, L.playH - 5, 22, [[0, '#ffe066'], [0.56, '#ffa826'], [1, '#ef7b16']]);
  strokeRound(stageX + 12, L.playY, stageW - 24, L.playH - 5, 22, '#fff6c9', 2);
  const playLabel = cleared > 0 ? '继续第 ' + (focus + 1) + ' 关 · ' + levels[focus] : '开始守城！';
  ctx.font = '800 16px ' + FONT;
  const playTextW = ctx.measureText(playLabel).width;
  const playIcon = 16;
  const playGroup = playIcon + 4 + playTextW;
  icon('⚔️', W / 2 - playGroup / 2 + playIcon / 2, L.playY + L.playH / 2 - 1, playIcon);
  text(playLabel, W / 2 - playGroup / 2 + playIcon + 4, L.playY + L.playH / 2 - 1, playLabel.length > 10 ? 13 : 16, '#472004', 'left', 800);
  hit(stageX + 12, L.playY, stageW - 24, L.playH, () => startCampaign(focus));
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
  hit(stageX + 12, L.routeBtnY, stageW - 24, 44, () => openScreen('route'));

  fillRound(L.pad, L.routeY, W - L.pad * 2, L.routeH, 18, '#fff6e4');
  strokeRound(L.pad, L.routeY, W - L.pad * 2, L.routeH, 18, '#dda54e', 2.5);
  icon('🗺️', L.pad + 18, L.headY, 14);
  text('闯关路线', L.pad + 32, L.headY, 13, '#7c3f12');
  fillRound(W - L.pad - 96, L.headY - 22, 86, 44, 22, '#ffe6a8');
  strokeRound(W - L.pad - 96, L.headY - 22, 86, 44, 22, '#dfa244', 1.5);
  text('全部 18 关 ›', W - L.pad - 53, L.headY, 11.5, '#7a3f10', 'center', 800);
  hit(W - L.pad - 96, L.headY - 22, 86, 44, () => openScreen('route'));

  const gapC = 6;
  const cardW = (W - L.pad * 2 - 20 - gapC * 2) / 3;
  for (let c = 0; c < 6; c++) {
    const col = c % 3, row = Math.floor(c / 3);
    const cx = L.pad + 10 + col * (cardW + gapC);
    const cy = L.previewY + row * (L.cardH + 6);
    const start = c * 3;
    const unlocked = start === 0 || stars[start - 1] > 0;
    const chapterStars = stars.slice(start, start + 3).reduce((a, b) => a + b, 0);
    fillRound(cx, cy, cardW, L.cardH, 12, unlocked ? (c === chapterIndex ? '#ffe08a' : '#fff') : '#ede4d2');
    strokeRound(cx, cy, cardW, L.cardH, 12, unlocked ? (c === chapterIndex ? '#ef9c24' : '#e7c27c') : '#cfc2ab', 2);
    ctx.fillStyle = unlocked ? '#d97a26' : '#988b76';
    ctx.beginPath(); ctx.arc(cx + cardW / 2, cy + (L.short ? 12 : 14), 9, 0, Math.PI * 2); ctx.fill();
    text(String(c + 1), cx + cardW / 2, cy + (L.short ? 12 : 14), 10, '#fff', 'center');
    text(chapterShort[c], cx + cardW / 2, cy + (L.short ? 32 : 34), 12, '#4f2c10', 'center');
    if (!L.short) {
      if (unlocked) text('★' + chapterStars + '/9', cx + cardW / 2, cy + 50, 10, '#a65c14', 'center');
      else icon('🔒', cx + cardW / 2, cy + 50, 12);
    }
    hit(cx, cy, cardW, L.cardH, () => openScreen('route'));
  }

  const modeGap = 7;
  const modeW = (W - L.pad * 2 - modeGap * 3) / 4;
  const modes = [
    ['📅', '每日挑战', paid ? '今日已入账' : '通关领 180 铜钱', [[0, '#ffe5e3'], [1, '#ffc2bd']], '#ffaaa3', '#6b1d1a', () => openScreen('daily')],
    ['⛺', '义军营地', '', [[0, '#defce9'], [1, '#b3f0cb']], '#8fe0b1', '#134a2d', () => openScreen('camp')],
    ['🏆', '排行榜', '', [[0, '#fff3cc'], [1, '#ffdf85']], '#f5c65c', '#5e3606', () => { rankMode = 'campaign'; openScreen('rank'); }],
    ['⚔️', '桃园武将', '', [[0, '#efe4ff'], [1, '#d8c2ff']], '#c3a4fa', '#381e66', () => openScreen('heroes')]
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
  drawAgeNotice();
  if (privacyDeclined && !privacyPopup) {
    const y = Math.min(H - 22, L.modeY + L.modeH + 22);
    text('未同意隐私指引，广告、分享和昵称暂不可用', 16, y, 11, '#ffe9a8', 'left');
    text('点此重新确认', 16, y + 18, 11, '#ffd27a', 'left');
    hit(12, y - 14, W - 90, 40, () => requestPrivacyAgain());
  }
}

function drawAgeNotice() {
  const L = homeLayout();
  const w = 58, h = 64;
  const x = W - 10 - w;
  const y = Math.min(H - h - 8, L.modeY + L.modeH + 8);
  fillRound(x, y, w, h, 8, '#1d6b45');
  strokeRound(x, y, w, h, 8, '#d7fbe5', 2);
  text(AGE_NOTICE.rating, x + w / 2, y + 22, 16, '#fff', 'center', 800);
  text('适龄提示', x + w / 2, y + 44, 10, '#e8fff2', 'center');
  hit(x, y, w, h, () => { ageNoticeOpen = true; });
  if (!(privacyDeclined && !privacyPopup)) {
    text(AGE_NOTICE.summary, 16, Math.min(H - 18, y + 28), 12, '#d7fbe5', 'left');
    hit(12, Math.min(H - 36, y + 12), 120, 28, () => { ageNoticeOpen = true; });
  }
}

function drawAgeNoticeDialog() {
  if (!ageNoticeOpen) return;
  ctx.fillStyle = 'rgba(8,16,14,.62)';
  ctx.fillRect(0, 0, W, H);
  fillRound(28, 250, W - 56, 280, 18, '#fff8ea');
  text(AGE_NOTICE.title + ' ' + AGE_NOTICE.rating, W / 2, 292, 20, '#173a2f', 'center');
  wrapText(AGE_NOTICE.detail, 52, 340, W - 104, 14, '#3f3a32');
  fillRoundGrad(52, 450, W - 104, 44, 14, [[0, '#ffe066'], [1, '#ef7b16']]);
  text('知道了', W / 2, 472, 15, '#472004', 'center');
  hit(52, 450, W - 104, 44, () => { ageNoticeOpen = false; });
}

function drawPrivacyPopup() {
  if (!privacyPopup) return;
  ctx.fillStyle = 'rgba(8,16,14,.72)';
  ctx.fillRect(0, 0, W, H);
  fillRound(22, 150, W - 44, 520, 18, '#fff8ea');
  text('用户隐私保护提示', W / 2, 188, 20, '#173a2f', 'center');
  wrapText('在使用广告、分享、排行榜昵称和联网成绩前，请阅读并同意' + (privacyPopup.contractName || privacyContractName) + '。拒绝后仍可继续游戏，但这些功能会保持关闭。', 44, 230, W - 88, 14, '#3f3a32');
  text(privacyPopup.contractName || privacyContractName, W / 2, 360, 14, '#1d4ed8', 'center');
  hit(44, 344, W - 88, 32, () => {
    openPrivacyContract().then(ok => {
      if (!ok) message = '暂时无法打开隐私保护指引。';
      draw();
    });
  });
  wrapText('请点击下方按钮作出选择。同意后才会调用广告、分享和用户信息相关能力。', 44, 400, W - 88, 13, '#5c5346');
  fillRound(44, 560, 130, 46, 14, '#efe4cc');
  text('拒绝', 109, 583, 16, '#173a2f', 'center');
  hit(44, 560, 130, 46, () => finishPrivacyChoice(false));
  fillRoundGrad(W - 174, 560, 130, 46, 14, [[0, '#ffe066'], [1, '#ef7b16']]);
  text('同意', W - 109, 583, 16, '#472004', 'center');
  hit(W - 174, 560, 130, 46, () => finishPrivacyChoice(true));
}

function finishPrivacyChoice(agreed) {
  reportPrivacyChoice(agreed, PRIVACY_AGREE_BUTTON_ID);
  privacyPopup = null;
  privacyDeclined = !agreed;
  if (agreed) bindShare();
  else message = '未同意隐私保护指引，广告、分享和用户信息暂不可用。';
  draw();
}

function featuredSkillText(kind) {
  return {
    sunjian: '对身边敌军猛砍一圈，适合堵住路口。',
    zhaoyun: '连续刺击附近多名敌军，专打冲在前面的人。',
    huangzhong: '向远处连射，优先打走得最远的敌军。',
    xingbao: '两人同时出手，近处敌军连吃两下。',
    zhuge: '布下八阵，范围内敌军减速并受到火攻。'
  }[kind] || '';
}

function drawHeroes() {
  pageScroll = Math.max(0, Math.min(heroMaxScroll(), pageScroll));
  drawHeader('桃园义军', () => { screenName = heroesReturn; heroesReturn = 'home'; });
  beginScrollClip();
  fillRound(16, 66, W - 32, 36, 12, 'rgba(223,176,92,.16)');
  text('义军令 ' + roster.tokens + ' · 每天签到、点赞、分享、看广告各 +1', 28, 84, 12, '#ffe9a8');

  const aw = (W - 48) / 3;
  const collect = [
    ['👍', collectClaimed('likes') ? '今日已点赞' : '点赞 +1', () => grantCollect('likes')],
    ['📣', collectClaimed('shares') ? '今日已分享' : '分享 +1', () => onShare()],
    ['📺', collectClaimed('ads') ? '今日已看广告' : '看广告 +1', () => onRewarded('ads')]
  ];
  collect.forEach((a, i) => {
    const x = 16 + i * (aw + 8);
    if (i === 2) fillRoundGrad(x, 112, aw, 44, 12, [[0, '#fae094'], [0.56, '#e4ac47'], [1, '#bc7e22']]);
    else fillRoundGrad(x, 112, aw, 44, 12, [[0, '#2b4e43'], [1, '#1d382f']]);
    icon(a[0], x + 16, 134, W < 380 ? 14 : 16);
    text(a[1], x + aw / 2 + 8, 134, W < 380 ? 10 : 12, i === 2 ? '#3d2513' : '#fff0bd', 'center');
    scrollHit(x, 112, aw, 44, a[2]);
  });

  const claimed = progression.read().lastClaim >= todayKey() || progression.read().loginDay >= 7;
  fillRoundGrad(16, 166, W - 32, 44, 12, [[0, '#2b4e43'], [1, '#1d382f']]);
  icon('🗓️', 36, 188, 16);
  text(claimed ? '今日已签到' : '每日签到 · 铜钱 + 义军令 +1', W / 2 + 8, 188, 13, '#fff0bd', 'center');
  scrollHit(16, 166, W - 32, 44, () => checkIn());
  text('开局只有刘备。张飞 12 枚，约 3 天；关羽 20 枚，约 5 天。', 20, 226, 11, '#b9ccc2');

  const slotW = (W - 48) / 3;
  slotNames.forEach((name, i) => {
    const x = 16 + i * (slotW + 8);
    fillRound(x, 242, slotW, 52, 10, 'rgba(10,21,18,.62)');
    text(name, x + 10, 258, 12, '#fff0bd');
    const kind = roster.slots[i];
    text(kind ? heroNames[kind] : '空位', x + 10, 278, 12, '#f7eed6');
    scrollHit(x, 242, slotW, 52, () => { slotPick = i; });
  });

  let y = 310;
  for (const kind of allHeroes) {
    const cardH = 156;
    fillRound(16, y, W - 32, cardH, 12, 'rgba(10,21,18,.72)');
    const img = portraits[kind];
    const locked = !roster.unlocked[kind] && !heroReady(kind);
    if (img) {
      ctx.save();
      if (locked) { ctx.globalAlpha = 0.7; ctx.filter = 'grayscale(0.85)'; }
      drawSprite(img, 24, y + 28, 64, 78);
      ctx.restore();
    }
    if (locked) icon('🔒', 56, y + 68, 18);
    const guest = featuredHeroes[kind] && !roster.unlocked[kind] && heroReady(kind);
    const state = roster.unlocked[kind] ? (heroDeployed(kind) ? ' · 已上阵' : ' · 待命') : guest ? ' · 本章客将' : ' · 未解锁';
    text(heroNames[kind] + ' · ' + heroRoles[kind] + state, 100, y + 16, 12, '#fff0bd');
    const blurb = kind === 'liu' ? '开局即可上阵，坐镇城门。' : kind === 'guan' ? '20 枚义军令解锁，约 5 天。上阵后可放青龙斩。' : kind === 'zhang' ? '12 枚义军令解锁，约 3 天。上阵后怒吼减速。' : featuredHeroes[kind].blurb;
    const blurbEnd = wrapTextTight(blurb, 100, y + 36, W - 132, 11, '#b9ccc2');
    const skill = kind === 'liu' ? '技能 · 集火令：下令后，能打到的军械集火靠近城门的敌军 4 秒。'
      : kind === 'guan' ? '技能 · 青龙斩：对周身要道大范围敌军造成爆发伤害。'
      : kind === 'zhang' ? '技能 · 燕人怒吼：周期性威慑，减缓附近敌军推进。'
      : '技能 · ' + featuredHeroes[kind].skill + '：' + featuredSkillText(kind);
    wrapTextTight(skill, 100, blurbEnd + 18, W - 132, 11, '#ffe9a8');
    if (!roster.unlocked[kind] && kind !== 'liu') {
      const can = roster.tokens >= heroCosts[kind];
      const by = y + cardH - 28;
      if (can) fillRoundGrad(100, by, W - 132, 22, 8, [[0, '#fae094'], [1, '#bc7e22']]);
      else fillRound(100, by, W - 132, 22, 8, '#3a4038');
      text(can ? '消耗 ' + heroCosts[kind] + ' 义军令解锁' : '还差 ' + (heroCosts[kind] - roster.tokens) + ' 枚义军令', 100 + (W - 132) / 2, by + 11, 11, can ? '#3d2513' : '#fff', 'center');
      if (can) scrollHit(100, by, W - 132, 22, () => unlockHero(kind));
    }
    y += cardH + 8;
  }
  text('义军声望 ' + heroGrowthPoints() + ' / 9 星 · 武将伤害 +' + (heroGrowthPoints() * 4) + '%', 20, y + 8, 12, '#ffe9a8');
  text('星级累积为义军声望，每颗星让武将伤害提升 4%。', 20, y + 28, 11, '#b9ccc2');
  text(message, W / 2, y + 50, 12, '#ffe9a8', 'center');
  ctx.restore();
  if (slotPick >= 0) drawSlotPicker();
}

function drawSlotPicker() {
  ctx.fillStyle = 'rgba(8,16,14,.72)';
  ctx.fillRect(0, 0, W, H);
  hit(0, 0, W, H, () => { slotPick = -1; });
  fillRound(24, 120, W - 48, 520, 18, '#143028');
  hit(24, 120, W - 48, 520, () => {});
  text(slotNames[slotPick] + ' · 选择武将', W / 2, 150, 16, '#fff0bd', 'center');
  const choices = [null, ...allHeroes];
  choices.forEach((kind, i) => {
    const y = 176 + i * 46;
    const ready = !kind || heroReady(kind);
    fillRound(40, y, W - 80, 40, 10, ready ? '#1d3d32' : '#24302c');
    const guest = kind && featuredHeroes[kind] && !roster.unlocked[kind] && heroReady(kind);
    text(!kind ? '空位' : heroNames[kind] + (ready ? (guest ? ' · 本章客将' : '') : ' · 未解锁'), W / 2, y + 20, 13, ready ? '#fff0bd' : '#8aa399', 'center');
    if (ready) hit(40, y, W - 80, 40, () => assignSlot(slotPick, kind));
  });
  hit(0, 0, W, 120, () => { slotPick = -1; });
  hit(0, 640, W, H - 640, () => { slotPick = -1; });
}

function routeContentBottom() { return 180 + chapters.length * 268; }
function drawRoute() {
  const contentBottom = routeContentBottom();
  pageScroll = Math.max(0, Math.min(scrollLimit(contentBottom), pageScroll));
  drawHeader('九州征战路线图', () => { screenName = 'home'; });
  beginScrollClip();
  const cleared = stars.filter(Boolean).length;
  const starsTotal = stars.reduce((a, b) => a + b, 0);
  text('已征服 ' + cleared + ' / 18 关 · 累计星级 ' + starsTotal + ' / 54 ★', 20, 78, 13, '#ffe9a8');
  text('当前难度：' + rules().name, 20, 100, 12, '#b9ccc2');
  difficulties.forEach((diff, i) => {
    const x = 16 + i * ((W - 48) / 3 + 8);
    const w = (W - 48) / 3;
    if (game.difficulty === i) fillRoundGrad(x, 116, w, 32, 10, [[0, '#ffe066'], [1, '#ef7b16']]);
    else fillRound(x, 116, w, 32, 10, '#1d3d32');
    text(diff.name, x + w / 2, 132, 13, game.difficulty === i ? '#472004' : '#fff0bd', 'center');
    scrollHit(x, 116, w, 32, () => { game.difficulty = i; message = '战役难度：' + diff.name; });
  });
  let y = 164;
  chapters.forEach((chapterName, c) => {
    const start = c * 3;
    const unlocked = start === 0 || stars[start - 1] > 0;
    const chapterStars = stars.slice(start, start + 3).reduce((a, b) => a + b, 0);
    fillRound(16, y, W - 32, 252, 14, unlocked ? 'rgba(255,246,228,.08)' : 'rgba(255,255,255,.04)');
    text('第 ' + (c + 1) + ' 章  ' + chapterName, 28, y + 20, 14, '#fff0bd');
    text(chapterTags[c] + ' · 每关 ' + campaignWaves(start) + ' 波', 28, y + 40, 11, '#b9ccc2');
    text(unlocked ? '★ ' + chapterStars + ' / 9' : '待解锁', W - 28, y + 20, 12, '#ffe9a8', 'right');
    for (let offset = 0; offset < 3; offset++) {
      const idx = start + offset;
      const locked = idx > 0 && !stars[idx - 1];
      const ny = y + 56 + offset * 62;
      fillRound(28, ny, W - 56, 56, 10, locked ? '#2c3834' : (idx === game.level && campaignMode() ? '#3a2a12' : '#1d3d32'));
      const starText = stars[idx] ? '★'.repeat(stars[idx]) + '☆'.repeat(3 - stars[idx]) : locked ? '需前关通关' : '可出战';
      text('第 ' + (idx + 1) + ' 关  ' + levels[idx], 40, ny + 14, 12, locked ? '#d5e4dc' : '#fff0bd');
      text(levelDescriptions[idx], 40, ny + 32, 10, locked ? '#8aa399' : '#b9ccc2');
      text(starText, W - 40, ny + 42, 11, '#ffe9a8', 'right');
      if (!locked) scrollHit(28, ny, W - 56, 56, () => startCampaign(idx));
    }
    y += 264;
  });
  ctx.restore();
}

function drawDaily() {
  drawHeader('每日挑战', () => { screenName = 'home'; });
  const day = todayKey();
  const rule = dailyRuleFor(day);
  let best = 0;
  try { best = Number(globalThis.localStorage.getItem(DAILY_BEST_KEY + '_' + day) || 0); } catch {}
  const paid = progression.read().dailyPaid === day;
  fillRound(16, 70, W - 32, 250, 16, 'rgba(255,246,228,.08)');
  text('挑战日期：' + day, 32, 96, 14, '#fff0bd');
  text('今日词条：' + rule.name, 32, 124, 14, '#fff0bd');
  wrapText(rule.description, 32, 152, W - 64, 13, '#b9ccc2');
  text(best ? '本设备今日最佳：' + best + ' 分' : '本设备今日最佳：尚未通关', 32, 196, 13, '#ffe9a8');
  wrapText(paid ? '今日奖励已入账军营。明天通关还能再领 180 铜钱和一枚碎片。' : '通关一次，军营入账 180 铜钱和一枚武将碎片。奖励记在这台设备上，明天还能再领。', 32, 228, W - 64, 12, '#b9ccc2');
  text('排行榜昵称：' + getPlayerName(), 32, 292, 13, '#fff0bd');
  fillRound(W - 120, 276, 88, 32, 10, '#1d3d32');
  text('改名', W - 76, 292, 12, '#fff0bd', 'center');
  hit(W - 120, 276, 88, 32, () => editName());
  wrapText('通关后自动更新联网排行。总榜按通关关卡、星级和军功排序；每日榜按当天挑战分数排序。', 20, 340, W - 40, 12, '#b9ccc2');
  fillRoundGrad(16, 400, W - 32, 48, 16, [[0, '#ffe066'], [0.56, '#ffa826'], [1, '#ef7b16']]);
  text('开始今日挑战', W / 2, 424, 16, '#472004', 'center');
  hit(16, 400, W - 32, 48, () => startDaily());
  fillRound(16, 460, W - 32, 44, 14, '#1d3d32');
  text('查看今日排行', W / 2, 482, 15, '#fff0bd', 'center');
  hit(16, 460, W - 32, 44, () => { rankMode = 'daily'; openScreen('rank'); });
  text(message, W / 2, 530, 12, '#ffe9a8', 'center');
}

function editName() {
  if (!privacyAgreed()) { requestPrivacyAgain(); return; }
  const current = getPlayerName();
  if (typeof wx !== 'undefined' && wx.showKeyboard && globalThis.__MG.isWx) {
    wx.showKeyboard({ defaultValue: current, maxLength: 12, confirmType: 'done' });
    wx.onKeyboardConfirm && wx.onKeyboardConfirm(res => { setPlayerName(res.value); draw(); });
    return;
  }
  const next = typeof prompt === 'function' ? prompt('排行榜昵称', current) : current;
  if (next != null) setPlayerName(next);
}

function drawCamp() {
  const save = progression.read();
  const points = progression.activity(save);
  const contentBottom = 980;
  pageScroll = Math.max(0, Math.min(scrollLimit(contentBottom), pageScroll));
  drawHeader('义军营地', () => { screenName = 'home'; });
  beginScrollClip();
  fillRound(16, 68, W - 32, 44, 12, 'rgba(223,176,92,.16)');
  text('军营铜钱', 28, 90, 13, '#ffe9a8');
  text('🪙 ' + save.coins, W - 28, 90, 16, '#fff0bd', 'right');

  text('七日签到  ' + save.loginDay + ' / 7 天', 20, 132, 14, '#fff0bd');
  text('每天领一档铜钱，并送 1 枚义军令。漏签保留进度。', 20, 154, 11, '#b9ccc2');
  const loginDone = save.lastClaim >= save.day || save.loginDay >= 7;
  fillRoundGrad(16, 170, W - 32, 40, 12, [[0, '#2b4e43'], [1, '#1d382f']]);
  text(save.loginDay >= 7 ? '七日奖励领完' : loginDone ? '今日已领' : '领取第 ' + (save.loginDay + 1) + ' 天奖励 · 义军令 +1', W / 2, 190, 13, '#fff0bd', 'center');
  if (!loginDone) scrollHit(16, 170, W - 32, 40, () => checkIn());

  text('每日任务  ' + points + ' / 100 活跃', 20, 232, 14, '#fff0bd');
  fillRound(16, 248, W - 32, 10, 5, '#1d382f');
  fillRound(16, 248, Math.max(8, (W - 32) * Math.min(100, points) / 100), 10, 5, '#e4ac47');
  retreatTasks.forEach((task, i) => {
    const cur = save.counts[task[0]] || 0;
    const done = cur >= task[2];
    text((done ? '✅ ' : '• ') + task[1] + '  ' + cur + '/' + task[2] + ' · +' + task[3], 24, 278 + i * 22, 12, done ? '#b9f3cf' : '#f7eed6');
  });
  chestRewards.forEach((chest, i) => {
    const x = 16 + i * ((W - 48) / 3 + 8);
    const w = (W - 48) / 3;
    const ready = points >= chest[0] && !save.chests.includes(i);
    fillRound(x, 396, w, 40, 10, ready ? '#3a2a12' : '#24302c');
    text(chest[0] + ' 活跃 · ' + (save.chests.includes(i) ? '已领' : '宝箱'), x + w / 2, 416, 11, '#fff0bd', 'center');
    if (ready) scrollHit(x, 396, w, 40, () => { progression.chest(i); message = '宝箱已领取'; });
  });

  text('武将养成', 20, 460, 14, '#fff0bd');
  text('养成加成于下一局战役或无尽守城生效。', 20, 480, 11, '#b9ccc2');
  save.heroes.forEach((hero, i) => {
    const y = 500 + i * 118;
    fillRound(16, y, W - 32, 108, 12, 'rgba(10,21,18,.72)');
    text(heroNamesForCamp(i) + '  Lv.' + hero.level + ' · 装备 ' + hero.gear + ' · 技能 ' + hero.skill + ' · 碎片 ' + save.shards[i], 28, y + 18, 12, '#fff0bd');
    const labels = [
      [hero.level >= 10 ? '等级满' : '升级 ' + hero.level * 100, 'level', hero.level < 10 && save.coins >= hero.level * 100],
      [hero.gear >= 3 ? '装备满' : '强化 ' + (hero.gear + 1) * 250, 'gear', hero.gear < 3 && save.coins >= (hero.gear + 1) * 250],
      [hero.skill >= 3 ? '技能满' : '技能 ' + (hero.skill + 1) * 3 + '碎片', 'skill', hero.skill < 3 && save.shards[i] >= (hero.skill + 1) * 3]
    ];
    labels.forEach((item, n) => {
      const x = 28 + n * ((W - 72) / 3 + 6);
      const w = (W - 72) / 3;
      fillRound(x, y + 40, w, 48, 10, item[2] ? '#1d3d32' : '#24302c');
      text(item[0], x + w / 2, y + 64, 11, '#fff0bd', 'center');
      if (item[2]) scrollHit(x, y + 40, w, 48, () => { progression.upgrade(i, item[1]); message = heroNamesForCamp(i) + '养成已更新'; });
    });
  });
  text('无尽守城  纪录 ' + save.bestWave + ' 波', 20, 868, 14, '#fff0bd');
  fillRoundGrad(16, 888, W - 32, 44, 14, [[0, '#ffe066'], [1, '#ef7b16']]);
  text('开始无尽守城', W / 2, 910, 15, '#472004', 'center');
  scrollHit(16, 888, W - 32, 44, () => startEndless());
  wrapText(message, 16, 944, W - 32, 11.5, '#ffe9a8');
  ctx.restore();
}
function heroNamesForCamp(i) { return ['刘备', '关羽', '张飞'][i]; }

async function loadRanks(mode) {
  rankMode = mode;
  rankState = { loading: true, error: '', title: '正在加载联网排行…', entries: [], personal: null, week: '', closed: false };
  draw();
  try {
    const weekly = mode === 'weekly' || mode === 'previous';
    const query = mode === 'daily' ? '?mode=daily&date=' + encodeURIComponent(todayKey())
      : mode === 'previous' ? '?mode=weekly&period=previous'
      : '?mode=' + mode;
    const data = await rankRequest('/leaderboard' + query + (weekly ? '&playerId=' + encodeURIComponent(getPlayerId()) : ''));
    if (mode === 'previous' && data.closed !== true) throw Error('结算未就绪');
    const personal = data.personal || null;
    const gap = personal && personal.gap;
    rankState = {
      loading: false, error: '', entries: data.entries || [], personal,
      week: data.week || '', closed: data.closed === true,
      title: mode === 'previous' ? '上周结算' : mode === 'weekly' ? '每周赛季 · 累计每日挑战最佳分' : mode === 'daily' ? '每日挑战 · ' + todayKey() : '闯关总榜'
    };
    if (weekly) {
      rankState.title = (mode === 'previous' ? '上周' : '本周') + (data.week ? ' · ' + data.week + ' 起' : '');
      if (personal) rankState.title += ' · 我的第 ' + personal.rank + ' 名';
      if (gap > 0) rankState.title += ' · 距上一名 ' + gap + ' 分';
    }
  } catch (err) {
    rankState = { loading: false, error: err && err.message === 'Failed to fetch' ? '无法连接联网排行榜，请检查网络' : (err && err.message) || '联网排行暂时不可用', title: '排行榜', entries: [], personal: null, week: '', closed: false };
  }
  if (screenName === 'rank') draw();
}

function drawRank() {
  const contentBottom = 180 + Math.max(1, rankState.entries.length) * 36 + (rankMode === 'previous' ? 120 : 0);
  pageScroll = Math.max(0, Math.min(scrollLimit(contentBottom), pageScroll));
  drawHeader('三国排行榜', () => { screenName = 'home'; });
  const tabs = [['campaign', '闯关总榜'], ['daily', '每日挑战'], ['weekly', '每周赛季'], ['previous', '上周结算']];
  tabs.forEach((tab, i) => {
    const w = (W - 40) / 4;
    const x = 12 + i * (w + 4);
    if (rankMode === tab[0]) fillRoundGrad(x, 62, w, 32, 10, [[0, '#ffe066'], [1, '#ef7b16']]);
    else fillRound(x, 62, w, 32, 10, '#1d3d32');
    text(tab[1], x + w / 2, 78, 11, rankMode === tab[0] ? '#472004' : '#fff0bd', 'center');
    hit(x, 62, w, 32, () => loadRanks(tab[0]));
  });
  beginScrollClip();
  text(rankState.loading ? '正在加载联网排行…' : (rankState.error || rankState.title), 20, 116, 12, '#ffe9a8');
  let y = 144;
  if (rankMode === 'previous') {
    wrapText('前 3 名 600 铜钱，前 10 名 400，前 100 名 250，其余参赛者 120。三位武将各得 4、3、2 或 1 枚碎片。奖励在本周内领取。', 20, y, W - 40, 12, '#b9ccc2');
    y += 48;
    const prize = seasonPrize(rankState.personal && rankState.personal.rank);
    if (prize) {
      const claimed = (progression.read().lastSeason || '') >= rankState.week;
      fillRound(16, y, W - 32, 40, 12, claimed ? '#24302c' : '#3a2a12');
      text(claimed ? '本设备已领取' : '领取 ' + prize.coins + ' 铜钱 · 每将 ' + prize.shards + ' 碎片', W / 2, y + 20, 13, '#fff0bd', 'center');
      if (!claimed) scrollHit(16, y, W - 32, 40, () => {
        if (rankState.week && Date.now() >= Date.parse(rankState.week + 'T00:00:00+08:00') + 14 * 86400000) {
          loadRanks('previous');
          return;
        }
        progression.claimSeason(rankState.week, rankState.personal.rank);
        message = '上周赛季奖励已领取';
      });
      y += 52;
    } else {
      text('上周没有你的挑战成绩。完成本周每日挑战，下周可来领取奖励。', 20, y, 12, '#b9ccc2');
      y += 28;
    }
  }
  if (!rankState.loading && !rankState.error && !rankState.entries.length) {
    text(rankMode === 'daily' ? '今天还没有人完成挑战' : rankMode === 'campaign' ? '暂时还没有通关记录' : '暂无挑战成绩', 20, y, 13, '#b9ccc2');
  }
  rankState.entries.forEach((entry, index) => {
    const line = rankMode === 'weekly' || rankMode === 'previous'
      ? entry.name + '  ' + entry.score + ' 分 · ' + entry.days + ' 天'
      : rankMode === 'daily'
        ? (index + 1) + '. ' + entry.name + '  ' + entry.score + ' 分  城寨 ' + entry.hp + '  ' + entry.seconds + ' 秒'
        : (index + 1) + '. ' + entry.name + '  通关第 ' + entry.highest_level + ' 关  ' + entry.stars_total + ' 星  军功 ' + entry.campaign_score;
    text(line, 20, y, 12, '#f7eed6');
    y += 28;
  });
  text('所有玩家共用排行榜，通关成绩会自动上传。', 20, y + 12, 11, '#8aa399');
  ctx.restore();
}

function battleBox() {
  const top = SAFE_TOP + 84;
  return { top, height: Math.max(200, H - top - 268) };
}
function kindNames() { return chapterKindNames[campaignMode() ? currentChapter() : 0]; }
function waveSize(wave) {
  if (game.endless) return Math.min(32, 7 + wave * 2);
  return wave === waveLimit() ? 12 + game.level * 3 : 7 + wave * 2 + game.level * 2;
}
function enemyKind(wave, remaining) {
  const bossWave = game.endless ? wave % 5 === 0 : wave === waveLimit();
  const lateStage = campaignMode() ? game.level : 0;
  if (lateStage >= 12) {
    const finalBoss = bossWave && (remaining === 1 || (lateStage === 14 && remaining === 8) || (lateStage === 17 && (remaining === 10 || remaining === 20)));
    if (finalBoss) return 'boss';
    if (lateStage === 12 || lateStage === 15) return remaining % 2 === 0 ? 'fast' : 'normal';
    if (lateStage === 13 || lateStage === 16) return remaining % 3 === 0 ? 'fast' : 'armor';
    return remaining % 3 === 0 ? 'fast' : remaining % 2 === 0 ? 'armor' : 'normal';
  }
  if (lateStage >= 9) {
    const isLeader = (bossWave && remaining === 1) || (lateStage === 10 && wave % 2 === 0 && remaining === 4)
      || (lateStage === 11 && bossWave && [9, 18].includes(remaining));
    if (isLeader) return 'boss';
    if (lateStage === 9) return remaining % 3 === 0 ? 'normal' : wave % 2 ? 'fast' : 'armor';
    if (lateStage === 10) return remaining % 3 === 0 ? 'normal' : 'armor';
    return remaining % 4 === 0 ? 'normal' : remaining % 2 === 0 ? 'armor' : 'fast';
  }
  const boss = bossWave && (remaining === 1 || (lateStage === 8 && remaining === 7));
  const cavalry = [3, 7].includes(lateStage) || (lateStage === 5 && wave % 2 === 1);
  const armored = [4, 6, 8].includes(lateStage) || (lateStage === 5 && wave % 2 === 0);
  return boss ? 'boss' : remaining % (armored ? 2 : 5) === 0 ? 'armor' : remaining % (cavalry ? 2 : 3) === 0 ? 'fast' : 'normal';
}
function waveRoster(wave) {
  const counts = { normal: 0, fast: 0, armor: 0, boss: 0 };
  for (let remaining = waveSize(wave); remaining > 0; remaining--) counts[enemyKind(wave, remaining)]++;
  return counts;
}
function rosterText(counts) {
  const names = kindNames();
  return Object.entries(counts).filter(([, n]) => n).map(([k, n]) => names[k] + ' ×' + n).join('  ');
}
function wavePlan(counts) {
  if (counts.boss) return { type: 'lightning', cost: 140, tip: '留青龙斩打首领，连弩台能压血' };
  if (counts.fast >= counts.armor && counts.fast >= 2) return { type: 'ice', cost: 110, tip: '轻骑会先到，战鼓能截住' };
  if (counts.armor >= 2) return { type: 'fire', cost: 110, tip: '重甲厚，投石溅射比弓弩划算' };
  return { type: 'arrow', cost: 80, tip: '步卒为主，弓弩速射，军饷可留给下一波' };
}
function supplyAvailable() {
  return campaignMode() && !game.active && !game.ended && [2, 4].includes(game.wave) && game.claimedWave !== game.wave;
}
function pathEnemies() { return game.enemies.filter(e => e.hp > 0 && !e.leaked); }
function orderedTarget() {
  if (!(game.focusUntil > game.time)) return null;
  const alive = game.enemies.find(e => e.id === game.focusId && e.hp > 0 && !e.leaked);
  if (alive) return alive;
  let next = null;
  for (const enemy of pathEnemies()) if (!next || enemy.d > next.d) next = enemy;
  if (next) game.focusId = next.id;
  return next;
}
function selectTarget(enemies, x, z, range, order) {
  let best = null;
  for (const e of enemies) {
    if (e.hp <= 0 || e.leaked || Math.hypot(e.pos[0] - x, e.pos[1] - z) >= range) continue;
    if (!order || order === 'auto') return e;
    if (!best || (order === 'heavy' ? e.hp > best.hp || (e.hp === best.hp && e.d > best.d) : e.d > best.d)) best = e;
  }
  return best;
}
function skillTargets() {
  const post = heroPost('guan');
  if (!post) return [];
  return game.enemies.filter(e => e.hp > 0 && !e.leaked && Math.hypot(e.pos[0] - post[0], e.pos[1] - post[1]) < 4.5);
}
function deployedFeatured() {
  return roster.slots.find(kind => featuredHeroes[kind] && heroReady(kind)) || null;
}
function featuredTargets(kind) {
  const post = heroPost(kind);
  if (!post) return [];
  const range = kind === 'huangzhong' ? 8.2 : kind === 'zhaoyun' ? 5.4 : kind === 'zhuge' ? 4.4 : 3.4;
  let list = game.enemies.filter(e => e.hp > 0 && !e.leaked && Math.hypot(e.pos[0] - post[0], e.pos[1] - post[1]) < range);
  if (kind === 'huangzhong') list = list.sort((a, b) => b.d - a.d).slice(0, 4);
  if (kind === 'zhaoyun') list = list.sort((a, b) => b.d - a.d).slice(0, 5);
  return list;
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
      hit(sx - 16, sy - 16, 32, 32, () => choosePad(i));
    });
    roster.slots.forEach((kind, slot) => {
      const post = slotPosts[slot];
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
      const label = kind ? heroNames[kind] : slotNames[slot];
      const lw = kind === 'xingbao' ? 62 : 40;
      fillRound(lx - lw / 2, ly - 9, lw, 18, 9, kind ? '#fff8e6' : '#e7f6d8');
      text(label, lx, ly, 10, '#173a2f', 'center');
      hit(lx - lw / 2, ly - 12, lw, 24, () => { heroesReturn = 'battle'; screenName = 'heroes'; pageScroll = 0; slotPick = slot; });
    });
    drawPops(box);
  } else {
    text(loadingText || '正在载入战场…', W / 2, 320, 16, '#173a2f', 'center');
  }

  const topY = SAFE_TOP + 8;
  fillRound(8, topY, W - 16, 34, 12, '#1d382f');
  text(stageLabel(), 16, topY + 17, 12, '#fff0bd');
  fillRoundGrad(W - 148, topY + 3, 40, 28, 8, [[0, '#3d4a38'], [1, '#243024']]);
  text(audio.muted() ? '静' : '声', W - 128, topY + 17, 12, '#fff2cf', 'center');
  hit(W - 148, topY + 3, 40, 28, () => { audio.toggle(); message = audio.muted() ? '声音已关闭' : '声音已打开'; });
  fillRoundGrad(W - 102, topY + 3, 44, 28, 8, [[0, '#2b5043'], [1, '#1a352c']]);
  text('首页', W - 80, topY + 17, 12, '#fff2cf', 'center');
  hit(W - 102, topY + 3, 44, 28, () => leaveBattle());
  fillRoundGrad(W - 52, topY + 3, 44, 28, 8, [[0, '#53312b'], [1, '#371e1b']]);
  text('重开', W - 30, topY + 17, 12, '#ffe8d2', 'center');
  hit(W - 52, topY + 3, 44, 28, () => resetBattle());

  const hudY = SAFE_TOP + 48;
  const hpW = 72, goldW = 96;
  fillRound(12, hudY, hpW, 28, 14, '#fff');
  icon('❤️', 26, hudY + 14, 13);
  text(String(game.hp), 48, hudY + 14, 13, '#9f1239');
  fillRound(90, hudY, goldW, 28, 14, '#fff');
  text('军饷 ' + game.gold, 90 + goldW / 2, hudY + 14, 12, '#92400e', 'center');
  fillRound(192, hudY, W - 204, 28, 14, '#fff');
  const waveText = game.endless ? '第 ' + Math.max(1, game.wave) + ' 波' : '第 ' + Math.max(1, game.wave) + ' / ' + waveLimit() + ' 波';
  text(waveText, 192 + (W - 204) / 2, hudY + 14, 12, '#173a2f', 'center');

  const panelY = box.top + box.height + 6;
  fillRound(6, panelY - 2, W - 12, H - panelY - 4, 16, '#f7f1df', '#d7c69c', 1.5);
  const next = Math.min(waveLimit(), game.wave + 1);
  let line = message;
  if (!game.active && !game.ended && Number.isFinite(next)) {
    const counts = waveRoster(next);
    const plan = wavePlan(counts);
    line = '斥候 · 第' + next + '波 ' + rosterText(counts) + '。' + plan.tip;
  }
  wrapText(line, 14, panelY + 10, W - 28, 11, '#173a2f');
  text('横向拖动转视角，双指缩放。', 14, panelY + 42, 10.5, '#4b6356');

  let y = panelY + 56;
  if (supplyAvailable()) {
    supplyOptions.forEach((opt, i) => {
      const w = (W - 32) / 3;
      const x = 12 + i * (w + 4);
      const disabled = i === 2 && game.hp >= 20;
      fillRound(x, y, w, 28, 8, disabled ? '#e7e0d2' : '#fff6df');
      text(opt[0], x + w / 2, y + 14, 11, '#6a3d12', 'center');
      if (!disabled) hit(x, y, w, 28, () => claimSupply(i));
    });
    y += 32;
  }

  const towerKinds = Object.keys(towers);
  const tGap = 6;
  const tw = (W - 24 - tGap * (towerKinds.length - 1)) / towerKinds.length;
  const th = 64;
  towerKinds.forEach((kind, i) => {
    const def = towers[kind];
    const x = 12 + i * (tw + tGap);
    const selected = selectedTower === kind;
    const afford = game.gold >= def.cost;
    if (selected) {
      fillRoundGrad(x, y, tw, th, 12, [[0, '#fff5cc'], [1, '#ffd466']]);
      strokeRound(x, y, tw, th, 12, '#d98a16', 2);
    } else {
      fillRound(x, y, tw, th, 12, afford ? '#fffdf6' : '#efe9da', afford ? '#e5d3a7' : '#d6ccb4', 1.2);
    }
    icon(towerIcon[kind], x + tw / 2, y + 18, 22);
    text(towerShort[kind], x + tw / 2, y + 39, 10.5, afford ? '#3f2610' : '#7b6c58', 'center', 700);
    text(def.cost + ' · ' + towerRole[kind], x + tw / 2, y + 54, 9.5, afford ? '#b45309' : '#9b4d3e', 'center', 700);
    hit(x, y, tw, th, () => buildOrSelect(kind));
  });
  y += th + 8;

  const chosen = game.towers.find(t => t.pad === game.selectedPad);
  if (chosen) {
    const orders = [['auto', '自动'], ['gate', '近城'], ['heavy', '高血']];
    orders.forEach((item, i) => {
      const w = (W - 32) / 3;
      const x = 12 + i * (w + 4);
      if ((chosen.order || 'auto') === item[0]) fillRoundGrad(x, y, w, 26, 8, [[0, '#fff3c4'], [1, '#ffd56a']]);
      else fillRound(x, y, w, 26, 8, '#fffdf6');
      text(item[1], x + w / 2, y + 13, 11, '#4a3014', 'center');
      hit(x, y, w, 26, () => { chosen.order = item[0]; message = '瞄准：' + item[1]; });
    });
    y += 30;
  }

  const startLabel = game.ended ? '已结束' : game.active ? '战斗中' : game.wave === 0 ? '⚔️ 开始战斗' : '⚔️ 迎战';
  const totalW = W - 24;
  const gap = 5;
  const primaryW = Math.round((totalW - gap * 3) * 0.34);
  const subW = (totalW - gap * 3 - primaryW) / 3;
  const actions = [
    [startLabel, () => beginWave(), true, primaryW],
    [chosen && chosen.level < 3 ? '升级' + (70 * chosen.level) : '升级', () => upgradeSelected(), false, subW],
    ['速度×' + game.speed, () => { game.speed = game.speed === 1 ? 2 : 1; }, false, subW],
    [game.paused ? '继续' : '暂停', () => togglePause(), false, subW]
  ];
  let ax = 12;
  actions.forEach((item) => {
    const bw = item[3];
    if (item[2]) {
      fillRoundGrad(ax, y, bw, 38, 12, [[0, '#ffc954'], [1, '#f06e14']]);
      strokeRound(ax, y, bw, 38, 12, '#fff0b3', 1.5);
    } else {
      fillRound(ax, y, bw, 38, 12, '#fffdf6', '#dfd0ab', 1.2);
    }
    text(item[0], ax + bw / 2, y + 19, 12, item[2] ? '#fff' : '#3d2513', 'center', 800);
    hit(ax, y, bw, 38, item[1]);
    ax += bw + gap;
  });

  const fabY = box.top + box.height - 34;
  const focusing = game.focusUntil > game.time;
  const fabs = [
    [W - 46, '🚩', !heroDeployed('liu') ? '未上阵' : focusing ? '集火中' : game.focusCooldown > 0 ? Math.ceil(game.focusCooldown) + '秒' : '集火', [[0, '#e7f1ff'], [0.55, '#3d7fd1'], [1, '#1a3f73']], () => castFocus()],
    [W - 108, '🐉', !heroDeployed('guan') ? '未上阵' : game.skillCooldown > 0 ? Math.ceil(game.skillCooldown) + '秒' : '青龙斩', [[0, '#9dffd0'], [0.55, '#26a96c'], [1, '#0f5c3a']], () => castSkill()]
  ];
  const guest = deployedFeatured();
  if (guest) fabs.push([W - 170, '⚔', game.guestCooldown > 0 ? Math.ceil(game.guestCooldown) + '秒' : featuredHeroes[guest].skill.slice(0, 2), [[0, '#ffe7c2'], [0.55, '#d97706'], [1, '#7c2d12']], () => castGuest()]);
  for (const fab of fabs) {
    fillCircleGrad(fab[0], fabY, 24, fab[3]);
    icon(fab[1], fab[0], fabY - 6, 13);
    text(fab[2], fab[0], fabY + 12, 9, '#fff', 'center');
    hit(fab[0] - 26, fabY - 26, 52, 52, fab[4]);
  }
  if (game.paused) {
    ctx.fillStyle = 'rgba(15,23,42,.35)';
    ctx.fillRect(0, box.top, W, box.height);
    text('战斗已暂停', W / 2, box.top + box.height / 2, 22, '#fff', 'center');
  }
  if (reward) drawReward();
  if (boonChoices) drawBoon();
}

function drawPops(box) {
  const now = performance.now();
  for (let i = pops.length - 1; i >= 0; i--) {
    const pop = pops[i];
    if (pop.until < now) { pops.splice(i, 1); continue; }
    const age = 1 - (pop.until - now) / 900;
    const py = pop.y - age * 18;
    const size = pop.big ? 20 : 16;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#173a2f';
    ctx.font = '800 ' + size + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(pop.text, pop.x, py);
    text(pop.text, pop.x, py, size, pop.color, 'center', 800);
  }
  void box;
}
function pushPop(x, z, label, color, big) {
  if (!field) return;
  const box = battleBox();
  const [px, py] = field.project(x, 1.4, z);
  pops.push({ x: px / 100 * W, y: box.top + py / 100 * box.height, text: label, color, big, until: performance.now() + 2400 });
}

function drawReward() {
  ctx.fillStyle = 'rgba(8,16,14,.62)';
  ctx.fillRect(0, 0, W, H);
  hit(0, 0, W, H, () => {});
  fillRound(20, 150, W - 40, 460, 18, '#fff8ea');
  fillRoundGrad(28, 162, 44, 36, 18, [[0, '#fff8e6'], [1, '#f3ddb0']]);
  text('‹', 50, 180, 22, '#6a4314', 'center');
  hit(28, 162, 44, 36, () => { reward = null; });
  text(reward.mode === 'revive' ? '城寨失守' : '守城成功', W / 2, 180, 20, '#173a2f', 'center');
  if (reward.mode === 'revive') {
    wrapText('看一次广告，可以复活一次：耐久回到 8，这一波重新再守。每关只能复活一次。', 40, 230, W - 80, 14, '#3f3a32');
    fillRoundGrad(40, 340, W - 80, 46, 14, [[0, '#ffe066'], [1, '#ef7b16']]);
    text('看广告 · 复活一次', W / 2, 363, 15, '#472004', 'center');
    hit(40, 340, W - 80, 46, () => onRewarded('revive'));
    fillRound(40, 400, W - 80, 42, 12, '#efe4cc');
    text('先不复活', W / 2, 421, 14, '#173a2f', 'center');
    hit(40, 400, W - 80, 42, () => { reward = null; });
  } else {
    text(reward.detail || '', W / 2, 220, 18, '#b45309', 'center');
    wrapText(reward.body, 40, 256, W - 80, 13, '#3f3a32');
    const bonus = game.earned || 0;
    fillRoundGrad(40, 360, W - 80, 42, 12, [[0, '#ffe066'], [1, '#ef7b16']]);
    text(bonus > 0 && !game.goldDoubled ? '看广告翻倍' : '已翻倍', W / 2, 381, 14, '#472004', 'center');
    if (bonus > 0 && !game.goldDoubled) hit(40, 360, W - 80, 42, () => onRewarded('double'));
    fillRound(40, 412, W - 80, 40, 12, '#1d3d32');
    text('分享战果', W / 2, 432, 14, '#fff0bd', 'center');
    hit(40, 412, W - 80, 40, () => shareResult());
    const hasNext = !game.daily && !game.endless && game.level < levels.length - 1;
    fillRoundGrad(40, 462, W - 80, 42, 12, [[0, '#58c78a'], [1, '#2f9660']]);
    text(hasNext ? '下一关 · ' + levels[game.level + 1] : '完成', W / 2, 483, 14, '#fff', 'center');
    hit(40, 462, W - 80, 42, () => { if (hasNext) startNextStage(); else { reward = null; screenName = 'home'; } });
    if (!game.daily && !game.endless && starScore() < 3) {
      fillRound(40, 514, W - 80, 40, 12, '#efe4cc');
      text('再战冲星', W / 2, 534, 14, '#173a2f', 'center');
      hit(40, 514, W - 80, 40, () => { reward = null; resetBattle(); });
    }
  }
}
function drawBoon() {
  ctx.fillStyle = 'rgba(8,16,14,.62)';
  ctx.fillRect(0, 0, W, H);
  hit(0, 0, W, H, () => {});
  fillRound(24, 240, W - 48, 220, 18, '#fff8ea');
  text('守城强化 · 任选其一', W / 2, 274, 16, '#173a2f', 'center');
  boonChoices.forEach((choice, i) => {
    const y = 310 + i * 64;
    fillRoundGrad(44, y, W - 88, 52, 12, [[0, '#ffe066'], [1, '#ef7b16']]);
    text(choice[0], W / 2, y + 26, 14, '#472004', 'center');
    hit(44, y, W - 88, 52, () => {
      choice[1]();
      game.pendingBoon = false;
      boonChoices = null;
      message = choice[0];
    });
  });
}

function drawAd() {
  if (!adOverlay && !globalThis.__MG_AD) return;
  const overlay = adOverlay || { title: '测试广告', body: String(globalThis.__MG_AD && globalThis.__MG_AD.adUnitId) };
  ctx.fillStyle = 'rgba(15,23,42,.72)';
  ctx.fillRect(0, 0, W, H);
  fillRound(28, 250, W - 56, 280, 20, '#fff');
  text(overlay.title, W / 2, 290, 18, '#173a2f', 'center');
  wrapText(overlay.body, 52, 330, W - 104, 15, '#44403c');
  text('PLACEHOLDER', W / 2, 400, 12, '#b45309', 'center');
  fillRound(52, 440, 120, 44, 14, '#d6d3d1');
  text('关闭', 112, 462, 15, '#173a2f', 'center');
  hit(52, 440, 120, 44, () => finishOverlay(false));
  fillRound(W - 172, 440, 120, 44, 14, '#ea580c');
  text(overlay.kind === 'share' ? '确认分享' : '看完', W - 112, 462, 15, '#fff', 'center');
  hit(W - 172, 440, 120, 44, () => finishOverlay(true));
}
function finishOverlay(ok) {
  const kind = adOverlay && adOverlay.kind;
  adOverlay = null;
  if (globalThis.__MG_FINISH_AD) globalThis.__MG_FINISH_AD(ok);
  if (kind === 'share' && ok) {
    globalThis.__MG_SHARE_CONFIRMED = true;
    grantCollect('shares');
  } else if (kind === 'ads' || kind === 'rewarded') finishRewardAd('ads', ok);
  else if (kind === 'revive' || kind === 'double') finishRewardAd(kind, ok);
  else if (kind) message = kind === 'share' ? '分享未完成，义军令未发放' : '广告未看完，奖励未发放';
  draw();
}

function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
  hits.length = 0;
  if (screenName === 'home') drawHome();
  else if (screenName === 'heroes') drawHeroes();
  else if (screenName === 'route') drawRoute();
  else if (screenName === 'daily') drawDaily();
  else if (screenName === 'camp') drawCamp();
  else if (screenName === 'rank') drawRank();
  else drawBattle();
  drawAd();
  drawAgeNoticeDialog();
  drawPrivacyPopup();
}

function choosePad(i) {
  if (game.ended) return;
  game.selectedPad = i;
  const built = game.towers.find(t => t.pad === i);
  message = built ? towers[built.type].name + ' Lv.' + built.level + '，可升级或改瞄准' : '已选地基，再点下方军械建造';
}
function buildOrSelect(kind) {
  selectedTower = kind;
  game.selected = kind;
  const pad = game.selectedPad;
  if (pad < 0) { message = '先点地图上的地基，再选军械'; return; }
  if (game.towers.some(t => t.pad === pad)) { message = '这块地基已有军械。先点空地基，再选军械'; return; }
  const def = towers[kind];
  if (game.gold < def.cost) { message = '军饷不足，需要 ' + def.cost + ' 军饷'; return; }
  game.gold -= def.cost;
  game.towers.push({ pad, type: kind, level: 1, cool: 0, lastFire: -10, target: null, order: 'auto' });
  message = '已建造 ' + def.name;
  markFirstSession();
  audio.tap();
}
function upgradeSelected() {
  const tower = game.towers.find(t => t.pad === game.selectedPad);
  if (!tower || tower.level >= 3 || game.ended) { message = '先点一座已建军械'; return; }
  const cost = 70 * tower.level;
  if (game.gold < cost) { message = '升级需要 ' + cost + ' 军饷'; return; }
  game.gold -= cost;
  tower.level++;
  progression.track('upgrades');
  message = towers[tower.type].name + '已升级至 Lv.' + tower.level;
}
function claimSupply(i) {
  if (!supplyAvailable() || (i === 2 && game.hp === 20)) return;
  supplyOptions[i][2]();
  game.claimedWave = game.wave;
  message = supplyOptions[i][0] + '：' + supplyOptions[i][1];
}
function togglePause() {
  if (game.ended) return;
  game.paused = !game.paused;
  message = game.paused ? '战斗已暂停' : '继续守城！';
}
function castFocus() {
  if (!heroDeployed('liu') || game.focusCooldown > 0 || game.paused || game.ended) return;
  const waiting = pathEnemies();
  if (!waiting.length) { message = '路上没有敌军。等他们出现再下集火令，冷却还在。'; return; }
  let front = waiting[0];
  for (const enemy of waiting) if (enemy.d > front.d) front = enemy;
  game.focusId = front.id;
  game.focusUntil = game.time + 4;
  game.focusCooldown = 14;
  game.fx.push({ t: 'order', x: front.pos[0], z: front.pos[1] });
  audio.order();
  message = '刘备下令集火靠近城门的敌军，能打到的军械转向 4 秒。';
}
function castSkill() {
  if (!heroDeployed('guan') || game.skillCooldown > 0 || game.paused || game.ended) return;
  const targets = skillTargets();
  if (!targets.length) { message = '青龙斩圈里没有敌军。等他们走进关羽身边，冷却还在。'; return; }
  game.skillCooldown = 20 - game.quickSkill;
  game.heroStrike = game.time;
  const post = heroPost('guan');
  game.fx.push({ t: 'skill', x: post[0], z: post[1], radius: 4.5 });
  audio.skill();
  for (const enemy of targets) {
    damage(enemy, heroDamage(130), 'skill');
    shot(post[0], post[1], enemy, 'hero', true);
  }
  progression.track('skills');
  message = '青龙斩击中 ' + targets.length + ' 名，冷却 ' + Math.ceil(game.skillCooldown) + ' 秒';
}
function castGuest() {
  const kind = deployedFeatured();
  if (!kind || game.guestCooldown > 0 || game.paused || game.ended) return;
  const targets = featuredTargets(kind);
  if (!targets.length) { message = featuredHeroes[kind].skill + '范围内没有敌军。冷却还在。'; return; }
  const post = heroPost(kind);
  game.guestCooldown = kind === 'zhuge' ? 16 : kind === 'huangzhong' ? 12 : 13;
  game.guestStrike = game.time;
  game.fx.push({ t: 'skill', x: post[0], z: post[1], radius: kind === 'huangzhong' ? 8 : 4 });
  audio.skill();
  for (const enemy of targets) {
    if (kind === 'zhuge') enemy.slow = Math.max(enemy.slow, 2.6);
    const amount = kind === 'sunjian' ? 78 : kind === 'zhaoyun' ? 52 : kind === 'huangzhong' ? 86 : kind === 'xingbao' ? 46 : 42;
    damage(enemy, heroDamage(amount), 'skill');
    if (kind === 'xingbao') damage(enemy, heroDamage(34), 'skill');
    shot(post[0], post[1], enemy, 'hero', true);
  }
  progression.track('skills');
  message = heroNames[kind] + '使出' + featuredHeroes[kind].skill + '，击中 ' + targets.length + ' 名';
}

function resetBattle() {
  const training = progression.read().heroes;
  game.heroTraining = game.daily ? training.map(() => ({ level: 1, gear: 0, skill: 0 })) : training;
  const liu = game.heroTraining[0];
  syncRoster();
  Object.assign(game, {
    towers: [], enemies: [], fallen: [], shots: [], selectedPad: -1,
    gold: game.daily && game.dailyRule ? game.dailyRule.gold : 400,
    hp: game.daily && game.dailyRule ? game.dailyRule.durability : 20,
    wave: 0, spawning: 0, kills: 0, dailyStartedAt: null, levelStartedAt: null,
    spawnClock: 0, active: false, ended: false, paused: false, speed: 1,
    skillCooldown: 0, focusCooldown: 0, focusUntil: 0, focusId: null,
    heroCooldown: 0, roarCooldown: 0, heroStrike: -100, combo: 0, comboUntil: 0,
    volley: 1, claimedWave: 0, roarUntil: 0, pendingBoon: false, towerDamage: 1, quickSkill: 0,
    guestCooldown: 0, guestStrike: -100, guestAttack: 0, fx: [], earned: 0, revived: false, goldDoubled: false,
    time: 0, nextId: 0
  });
  pruneFeaturedSlots();
  reward = null;
  boonChoices = null;
  pops.length = 0;
  if (campaignMode() && game.level >= 9) game.gold += 100;
  game.gold += (liu.level - 1) * 5 + liu.gear * 10 + liu.skill * 15;
  if (nextPurse) game.gold += nextPurse;
  nextPurse = 0;
  message = placementLine();
}
function beginWave() {
  if (game.active || game.ended || game.paused || game.wave >= waveLimit() || game.pendingBoon) return;
  if (game.wave === 0) game.levelStartedAt = game.time;
  if (game.daily && game.wave === 0) game.dailyStartedAt = game.time;
  game.wave++;
  game.spawning = waveSize(game.wave);
  game.spawnClock = 0;
  game.active = true;
  game.fx.push({ t: 'wave', wave: game.wave, boss: game.endless ? game.wave % 5 === 0 : game.wave === waveLimit() });
  const arrived = waveRoster(game.wave);
  message = '第 ' + game.wave + ' 波：' + rosterText(arrived) + '。' + wavePlan(arrived).tip;
  audio.tap();
}
function spawn() {
  const kind = enemyKind(game.wave, game.spawning);
  const growth = game.endless ? 1 + (game.wave - 1) * .12 : 1 + game.level * .22;
  const leaderScale = campaignMode() && game.level >= 10 && kind === 'boss' ? .85 : 1;
  const bossBase = game.endless ? 720 : 440;
  let max = (kind === 'boss' ? bossBase : { armor: 115, fast: 42, normal: 65 }[kind]) * leaderScale * growth * rules().hp * (game.daily ? game.dailyRule.hp : 1);
  const elite = campaignMode() && game.level >= 9 && kind !== 'boss' && game.spawning % 4 === 0;
  if (elite) max = Math.round(max * 1.45);
  game.enemies.push({ id: game.nextId++, kind, hp: max, max, d: 0, pos: [...path[0]], heading: segments[0].heading, slow: 0, hitAt: -100, elite });
}
function move(enemy, dt) {
  if (enemy.leaked) return game.time < enemy.leakUntil;
  enemy.slow = Math.max(0, enemy.slow - dt);
  const speed = { boss: .52, fast: 1.6, armor: .75, normal: 1 }[enemy.kind];
  const fireRush = campaignMode() && game.level >= 12 && game.level <= 14 && enemy.d > totalLength * .34 && enemy.d < totalLength * .68 ? 1.32 : 1;
  enemy.d += dt * speed * fireRush * rules().speed * (game.daily ? game.dailyRule.speed : 1) * (enemy.slow > 0 ? .45 : 1);
  if (enemy.d >= totalLength) {
    enemy.d = totalLength;
    enemy.pos = [...path[path.length - 1]];
    enemy.heading = segments[segments.length - 1].heading;
    enemy.leaked = true;
    enemy.leakUntil = game.time + .68;
    game.hp = Math.max(0, game.hp - (enemy.kind === 'boss' ? 7 : 1));
    audio.leak(enemy.kind === 'boss');
    game.fx.push({ t: 'leak', x: enemy.pos[0], z: enemy.pos[1], boss: enemy.kind === 'boss' });
    return true;
  }
  let remaining = enemy.d;
  for (const segment of segments) {
    if (remaining <= segment.length) {
      const portion = remaining / segment.length;
      enemy.pos = [segment.sx + segment.dx * portion, segment.sz + segment.dz * portion];
      enemy.heading = segment.heading;
      break;
    }
    remaining -= segment.length;
  }
  return true;
}
function damage(enemy, amount, src = 'tower') {
  if (enemy.hp <= 0) return;
  if (enemy.elite && enemy.slow <= 0) amount = Math.max(1, Math.round(amount * (game.level >= 15 ? .6 : .7)));
  enemy.hitAt = game.time;
  enemy.hp = Math.max(0, enemy.hp - amount);
  const kill = enemy.hp === 0;
  let combo = 0;
  if (kill) {
    combo = game.time < (game.comboUntil || 0) ? (game.combo || 0) + 1 : 1;
    game.combo = combo;
    game.comboUntil = game.time + 1.7;
  }
  const popColors = { arrow: '#ffe68a', fire: '#ff9044', ice: '#7ae8ff', lightning: '#c4b5fd', hero: '#6effb2', skill: '#5dffb0' };
  const gold = enemy.kind === 'boss' ? 180 : enemy.elite ? 22 : 12;
  game.fx.push({ t: 'hit', x: enemy.pos[0], z: enemy.pos[1], amount, src, kind: enemy.kind, kill, boss: enemy.kind === 'boss', gold, combo });
  pushPop(enemy.pos[0], enemy.pos[1], String(Math.round(amount)), popColors[src] || '#fff7d6', src === 'skill' || src === 'lightning');
  if (src !== 'skill') audio.hit(src);
  if (kill) {
    game.kills = (game.kills || 0) + 1;
    progression.track('kills');
    gainGold(gold);
    pushPop(enemy.pos[0], enemy.pos[1] + 0.4, '+' + gold + (combo > 1 ? '  ' + combo + '连' : ''), '#ffe08a', true);
    game.fallen.push({ ...enemy, expires: game.time + 1.05 });
  }
}
function shot(x, z, enemy, type, level = 1) {
  const flight = { fire: .56, arrow: .38, lightning: .24, ice: .42, hero: .36 };
  game.shots.push({ x, z, tx: enemy.pos[0], tz: enemy.pos[1], type, level, time: game.time, duration: flight[type] || .3 });
  audio.shot(type);
}
function heroAttack(enemy, amount) {
  const post = heroPost('guan') || heroPost(deployedFeatured());
  if (!post) return;
  damage(enemy, heroDamage(amount), 'hero');
  shot(post[0], post[1], enemy, 'hero');
}

function update(dt) {
  if (dt <= 0 || game.paused || game.ended) return;
  game.time += dt;
  game.skillCooldown = Math.max(0, game.skillCooldown - dt);
  game.guestCooldown = Math.max(0, (game.guestCooldown || 0) - dt);
  game.focusCooldown = Math.max(0, game.focusCooldown - dt);
  if (game.focusUntil && game.time >= game.focusUntil) { game.focusUntil = 0; game.focusId = null; }
  game.fallen = game.fallen.filter(e => e.expires > game.time);
  game.shots = game.shots.filter(s => game.time - s.time < s.duration);
  game.enemies = game.enemies.filter(e => e.hp > 0 && move(e, dt));
  if (game.hp <= 0) {
    Object.assign(game, { ended: true, active: false, spawning: 0, enemies: [] });
    game.fx.push({ t: 'defeat' });
    audio.defeat();
    message = '城寨失守，点击重开本关再挑战';
    if (!game.revived) reward = { mode: 'revive' };
    return;
  }
  for (const tower of game.towers) {
    tower.cool -= dt;
    if (tower.cool > 0) continue;
    const [x, z] = pads[tower.pad], def = towers[tower.type];
    const marked = orderedTarget();
    const enemy = marked && Math.hypot(marked.pos[0] - x, marked.pos[1] - z) < def.range ? marked : selectTarget(game.enemies, x, z, def.range, tower.order);
    if (!enemy) continue;
    const amount = def.damage * (1 + .6 * (tower.level - 1)) * game.towerDamage * game.volley;
    damage(enemy, amount, tower.type);
    if (tower.type === 'ice') enemy.slow = 1.5;
    if (tower.type === 'fire') {
      for (const near of game.enemies) {
        if (near !== enemy && Math.hypot(near.pos[0] - enemy.pos[0], near.pos[1] - enemy.pos[1]) < .8) damage(near, Math.round(amount * .35), 'fire');
      }
    }
    shot(x, z, enemy, tower.type, tower.level);
    tower.lastFire = game.time;
    tower.target = [...enemy.pos];
    tower.cool = def.delay;
  }
  game.heroCooldown -= dt;
  if (game.heroCooldown <= 0) {
    const post = heroPost('guan');
    if (post) {
      const enemy = game.enemies.find(e => e.hp > 0 && Math.hypot(e.pos[0] - post[0], e.pos[1] - post[1]) < 2.2);
      if (enemy) {
        game.heroStrike = game.time;
        heroAttack(enemy, 20);
        game.heroCooldown = .8;
      }
    }
  }
  const guestKind = deployedFeatured();
  if (guestKind) {
    game.guestAttack = (game.guestAttack || 0) - dt;
    if (game.guestAttack <= 0) {
      const post = heroPost(guestKind);
      if (post) {
        const reach = guestKind === 'huangzhong' ? 6.4 : 2.4;
        const enemy = game.enemies.find(e => e.hp > 0 && Math.hypot(e.pos[0] - post[0], e.pos[1] - post[1]) < reach);
        if (enemy) {
          game.guestStrike = game.time;
          heroAttack(enemy, guestKind === 'xingbao' ? 16 : 14);
          if (guestKind === 'xingbao') heroAttack(enemy, 12);
          game.guestAttack = guestKind === 'huangzhong' ? 1.15 : 1.35;
        }
      }
    }
  }
  game.roarCooldown -= dt;
  if (game.roarCooldown <= 0) {
    const roarPost = heroPost('zhang');
    if (!roarPost) game.roarCooldown = 1;
    else {
      const inRange = game.enemies.filter(e => e.hp > 0 && Math.hypot(e.pos[0] - roarPost[0], e.pos[1] - roarPost[1]) < 4);
      if (inRange.length) {
        const zhang = game.heroTraining[2];
        for (const enemy of inRange) enemy.slow = Math.max(enemy.slow, 1.8 + zhang.skill * .2 + zhang.gear * .1);
        game.roarCooldown = 12 - (zhang.level - 1) * .3;
        game.roarUntil = game.time + 1;
        game.fx.push({ t: 'roar', x: roarPost[0], z: roarPost[1], radius: 4 });
        audio.roar();
      }
    }
  }
  game.enemies = game.enemies.filter(e => e.hp > 0);
  if (game.active) {
    game.spawnClock -= dt;
    if (game.spawning > 0 && game.spawnClock <= 0) {
      spawn();
      game.spawning--;
      const packed = game.wave <= 2 && game.spawning >= waveSize(game.wave) - 3;
      game.spawnClock = (packed ? .4 : .82) * rules().interval * (campaignMode() && game.level === 7 ? .78 : 1);
    }
    if (!game.spawning && !game.enemies.length) {
      game.active = false;
      game.volley = 1;
      if (game.endless) {
        progression.recordWave(game.wave);
        message = '第 ' + game.wave + ' 波守住了！';
        if (game.wave % 3 === 0) offerBoon();
      } else if (game.wave === waveLimit()) finishStage();
      else message = '第 ' + game.wave + ' 波守住了！可升级军械，再迎战';
    }
  }
}
function finishStage() {
  game.ended = true;
  const score = starScore();
  game.fx.push({ t: 'victory', stars: '★'.repeat(score) + '☆'.repeat(3 - score) });
  audio.victory();
  if (game.daily) {
    progression.track('daily');
    const seconds = Math.round(game.time - (game.dailyStartedAt ?? game.time));
    const points = Math.max(0, game.hp * 100 + game.kills * 20 + Math.max(0, 1800 - seconds) * 3);
    const hero = progression.claimDaily(game.dailyDate);
    const tokenNote = hero !== false && grantDailyToken() ? '、义军令 +1' : '';
    const payout = hero === false ? '今日铜钱已入账' : '军营入账 180 铜钱、' + ['刘备', '关羽', '张飞'][hero] + '碎片 ×1' + tokenNote;
    message = '每日挑战完成！' + points + ' 分 · ' + payout;
    const bestKey = DAILY_BEST_KEY + '_' + game.dailyDate;
    let previous = 0;
    try { previous = Number(globalThis.localStorage.getItem(bestKey) || 0); } catch {}
    if (points >= previous) {
      try { globalThis.localStorage.setItem(bestKey, String(points)); } catch {}
      if (privacyAgreed()) rankRequest('/daily-score', { method: 'POST', body: JSON.stringify({ date: game.dailyDate, name: getPlayerName(), score: points, hp: game.hp, kills: game.kills, seconds, playerId: getPlayerId() }) }).catch(() => {});
    }
    reward = { mode: 'win', detail: points + ' 分', body: stageLabel() + '。本关入账 ' + (game.earned || 0) + ' 军饷。每日挑战的 180 铜钱仍照常入账。' };
  } else {
    progression.track('clears');
    stars[game.level] = Math.max(stars[game.level] || 0, score);
    saveStars();
    unlockFeaturedByStars(game.level);
    const seconds = Math.round(game.time - (game.levelStartedAt ?? game.time));
    message = levels[game.level] + '胜利！' + '★'.repeat(score) + '☆'.repeat(3 - score);
    const starsTotal = stars.reduce((sum, n) => sum + n, 0);
    if (privacyAgreed()) rankRequest('/progress', { method: 'POST', body: JSON.stringify({ playerId: getPlayerId(), name: getPlayerName(), level: game.level + 1, starsTotal, hp: game.hp, kills: game.kills, seconds, clears: Math.max(1, stars.filter(Boolean).length) }) }).catch(() => {});
    const gift = chapterGiftAmount();
    reward = {
      mode: 'win',
      detail: '★'.repeat(score) + '☆'.repeat(3 - score),
      body: stageLabel() + '。本关入账 ' + (game.earned || 0) + ' 军饷。' + starGoalLine(score) + '翻倍的军饷会带到下一关。' + (gift ? '本章第一次守下，额外 ' + gift + ' 军饷一起带去。' : '')
    };
  }
}
function offerBoon() {
  game.pendingBoon = true;
  const first = Math.floor(Math.random() * boons.length);
  const second = (first + 1 + Math.floor(Math.random() * (boons.length - 1))) % boons.length;
  boonChoices = [boons[first], boons[second]];
}
function grantRevive() {
  if (game.revived || !game.ended) return;
  game.revived = true;
  game.ended = false;
  game.active = false;
  game.paused = false;
  game.hp = 8;
  game.spawning = 0;
  game.enemies = [];
  game.wave = Math.max(0, game.wave - 1);
  reward = null;
  message = '看完广告，耐久回到 8。再守这一波。';
}
function grantDouble() {
  if (game.goldDoubled || !(game.earned > 0)) return;
  game.gold += game.earned;
  game.goldDoubled = true;
  message = '看完广告，本关军饷翻倍，额外入账 ' + game.earned + '。';
}
async function shareResult() {
  if (!privacyAgreed()) { requestPrivacyAgain(); return; }
  const detail = reward && reward.detail || '';
  if (!globalThis.__MG.isWx) {
    adOverlay = { kind: 'result-share', title: '分享战果（预览）', body: '萌将守三国 · ' + stageLabel() + ' ' + detail };
    draw();
    return;
  }
  await shareGame('萌将守三国 · ' + stageLabel() + ' ' + detail);
}
function startNextStage() {
  if (game.daily || game.endless || game.level >= levels.length - 1) { reward = null; return; }
  nextPurse = (game.goldDoubled ? (game.earned || 0) : 0) + takeChapterGift();
  game.level += 1;
  game.daily = false;
  game.endless = false;
  reward = null;
  enterBattle();
}

function loadSubpackage(name) {
  if (!name) return Promise.resolve();
  return new Promise((resolve, reject) => {
    wx.loadSubpackage({ name, success: resolve, fail: reject });
  });
}
let fieldLoad = null;
async function ensureField() {
  const chapter = currentChapter();
  if (field && battleReady && field.chapter === chapter) return;
  if (fieldLoad) await fieldLoad;
  fieldLoad = (async () => {
    await loadSubpackage('battle');
    if (chapter > 0) await loadSubpackage(chapterPack[chapter]);
    globalThis.__MG_ASSET_ROOT = './subpackages/battle/assets/';
    globalThis.__MG_SPRITE_ROOTS = spriteRootsForChapter(chapter);
    if (!field) {
      loadingText = '正在载入三维战场…';
      const buttons = pads.map(() => {
        const node = document.createElement('button');
        node.hidden = false;
        node.style = { left: '0%', top: '0%', setProperty() {} };
        node.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 });
        return node;
      });
      const box = battleBox();
      glCanvas.logicalWidth = W;
      glCanvas.logicalHeight = box.height;
      glCanvas.width = Math.round(W * DPR);
      glCanvas.height = Math.round(box.height * DPR);
      if (globalThis.__MG.isWx) {
        glCanvas.clientWidth = W;
        glCanvas.clientHeight = box.height;
      } else if (glCanvas.style) {
        glCanvas.style.width = W + 'px';
        glCanvas.style.height = box.height + 'px';
      }
      field = new Battlefield(glCanvas, buttons, []);
      await field.load((n, total) => { loadingText = '载入模型 ' + n + ' / ' + total; });
      battleReady = true;
    }
    if (field.ensureChapterSprites) await field.ensureChapterSprites(chapter);
    field.setChapter && field.setChapter(chapter);
  })();
  try { await fieldLoad; }
  catch (err) { fieldLoad = null; throw err; }
  fieldLoad = null;
}
async function enterBattle() {
  screenName = 'battle';
  resetBattle();
  loadingText = '正在载入分包…';
  draw();
  try {
    await ensureField();
    loadingText = '';
    message = placementLine();
  } catch (err) {
    console.error(err);
    loadingText = '战场载入失败';
    globalThis.__MG_BATTLE_ERROR = String(err && (err.stack || err.message) || err);
    message = String(err && err.message || err);
  }
  draw();
}
function startCampaign(level) {
  game.daily = false;
  game.dailyRule = null;
  game.dailyDate = null;
  game.endless = false;
  game.level = level;
  enterBattle();
}
function startDaily() {
  game.endless = false;
  game.daily = true;
  game.dailyDate = todayKey();
  game.dailyRule = dailyRuleFor(game.dailyDate);
  game.level = 2;
  enterBattle();
}
function askConfirm(text) {
  if (globalThis.__MG.isWx && typeof wx !== 'undefined' && wx.showModal) {
    return new Promise(resolve => wx.showModal({ title: '确认', content: text, success: res => resolve(!!res.confirm), fail: () => resolve(false) }));
  }
  return Promise.resolve(typeof confirm === 'function' ? confirm(text) : true);
}
async function startEndless() {
  if (screenName === 'battle' && game.active && !game.ended) {
    const ok = await askConfirm('结束当前战斗，进入无尽守城？');
    if (!ok) return;
  }
  game.endless = true;
  game.daily = false;
  game.level = 0;
  enterBattle();
}
function leaveBattle() {
  screenName = 'home';
  reward = null;
  draw();
}

function onTap(x, y) {
  audio.unlock();
  if (privacyPopup || ageNoticeOpen) {
    for (let i = hits.length - 1; i >= 0; i--) {
      const b = hits[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        b.action();
        draw();
        return;
      }
    }
    return;
  }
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
  return { x: (clientX - rect.left) * (W / rect.width), y: (clientY - rect.top) * (H / rect.height) };
}
const battlePointers = new Map();
let pinchSpan = 0;
function zoomBattle(factor) {
  if (!field) return;
  field.zoom = Math.min(1.3, Math.max(0.72, (field.zoom || 1) * factor));
}
function pointerSpan() {
  const pts = [...battlePointers.values()];
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}
function beginPinchIfNeeded() {
  if (screenName !== 'battle' || battlePointers.size < 2 || reward || boonChoices) return false;
  pinchSpan = pointerSpan();
  drag = { moved: true, pinch: true };
  return true;
}
function movePinchIfNeeded() {
  if (!pinchSpan || battlePointers.size < 2 || !field) return false;
  const span = pointerSpan();
  if (span > 0) zoomBattle(pinchSpan / span);
  pinchSpan = span;
  draw();
  return true;
}
function scrollableScreen() { return screenName === 'heroes' || screenName === 'route' || screenName === 'camp' || screenName === 'rank'; }
function beginDrag(clientX, clientY) {
  const point = canvasPoint(clientX, clientY);
  const box = battleBox();
  drag = {
    x: point.x, y: point.y, scroll: pageScroll, moved: false,
    scrollable: scrollableScreen() && point.y >= 58 && slotPick < 0 && !reward && !boonChoices,
    rotate: screenName === 'battle' && point.y >= box.top && point.y <= box.top + box.height && !reward && !boonChoices,
    angle: field ? field.angle : 0
  };
}
function moveDrag(clientX, clientY) {
  if (!drag) return;
  const point = canvasPoint(clientX, clientY);
  if (drag.scrollable) {
    const dy = drag.y - point.y;
    if (Math.abs(dy) > 6) drag.moved = true;
    if (!drag.moved) return;
    pageScroll = Math.max(0, drag.scroll + dy);
    draw();
    return;
  }
  if (drag.rotate && field) {
    const dx = point.x - drag.x;
    if (Math.abs(dx) > 6) drag.moved = true;
    if (!drag.moved) return;
    field.angle = drag.angle - dx * 0.006;
    draw();
  }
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
      battlePointers.clear();
      for (const t of e.touches || []) battlePointers.set(t.identifier, canvasPoint(t.clientX, t.clientY));
      if (beginPinchIfNeeded()) return;
      const t = e.touches[0];
      if (t) beginDrag(t.clientX, t.clientY);
    });
    wx.onTouchMove(e => {
      for (const t of e.touches || []) battlePointers.set(t.identifier, canvasPoint(t.clientX, t.clientY));
      if (movePinchIfNeeded()) return;
      const t = e.touches[0];
      if (t) moveDrag(t.clientX, t.clientY);
    });
    wx.onTouchEnd(e => {
      const ended = e.changedTouches || [];
      for (const t of ended) battlePointers.delete(t.identifier);
      if (battlePointers.size < 2) pinchSpan = 0;
      if (drag && drag.pinch) { drag = null; return; }
      const t = ended[0] || (drag ? { clientX: drag.x, clientY: drag.y } : null);
      if (t) endDrag(t.clientX, t.clientY);
      else drag = null;
    });
  } else {
    screen.addEventListener('pointerdown', e => {
      battlePointers.set(e.pointerId, canvasPoint(e.clientX, e.clientY));
      if (beginPinchIfNeeded()) return;
      beginDrag(e.clientX, e.clientY);
    });
    screen.addEventListener('pointermove', e => {
      if (battlePointers.has(e.pointerId)) battlePointers.set(e.pointerId, canvasPoint(e.clientX, e.clientY));
      if (movePinchIfNeeded()) return;
      moveDrag(e.clientX, e.clientY);
    });
    const endPointer = e => {
      battlePointers.delete(e.pointerId);
      if (battlePointers.size < 2) pinchSpan = 0;
      if (drag && drag.pinch) { drag = null; return; }
      endDrag(e.clientX, e.clientY);
    };
    screen.addEventListener('pointerup', endPointer);
    screen.addEventListener('pointercancel', e => {
      battlePointers.delete(e.pointerId);
      if (battlePointers.size < 2) pinchSpan = 0;
      drag = null;
    });
    screen.addEventListener('wheel', e => {
      if (scrollableScreen() && slotPick < 0 && !reward && !boonChoices) {
        e.preventDefault();
        pageScroll = Math.max(0, pageScroll + e.deltaY * 0.8);
        draw();
        return;
      }
      if (screenName !== 'battle' || (!e.ctrlKey && !e.altKey)) return;
      e.preventDefault();
      zoomBattle(e.deltaY > 0 ? 1.06 : 1 / 1.06);
      draw();
    }, { passive: false });
  }
}

let last = performance.now();
function frame(now) {
  const raw = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (screenName === 'battle' && !reward && !boonChoices) update(raw * game.speed);
  draw();
  requestAnimationFrame(frame);
}

globalThis.__minigame = {
  get screen() { return screenName; },
  get ready() { return screenName !== 'battle' || battleReady || loadingText === '战场载入失败'; },
  get battleReady() { return battleReady; },
  openHeroes() { openScreen('heroes'); draw(); },
  openHome() { screenName = 'home'; draw(); },
  openRoute() { openScreen('route'); draw(); },
  openDaily() { openScreen('daily'); draw(); },
  openCamp() { openScreen('camp'); draw(); },
  openRank(mode) { rankMode = mode || 'campaign'; openScreen('rank'); draw(); },
  scrollHeroesToEnd() { screenName = 'heroes'; pageScroll = heroMaxScroll(); draw(); },
  scrollRouteToEnd() { screenName = 'route'; pageScroll = scrollLimit(routeContentBottom()); draw(); },
  enterBattle,
  startCampaign,
  beginWave,
  choosePad,
  buildOrSelect,
  togglePause,
  previewWin() {
    game.hp = 12;
    game.earned = 240;
    game.ended = true;
    finishStage();
    draw();
  },
  previewLose() {
    game.hp = 0;
    game.ended = true;
    game.revived = false;
    reward = { mode: 'revive' };
    draw();
  },
  previewSupply() {
    game.wave = 2;
    game.active = false;
    game.ended = false;
    game.claimedWave = 0;
    game.daily = false;
    game.endless = false;
    draw();
  },
  previewBoon() { offerBoon(); draw(); },
  setZoom(value) { if (field) field.zoom = Math.min(1.3, Math.max(0.72, value)); draw(); },
  previewCombo() {
    pushPop(-1.2, 0.4, '16', '#fff7d6', false);
    pushPop(0.8, 1.6, '+12', '#ffe08a', true);
    pushPop(1.6, 2.4, '3连', '#fff4c2', true);
    draw();
  },
  unlockPreview(level) {
    for (let i = 0; i < level; i++) stars[i] = Math.max(stars[i] || 0, 1);
    saveStars();
  },
  state() {
    return {
      screen: screenName, tokens: roster.tokens, wave: game.wave, enemies: game.enemies.length,
      towers: game.towers.length, hp: game.hp, gold: game.gold, message, loadingText, battleReady,
      heroScroll: pageScroll, paused: game.paused, speed: game.speed, level: game.level,
      daily: game.daily, endless: game.endless, reward: reward && reward.mode, rankError: rankState.error,
      rankCount: rankState.entries.length, chapter: field ? field.chapter : -1,
      zoom: field ? field.zoom : 1, difficulty: game.difficulty,
      privacyAgreed: privacyAgreed(), privacyPopup: !!privacyPopup, privacyDeclined, ageRating: AGE_NOTICE.rating
    };
  }
};

bindInput();
onPrivacyPopup(() => {
  privacyPopup = { contractName: privacyContractName };
  draw();
});
Promise.all([loadPortraits(), loadPreviewFonts()]).then(async () => {
  message = '收集义军令，解锁关羽和张飞';
  const setting = await readPrivacySetting();
  privacyContractName = setting.privacyContractName || privacyContractName;
  draw();
  requestAnimationFrame(frame);
  if (setting.needAuthorization) {
    privacyPopup = { contractName: privacyContractName };
    draw();
    const ok = await requirePrivacyAuthorize();
    privacyPopup = null;
    privacyDeclined = !ok;
    if (ok) bindShare();
    draw();
  } else bindShare();
  ensureField().then(() => draw()).catch(err => {
    console.error(err);
    globalThis.__MG_BATTLE_ERROR = String(err && (err.stack || err.message) || err);
  });
  const shot = new URLSearchParams(location.search).get('shot');
  if (shot === 'heroes') openScreen('heroes');
  else if (shot === 'battle') await enterBattle();
}).catch(err => {
  message = '立绘载入失败';
  globalThis.__MG_BOOT_ERROR = String(err && (err.stack || err.message) || err);
  console.error(err);
  draw();
});
