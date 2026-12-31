import { Battlefield, path, pads, heroSpots } from './battlefield.js';
import { createMiniAudio } from './audio.js';
import { createProgression, retreatTasks, chestRewards, seasonPrize } from './progression.js';
import {
  readJSON, writeJSON, todayKey, showRewarded, shareGame, bindShare, loadPreviewFonts,
  rankRequest, REWARDED_AD_UNIT_ID, privacyAgreed, onPrivacyPopup, reportPrivacyChoice,
  readPrivacySetting, requirePrivacyAuthorize, openPrivacyContract, setBannerVisible,
  setGameClubVisible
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
  ['箭楼齐射 +1', '所有弓弩箭楼每次多射 1 支副箭', '弓弩流', () => { game.arrowSplit = (game.arrowSplit || 0) + 1; }],
  ['霹雳灼烧', '投石命中附带 3 秒烈火灼烧伤害', '火攻流', () => { game.fireBurn = true; }],
  ['战鼓寒冰', '战鼓重击附加深度减速与碎冰加伤', '控制流', () => { game.iceFreeze = true; }],
  ['连弩弹射', '诸葛连弩电弧额外弹射附近 2 名敌军', '雷电流', () => { game.chainLightning = true; }],
  ['全军伤害 +18%', '所有军械基础攻击力永久提升 18%', '通用', () => { game.towerDamage *= 1.18; }],
  ['疾风射速 +15%', '所有军械装填与发射速度提升 15%', '通用', () => { game.fireRate = (game.fireRate || 1) * 1.15; }],
  ['城门抢修 +5', '立刻抢修城门，恢复 5 点耐久', '守城', () => { game.hp = Math.min(20, game.hp + 5); }],
  ['军饷补给 +180', '立刻获得 180 军饷用于建塔升级', '经济', () => { gainGold(180); }]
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
const WEEKLY_BEST_KEY = 'mengjiang_v28_weekly_scores';
const LOCAL_RANK_ONLY = true;
const IDLE_KEY = 'mengjiang_v27_idle';
const AD_FREQ_KEY = 'mengjiang_v27_ad_freq';
const progression = createProgression(() => globalThis.localStorage, 'mengjiang_v25_camp', todayKey);

function readIdleState() {
  const now = Date.now();
  const saved = readJSON(IDLE_KEY, null);
  if (!saved || typeof saved.lastAt !== 'number') {
    const init = { lastAt: now - 30 * 60000 };
    writeJSON(IDLE_KEY, init);
    return init;
  }
  return saved;
}
function idleHarvest() {
  const saved = readIdleState();
  const mins = Math.max(0, Math.min(480, Math.floor((Date.now() - saved.lastAt) / 60000)));
  return { mins, coins: mins * 2 };
}
function claimIdle(mult) {
  const h = idleHarvest();
  if (h.coins <= 0) { message = '屯田铜钱正在累积中，稍后再来收获吧。'; return 0; }
  const total = h.coins * (mult || 1);
  const save = progression.read();
  save.coins = (save.coins || 0) + total;
  writeJSON('mengjiang_v25_camp', save);
  writeJSON(IDLE_KEY, { lastAt: Date.now() });
  audio.tap();
  message = (mult > 1 ? '双倍屯田收获！' : '屯田收获！') + '军营铜钱 +' + total;
  return total;
}
let lastInterstitialAt = 0;
function maybeShowInterstitial() {
  const freq = readJSON(AD_FREQ_KEY, { battles: 0 });
  freq.battles = (freq.battles || 0) + 1;
  writeJSON(AD_FREQ_KEY, freq);
  if (freq.battles <= 2 || freq.battles % 2 !== 0) return;
  if (Date.now() - lastInterstitialAt < 90000) return;
  if (!privacyAgreed()) return;
  lastInterstitialAt = Date.now();
  if (globalThis.__MG.isWx && typeof wx !== 'undefined' && wx.createInterstitialAd) {
    try {
      const ad = wx.createInterstitialAd({ adUnitId: 'adunit-placeholder-interstitial-test' });
      ad.show().catch(() => {});
    } catch {}
  }
}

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
const coinFlies = [];
let shakeAmt = 0;
let bannerFx = null;
let defeatAnim = null;
let victoryAnim = null;
const BOSS_TIER_META = [
  null,
  { rank: '骁将', icon: '🔥', scale: 1.08, bg: ['#9a3412', '#451a03'], border: '#fbbf24', text: '#fef08a', bar: ['#fb923c', '#dc2626'] },
  { rank: '霸主', icon: '⚡', scale: 1.22, bg: ['#581c87', '#2e1065'], border: '#d8b4fe', text: '#f3e8ff', bar: ['#c084fc', '#7e22ce'] },
  { rank: '统帅', icon: '👹', scale: 1.36, bg: ['#991b1b', '#450a0a'], border: '#facc15', text: '#fef08a', bar: ['#fb7185', '#be123c'] },
  { rank: '魔神', icon: '👑', scale: 1.48, bg: ['#3b0764', '#0f0a1f'], border: '#facc15', text: '#f5d0fe', bar: ['#e879f9', '#9333ea'] }
];
function computeBossTier() {
  if (game.endless) return game.wave >= 15 ? 4 : game.wave >= 10 ? 3 : game.wave >= 6 ? 2 : 1;
  if (game.difficulty >= 2) return 4;
  const ch = currentChapter();
  if (ch >= 4) return game.difficulty >= 1 ? 4 : 3;
  if (ch >= 2) return game.difficulty >= 1 ? 3 : 2;
  return game.difficulty >= 1 ? 2 : 1;
}
function bossMeta(enemy) {
  const tier = (enemy && enemy.bossTier) || computeBossTier();
  return BOSS_TIER_META[Math.max(1, Math.min(4, tier))];
}
const ambientSeeds = Array.from({ length: 16 }, (_, i) => ({
  x: ((i * 73) % 100) / 100,
  y: ((i * 41) % 100) / 100,
  s: 0.7 + (i % 4) * 0.28,
  v: 0.045 + (i % 5) * 0.015,
  p: i * 1.17
}));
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
  hp: 20, maxHp: 20, gateHitAt: -100, gold: 400, wave: 0, waveLeaks: 0, active: false, ended: false, paused: false,
  enemies: [], fallen: [], shots: [], towers: [], fx: [], lootDrops: [], lootClock: 7, frenzyUntil: 0,
  skillCooldown: 0, focusCooldown: 0, focusUntil: 0, focusId: null,
  heroStrike: -100, guestStrike: -100, roarUntil: 0, slots: roster.slots,
  speed: 1, spawning: 0, spawnClock: 0, kills: 0, combo: 0, comboUntil: 0,
  volley: 1, claimedWave: 0, pendingBoon: false, towerDamage: 1, quickSkill: 0,
  guestCooldown: 0, guestAttack: 0, heroCooldown: 0, roarCooldown: 0,
  earned: 0, revived: false, goldDoubled: false,
  adGoldUsed: false, speed3x: false, trialGuan: false,
  arrowSplit: 0, fireBurn: false, iceFreeze: false, chainLightning: false, fireRate: 1, boonTags: [],
  autoWaveClock: 0,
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
function activeSlots() { return screenName === 'battle' ? game.slots : roster.slots; }
function heroDeployed(kind) { return activeSlots().includes(kind); }
function heroPost(kind) {
  const slot = activeSlots().indexOf(kind);
  return slot < 0 ? null : slotPosts[slot];
}
function heroReady(kind) {
  if (!kind) return false;
  if (roster.unlocked[kind]) return true;
  if (kind === 'guan' && game.trialGuan) return true;
  const feat = featuredHeroes[kind];
  return !!(feat && campaignMode() && currentChapter() === feat.chapter);
}
function syncRoster() {
  game.slots = [...roster.slots];
  game.unlocked = { ...roster.unlocked };
  if (game.trialGuan) {
    game.unlocked.guan = true;
    if (!game.slots.includes('guan')) {
      const empty = game.slots.indexOf(null);
      game.slots[empty >= 0 ? empty : 1] = 'guan';
    }
  }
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
  for (const kind of allHeroes.concat(['normal', 'fast', 'armor', 'boss'])) roots[kind] = 'subpackages/battle/sprites/';
  for (const role of ['normal', 'fast', 'armor', 'elite', 'boss']) roots['hj-' + role] = 'subpackages/battle/sprites/';
  if (chapter > 0) {
    const prefix = chapterPrefix[chapter];
    for (const role of ['normal', 'fast', 'armor', 'elite', 'boss']) {
      roots[prefix + '-' + role] = 'subpackages/' + chapterPack[chapter] + '/sprites/';
    }
  }
  return roots;
}
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = globalThis.__MG.isWx ? wx.createImage() : new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = globalThis.__MG.isWx ? String(src).replace(/^\.\//, '') : src;
  });
}
async function loadPortraits() {
  await Promise.all(allHeroes.map(async (kind) => {
    try { portraits[kind] = await loadImage('sprites-home/' + kind + '-front.png'); }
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
const BTN_THEMES = {
  gold: { lip: '#9e4706', stops: [[0, '#ffe87c'], [0.52, '#ffa926'], [1, '#eb7212']], border: '#fff6c7', text: '#4a1f03', gloss: 'rgba(255,255,255,.38)' },
  green: { lip: '#165735', stops: [[0, '#62d696'], [0.55, '#35a96b'], [1, '#23834f']], border: '#bdf6d4', text: '#ffffff', gloss: 'rgba(255,255,255,.28)' },
  jade: { lip: '#0c1f19', stops: [[0, '#326052'], [1, '#1d3c33']], border: '#548d7a', text: '#fff2c8', gloss: 'rgba(255,255,255,.14)' },
  cream: { lip: '#cbb486', stops: [[0, '#fffefb'], [1, '#f4e6c7']], border: '#e3c88e', text: '#47280d', gloss: 'rgba(255,255,255,.55)' },
  crimson: { lip: '#4b1a15', stops: [[0, '#b9483b'], [1, '#7c2921']], border: '#f2a99c', text: '#fff0e6', gloss: 'rgba(255,255,255,.2)' },
  disabled: { lip: '#18211e', stops: [[0, '#33403c'], [1, '#26312d']], border: '#465650', text: '#94aba2', gloss: 'rgba(255,255,255,.06)' },
  disabledLight: { lip: '#c8bea8', stops: [[0, '#ebe4d5'], [1, '#ded5c2']], border: '#d0c5ad', text: '#8d806d', gloss: 'rgba(255,255,255,.2)' }
};
function drawButton(x, y, w, h, themeName, opts) {
  const t = BTN_THEMES[themeName] || BTN_THEMES.jade;
  const o = opts || {};
  const r = o.r != null ? o.r : Math.min(14, h / 2);
  const depth = o.depth != null ? o.depth : (h >= 40 ? 4 : 3);
  const faceH = Math.max(8, h - depth);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  roundRect(x, y + 2, w, h, r);
  ctx.fill();
  fillRound(x, y + depth, w, faceH, r, t.lip);
  fillRoundGrad(x, y, w, faceH, r, t.stops);
  if (o.gloss !== false && faceH >= 18) {
    ctx.save();
    roundRect(x + 2, y + 1.5, w - 4, Math.max(6, faceH * 0.44), Math.max(4, r - 2));
    ctx.fillStyle = t.gloss;
    ctx.fill();
    ctx.restore();
  }
  strokeRound(x + 0.5, y + 0.5, w - 1, faceH - 1, r, o.border || t.border, o.borderWidth || 1.5);
  ctx.restore();
  return { cy: y + faceH / 2, color: t.text };
}
function drawPanel(x, y, w, h, r, variant) {
  ctx.save();
  if (variant === 'goldBanner') {
    fillRoundGrad(x, y, w, h, r, [[0, 'rgba(244,197,104,.24)'], [1, 'rgba(186,126,38,.14)']]);
    strokeRound(x, y, w, h, r, 'rgba(242,199,112,.48)', 1.2);
  } else if (variant === 'darkCardHighlight') {
    fillRoundGrad(x, y, w, h, r, [[0, 'rgba(66,46,18,.92)'], [1, 'rgba(42,29,12,.92)']]);
    strokeRound(x, y, w, h, r, '#e6b255', 1.6);
  } else if (variant === 'parchment') {
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    roundRect(x, y + 3, w, h, r);
    ctx.fill();
    fillRoundGrad(x, y, w, h, r, [[0, '#fffaf0'], [1, '#f7ebd1']]);
    strokeRound(x, y, w, h, r, '#e1a84f', 2.4);
  } else {
    fillRoundGrad(x, y, w, h, r, [[0, 'rgba(25,54,45,.82)'], [1, 'rgba(14,32,27,.86)']]);
    strokeRound(x, y, w, h, r, 'rgba(130,189,165,.26)', 1.2);
  }
  ctx.restore();
}
function drawModalShell(x, y, w, h, title, dark) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.38)';
  roundRect(x, y + 6, w, h, 20);
  ctx.fill();
  if (dark) {
    fillRoundGrad(x, y, w, h, 20, [[0, '#1c4438'], [1, '#102821']]);
    strokeRound(x, y, w, h, 20, '#d8a850', 2.2);
    strokeRound(x + 4, y + 4, w - 8, h - 8, 16, 'rgba(255,232,168,.2)', 1);
  } else {
    fillRoundGrad(x, y, w, h, 20, [[0, '#fffbf2'], [1, '#f8ebd0']]);
    strokeRound(x, y, w, h, 20, '#dfa54a', 2.5);
    strokeRound(x + 4, y + 4, w - 8, h - 8, 16, 'rgba(223,165,74,.28)', 1);
  }
  if (title) {
    fillRoundGrad(x + 28, y - 16, w - 56, 34, 17, [[0, '#ffe374'], [0.55, '#f8a224'], [1, '#dc6d10']]);
    strokeRound(x + 28, y - 16, w - 56, 34, 17, '#fff6ca', 1.8);
    text(title, x + w / 2, y + 1, 16, '#4a1f03', 'center', 800);
  }
  ctx.restore();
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
function drawVectorIcon(kind, x, y, size) {
  const s = size * 0.5;
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'coin') {
    const g = ctx.createRadialGradient(-s * 0.3, -s * 0.3, s * 0.1, 0, 0, s);
    g.addColorStop(0, '#fff5a8'); g.addColorStop(0.55, '#f6b724'); g.addColorStop(1, '#c46f09');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#9a4f04'; ctx.lineWidth = Math.max(1, s * 0.16); ctx.stroke();
    ctx.fillStyle = '#8b4506';
    ctx.fillRect(-s * 0.26, -s * 0.26, s * 0.52, s * 0.52);
    ctx.strokeStyle = '#ffe994'; ctx.lineWidth = Math.max(0.8, s * 0.1);
    ctx.strokeRect(-s * 0.26, -s * 0.26, s * 0.52, s * 0.52);
  } else if (kind === 'heart') {
    const g = ctx.createLinearGradient(0, -s, 0, s);
    g.addColorStop(0, '#ff6b81'); g.addColorStop(1, '#c81d45');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.85);
    ctx.bezierCurveTo(-s * 1.15, s * 0.15, -s * 1.05, -s * 0.9, 0, -s * 0.3);
    ctx.bezierCurveTo(s * 1.05, -s * 0.9, s * 1.15, s * 0.15, 0, s * 0.85);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.arc(-s * 0.34, -s * 0.28, s * 0.2, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'flag') {
    ctx.strokeStyle = '#8b4c14'; ctx.lineWidth = Math.max(1.5, s * 0.22); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.45, -s * 0.85); ctx.lineTo(-s * 0.45, s * 0.9); ctx.stroke();
    ctx.fillStyle = '#e03131';
    ctx.beginPath();
    ctx.moveTo(-s * 0.38, -s * 0.8); ctx.lineTo(s * 0.88, -s * 0.42); ctx.lineTo(-s * 0.38, s * 0.08);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd466'; ctx.lineWidth = Math.max(0.8, s * 0.12); ctx.stroke();
  } else if (kind === 'sound' || kind === 'mute') {
    ctx.fillStyle = '#fff2cf';
    ctx.beginPath();
    ctx.moveTo(-s * 0.72, -s * 0.3); ctx.lineTo(-s * 0.28, -s * 0.3); ctx.lineTo(s * 0.18, -s * 0.72);
    ctx.lineTo(s * 0.18, s * 0.72); ctx.lineTo(-s * 0.28, s * 0.3); ctx.lineTo(-s * 0.72, s * 0.3);
    ctx.closePath(); ctx.fill();
    if (kind === 'sound') {
      ctx.strokeStyle = '#ffe082'; ctx.lineWidth = Math.max(1.4, s * 0.18); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(s * 0.2, 0, s * 0.42, -0.7, 0.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(s * 0.2, 0, s * 0.74, -0.7, 0.7); ctx.stroke();
    } else {
      ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = Math.max(1.8, s * 0.22); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s * 0.35, -s * 0.42); ctx.lineTo(s * 0.88, s * 0.42);
      ctx.moveTo(s * 0.88, -s * 0.42); ctx.lineTo(s * 0.35, s * 0.42); ctx.stroke();
    }
  } else if (kind === 'arrow') {
    ctx.rotate(-0.68);
    ctx.strokeStyle = '#7c4314'; ctx.lineWidth = Math.max(2, s * 0.26); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-s * 0.15, 0, s * 0.78, -1.15, 1.15); ctx.stroke();
    ctx.strokeStyle = '#f5e4bc'; ctx.lineWidth = Math.max(1, s * 0.12);
    ctx.beginPath(); ctx.moveTo(s * 0.16, -s * 0.72); ctx.lineTo(-s * 0.45, 0); ctx.lineTo(s * 0.16, s * 0.72); ctx.stroke();
    ctx.strokeStyle = '#5a2d0c'; ctx.lineWidth = Math.max(1.8, s * 0.2);
    ctx.beginPath(); ctx.moveTo(-s * 0.78, 0); ctx.lineTo(s * 0.72, 0); ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.moveTo(s * 0.96, 0); ctx.lineTo(s * 0.48, -s * 0.3); ctx.lineTo(s * 0.48, s * 0.3); ctx.closePath(); ctx.fill();
  } else if (kind === 'fire') {
    const g = ctx.createRadialGradient(-s * 0.2, -s * 0.25, s * 0.1, 0, s * 0.08, s * 0.85);
    g.addColorStop(0, '#fff3a0'); g.addColorStop(0.42, '#ff7b1c'); g.addColorStop(0.85, '#b82412'); g.addColorStop(1, '#581108');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, s * 0.12, s * 0.76, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffcb47';
    ctx.beginPath(); ctx.moveTo(-s * 0.4, -s * 0.45); ctx.quadraticCurveTo(0, -s * 1.15, s * 0.42, -s * 0.42); ctx.quadraticCurveTo(0, -s * 0.65, -s * 0.4, -s * 0.45); ctx.fill();
  } else if (kind === 'ice') {
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath(); ctx.ellipse(0, s * 0.1, s * 0.82, s * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f5c242'; ctx.lineWidth = Math.max(1.5, s * 0.18); ctx.stroke();
    ctx.fillStyle = '#fff5d6';
    ctx.beginPath(); ctx.ellipse(0, -s * 0.18, s * 0.66, s * 0.34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7c4314'; ctx.lineWidth = Math.max(1.6, s * 0.18); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.72, -s * 0.76); ctx.lineTo(-s * 0.16, -s * 0.2); ctx.moveTo(s * 0.72, -s * 0.76); ctx.lineTo(s * 0.16, -s * 0.2); ctx.stroke();
  } else if (kind === 'lightning') {
    const g = ctx.createLinearGradient(0, -s, 0, s);
    g.addColorStop(0, '#fff7a8'); g.addColorStop(0.5, '#facc15'); g.addColorStop(1, '#9333ea');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(s * 0.16, -s * 0.94); ctx.lineTo(-s * 0.56, s * 0.08); ctx.lineTo(-s * 0.02, s * 0.08);
    ctx.lineTo(-s * 0.22, s * 0.96); ctx.lineTo(s * 0.58, -s * 0.12); ctx.lineTo(s * 0.04, -s * 0.12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#581c87'; ctx.lineWidth = Math.max(1, s * 0.12); ctx.stroke();
  } else if (kind === 'tv') {
    fillRound(-s * 0.9, -s * 0.68, s * 1.8, s * 1.36, s * 0.32, '#fff5cc', '#a44a06', Math.max(1.2, s * 0.14));
    ctx.fillStyle = '#d9480f';
    ctx.beginPath(); ctx.moveTo(-s * 0.24, -s * 0.34); ctx.lineTo(s * 0.44, 0); ctx.lineTo(-s * 0.24, s * 0.34); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawSheen(x, y, w, h, r) {
  const phase = (performance.now() * 0.00055) % 2.2;
  if (phase > 1) return;
  const sx = x - w * 0.3 + phase * (w * 1.6);
  ctx.save();
  roundRect(x, y, w, h, r);
  ctx.clip();
  const grad = ctx.createLinearGradient(sx - 26, y, sx + 26, y + h);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.5, 'rgba(255,255,255,.42)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(sx - 34, y, 68, h);
  ctx.restore();
}
function drawAmbientParticles(x, y, w, h, chapter, alpha) {
  const now = performance.now() * 0.001;
  const colors = ['#ffb7c5', '#e7d5b5', '#ff9b54', '#d8f0e4', '#ff7b29', '#ffffff'];
  const color = colors[Math.max(0, Math.min(5, chapter | 0))];
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.globalAlpha = alpha || 0.72;
  ctx.fillStyle = color;
  for (const p of ambientSeeds) {
    const py = y + ((p.y + now * p.v) % 1) * h;
    const px = x + ((p.x + Math.sin(now * 1.3 + p.p) * 0.04 + 1) % 1) * w;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(now * 1.4 + p.p);
    ctx.beginPath();
    if (chapter === 5 || chapter === 4) ctx.arc(0, 0, 2.4 * p.s, 0, Math.PI * 2);
    else ctx.ellipse(0, 0, 3.8 * p.s, 2.0 * p.s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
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
  const top = SAFE_TOP > 0 ? Math.max(0, SAFE_TOP - 8) : 0;
  const availH = H - top;
  const short = availH <= 700;
  const tall = availH > 860;
  const pad = short ? 6 : 8;
  const titleSize = short ? 26 : Math.min(40, Math.max(28, W * 0.082));
  if (short) {
    return {
      short, tall, pad, top, titleSize, ribbon: false, bubble: false, sub: false,
      stageY: top + 36.3, stageH: 295, titleY: top + 48.3, titleH: 33.2, progressY: top + 93.1,
      chibiY: top + 104.7, chibiH: 72, chibiW: 143, speechY: 0, speechH: 0,
      hookY: top + 180.7, hookH: 44, playY: top + 224.7, playH: 44.4, routeBtnY: top + 273.2,
      routeY: top + 335.3, routeH: 172.7, headY: top + 367.3, previewY: top + 395.3, cardH: 47.3,
      modeY: top + 512, modeH: 50.3, inset: 10
    };
  }
  if (tall) {
    const scale = W / 430;
    return {
      short, tall, pad, top, titleSize, ribbon: true, bubble: true, sub: true,
      stageY: top + 40.3, stageH: 460.3, titleY: top + 80.6, titleH: 44.4, progressY: top + 136.6,
      ribbonY: top + 51.3, ribbonH: 21.2, ribbonW: 174.9,
      chibiY: top + 148.2, chibiH: 156, chibiW: 314.8 * scale, speechY: top + 310.2, speechH: 26.3,
      hookY: top + 342.5, hookH: 44, playY: top + 386.5, playH: 48, routeBtnY: top + 440.5,
      routeY: top + 506.6, routeH: 203.1, headY: top + 538.6, previewY: top + 566.6, cardH: 62.5,
      modeY: top + 715.7, modeH: 63.8, inset: 12
    };
  }
  const scale = W / 390;
  return {
    short, tall, pad, top, titleSize, ribbon: false, bubble: true, sub: true,
    stageY: top + 40.3, stageH: 382, titleY: top + 54.3, titleH: 40.4, progressY: top + 106.3,
    chibiY: top + 117.9, chibiH: 108, chibiW: 216.7 * scale, speechY: top + 231.9, speechH: 26.3,
    hookY: top + 264.2, hookH: 44, playY: top + 308.2, playH: 48, routeBtnY: top + 362.2,
    routeY: top + 428.3, routeH: 203.1, headY: top + 460.3, previewY: top + 488.3, cardH: 62.5,
    modeY: top + 637.4, modeH: 63.8, inset: 12
  };
}
function scrollLimit(contentBottom) { return Math.max(0, contentBottom + SAFE_TOP - H + 16); }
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
  const ok = await shareGame('桃园守城记 · 桃园起兵');
  if (ok) grantCollect('shares');
  else message = '分享未完成，义军令未发放';
  draw();
}
async function onRewarded(kind) {
  audio.tap();
  if (!privacyAgreed()) { requestPrivacyAgain(); return; }
  if (kind === 'ads' && collectClaimed('ads')) { message = '今日看广告已经领过义军令了。'; draw(); return; }
  const titles = {
    startGold: ['天降军饷 · 激励视频', '看完视频立刻获得 +180 开局军饷（每局限领 1 次）。'],
    speed3x: ['三倍疾行 · 激励视频', '看完视频本局解锁 3× 极速战斗，畅快推关！'],
    trialGuan: ['武圣助战 · 激励视频', '看完视频关羽本局免费上阵，可释放全屏青龙斩！'],
    supplyAll: ['军需全收 · 激励视频', '看完视频一次性领走全部 3 项波间补给！'],
    boonAll: ['强化全拿 · 激励视频', '看完视频同时获得全部 3 项肉鸽流派强化！'],
    idleDouble: ['双倍屯田 · 激励视频', '看完视频双倍领取军营离线屯田铜钱！']
  };
  if (!globalThis.__MG.isWx) {
    const info = titles[kind];
    adOverlay = {
      kind: kind || 'rewarded',
      title: info ? info[0] : '激励视频 · 测试占位',
      body: info ? info[1] + '（广告位 ' + REWARDED_AD_UNIT_ID + '）' : '广告位 ' + REWARDED_AD_UNIT_ID + '。看完才发奖励。'
    };
    draw();
    return;
  }
  const ended = await showRewarded();
  finishRewardAd(kind, ended);
  draw();
}
function triggerShake(power) { shakeAmt = Math.min(10, Math.max(shakeAmt, power || 4)); }
function triggerBanner(title, sub, theme, heroKind) {
  bannerFx = { title, sub: sub || '', theme: theme || 'gold', hero: heroKind || null, start: performance.now(), duration: 1900 };
}
function spawnCoinFly(x, z) {
  if (!field) return;
  const box = battleBox();
  const [px, py] = field.project(x, 0.9, z);
  const sx = px / 100 * W;
  const sy = box.top + py / 100 * box.height;
  coinFlies.push({ sx, sy, tx: 108, ty: SAFE_TOP + 64, start: performance.now(), duration: 540 });
}
function finishRewardAd(kind, ended) {
  if (!ended) { message = '广告未看完，奖励未发放'; return; }
  if (kind === 'ads') grantCollect('ads');
  else if (kind === 'revive') grantRevive();
  else if (kind === 'double') grantDouble();
  else if (kind === 'startGold') {
    if (!game.adGoldUsed) {
      game.adGoldUsed = true;
      gainGold(180);
      triggerBanner('天降军饷！', '+180 军饷已入账', 'gold');
      message = '已领取开局 +180 军饷！';
    }
  } else if (kind === 'speed3x') {
    game.speed3x = true;
    game.speed = 3;
    triggerBanner('三倍疾行！', '本局已解锁 3× 极速战斗', 'gold');
    message = '本局已解锁 3× 速度！';
  } else if (kind === 'trialGuan') {
    game.trialGuan = true;
    syncRoster();
    triggerBanner('武圣助战！', '关羽本局免费上阵，可放青龙斩', 'green', 'guan');
    message = '关羽已临时助战本局！敌军靠近即可释放青龙斩。';
  } else if (kind === 'supplyAll') {
    if (supplyAvailable()) {
      for (const opt of supplyOptions) opt[2]();
      game.claimedWave = game.wave;
      triggerBanner('军需全收！', '粮饷 +80 · 伤害 +30% · 城门修复', 'gold');
      message = '已领走全部 3 项波间补给！';
    }
  } else if (kind === 'boonAll') {
    if (boonChoices) {
      for (const c of boonChoices) { c[3](); if (!game.boonTags.includes(c[0])) game.boonTags.push(c[0]); }
      game.pendingBoon = false;
      boonChoices = null;
      game.autoWaveClock = 1.6;
      triggerBanner('流派全拿！', '三项肉鸽强化已同时激活', 'gold');
      message = '已同时激活全部 3 项守城强化！';
    }
  } else if (kind === 'idleDouble') {
    claimIdle(2);
  }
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
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#193d33');
  bg.addColorStop(0.5, '#112a23');
  bg.addColorStop(1, '#0a1b17');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const topBarH = SAFE_TOP + 58;
  fillRoundGrad(0, 0, W, topBarH, 0, [[0, 'rgba(34,78,65,.92)'], [1, 'rgba(18,45,37,.92)']]);
  ctx.fillStyle = 'rgba(232,188,104,.35)';
  ctx.fillRect(0, topBarH - 1, W, 1.5);
  const backBtn = drawButton(12, SAFE_TOP + 11, 44, 36, 'cream', { r: 18, depth: 3 });
  text('‹', 34, backBtn.cy - 1, 24, '#6a4314', 'center', 800);
  hit(12, SAFE_TOP + 11, 44, 36, back);
  text(title, W / 2, SAFE_TOP + 30, 19, '#fff0bd', 'center', 800);
}
function beginScrollClip() {
  pageScroll = Math.max(0, pageScroll);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, SAFE_TOP + 58, W, H - SAFE_TOP - 58);
  ctx.clip();
  ctx.translate(0, SAFE_TOP - pageScroll);
}
function scrollHit(x, y, w, h, action) {
  const sy = y + SAFE_TOP - pageScroll;
  if (sy + h < SAFE_TOP + 58 || sy > H) return;
  hit(x, sy, w, h, action);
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
  const nowSec = performance.now() * 0.001;
  for (const [kind, fx, fy, fw, fh, shadow, lockY] of figures) {
    const img = portraits[kind];
    const locked = kind !== 'liu' && !roster.unlocked[kind];
    const bob = locked ? 0 : Math.sin(nowSec * 2.6 + (kind === 'liu' ? 0 : kind === 'guan' ? 1.8 : 3.4)) * 2.6;
    ctx.fillStyle = pal.shadow;
    ctx.beginPath();
    ctx.ellipse(x + fx * sx, y + (fy + 3) * sy, shadow * sx * (1 - bob * 0.015), 5.2 * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    const dx = x + (fx - fw / 2) * sx;
    const dy = y + (fy - fh) * sy + bob * sy;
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
  drawAmbientParticles(x, y, w, h, chapter, 0.78);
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
  if (name !== 'battle') audio.setBgmMode('home');
  setBannerVisible(name === 'route' || name === 'camp' || name === 'rank');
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

  const pyTop = L.top + L.pad;
  fillRound(L.pad, pyTop, 75.3, 26.3, 13, '#fff5d6');
  strokeRound(L.pad, pyTop, 75.3, 26.3, 13, '#e6b355', 2);
  icon('⭐', L.pad + 14, pyTop + 13.2, 13);
  text(starsTotal + ' / 54', L.pad + 28, pyTop + 13.2, 12, '#9e4710');
  fillRound(L.pad + 81.3, pyTop, 108, 26.3, 13, '#fff5d6');
  strokeRound(L.pad + 81.3, pyTop, 108, 26.3, 13, '#e6b355', 2);
  icon('⚔️', L.pad + 95.3, pyTop + 13.2, 13);
  text('伤害 +' + (heroGrowthPoints() * 4) + '%', L.pad + 109, pyTop + 13.2, 12, '#9e4710');
  fillRound(W - L.pad - 77.8, pyTop, 77.8, 26.3, 13, '#d7fbe5');
  strokeRound(W - L.pad - 77.8, pyTop, 77.8, 26.3, 13, '#7cd9a2', 2);
  if (battleReady) {
    icon('✅', W - L.pad - 64, pyTop + 13.2, 11);
    text('3D就绪', W - L.pad - 34, pyTop + 13.2, 11, '#164f33', 'center');
  } else text('载入中…', W - L.pad - 38.9, pyTop + 13.2, 11, '#164f33', 'center');

  const stageX = L.pad, stageY = L.stageY, stageW = W - L.pad * 2;
  drawPanel(stageX, stageY, stageW, L.stageH, 22, 'parchment');

  if (L.ribbon) {
    fillRoundGrad(W / 2 - L.ribbonW / 2, L.ribbonY, L.ribbonW, L.ribbonH, 10, [[0, '#f46a74'], [1, '#d63e4a']]);
    strokeRound(W / 2 - L.ribbonW / 2, L.ribbonY, L.ribbonW, L.ribbonH, 10, '#ffc7cc', 1.2);
    icon('🌸', W / 2 - 78, L.ribbonY + L.ribbonH / 2, 11);
    text('Q萌国风 · 三维沙盘塔防', W / 2, L.ribbonY + L.ribbonH / 2, 11, '#fff', 'center');
    icon('🌸', W / 2 + 78, L.ribbonY + L.ribbonH / 2, 11);
  }
  const glyphs = ['桃', '园', '守', '城', '记'];
  const tile = L.titleSize * 1.15;
  const gap = Math.min(10, Math.max(6, W * 0.02));
  const titleW = glyphs.length * tile + (glyphs.length - 1) * gap;
  let tx = (W - titleW) / 2;
  for (const g of glyphs) {
    fillRound(tx, L.titleY + 2.5, tile, L.titleH, 10, '#d7a24e');
    fillRoundGrad(tx, L.titleY, tile, L.titleH, 10, [[0, '#fffef8'], [1, '#ffe3b0']]);
    strokeRound(tx, L.titleY, tile, L.titleH, 10, '#ffffff', 1.8);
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
    fillRound(stageX + 12, L.speechY, stageW - 24, L.speechH, 13, '#fffdf7', '#e6b35c', 1.6);
    text(speech, W / 2, L.speechY + L.speechH / 2, W < 380 ? 10 : 11.5, '#5c3112', 'center');
  }
  const hookBtn = drawButton(stageX + 12, L.hookY, stageW - 24, L.hookH, 'cream', { r: 12, depth: 3 });
  text(nextRewardLine(), W / 2, hookBtn.cy, L.short ? 11 : 12, '#6a3d12', 'center', 700);
  hit(stageX + 12, L.hookY, stageW - 24, L.hookH, () => {
    if (!roster.unlocked.zhang || !roster.unlocked.guan) openScreen('heroes');
    else openScreen('camp');
  });
  const playBtn = drawButton(stageX + 12, L.playY, stageW - 24, L.playH, 'gold', { r: 22, depth: 5, borderWidth: 2 });
  drawSheen(stageX + 12, L.playY, stageW - 24, L.playH - 5, 22);
  const playLabel = cleared > 0 ? '继续第 ' + (focus + 1) + ' 关 · ' + levels[focus] : '开始守城！';
  ctx.font = '800 16px ' + FONT;
  const playTextW = ctx.measureText(playLabel).width;
  const playIcon = 16;
  const playGroup = playIcon + 4 + playTextW;
  icon('⚔️', W / 2 - playGroup / 2 + playIcon / 2, playBtn.cy, playIcon);
  text(playLabel, W / 2 - playGroup / 2 + playIcon + 4, playBtn.cy, playLabel.length > 10 ? 13 : 16, '#472004', 'left', 800);
  hit(stageX + 12, L.playY, stageW - 24, L.playH, () => startCampaign(focus));
  const routeBtn = drawButton(stageX + 12, L.routeBtnY, stageW - 24, 44, 'green', { r: 20, depth: 4, borderWidth: 2 });
  const routeLabel = '征战路线图（六章十八关）';
  const routeSize = W < 380 ? 11 : 13;
  ctx.font = '800 ' + routeSize + 'px ' + FONT;
  const routeTextW = ctx.measureText(routeLabel).width;
  const routeIcon = 14;
  const routeGroup = routeIcon + 4 + routeTextW;
  icon('🗺️', W / 2 - routeGroup / 2 + routeIcon / 2, routeBtn.cy, routeIcon);
  text(routeLabel, W / 2 - routeGroup / 2 + routeIcon + 4, routeBtn.cy, routeSize, '#fff', 'left', 800);
  hit(stageX + 12, L.routeBtnY, stageW - 24, 44, () => openScreen('route'));

  drawPanel(L.pad, L.routeY, W - L.pad * 2, L.routeH, 18, 'parchment');
  icon('🗺️', L.pad + 18, L.headY, 14);
  text('闯关路线', L.pad + 32, L.headY, 13, '#7c3f12', 'left', 800);
  const allBtn = drawButton(W - L.pad - 98, L.headY - 17, 88, 34, 'gold', { r: 17, depth: 3 });
  text('全部 18 关 ›', W - L.pad - 54, allBtn.cy, 11, '#5a2a04', 'center', 800);
  hit(W - L.pad - 98, L.headY - 22, 88, 44, () => openScreen('route'));

  const gapC = 6;
  const cardW = (W - L.pad * 2 - 20 - gapC * 2) / 3;
  for (let c = 0; c < 6; c++) {
    const col = c % 3, row = Math.floor(c / 3);
    const cx = L.pad + 10 + col * (cardW + gapC);
    const cy = L.previewY + row * (L.cardH + 6);
    const start = c * 3;
    const unlocked = start === 0 || stars[start - 1] > 0;
    const chapterStars = stars.slice(start, start + 3).reduce((a, b) => a + b, 0);
    const isCur = unlocked && c === chapterIndex;
    fillRound(cx, cy + 2.5, cardW, L.cardH - 2, 12, isCur ? '#cc7d14' : unlocked ? '#d6ba82' : '#bfb39c');
    if (isCur) fillRoundGrad(cx, cy, cardW, L.cardH - 2.5, 12, [[0, '#fff2b2'], [1, '#ffd460']]);
    else fillRoundGrad(cx, cy, cardW, L.cardH - 2.5, 12, unlocked ? [[0, '#ffffff'], [1, '#fbf3e0']] : [[0, '#efe7d7'], [1, '#e1d6c0']]);
    strokeRound(cx, cy, cardW, L.cardH - 2.5, 12, isCur ? '#ef9c24' : unlocked ? '#e5c17b' : '#ccc0aa', isCur ? 2 : 1.5);
    ctx.fillStyle = unlocked ? '#d97a26' : '#988b76';
    ctx.beginPath(); ctx.arc(cx + cardW / 2, cy + (L.short ? 12 : 14), 9, 0, Math.PI * 2); ctx.fill();
    text(String(c + 1), cx + cardW / 2, cy + (L.short ? 12 : 14), 10, '#fff', 'center', 800);
    text(chapterShort[c], cx + cardW / 2, cy + (L.short ? 31 : 33), 12, '#4f2c10', 'center', 800);
    if (!L.short) {
      if (unlocked) text('★' + chapterStars + '/9', cx + cardW / 2, cy + 49, 10, '#a65c14', 'center', 700);
      else icon('🔒', cx + cardW / 2, cy + 49, 12);
    }
    hit(cx, cy, cardW, L.cardH, () => openScreen('route'));
  }

  const modeGap = 7;
  const modeW = (W - L.pad * 2 - modeGap * 3) / 4;
  const modes = [
    ['📅', '每日挑战', paid ? '今日已入账' : '领 180 铜钱', [[0, '#ffecea'], [1, '#ffc0ba']], '#d67c75', '#ffbab3', '#6b1d1a', () => openScreen('daily')],
    ['⛺', '义军营地', '', [[0, '#e5fdf0'], [1, '#aeeec8']], '#4ea877', '#9ae4b9', '#134a2d', () => openScreen('camp')],
    ['🏆', '排行榜', '', [[0, '#fff6d6'], [1, '#ffdc7d']], '#c98e2a', '#fae092', '#5e3606', () => { rankMode = 'campaign'; openScreen('rank'); }],
    ['⚔️', '桃园武将', '', [[0, '#f3ebff'], [1, '#d5bcff']], '#8c69c9', '#d2bafb', '#381e66', () => openScreen('heroes')]
  ];
  modes.forEach((m, i) => {
    const x = L.pad + i * (modeW + modeGap);
    fillRound(x, L.modeY + 4, modeW, L.modeH - 4, 16, m[4]);
    fillRoundGrad(x, L.modeY, modeW, L.modeH - 4, 16, m[3]);
    fillRound(x + 3, L.modeY + 2, modeW - 6, (L.modeH - 4) * 0.4, 12, 'rgba(255,255,255,.38)');
    strokeRound(x, L.modeY, modeW, L.modeH - 4, 16, m[5], 1.8);
    icon(m[0], x + modeW / 2, L.modeY + (L.sub ? 16 : L.modeH / 2 - 9), L.short ? 16 : 19);
    text(m[1], x + modeW / 2, L.modeY + (L.sub ? 35 : L.modeH / 2 + 9), modeW < 90 ? 10 : 12, m[6], 'center', 800);
    if (L.sub && m[2]) text(m[2], x + modeW / 2, L.modeY + 50, 9.5, '#6b1d1a', 'center', 700);
    if (i === 1 && idleHarvest().coins >= 20) {
      ctx.fillStyle = '#e03131';
      ctx.beginPath(); ctx.arc(x + modeW - 10, L.modeY + 10, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    hit(x, L.modeY, modeW, L.modeH, m[7]);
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
  const clubW = 92, clubH = 34;
  const clubX = x - clubW - 10;
  const clubY = Math.min(H - clubH - 12, y + 15);
  const clubBtn = drawButton(clubX, clubY, clubW, clubH, 'jade', { r: 17, depth: 3, border: '#f5c65c' });
  text('💬 游戏圈', clubX + clubW / 2, clubBtn.cy, 12, '#ffe9a8', 'center', 800);
  hit(clubX, clubY, clubW, clubH, () => {
    audio.tap();
    if (!globalThis.__MG.isWx) {
      adOverlay = { kind: 'club', title: '微信游戏圈（预览）', body: '正式微信小游戏环境将直接打开内置游戏圈。发满 5 篇官方帖并产生玩家互动即可快速申请开通流量主！' };
      draw();
    }
  });
  const showClub = screenName === 'home' && !ageNoticeOpen && !privacyPopup && !adOverlay && !globalThis.__MG_AD;
  setGameClubVisible(showClub, { left: clubX, top: clubY, width: clubW, height: clubH });
  if (!(privacyDeclined && !privacyPopup)) {
    text(AGE_NOTICE.summary, 16, Math.min(H - 18, y + 28), 12, '#d7fbe5', 'left');
    hit(12, Math.min(H - 36, y + 12), 120, 28, () => { ageNoticeOpen = true; });
  }
}

function drawAgeNoticeDialog() {
  if (!ageNoticeOpen) return;
  ctx.fillStyle = 'rgba(8,16,14,.66)';
  ctx.fillRect(0, 0, W, H);
  hit(0, 0, W, H, () => { ageNoticeOpen = false; });
  drawModalShell(28, 250, W - 56, 280, AGE_NOTICE.title + ' ' + AGE_NOTICE.rating, false);
  hit(28, 250, W - 56, 280, () => {});
  wrapText(AGE_NOTICE.detail, 52, 316, W - 104, 14, '#3f3a32');
  const okBtn = drawButton(52, 456, W - 104, 46, 'gold', { r: 16, depth: 4 });
  text('知道了', W / 2, okBtn.cy, 15, '#472004', 'center', 800);
  hit(52, 456, W - 104, 46, () => { ageNoticeOpen = false; });
}

function drawPrivacyPopup() {
  if (!privacyPopup) return;
  ctx.fillStyle = 'rgba(8,16,14,.74)';
  ctx.fillRect(0, 0, W, H);
  hit(0, 0, W, H, () => {});
  drawModalShell(22, 150, W - 44, 510, '用户隐私保护提示', false);
  wrapText('在使用广告、分享、排行榜昵称和联网成绩前，请阅读并同意' + (privacyPopup.contractName || privacyContractName) + '。拒绝后仍可继续游戏，但这些功能会保持关闭。', 44, 212, W - 88, 14, '#3f3a32');
  fillRound(44, 342, W - 88, 36, 10, '#eef4ff', '#bfd4ff', 1.2);
  text(privacyPopup.contractName || privacyContractName, W / 2, 360, 13.5, '#1d4ed8', 'center', 700);
  hit(44, 342, W - 88, 36, () => {
    openPrivacyContract().then(ok => {
      if (!ok) message = '暂时无法打开隐私保护指引。';
      draw();
    });
  });
  wrapText('请点击下方按钮作出选择。同意后才会调用广告、分享和用户信息相关能力。', 44, 404, W - 88, 13, '#5c5346');
  const noBtn = drawButton(44, 566, 130, 48, 'cream', { r: 16, depth: 4 });
  text('拒绝', 109, noBtn.cy, 15, '#47280d', 'center', 800);
  hit(44, 566, 130, 48, () => finishPrivacyChoice(false));
  const yesBtn = drawButton(W - 174, 566, 130, 48, 'gold', { r: 16, depth: 4 });
  text('同意', W - 109, yesBtn.cy, 15, '#472004', 'center', 800);
  hit(W - 174, 566, 130, 48, () => finishPrivacyChoice(true));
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
  drawPanel(16, 66, W - 32, 38, 12, 'goldBanner');
  text('🎖️ 义军令 ' + roster.tokens + ' · 每日签到/点赞/分享/广告各 +1', 26, 85, 11.5, '#ffe9a8', 'left', 700);

  const aw = (W - 48) / 3;
  const collect = [
    ['👍', collectClaimed('likes') ? '今日已赞' : '点赞 +1', collectClaimed('likes'), () => grantCollect('likes')],
    ['📣', collectClaimed('shares') ? '今日已享' : '分享 +1', collectClaimed('shares'), () => onShare()],
    ['📺', collectClaimed('ads') ? '今日已看' : '广告 +1', collectClaimed('ads'), () => onRewarded('ads')]
  ];
  collect.forEach((a, i) => {
    const x = 16 + i * (aw + 8);
    const theme = a[2] ? 'disabled' : (i === 2 ? 'gold' : 'jade');
    const b = drawButton(x, 112, aw, 44, theme, { r: 13, depth: 3 });
    icon(a[0], x + 16, b.cy, W < 380 ? 13 : 15);
    text(a[1], x + aw / 2 + 8, b.cy, W < 380 ? 10.5 : 12, b.color, 'center', 800);
    scrollHit(x, 112, aw, 44, a[3]);
  });

  const claimed = progression.read().lastClaim >= todayKey() || progression.read().loginDay >= 7;
  const signBtn = drawButton(16, 166, W - 32, 44, claimed ? 'disabled' : 'green', { r: 14, depth: 4 });
  icon('🗓️', 36, signBtn.cy, 16);
  text(claimed ? '今日已签到' : '每日签到 · 铜钱 + 义军令 +1', W / 2 + 8, signBtn.cy, 13, signBtn.color, 'center', 800);
  scrollHit(16, 166, W - 32, 44, () => checkIn());
  text('开局只有刘备。张飞 12 枚，约 3 天；关羽 20 枚，约 5 天。', 20, 226, 11, '#b9ccc2');

  const slotW = (W - 48) / 3;
  slotNames.forEach((name, i) => {
    const x = 16 + i * (slotW + 8);
    const kind = roster.slots[i];
    drawButton(x, 240, slotW, 56, kind ? 'jade' : 'disabled', { r: 12, depth: 3, border: kind ? '#e0b35c' : '#4a6058' });
    text(name + ' ▾', x + slotW / 2, 257, 11, '#ffe49e', 'center', 700);
    text(kind ? heroNames[kind] : '点击上阵', x + slotW / 2, 277, 12.5, kind ? '#ffffff' : '#a9bfb5', 'center', 800);
    scrollHit(x, 240, slotW, 56, () => { slotPick = i; });
  });

  let y = 310;
  for (const kind of allHeroes) {
    const cardH = 158;
    const deployed = heroDeployed(kind);
    drawPanel(16, y, W - 32, cardH, 14, deployed ? 'darkCardHighlight' : 'darkCard');
    const img = portraits[kind];
    const locked = !roster.unlocked[kind] && !heroReady(kind);
    fillRound(24, y + 22, 68, 86, 12, 'rgba(255,244,214,.09)', deployed ? 'rgba(244,197,104,.55)' : 'rgba(130,189,165,.25)', 1.2);
    if (img) {
      ctx.save();
      if (locked) { ctx.globalAlpha = 0.7; ctx.filter = 'grayscale(0.85)'; }
      drawSprite(img, 26, y + 26, 64, 78);
      ctx.restore();
    }
    if (locked) icon('🔒', 58, y + 66, 18);
    const guest = featuredHeroes[kind] && !roster.unlocked[kind] && heroReady(kind);
    const state = roster.unlocked[kind] ? (deployed ? ' · 已上阵' : ' · 待命') : guest ? ' · 本章客将' : ' · 未解锁';
    text(heroNames[kind] + ' · ' + heroRoles[kind] + state, 102, y + 18, 12, '#fff0bd', 'left', 800);
    const blurb = kind === 'liu' ? '开局即可上阵，坐镇城门。' : kind === 'guan' ? '20 枚义军令解锁，约 5 天。上阵后可放青龙斩。' : kind === 'zhang' ? '12 枚义军令解锁，约 3 天。上阵后怒吼减速。' : featuredHeroes[kind].blurb;
    const blurbEnd = wrapTextTight(blurb, 102, y + 38, W - 134, 11, '#c3d6cc');
    const skill = kind === 'liu' ? '技能 · 集火令：下令后，能打到的军械集火靠近城门的敌军 4 秒。'
      : kind === 'guan' ? '技能 · 青龙斩：对周身要道大范围敌军造成爆发伤害。'
      : kind === 'zhang' ? '技能 · 燕人怒吼：周期性威慑，减缓附近敌军推进。'
      : '技能 · ' + featuredHeroes[kind].skill + '：' + featuredSkillText(kind);
    wrapTextTight(skill, 102, blurbEnd + 18, W - 134, 11, '#ffe9a8');
    if (!roster.unlocked[kind] && kind !== 'liu') {
      const can = roster.tokens >= heroCosts[kind];
      const by = y + cardH - 32;
      const ub = drawButton(102, by, W - 134, 26, can ? 'gold' : 'disabled', { r: 9, depth: 2.5 });
      text(can ? '消耗 ' + heroCosts[kind] + ' 义军令解锁' : '还差 ' + (heroCosts[kind] - roster.tokens) + ' 枚义军令', 102 + (W - 134) / 2, ub.cy, 11, ub.color, 'center', 800);
      if (can) scrollHit(102, by, W - 134, 26, () => unlockHero(kind));
    }
    y += cardH + 10;
  }
  text('义军声望 ' + heroGrowthPoints() + ' / 9 星 · 武将伤害 +' + (heroGrowthPoints() * 4) + '%', 20, y + 8, 12, '#ffe9a8');
  text('星级累积为义军声望，每颗星让武将伤害提升 4%。', 20, y + 28, 11, '#b9ccc2');
  text(message, W / 2, y + 50, 12, '#ffe9a8', 'center');
  ctx.restore();
  if (slotPick >= 0) drawSlotPicker();
}

function drawSlotPicker() {
  ctx.fillStyle = 'rgba(8,16,14,.74)';
  ctx.fillRect(0, 0, W, H);
  hit(0, 0, W, H, () => { slotPick = -1; });
  drawModalShell(24, 124, W - 48, 520, slotNames[slotPick] + ' · 选择上阵武将', true);
  hit(24, 124, W - 48, 520, () => {});
  const choices = [null, ...allHeroes];
  choices.forEach((kind, i) => {
    const y = 160 + i * 48;
    const ready = !kind || heroReady(kind);
    const active = roster.slots[slotPick] === kind;
    const b = drawButton(42, y, W - 84, 42, active ? 'gold' : ready ? 'jade' : 'disabled', { r: 12, depth: 3 });
    const guest = kind && featuredHeroes[kind] && !roster.unlocked[kind] && heroReady(kind);
    const label = !kind ? '空位（暂不上阵）' : heroNames[kind] + (active ? ' · 当前' : ready ? (guest ? ' · 本章客将' : '') : ' · 未解锁');
    text(label, W / 2, b.cy, 13, b.color, 'center', 800);
    if (ready) hit(42, y, W - 84, 42, () => assignSlot(slotPick, kind));
  });
}

function routeContentBottom() { return 180 + chapters.length * 268; }
function drawRoute() {
  const contentBottom = routeContentBottom();
  pageScroll = Math.max(0, Math.min(scrollLimit(contentBottom), pageScroll));
  drawHeader('九州征战路线图', () => { openScreen('home'); });
  beginScrollClip();
  const cleared = stars.filter(Boolean).length;
  const starsTotal = stars.reduce((a, b) => a + b, 0);
  drawPanel(16, 66, W - 32, 42, 12, 'goldBanner');
  text('🚩 已征服 ' + cleared + ' / 18 关 · 累计星级 ' + starsTotal + ' / 54 ★', W / 2, 87, 12.5, '#ffe9a8', 'center', 700);
  difficulties.forEach((diff, i) => {
    const w = (W - 48) / 3;
    const x = 16 + i * (w + 8);
    const active = game.difficulty === i;
    const b = drawButton(x, 118, w, 36, active ? 'gold' : 'jade', { r: 12, depth: 3 });
    text(diff.name + (active ? ' ✓' : ''), x + w / 2, b.cy, 13, b.color, 'center', 800);
    scrollHit(x, 118, w, 36, () => { game.difficulty = i; message = '战役难度：' + diff.name; });
  });
  let y = 166;
  chapters.forEach((chapterName, c) => {
    const start = c * 3;
    const unlocked = start === 0 || stars[start - 1] > 0;
    const chapterStars = stars.slice(start, start + 3).reduce((a, b) => a + b, 0);
    drawPanel(16, y, W - 32, 254, 16, unlocked ? 'darkCard' : 'darkCard');
    fillRoundGrad(18, y + 2, W - 36, 48, 14, unlocked ? [[0, 'rgba(232,184,96,.18)'], [1, 'rgba(232,184,96,.04)']] : [[0, 'rgba(255,255,255,.04)'], [1, 'rgba(255,255,255,.01)']]);
    text('第 ' + (c + 1) + ' 章  ' + chapterName, 28, y + 20, 14, unlocked ? '#fff0bd' : '#a8bab2', 'left', 800);
    text(chapterTags[c] + ' · 每关 ' + campaignWaves(start) + ' 波', 28, y + 39, 10.5, '#b9ccc2');
    fillRound(W - 96, y + 12, 68, 24, 12, unlocked ? 'rgba(244,197,104,.2)' : 'rgba(255,255,255,.07)', unlocked ? 'rgba(244,197,104,.55)' : 'rgba(255,255,255,.15)', 1);
    text(unlocked ? '★ ' + chapterStars + ' / 9' : '待解锁', W - 62, y + 24, 11, unlocked ? '#ffe694' : '#9eb2aa', 'center', 700);
    for (let offset = 0; offset < 3; offset++) {
      const idx = start + offset;
      const locked = idx > 0 && !stars[idx - 1];
      const ny = y + 58 + offset * 62;
      const isCur = !locked && idx === game.level && campaignMode();
      drawButton(28, ny, W - 56, 56, locked ? 'disabled' : (isCur ? 'gold' : 'jade'), { r: 12, depth: 3 });
      const starText = stars[idx] ? '★'.repeat(stars[idx]) + '☆'.repeat(3 - stars[idx]) : locked ? '🔒 待解锁' : '⚔️ 出战 ›';
      text('第 ' + (idx + 1) + ' 关  ' + levels[idx], 40, ny + 17, 12.5, locked ? '#9bb0a7' : isCur ? '#4a1f03' : '#fff0bd', 'left', 800);
      text(levelDescriptions[idx], 40, ny + 36, 10, locked ? '#7d938a' : isCur ? '#6e3406' : '#c2d8cd');
      text(starText, W - 40, ny + 17, 11.5, locked ? '#8ea39a' : isCur ? '#6a2f03' : '#ffe48f', 'right', 800);
      if (!locked) scrollHit(28, ny, W - 56, 56, () => startCampaign(idx));
    }
    y += 266;
  });
  ctx.restore();
}

function drawDaily() {
  drawHeader('每日挑战', () => { openScreen('home'); });
  const day = todayKey();
  const rule = dailyRuleFor(day);
  let best = 0;
  try { best = Number(globalThis.localStorage.getItem(DAILY_BEST_KEY + '_' + day) || 0); } catch {}
  const paid = progression.read().dailyPaid === day;
  const oy = SAFE_TOP;
  drawPanel(16, 70 + oy, W - 32, 254, 16, 'darkCard');
  fillRoundGrad(18, 72 + oy, W - 36, 44, 14, [[0, 'rgba(232,184,96,.2)'], [1, 'rgba(232,184,96,.04)']]);
  text('📅 挑战日期：' + day, 32, 94 + oy, 14, '#fff0bd', 'left', 800);
  text('今日词条：' + rule.name, 32, 134 + oy, 14, '#ffe48f', 'left', 800);
  wrapText(rule.description, 32, 160 + oy, W - 64, 13, '#c8dbd1');
  text(best ? '🏆 本设备今日最佳：' + best + ' 分' : '🏆 本设备今日最佳：尚未通关', 32, 204 + oy, 13, '#ffe9a8', 'left', 700);
  wrapText(paid ? '今日奖励已入账军营。明天通关还能再领 180 铜钱和一枚碎片。' : '通关一次，军营入账 180 铜钱和一枚武将碎片。奖励记在这台设备上，明天还能再领。', 32, 234 + oy, W - 64, 12, '#b9ccc2');
  text('排行榜昵称：' + getPlayerName(), 32, 296 + oy, 13, '#fff0bd', 'left', 700);
  const renameBtn = drawButton(W - 118, 278 + oy, 86, 34, 'jade', { r: 12, depth: 3 });
  text('✏️ 改名', W - 75, renameBtn.cy, 12, '#fff0bd', 'center', 800);
  hit(W - 118, 278 + oy, 86, 34, () => editName());
  wrapText('通关后自动更新联网排行。总榜按通关关卡、星级和军功排序；每日榜按当天挑战分数排序。', 20, 344 + oy, W - 40, 12, '#b9ccc2');
  const startBtn = drawButton(16, 400 + oy, W - 32, 50, 'gold', { r: 18, depth: 4, borderWidth: 2 });
  text('⚔️ 开始今日挑战', W / 2, startBtn.cy, 16, '#472004', 'center', 800);
  hit(16, 400 + oy, W - 32, 50, () => startDaily());
  const rankBtn = drawButton(16, 464 + oy, W - 32, 46, 'green', { r: 16, depth: 4 });
  text('🏆 查看今日排行', W / 2, rankBtn.cy, 15, '#fff', 'center', 800);
  hit(16, 464 + oy, W - 32, 46, () => { rankMode = 'daily'; openScreen('rank'); });
  text(message, W / 2, 534 + oy, 12, '#ffe9a8', 'center');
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
  const idle = idleHarvest();
  const contentBottom = 1106;
  pageScroll = Math.max(0, Math.min(scrollLimit(contentBottom), pageScroll));
  drawHeader('义军营地', () => { openScreen('home'); });
  beginScrollClip();
  drawPanel(16, 68, W - 32, 46, 14, 'goldBanner');
  text('军营铜钱', 28, 91, 13.5, '#ffe9a8', 'left', 700);
  drawVectorIcon('coin', W - 82, 91, 16);
  text(String(save.coins), W - 28, 91, 17, '#fff0bd', 'right', 800);

  drawPanel(16, 124, W - 32, 102, 14, 'darkCardHighlight');
  text('🌾 军营屯田 · 离线挂机收益', 28, 144, 13, '#ffe89c', 'left', 800);
  text('已挂机 ' + idle.mins + ' 分钟 · 可领 ' + idle.coins + ' 铜钱（上限 8 小时）', 28, 165, 11, '#d8e6de');
  const hw = (W - 64) / 2;
  const c1 = drawButton(28, 178, hw, 38, idle.coins > 0 ? 'green' : 'disabled', { r: 12, depth: 3 });
  text(idle.coins > 0 ? '领取 +' + idle.coins : '累积中…', 28 + hw / 2, c1.cy, 12, c1.color, 'center', 800);
  if (idle.coins > 0) scrollHit(28, 178, hw, 38, () => claimIdle(1));
  const c2 = drawButton(36 + hw, 178, hw, 38, idle.coins > 0 ? 'gold' : 'disabled', { r: 12, depth: 3 });
  if (idle.coins > 0) drawVectorIcon('tv', 50 + hw, c2.cy, 13);
  text(idle.coins > 0 ? '双倍 +' + (idle.coins * 2) : '双倍领取', 42 + hw + hw / 2, c2.cy, 12, c2.color, 'center', 800);
  if (idle.coins > 0) scrollHit(36 + hw, 178, hw, 38, () => onRewarded('idleDouble'));

  const oy = 114;
  text('🗓️ 七日签到  ' + save.loginDay + ' / 7 天', 20, 134 + oy, 14, '#fff0bd', 'left', 800);
  text('每天领一档铜钱，并送 1 枚义军令。漏签保留进度。', 20, 154 + oy, 11, '#b9ccc2');
  const loginDone = save.lastClaim >= save.day || save.loginDay >= 7;
  const checkBtn = drawButton(16, 170 + oy, W - 32, 44, loginDone ? 'disabled' : 'green', { r: 14, depth: 4 });
  text(save.loginDay >= 7 ? '七日奖励领完' : loginDone ? '今日已领' : '领取第 ' + (save.loginDay + 1) + ' 天奖励 · 义军令 +1', W / 2, checkBtn.cy, 13, checkBtn.color, 'center', 800);
  if (!loginDone) scrollHit(16, 170 + oy, W - 32, 44, () => checkIn());

  text('📋 每日任务  ' + points + ' / 100 活跃', 20, 234 + oy, 14, '#fff0bd', 'left', 800);
  fillRound(16, 250 + oy, W - 32, 12, 6, '#142a23', 'rgba(130,189,165,.3)', 1);
  if (points > 0) fillRoundGrad(16, 250 + oy, Math.max(12, (W - 32) * Math.min(100, points) / 100), 12, 6, [[0, '#ffe272'], [1, '#e8931a']]);
  retreatTasks.forEach((task, i) => {
    const cur = save.counts[task[0]] || 0;
    const done = cur >= task[2];
    text((done ? '✅ ' : '• ') + task[1] + '  ' + cur + '/' + task[2] + ' · +' + task[3], 24, 280 + oy + i * 22, 12, done ? '#b9f3cf' : '#f7eed6');
  });
  chestRewards.forEach((chest, i) => {
    const w = (W - 48) / 3;
    const x = 16 + i * (w + 8);
    const opened = save.chests.includes(i);
    const ready = points >= chest[0] && !opened;
    const cb = drawButton(x, 396 + oy, w, 42, ready ? 'gold' : 'disabled', { r: 12, depth: 3 });
    text((opened ? '✓ ' : '🎁 ') + chest[0] + ' 活跃', x + w / 2, cb.cy, 11.5, cb.color, 'center', 800);
    if (ready) scrollHit(x, 396 + oy, w, 42, () => { progression.chest(i); message = '宝箱已领取'; });
  });

  text('⚔️ 武将养成', 20, 462 + oy, 14, '#fff0bd', 'left', 800);
  text('养成加成于下一局战役或无尽守城生效。', 20, 482 + oy, 11, '#b9ccc2');
  save.heroes.forEach((hero, i) => {
    const y = 500 + oy + i * 118;
    drawPanel(16, y, W - 32, 108, 14, 'darkCard');
    text(heroNamesForCamp(i) + '  Lv.' + hero.level + ' · 装备 ' + hero.gear + ' · 技能 ' + hero.skill + ' · 碎片 ' + save.shards[i], 28, y + 20, 12, '#fff0bd', 'left', 800);
    const labels = [
      [hero.level >= 10 ? '等级满' : '升级 ' + hero.level * 100, 'level', hero.level < 10 && save.coins >= hero.level * 100],
      [hero.gear >= 3 ? '装备满' : '强化 ' + (hero.gear + 1) * 250, 'gear', hero.gear < 3 && save.coins >= (hero.gear + 1) * 250],
      [hero.skill >= 3 ? '技能满' : '技能 ' + (hero.skill + 1) * 3 + '碎片', 'skill', hero.skill < 3 && save.shards[i] >= (hero.skill + 1) * 3]
    ];
    labels.forEach((item, n) => {
      const w = (W - 72) / 3;
      const x = 28 + n * (w + 6);
      const ub = drawButton(x, y + 42, w, 48, item[2] ? 'green' : 'disabled', { r: 12, depth: 3 });
      text(item[0], x + w / 2, ub.cy, 11, ub.color, 'center', 800);
      if (item[2]) scrollHit(x, y + 42, w, 48, () => { progression.upgrade(i, item[1]); message = heroNamesForCamp(i) + '养成已更新'; });
    });
  });
  text('🔥 无尽守城  纪录 ' + save.bestWave + ' 波', 20, 868 + oy, 14, '#fff0bd', 'left', 800);
  const endBtn = drawButton(16, 888 + oy, W - 32, 48, 'gold', { r: 16, depth: 4, borderWidth: 2 });
  text('⚔️ 开始无尽守城', W / 2, endBtn.cy, 15.5, '#472004', 'center', 800);
  scrollHit(16, 888 + oy, W - 32, 48, () => startEndless());
  wrapText(message, 16, 948 + oy, W - 32, 11.5, '#ffe9a8');
  ctx.restore();
}
function heroNamesForCamp(i) { return ['刘备', '关羽', '张飞'][i]; }

function weekKey(dayStr) {
  const parts = String(dayStr || todayKey()).split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
function prevWeekKey() {
  const cur = weekKey(todayKey()).split('-').map(Number);
  const d = new Date(Date.UTC(cur[0], cur[1] - 1, cur[2] - 7));
  return d.toISOString().slice(0, 10);
}
function recordLocalWeekly(day, points) {
  const wk = weekKey(day);
  const bag = readJSON(WEEKLY_BEST_KEY, {});
  if (!bag[wk]) bag[wk] = {};
  bag[wk][day] = Math.max(Number(bag[wk][day]) || 0, points);
  writeJSON(WEEKLY_BEST_KEY, bag);
}
function buildLocalRanks(mode) {
  const day = todayKey();
  const wk = mode === 'previous' ? prevWeekKey() : weekKey(day);
  const myName = getPlayerName();
  const save = progression.read();
  if (mode === 'campaign') {
    const highest = stars.reduce((m, s, i) => (s > 0 ? i + 1 : m), 0);
    const starsTotal = stars.reduce((a, b) => a + b, 0);
    const clears = stars.filter(Boolean).length;
    const myScore = starsTotal * 360 + clears * 500 + (save.bestWave || 0) * 80;
    const rivals = [
      { name: '卧龙先生', highest_level: 18, stars_total: 54, campaign_score: 29800 },
      { name: '常山赵子龙', highest_level: 16, stars_total: 46, campaign_score: 24960 },
      { name: '江东小霸王', highest_level: 14, stars_total: 39, campaign_score: 21240 },
      { name: '汉寿亭侯', highest_level: 11, stars_total: 31, campaign_score: 16960 },
      { name: '老将黄汉升', highest_level: 9, stars_total: 25, campaign_score: 13600 },
      { name: '燕人张翼德', highest_level: 6, stars_total: 16, campaign_score: 8860 },
      { name: '虎痴许仲康', highest_level: 4, stars_total: 10, campaign_score: 5600 },
      { name: '白马公孙', highest_level: 2, stars_total: 5, campaign_score: 2800 },
      { name: '涿郡义勇', highest_level: 1, stars_total: 2, campaign_score: 1220 }
    ];
    const selfEntry = { name: myName, highest_level: highest, stars_total: starsTotal, campaign_score: myScore, isSelf: true };
    const entries = [...rivals, selfEntry].sort((a, b) =>
      b.highest_level - a.highest_level || b.stars_total - a.stars_total || b.campaign_score - a.campaign_score
    );
    const rank = entries.findIndex(e => e.isSelf) + 1;
    const above = rank > 1 ? entries[rank - 2] : null;
    const gap = above ? Math.max(0, above.campaign_score - myScore) : 0;
    return {
      loading: false, error: '', entries, week: wk, closed: false,
      personal: { rank, gap },
      title: '闯关演武榜 · 我的第 ' + rank + ' 名' + (gap > 0 ? ' · 距上名 ' + gap + ' 军功' : ' · 登顶榜首！')
    };
  }
  if (mode === 'daily') {
    let best = 0;
    try { best = Number(globalThis.localStorage.getItem(DAILY_BEST_KEY + '_' + day) || 0); } catch {}
    const seed = day.split('-').reduce((a, b) => a + Number(b), 0);
    const rivals = [
      { name: '神机军师', score: 7420 + (seed % 7) * 40, hp: 20, seconds: 118 },
      { name: '白袍小将', score: 7180 + (seed % 5) * 35, hp: 19, seconds: 132 },
      { name: '青龙刀客', score: 6890 + (seed % 6) * 30, hp: 18, seconds: 146 },
      { name: '锦帆甘兴霸', score: 6520 + (seed % 4) * 30, hp: 17, seconds: 162 },
      { name: '西凉锦马超', score: 6140 + (seed % 5) * 25, hp: 15, seconds: 175 },
      { name: '桃园先锋', score: 5620 + (seed % 3) * 20, hp: 13, seconds: 198 }
    ];
    const entries = [...rivals];
    if (best > 0) entries.push({ name: myName, score: best, hp: 18, seconds: 145, isSelf: true });
    entries.sort((a, b) => b.score - a.score);
    const rank = best > 0 ? entries.findIndex(e => e.isSelf) + 1 : 0;
    return {
      loading: false, error: '', entries, week: wk, closed: false,
      personal: rank ? { rank, gap: rank > 1 ? entries[rank - 2].score - best : 0 } : null,
      title: '每日挑战 · ' + day + (rank ? ' · 我的第 ' + rank + ' 名' : ' · 通关即可上榜')
    };
  }
  const bag = readJSON(WEEKLY_BEST_KEY, {});
  const wkDays = bag[wk] || {};
  const myDays = Object.keys(wkDays).length;
  const myWeekly = Object.values(wkDays).reduce((a, b) => a + (Number(b) || 0), 0);
  const rivals = [
    { name: '卧龙先生', score: 42600, days: 6 },
    { name: '常山赵子龙', score: 35800, days: 5 },
    { name: '汉寿亭侯', score: 28400, days: 4 },
    { name: '江东小霸王', score: 21200, days: 3 },
    { name: '老将黄汉升', score: 13800, days: 2 },
    { name: '涿郡义勇', score: 6400, days: 1 }
  ];
  const entries = [...rivals];
  const hasPrevDemo = mode === 'previous' && myWeekly === 0 && stars.some(Boolean);
  const finalScore = hasPrevDemo ? stars.reduce((a, b) => a + b, 0) * 1800 : myWeekly;
  const finalDays = hasPrevDemo ? Math.min(7, Math.max(1, stars.filter(Boolean).length)) : myDays;
  if (finalScore > 0) entries.push({ name: myName, score: finalScore, days: finalDays, isSelf: true });
  entries.sort((a, b) => b.score - a.score);
  const rank = finalScore > 0 ? entries.findIndex(e => e.isSelf) + 1 : 0;
  const gap = rank > 1 ? entries[rank - 2].score - finalScore : 0;
  return {
    loading: false, error: '', entries, week: wk, closed: mode === 'previous',
    personal: rank ? { rank, gap } : null,
    title: (mode === 'previous' ? '上周演武结算' : '本周赛季 · ' + wk + ' 起') + (rank ? ' · 我的第 ' + rank + ' 名' : ' · 参与每日挑战上榜') + (gap > 0 ? ' · 距上名 ' + gap + ' 分' : '')
  };
}
async function loadRanks(mode) {
  rankMode = mode;
  if (LOCAL_RANK_ONLY) {
    rankState = buildLocalRanks(mode);
    if (screenName === 'rank') draw();
    return;
  }
  rankState = { loading: true, error: '', title: '正在加载排行…', entries: [], personal: null, week: '', closed: false };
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
  } catch {
    rankState = buildLocalRanks(mode);
  }
  if (screenName === 'rank') draw();
}

function drawRank() {
  const contentBottom = 180 + Math.max(1, rankState.entries.length) * 44 + (rankMode === 'previous' ? 120 : 0);
  pageScroll = Math.max(0, Math.min(scrollLimit(contentBottom), pageScroll));
  drawHeader('守城排行榜', () => { openScreen('home'); });
  const tabs = [['campaign', '闯关总榜'], ['daily', '每日挑战'], ['weekly', '每周赛季'], ['previous', '上周结算']];
  tabs.forEach((tab, i) => {
    const w = (W - 40) / 4;
    const x = 12 + i * (w + 4);
    const active = rankMode === tab[0];
    const tb = drawButton(x, SAFE_TOP + 64, w, 36, active ? 'gold' : 'jade', { r: 11, depth: 3 });
    text(tab[1], x + w / 2, tb.cy, 11, tb.color, 'center', 800);
    hit(x, SAFE_TOP + 64, w, 36, () => loadRanks(tab[0]));
  });
  beginScrollClip();
  drawPanel(16, 108, W - 32, 34, 10, 'goldBanner');
  text(rankState.loading ? '正在加载联网排行…' : (rankState.error || rankState.title), W / 2, 125, 12, '#ffe9a8', 'center', 700);
  let y = 154;
  if (rankMode === 'previous') {
    wrapText('前 3 名 600 铜钱，前 10 名 400，前 100 名 250，其余参赛者 120。三位武将各得 4、3、2 或 1 枚碎片。奖励在本周内领取。', 20, y, W - 40, 12, '#b9ccc2');
    y += 50;
    const prize = seasonPrize(rankState.personal && rankState.personal.rank);
    if (prize) {
      const claimed = (progression.read().lastSeason || '') >= rankState.week;
      const pb = drawButton(16, y, W - 32, 44, claimed ? 'disabled' : 'gold', { r: 14, depth: 4 });
      text(claimed ? '本设备已领取' : '领取 ' + prize.coins + ' 铜钱 · 每将 ' + prize.shards + ' 碎片', W / 2, pb.cy, 13, pb.color, 'center', 800);
      if (!claimed) scrollHit(16, y, W - 32, 44, () => {
        if (rankState.week && Date.now() >= Date.parse(rankState.week + 'T00:00:00+08:00') + 14 * 86400000) {
          loadRanks('previous');
          return;
        }
        progression.claimSeason(rankState.week, rankState.personal.rank);
        message = '上周赛季奖励已领取';
      });
      y += 56;
    } else {
      text('上周没有你的挑战成绩。完成本周每日挑战，下周可来领取奖励。', 20, y, 12, '#b9ccc2');
      y += 28;
    }
  }
  if (!rankState.loading && !rankState.error && !rankState.entries.length) {
    drawPanel(16, y, W - 32, 64, 14, 'darkCard');
    text(rankMode === 'daily' ? '今天还没有人完成挑战' : rankMode === 'campaign' ? '暂时还没有通关记录' : '暂无挑战成绩', W / 2, y + 32, 13, '#b9ccc2', 'center');
    y += 76;
  }
  rankState.entries.forEach((entry, index) => {
    drawPanel(16, y, W - 32, 36, 10, entry.isSelf ? 'goldBanner' : index < 3 ? 'darkCardHighlight' : 'darkCard');
    const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : String(index + 1) + '.';
    const tag = entry.isSelf ? '（我）' : '';
    const line = rankMode === 'weekly' || rankMode === 'previous'
      ? medal + ' ' + entry.name + tag + '  ' + entry.score + ' 分 · ' + entry.days + ' 天'
      : rankMode === 'daily'
        ? medal + ' ' + entry.name + tag + '  ' + entry.score + ' 分  耐久' + entry.hp
        : medal + ' ' + entry.name + tag + '  第' + entry.highest_level + '关  ' + entry.stars_total + '★  ' + entry.campaign_score;
    text(line, 26, y + 18, 11.5, entry.isSelf ? '#fef08a' : index < 3 ? '#fff0bd' : '#f7eed6', 'left', entry.isSelf || index < 3 ? 800 : 500);
    y += 42;
  });
  text('通关主线与每日挑战后，战绩会实时更新至群雄演武榜。', W / 2, y + 14, 11, '#8aa399', 'center');
  ctx.restore();
}

function battleBox() {
  const top = SAFE_TOP + 86;
  return { top, height: Math.max(200, H - top - 252) };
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
    const sxOff = shakeAmt > 0.2 ? (Math.random() - 0.5) * shakeAmt * 2 : 0;
    const syOff = shakeAmt > 0.2 ? (Math.random() - 0.5) * shakeAmt * 2 : 0;
    shakeAmt *= 0.84;
    if (shakeAmt < 0.2) shakeAmt = 0;
    ctx.drawImage(glCanvas, sxOff, box.top + syOff, W, box.height);
    drawAmbientParticles(0, box.top, W, box.height, currentChapter(), 0.55);

    if (game.selectedPad >= 0 && game.selectedPad < pads.length) {
      const [rx, rz] = pads[game.selectedPad];
      const builtAt = game.towers.find(t => t.pad === game.selectedPad);
      const range = towers[builtAt ? builtAt.type : selectedTower].range;
      ctx.save();
      ctx.beginPath();
      for (let k = 0; k <= 28; k++) {
        const a = (k / 28) * Math.PI * 2;
        const [px, py] = field.project(rx + Math.cos(a) * range, 0.08, rz + Math.sin(a) * range);
        const cx = px / 100 * W;
        const cy = box.top + py / 100 * box.height;
        if (k === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,224,102,.16)';
      ctx.fill();
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,214,68,.92)';
      ctx.stroke();
      ctx.restore();
    }

    const showGuide = campaignMode() && game.level === 0 && game.wave === 0 && game.towers.length === 0 && !game.ended;
    pads.forEach(([x, z], i) => {
      const [px, py] = field.project(x, 0.15, z);
      const sx = px / 100 * W;
      const sy = box.top + py / 100 * box.height;
      padScreens.push({ x: sx, y: sy });
      const built = game.towers.find(t => t.pad === i);
      if (showGuide && i === 1 && game.selectedPad < 0) {
        const pulse = (performance.now() * 0.003) % 1;
        ctx.beginPath();
        ctx.arc(sx, sy, 12 + pulse * 14, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,214,64,' + (1 - pulse) + ')';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        const gy = sy - 26 - Math.sin(performance.now() * 0.008) * 3;
        fillRoundGrad(sx - 30, gy - 10, 60, 20, 10, [[0, '#ffe374'], [1, '#f07814']]);
        strokeRound(sx - 30, gy - 10, 60, 20, 10, '#fff6ca', 1.4);
        text('点此建塔', sx, gy, 10, '#4a1f03', 'center', 800);
      }
      ctx.beginPath();
      ctx.arc(sx, sy + 1.5, 12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx, sy, 11.5, 0, Math.PI * 2);
      ctx.fillStyle = game.selectedPad === i ? '#f59e0b' : built ? '#1f7a49' : '#fffdf6';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = game.selectedPad === i ? '#fff5c0' : built ? '#a7f3d0' : '#d6b676';
      ctx.stroke();
      text(built ? 'Lv' + built.level : '+', sx, sy + 0.5, built ? 9.5 : 13, built || game.selectedPad === i ? '#fff' : '#5e3c16', 'center', 800);
      if (built && built.level < 3 && game.gold >= 70 * built.level && !game.ended) {
        const upBob = Math.sin(performance.now() * 0.009 + i) * 2;
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.arc(sx + 10, sy - 10 + upBob, 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
        text('↑', sx + 10, sy - 10 + upBob, 8.5, '#fff', 'center', 800);
      }
      hit(sx - 16, sy - 16, 32, 32, () => choosePad(i));
    });
    activeSlots().forEach((kind, slot) => {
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
      const lw = kind === 'xingbao' ? 66 : 44;
      fillRound(lx - lw / 2, ly - 8, lw, 19, 9.5, 'rgba(0,0,0,.2)');
      fillRoundGrad(lx - lw / 2, ly - 10, lw, 19, 9.5, kind ? [[0, '#fff9e6'], [1, '#ffe4a3']] : [[0, '#eefae0'], [1, '#d3f0b6']]);
      strokeRound(lx - lw / 2, ly - 10, lw, 19, 9.5, kind ? '#dfa040' : '#78b86a', 1.4);
      text(label, lx, ly - 0.5, 10, '#3f240b', 'center', 800);
      hit(lx - lw / 2, ly - 12, lw, 24, () => { heroesReturn = 'battle'; screenName = 'heroes'; pageScroll = 0; slotPick = slot; });
    });
    drawCastleHpBar(box);
    drawLootDrops(box);
    drawEnemyHpBars(box);
    drawPops(box);
    drawComboBadge(box);
    const boss = game.enemies.find(e => e.kind === 'boss' && e.hp > 0 && !e.leaked);
    if (boss) {
      const bm = bossMeta(boss);
      const bw = Math.min(286, W - 30);
      const bx = (W - bw) / 2;
      const by = box.top + 8;
      fillRoundGrad(bx, by, bw, 32, 16, [[0, bm.bg[0]], [1, bm.bg[1]]]);
      strokeRound(bx, by, bw, 32, 16, bm.border, 1.8);
      const pct = Math.max(0, Math.min(1, boss.hp / boss.max));
      const barX = bx + 98;
      const barW = bw - 108;
      fillRound(barX, by + 9, barW, 14, 7, 'rgba(0,0,0,.38)');
      if (pct > 0) fillRoundGrad(barX, by + 9, Math.max(12, barW * pct), 14, 7, [[0, bm.bar[0]], [1, bm.bar[1]]]);
      text(bm.icon + '【' + bm.rank + '】' + kindNames().boss, bx + 10, by + 16, 10.5, bm.text, 'left', 800);
      text(Math.ceil(boss.hp) + '/' + Math.ceil(boss.max), barX + barW / 2, by + 16, 9.5, '#fff', 'center', 800);
    }
    if (game.boonTags && game.boonTags.length) {
      let bx = 10;
      let by = boss ? box.top + 46 : box.top + 8;
      for (const tag of game.boonTags.slice(0, 6)) {
        const label = '✨' + tag;
        ctx.font = '700 9.5px ' + FONT;
        const tw = Math.ceil(ctx.measureText(label).width) + 14;
        if (bx + tw > W - 10) { bx = 10; by += 22; }
        fillRoundGrad(bx, by, tw, 18, 9, [[0, 'rgba(32,66,54,.86)'], [1, 'rgba(18,40,33,.88)']]);
        strokeRound(bx, by, tw, 18, 9, '#f5c65c', 1.1);
        text(label, bx + tw / 2, by + 9, 9.5, '#ffe89c', 'center', 700);
        bx += tw + 5;
      }
    }
    drawCoinFlies();
    drawBannerFx(box);
    drawDefeatAnim(box);
    drawVictoryAnim(box);
  } else {
    text(loadingText || '正在载入战场…', W / 2, 320, 16, '#173a2f', 'center');
  }

  const topY = SAFE_TOP + 6;
  fillRoundGrad(8, topY, W - 16, 38, 13, [[0, '#234a3e'], [1, '#142d25']]);
  strokeRound(8, topY, W - 16, 38, 13, 'rgba(229,184,102,.48)', 1.4);
  text(stageLabel(), 16, topY + 19, 12, '#fff0bd', 'left', 800);
  const muteBtn = drawButton(W - 152, topY + 4, 40, 30, 'jade', { r: 9, depth: 2.5 });
  drawVectorIcon(audio.muted() ? 'mute' : 'sound', W - 132, muteBtn.cy, 15);
  hit(W - 152, topY + 4, 40, 30, () => { audio.toggle(); message = audio.muted() ? '声音已关闭' : '声音已打开'; });
  const homeBtn = drawButton(W - 107, topY + 4, 46, 30, 'jade', { r: 9, depth: 2.5 });
  text('首页', W - 84, homeBtn.cy, 11.5, '#fff2cf', 'center', 800);
  hit(W - 107, topY + 4, 46, 30, () => leaveBattle());
  const resetBtn = drawButton(W - 56, topY + 4, 46, 30, 'crimson', { r: 9, depth: 2.5 });
  text('重开', W - 33, resetBtn.cy, 11.5, '#fff0e6', 'center', 800);
  hit(W - 56, topY + 4, 46, 30, () => resetBattle());

  const hudY = SAFE_TOP + 50;
  const hpW = 74, goldW = 104;
  fillRoundGrad(10, hudY, hpW, 28, 14, [[0, '#fffefb'], [1, '#fff1ec']]);
  strokeRound(10, hudY, hpW, 28, 14, '#f0b7b0', 1.4);
  drawVectorIcon('heart', 25, hudY + 14, 14);
  text(String(game.hp), 50, hudY + 14, 13, '#9f1239', 'center', 800);
  fillRoundGrad(90, hudY, goldW, 28, 14, [[0, '#fffdf4'], [1, '#ffefc4']]);
  strokeRound(90, hudY, goldW, 28, 14, '#e6b85c', 1.4);
  drawVectorIcon('coin', 106, hudY + 14, 14);
  text(String(game.gold), 148, hudY + 14, 13, '#92400e', 'center', 800);
  fillRoundGrad(200, hudY, W - 210, 28, 14, [[0, '#fffefb'], [1, '#edf7e4']]);
  strokeRound(200, hudY, W - 210, 28, 14, '#9cc986', 1.4);
  drawVectorIcon('flag', 216, hudY + 14, 14);
  const waveText = game.endless ? '第 ' + Math.max(1, game.wave) + ' 波' : '第 ' + Math.max(1, game.wave) + ' / ' + waveLimit() + ' 波';
  text(waveText, 224 + (W - 234) / 2, hudY + 14, 12, '#173a2f', 'center', 800);

  const panelY = box.top + box.height + 4;
  drawPanel(6, panelY, W - 12, H - panelY - 6, 18, 'parchment');
  const next = Math.min(waveLimit(), game.wave + 1);
  let line = message;
  if (!game.active && !game.ended && Number.isFinite(next)) {
    const counts = waveRoster(next);
    const plan = wavePlan(counts);
    line = '斥候 · 第' + next + '波 ' + rosterText(counts) + '。' + plan.tip;
  }
  fillRound(12, panelY + 6, W - 24, 52, 10, 'rgba(255,255,255,.68)', 'rgba(218,186,120,.5)', 1);
  const tipEnd = wrapTextTight(line, 18, panelY + 16, W - 36, 10.5, '#263a2f');
  if (tipEnd <= panelY + 36) text('横向拖动转视角，双指缩放。', 18, panelY + 49, 9.8, '#6a7a6d');

  let y = panelY + 63;
  if (supplyAvailable()) {
    const allW = 80;
    const w = (W - 36 - allW) / 3;
    supplyOptions.forEach((opt, i) => {
      const x = 12 + i * (w + 4);
      const disabled = i === 2 && game.hp >= 20;
      const sb = drawButton(x, y, w, 30, disabled ? 'disabledLight' : 'cream', { r: 9, depth: 2.5 });
      text(opt[0], x + w / 2, sb.cy, 10.5, disabled ? '#8d806d' : '#6a3d12', 'center', 800);
      if (!disabled) hit(x, y, w, 30, () => claimSupply(i));
    });
    const axAll = W - 12 - allW;
    const sab = drawButton(axAll, y, allW, 30, 'gold', { r: 9, depth: 2.5 });
    drawVectorIcon('tv', axAll + 14, sab.cy, 13);
    text('全都要', axAll + 49, sab.cy, 10.5, '#4a1f03', 'center', 800);
    hit(axAll, y, allW, 30, () => onRewarded('supplyAll'));
    y += 34;
  }

  const towerKinds = Object.keys(towers);
  const tGap = 6;
  const tw = (W - 24 - tGap * (towerKinds.length - 1)) / towerKinds.length;
  const th = 68;
  towerKinds.forEach((kind, i) => {
    const def = towers[kind];
    const x = 12 + i * (tw + tGap);
    const selected = selectedTower === kind;
    const afford = game.gold >= def.cost;
    if (selected) {
      drawButton(x, y, tw, th, 'gold', { r: 13, depth: 3.5, border: '#fff4bd', borderWidth: 2 });
    } else {
      drawButton(x, y, tw, th, afford ? 'cream' : 'disabledLight', { r: 13, depth: 3 });
    }
    drawVectorIcon(kind, x + tw / 2, y + 19, 24);
    text(towerShort[kind], x + tw / 2, y + 40, 10.5, selected ? '#4a1f03' : afford ? '#3f2610' : '#857766', 'center', 800);
    text(def.cost + ' · ' + towerRole[kind], x + tw / 2, y + 54, 9.5, selected ? '#6e2d04' : afford ? '#b45309' : '#9b5848', 'center', 700);
    hit(x, y, tw, th, () => buildOrSelect(kind));
  });
  y += th + 8;

  const chosen = game.towers.find(t => t.pad === game.selectedPad);
  if (chosen) {
    const orders = [['auto', '自动'], ['gate', '近城'], ['heavy', '高血']];
    const sellW = 78;
    const w = (W - 36 - sellW) / 3;
    orders.forEach((item, i) => {
      const x = 12 + i * (w + 4);
      const act = (chosen.order || 'auto') === item[0];
      const ob = drawButton(x, y, w, 28, act ? 'gold' : 'cream', { r: 9, depth: 2.5 });
      text(item[1], x + w / 2, ob.cy, 11, act ? '#4a1f03' : '#4a3014', 'center', 800);
      hit(x, y, w, 28, () => { chosen.order = item[0]; message = '瞄准：' + item[1]; });
    });
    const refund = towerRefund(chosen);
    const sx = W - 12 - sellW;
    const sb = drawButton(sx, y, sellW, 28, 'crimson', { r: 9, depth: 2.5 });
    text('拆 +' + refund, sx + sellW / 2, sb.cy, 11, '#fff0e6', 'center', 800);
    hit(sx, y, sellW, 28, () => sellSelected());
    y += 32;
  }

  const startLabel = game.ended ? '已结束' : game.active ? '战斗中' : game.wave === 0 ? '⚔️ 开始战斗' : (game.autoWaveClock > 0 ? '⚔️ 下波 ' + Math.ceil(game.autoWaveClock) + 's' : '⚔️ 迎战');
  const totalW = W - 24;
  const gap = 5;
  const primaryW = Math.round((totalW - gap * 3) * 0.35);
  const subW = (totalW - gap * 3 - primaryW) / 3;
  const canUp = !!(chosen && chosen.level < 3 && game.gold >= 70 * chosen.level && !game.ended);
  const actions = [
    [startLabel, () => beginWave(), game.active || game.ended ? 'disabledLight' : 'gold', primaryW],
    [chosen && chosen.level < 3 ? '⬆️' + (70 * chosen.level) : '⬆️ 升级', () => upgradeSelected(), canUp ? 'green' : 'cream', subW],
    ['⏩×' + game.speed, () => { game.speed = game.speed3x ? (game.speed % 3) + 1 : (game.speed === 1 ? 2 : 1); }, game.speed > 1 ? 'gold' : 'cream', subW],
    [game.paused ? '▶️继续' : '⏸️暂停', () => togglePause(), game.paused ? 'green' : 'cream', subW]
  ];
  let ax = 12;
  actions.forEach((item, idx) => {
    const bw = item[3];
    const ab = drawButton(ax, y, bw, 42, item[2], { r: 13, depth: 3.5 });
    if (idx === 0 && !game.active && !game.ended) drawSheen(ax, y, bw, 38.5, 13);
    text(item[0], ax + bw / 2, ab.cy, 12, ab.color, 'center', 800);
    hit(ax, y, bw, 42, item[1]);
    ax += bw + gap;
  });

  if (!game.ended && !reward && !boonChoices) {
    let adY = box.top + box.height - 34;
    if (!game.adGoldUsed && game.wave === 0 && !game.active) {
      const gb = drawButton(10, adY - 14, 106, 30, 'gold', { r: 15, depth: 2.5 });
      drawSheen(10, adY - 14, 106, 27.5, 15);
      drawVectorIcon('tv', 24, gb.cy, 13);
      text('开局+180', 69, gb.cy, 10.5, '#4a1f03', 'center', 800);
      hit(10, adY - 14, 106, 30, () => onRewarded('startGold'));
      adY -= 36;
    }
    if (!roster.unlocked.guan && !game.trialGuan) {
      const tb = drawButton(10, adY - 14, 106, 30, 'green', { r: 15, depth: 2.5 });
      drawVectorIcon('tv', 24, tb.cy, 13);
      text('试用关羽', 69, tb.cy, 10.5, '#fff', 'center', 800);
      hit(10, adY - 14, 106, 30, () => onRewarded('trialGuan'));
      adY -= 36;
    }
    if (!game.speed3x) {
      const sb3 = drawButton(10, adY - 14, 86, 28, 'jade', { r: 14, depth: 2.5, border: '#f5c65c' });
      drawVectorIcon('tv', 23, sb3.cy, 12);
      text('3倍速', 58, sb3.cy, 10.5, '#ffe89c', 'center', 800);
      hit(10, adY - 14, 86, 28, () => onRewarded('speed3x'));
    }
  }

  const fabY = box.top + box.height - 34;
  const focusing = game.focusUntil > game.time;
  const fabs = [
    [W - 44, '🚩', !heroDeployed('liu') ? '未上阵' : focusing ? '集火中' : game.focusCooldown > 0 ? Math.ceil(game.focusCooldown) + '秒' : '集火', [[0, '#e7f1ff'], [0.55, '#3d7fd1'], [1, '#1a3f73']], '#a9d2ff', () => castFocus()],
    [W - 106, '🐉', !heroDeployed('guan') ? '未上阵' : game.skillCooldown > 0 ? Math.ceil(game.skillCooldown) + '秒' : '青龙斩', [[0, '#9dffd0'], [0.55, '#26a96c'], [1, '#0f5c3a']], '#b8ffd9', () => castSkill()]
  ];
  const guest = deployedFeatured();
  if (guest) fabs.push([W - 168, '⚔️', game.guestCooldown > 0 ? Math.ceil(game.guestCooldown) + '秒' : featuredHeroes[guest].skill.slice(0, 2), [[0, '#ffe7c2'], [0.55, '#d97706'], [1, '#7c2d12']], '#ffe0a3', () => castGuest()]);
  for (const fab of fabs) {
    ctx.beginPath();
    ctx.arc(fab[0], fabY + 3, 25, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    ctx.fill();
    fillCircleGrad(fab[0], fabY, 25, fab[3]);
    ctx.beginPath();
    ctx.arc(fab[0], fabY, 25, 0, Math.PI * 2);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = fab[4];
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(fab[0], fabY - 12, 13, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    ctx.fill();
    icon(fab[1], fab[0], fabY - 6, 14);
    text(fab[2], fab[0], fabY + 12, 9.5, '#fff', 'center', 800);
    hit(fab[0] - 26, fabY - 26, 52, 52, fab[5]);
  }
  if (game.paused) {
    ctx.fillStyle = 'rgba(15,23,42,.42)';
    ctx.fillRect(0, box.top, W, box.height);
    fillRoundGrad(W / 2 - 84, box.top + box.height / 2 - 26, 168, 52, 26, [[0, '#234a3e'], [1, '#132b23']]);
    strokeRound(W / 2 - 84, box.top + box.height / 2 - 26, 168, 52, 26, '#e6b85c', 2);
    text('⏸️ 战斗已暂停', W / 2, box.top + box.height / 2, 18, '#fff0bd', 'center', 800);
  }
  if (reward) drawReward();
  if (boonChoices) drawBoon();
}
function drawCoinFlies() {
  const now = performance.now();
  for (let i = coinFlies.length - 1; i >= 0; i--) {
    const c = coinFlies[i];
    const t = (now - c.start) / c.duration;
    if (t >= 1) { coinFlies.splice(i, 1); continue; }
    const ease = 1 - (1 - t) * (1 - t);
    const x = c.sx + (c.tx - c.sx) * ease;
    const y = c.sy + (c.ty - c.sy) * ease - Math.sin(t * Math.PI) * 44;
    drawVectorIcon('coin', x, y, 13 * (1 - t * 0.25));
  }
}
function drawBannerFx(box) {
  if (!bannerFx) return;
  const elapsed = performance.now() - bannerFx.start;
  if (elapsed >= bannerFx.duration) { bannerFx = null; return; }
  const t = elapsed / bannerFx.duration;
  const alpha = t < 0.14 ? t / 0.14 : t > 0.78 ? (1 - t) / 0.22 : 1;
  const slide = t < 0.14 ? (1 - t / 0.14) * 32 : 0;
  const by = box.top + 48 - slide;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const stops = bannerFx.theme === 'crimson'
    ? [[0, 'rgba(175,30,30,.94)'], [1, 'rgba(105,14,14,.94)']]
    : bannerFx.theme === 'green'
      ? [[0, 'rgba(26,118,74,.94)'], [1, 'rgba(12,68,42,.94)']]
      : [[0, 'rgba(196,108,16,.94)'], [1, 'rgba(124,58,8,.94)']];
  fillRoundGrad(18, by, W - 36, 52, 16, stops);
  strokeRound(18, by, W - 36, 52, 16, '#ffe694', 2);
  if (bannerFx.hero && portraits[bannerFx.hero]) {
    drawSprite(portraits[bannerFx.hero], 24, by + 4, 42, 46);
  }
  text(bannerFx.title, W / 2, by + (bannerFx.sub ? 18 : 26), 16, '#fff8d6', 'center', 800);
  if (bannerFx.sub) text(bannerFx.sub, W / 2, by + 37, 11.5, '#ffe6a3', 'center', 700);
  ctx.restore();
}
function startDefeatAnim(showReviveAfter) {
  triggerShake(11);
  const chunks = Array.from({ length: 18 }, (_, i) => ({
    x: W * 0.72 + (Math.random() - 0.5) * 80,
    y: 160 + (Math.random() - 0.5) * 90,
    vx: -110 - Math.random() * 140,
    vy: -130 - Math.random() * 120,
    r: 5 + Math.random() * 9,
    rot: Math.random() * 6.28,
    vr: (Math.random() - 0.5) * 8,
    col: i % 3 === 0 ? '#7c4a26' : i % 3 === 1 ? '#8c8377' : '#523422'
  }));
  const embers = Array.from({ length: 28 }, () => ({
    x: Math.random() * W,
    y: 100 + Math.random() * 420,
    vx: -30 - Math.random() * 55,
    vy: -50 - Math.random() * 90,
    s: 2 + Math.random() * 3.5,
    p: Math.random() * 6.28
  }));
  defeatAnim = { start: performance.now(), duration: 1700, showRevive: !!showReviveAfter, chunks, embers };
}
function drawBrokenGateMini(x, y, w, h) {
  const now = performance.now() * 0.001;
  ctx.save();
  roundRect(x, y, w, h, 12);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#2c0b0e');
  sky.addColorStop(0.55, '#6b1814');
  sky.addColorStop(1, '#c2410c');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  // Smoke plumes
  for (let i = 0; i < 6; i++) {
    const sx = x + 36 + i * (w - 72) / 5 + Math.sin(now * 1.4 + i) * 8;
    const sy = y + h * 0.58 - ((now * 18 + i * 19) % 44);
    ctx.fillStyle = 'rgba(28,16,18,.38)';
    ctx.beginPath(); ctx.arc(sx, sy, 16 + (i % 3) * 6, 0, Math.PI * 2); ctx.fill();
  }
  // Broken left & right wall silhouettes
  ctx.fillStyle = '#331c18';
  ctx.beginPath();
  ctx.moveTo(x, y + h); ctx.lineTo(x, y + h * 0.34); ctx.lineTo(x + w * 0.34, y + h * 0.34);
  ctx.lineTo(x + w * 0.41, y + h * 0.56); ctx.lineTo(x + w * 0.37, y + h * 0.78); ctx.lineTo(x + w * 0.44, y + h);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + w, y + h); ctx.lineTo(x + w, y + h * 0.3); ctx.lineTo(x + w * 0.68, y + h * 0.3);
  ctx.lineTo(x + w * 0.62, y + h * 0.52); ctx.lineTo(x + w * 0.66, y + h * 0.74); ctx.lineTo(x + w * 0.58, y + h);
  ctx.closePath(); ctx.fill();
  // Snapped banner pole tilted over ruins
  ctx.strokeStyle = '#7c4314'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + w * 0.24, y + h * 0.35); ctx.lineTo(x + w * 0.36, y + h * 0.14); ctx.stroke();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath(); ctx.moveTo(x + w * 0.36, y + h * 0.14); ctx.lineTo(x + w * 0.5, y + h * 0.22 + Math.sin(now * 6) * 2.5); ctx.lineTo(x + w * 0.32, y + h * 0.26); ctx.closePath(); ctx.fill();
  // Flickering breach flames in center
  for (let i = 0; i < 7; i++) {
    const fx = x + w * 0.36 + i * (w * 0.28 / 6);
    const fh = 18 + Math.sin(now * 9 + i * 1.3) * 7 + (i === 3 ? 12 : 0);
    ctx.fillStyle = i % 2 ? '#ff6a1a' : '#facc15';
    ctx.beginPath();
    ctx.moveTo(fx - 10, y + h); ctx.quadraticCurveTo(fx, y + h - fh * 1.4, fx + 10, y + h); ctx.fill();
  }
  // Rising embers
  ctx.fillStyle = '#ffe588';
  for (let i = 0; i < 10; i++) {
    const ex = x + ((i * 37 + now * 22) % w);
    const ey = y + h - ((now * 34 + i * 17) % h);
    ctx.beginPath(); ctx.arc(ex, ey, 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  strokeRound(x, y, w, h, 12, '#b45309', 1.8);
}
function drawDefeatAnim(box) {
  if (!defeatAnim) return;
  const elapsed = (performance.now() - defeatAnim.start) / 1000;
  const dur = defeatAnim.duration / 1000;
  if (elapsed >= dur) {
    const openRevive = defeatAnim.showRevive;
    defeatAnim = null;
    if (openRevive) reward = { mode: 'revive' };
    return;
  }
  const p = Math.min(1, elapsed / dur);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, box.top, W, box.height); ctx.clip();
  // Darkening crimson smoke & firelight vignette
  const bg = ctx.createLinearGradient(0, box.top, 0, box.top + box.height);
  bg.addColorStop(0, 'rgba(30,8,10,' + (0.28 + p * 0.42) + ')');
  bg.addColorStop(0.65, 'rgba(110,22,12,' + (0.35 + p * 0.35) + ')');
  bg.addColorStop(1, 'rgba(210,64,14,' + (0.55 + Math.sin(elapsed * 18) * 0.1) + ')');
  ctx.fillStyle = bg;
  ctx.fillRect(0, box.top, W, box.height);
  // Jagged red gate-fracture cracks from right edge
  ctx.strokeStyle = 'rgba(255,190,92,' + Math.max(0, 1 - p * 0.5) + ')';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W, box.top + box.height * 0.32);
  ctx.lineTo(W - 56, box.top + box.height * 0.38);
  ctx.lineTo(W - 92, box.top + box.height * 0.31);
  ctx.lineTo(W - 148, box.top + box.height * 0.43);
  ctx.moveTo(W - 56, box.top + box.height * 0.38);
  ctx.lineTo(W - 78, box.top + box.height * 0.54);
  ctx.stroke();
  // Tumbling gate debris chunks
  for (const c of defeatAnim.chunks) {
    const cx = c.x + c.vx * elapsed;
    const cy = box.top + c.y + c.vy * elapsed + 260 * elapsed * elapsed;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(c.rot + c.vr * elapsed);
    ctx.fillStyle = c.col;
    ctx.fillRect(-c.r, -c.r * 0.7, c.r * 2, c.r * 1.4);
    ctx.restore();
  }
  // Rising sparks & embers
  for (const e of defeatAnim.embers) {
    const ex = (e.x + e.vx * elapsed + W * 2) % W;
    const ey = box.top + ((e.y + e.vy * elapsed + box.height * 2) % box.height);
    ctx.fillStyle = Math.sin(elapsed * 12 + e.p) > 0 ? '#ffe066' : '#ff6a1a';
    ctx.beginPath(); ctx.arc(ex, ey, e.s, 0, Math.PI * 2); ctx.fill();
  }
  // Slam-in calligraphy stamp "城 破 关 失"
  const slam = Math.min(1, elapsed / 0.28);
  const scale = slam < 1 ? 2.1 - slam * 1.1 : 1 + Math.sin((elapsed - 0.28) * 14) * 0.03 * Math.max(0, 1 - elapsed);
  const cy = box.top + box.height * 0.44;
  ctx.save();
  ctx.translate(W / 2, cy);
  ctx.scale(scale, scale);
  fillRoundGrad(-118, -42, 236, 84, 16, [[0, 'rgba(92,14,14,.92)'], [1, 'rgba(42,6,8,.92)']]);
  strokeRound(-118, -42, 236, 84, 16, '#facc15', 2.8);
  strokeRound(-112, -36, 224, 72, 12, 'rgba(255,220,120,.45)', 1.2);
  text('城 破 关 失', 0, -8, 30, '#ffe88a', 'center', 800);
  text('城门已陷 · 义军暂退', 0, 22, 12.5, '#fca5a5', 'center', 700);
  ctx.restore();
  ctx.restore();
}
function startVictoryAnim(pendingReward, score) {
  const confetti = Array.from({ length: 34 }, (_, i) => ({
    x: W * 0.5 + (Math.random() - 0.5) * 90,
    y: 190 + (Math.random() - 0.5) * 40,
    vx: (Math.random() - 0.5) * 260,
    vy: -160 - Math.random() * 190,
    w: 5 + Math.random() * 5,
    h: 3 + Math.random() * 4,
    rot: Math.random() * 6.28,
    vr: (Math.random() - 0.5) * 10,
    col: ['#facc15', '#fb7185', '#4ade80', '#38bdf8', '#fde047', '#f97316'][i % 6]
  }));
  victoryAnim = { start: performance.now(), duration: 1750, pendingReward, score: score || 3, confetti };
}
function drawVictoryCastleMini(x, y, w, h, score) {
  const now = performance.now() * 0.001;
  ctx.save();
  roundRect(x, y, w, h, 12);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#38bdf8');
  sky.addColorStop(0.55, '#fde68a');
  sky.addColorStop(1, '#fbbf24');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  // Rotating golden sunbeams
  ctx.save();
  ctx.translate(x + w / 2, y + h * 0.72);
  ctx.rotate(now * 0.25);
  ctx.fillStyle = 'rgba(255,250,210,.22)';
  for (let i = 0; i < 10; i++) {
    ctx.rotate(Math.PI / 5);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-16, -w); ctx.lineTo(16, -w); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Lush hills
  ctx.fillStyle = '#65a30d';
  ctx.beginPath(); ctx.ellipse(x + w * 0.2, y + h, w * 0.45, h * 0.38, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4d7c0f';
  ctx.beginPath(); ctx.ellipse(x + w * 0.82, y + h, w * 0.45, h * 0.42, 0, 0, Math.PI * 2); ctx.fill();
  // Intact glorious fortress gatehouse
  const gx = x + w / 2;
  ctx.fillStyle = '#d6c7a9';
  ctx.fillRect(gx - 56, y + h * 0.5, 112, h * 0.5);
  ctx.fillStyle = '#7c2d12';
  ctx.beginPath(); ctx.arc(gx, y + h, 16, Math.PI, 0); ctx.fill();
  // Red gatehouse pavilion & upturned golden roof
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(gx - 38, y + h * 0.34, 76, h * 0.2);
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.moveTo(gx - 52, y + h * 0.38); ctx.lineTo(gx, y + h * 0.14); ctx.lineTo(gx + 52, y + h * 0.38);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.6; ctx.stroke();
  // Fluttering victory flags
  for (const s of [-1, 1]) {
    const fx = gx + s * 46;
    ctx.strokeStyle = '#7c4314'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(fx, y + h * 0.52); ctx.lineTo(fx, y + h * 0.2); ctx.stroke();
    ctx.fillStyle = s < 0 ? '#ef4444' : '#16a34a';
    ctx.beginPath();
    ctx.moveTo(fx, y + h * 0.21);
    ctx.lineTo(fx + s * 20, y + h * 0.27 + Math.sin(now * 6 + s) * 2.5);
    ctx.lineTo(fx, y + h * 0.33);
    ctx.closePath(); ctx.fill();
  }
  // Celebrating chibi heroes in front
  const bob = Math.abs(Math.sin(now * 5)) * 4;
  if (portraits.liu) drawSprite(portraits.liu, gx - 24, y + h - 54 - bob, 48, 52);
  if (portraits.guan) drawSprite(portraits.guan, gx - 68, y + h - 50 - Math.abs(Math.sin(now * 5 + 1)) * 3.5, 44, 48);
  if (portraits.zhang) drawSprite(portraits.zhang, gx + 24, y + h - 50 - Math.abs(Math.sin(now * 5 + 2)) * 3.5, 44, 48);
  // Sparkling celebratory petals & stars
  for (let i = 0; i < 12; i++) {
    const sx = x + ((i * 41 + now * 16) % w);
    const sy = y + ((i * 23 + now * 24) % h);
    ctx.fillStyle = i % 2 ? '#fff8c5' : '#fbcfe8';
    ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  // Stars badge top center
  const starsStr = '★'.repeat(score || 3) + '☆'.repeat(Math.max(0, 3 - (score || 3)));
  text(starsStr, gx, y + 15, 16, '#fffbeb', 'center', 800);
  ctx.restore();
  strokeRound(x, y, w, h, 12, '#eab308', 2);
}
function drawVictoryAnim(box) {
  if (!victoryAnim) return;
  const elapsed = (performance.now() - victoryAnim.start) / 1000;
  const dur = victoryAnim.duration / 1000;
  if (elapsed >= dur) {
    const pending = victoryAnim.pendingReward;
    victoryAnim = null;
    if (pending) reward = pending;
    return;
  }
  const p = Math.min(1, elapsed / dur);
  const cx = W / 2;
  const cy = box.top + box.height * 0.43;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, box.top, W, box.height); ctx.clip();
  // Warm golden celebration glow
  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, W * 0.85);
  grad.addColorStop(0, 'rgba(255,235,140,' + (0.48 * (1 - p * 0.25)) + ')');
  grad.addColorStop(0.65, 'rgba(245,158,11,' + (0.24 * (1 - p * 0.2)) + ')');
  grad.addColorStop(1, 'rgba(15,45,35,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, box.top, W, box.height);
  // Rotating golden sunbeams
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(elapsed * 0.55);
  ctx.fillStyle = 'rgba(255,246,186,.24)';
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-14, -W); ctx.lineTo(14, -W); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Festive confetti burst
  for (const c of victoryAnim.confetti) {
    const x = c.x + c.vx * elapsed;
    const y = box.top + c.y + c.vy * elapsed + 260 * elapsed * elapsed;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(c.rot + c.vr * elapsed);
    ctx.fillStyle = c.col;
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.restore();
  }
  // Slam-in golden victory plaque
  const slam = Math.min(1, elapsed / 0.26);
  const scale = slam < 1 ? 1.9 - slam * 0.9 : 1 + Math.sin((elapsed - 0.26) * 10) * 0.025;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  fillRoundGrad(-126, -48, 252, 96, 18, [[0, '#fef08a'], [0.45, '#f59e0b'], [1, '#b45309']]);
  strokeRound(-126, -48, 252, 96, 18, '#fffbeb', 3);
  strokeRound(-119, -41, 238, 82, 13, 'rgba(255,255,255,.45)', 1.2);
  text(victoryAnim.score >= 3 ? '完 美 守 城' : '大 获 全 胜', 0, -10, 30, '#4a1f03', 'center', 800);
  text(stageLabel() + ' · 凯旋班师', 0, 22, 11.5, '#7c2d12', 'center', 800);
  ctx.restore();
  // 3 pop-in stars above plaque
  for (let i = 0; i < 3; i++) {
    const earned = i < victoryAnim.score;
    const delay = 0.22 + i * 0.2;
    if (elapsed < delay) continue;
    const st = Math.min(1, (elapsed - delay) / 0.22);
    const sc = st < 0.7 ? st / 0.7 * 1.25 : 1.25 - (st - 0.7) / 0.3 * 0.25;
    const sx = cx + (i - 1) * 52;
    const sy = cy - 72 - (i === 1 ? 10 : 0);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(sc, sc);
    text(earned ? '★' : '☆', 0, 0, 36, earned ? '#fde047' : 'rgba(255,255,255,.45)', 'center', 800);
    ctx.restore();
  }
  ctx.restore();
}

function drawCastleHpBar(box) {
  if (!field) return;
  const [px, py] = field.project(5.35, 2.55, -2.05);
  const sx = Math.max(54, Math.min(W - 54, px / 100 * W));
  const sy = Math.max(box.top + 38, Math.min(box.top + box.height - 60, box.top + py / 100 * box.height));
  const maxHp = Math.max(1, game.maxHp || 20);
  const pct = Math.max(0, Math.min(1, game.hp / maxHp));
  const hurtFlash = game.time - (game.gateHitAt || -100) < 0.5;
  const w = 82, h = 24;
  const bx = sx - w / 2, by = sy - h / 2;
  ctx.save();
  fillRoundGrad(bx, by, w, h, 10, hurtFlash ? [[0, '#991b1b'], [1, '#450a0a']] : [[0, 'rgba(28,54,44,.92)'], [1, 'rgba(14,30,24,.94)']]);
  strokeRound(bx, by, w, h, 10, hurtFlash ? '#fca5a5' : '#f5c65c', hurtFlash ? 2 : 1.5);
  text('🏰 城楼 ' + game.hp + '/' + maxHp, sx, by + 8.5, 9.5, hurtFlash ? '#fecaca' : '#fef08a', 'center', 800);
  const barW = w - 12;
  fillRound(bx + 6, by + 15, barW, 5.5, 3, 'rgba(0,0,0,.45)');
  const barCol = pct > 0.55 ? '#4ade80' : pct > 0.25 ? '#facc15' : '#ef4444';
  if (pct > 0) fillRound(bx + 6, by + 15, Math.max(4, barW * pct), 5.5, 3, barCol);
  ctx.restore();
}
function drawComboBadge(box) {
  const activeFrenzy = (game.frenzyUntil || 0) > game.time;
  const showCombo = game.combo >= 3 && game.time < (game.comboUntil || 0) + 1.2;
  if (!showCombo && !activeFrenzy) return;
  const hasBoss = game.enemies.some(e => e.kind === 'boss' && e.hp > 0 && !e.leaked);
  let y = hasBoss ? box.top + 46 : box.top + 10;
  if (showCombo) {
    const fever = game.combo >= 10 ? '攻速+25%' : game.combo >= 5 ? '暴击+10%' : '连斩中';
    const w = 104, x = W - w - 10;
    const pulse = 1 + Math.sin(performance.now() * 0.014) * 0.04;
    ctx.save();
    ctx.translate(x + w / 2, y + 15);
    ctx.scale(pulse, pulse);
    fillRoundGrad(-w / 2, -15, w, 30, 15, game.combo >= 10 ? [[0, '#dc2626'], [1, '#7f1d1d']] : [[0, '#ea580c'], [1, '#9a3412']]);
    strokeRound(-w / 2, -15, w, 30, 15, '#fde047', 1.6);
    text('🔥 ' + game.combo + ' 连斩', 0, -3.5, 11, '#fffbeb', 'center', 800);
    text(fever, 0, 8.5, 8.5, '#fde047', 'center', 700);
    ctx.restore();
    y += 36;
  }
  if (activeFrenzy) {
    const left = Math.ceil(game.frenzyUntil - game.time);
    const w = 104, x = W - w - 10;
    fillRoundGrad(x, y, w, 24, 12, [[0, '#7e22ce'], [1, '#3b0764']]);
    strokeRound(x, y, w, 24, 12, '#facc15', 1.5);
    text('⚡ 全军狂暴 ' + left + 's', x + w / 2, y + 12, 10, '#fef08a', 'center', 800);
  }
}
function spawnLootDrop(x, z, forceFrenzy) {
  if (game.lootDrops.length >= 3) return;
  const isFrenzy = forceFrenzy || Math.random() < 0.28;
  game.lootDrops.push({
    id: game.nextId++,
    x, z,
    kind: isFrenzy ? 'frenzy' : 'gold',
    amount: isFrenzy ? 5 : 40 + Math.floor(Math.random() * 26),
    born: game.time,
    expires: game.time + 9.5
  });
}
function collectLoot(id) {
  const idx = game.lootDrops.findIndex(d => d.id === id);
  if (idx < 0) return;
  const d = game.lootDrops.splice(idx, 1)[0];
  if (d.kind === 'frenzy') {
    game.frenzyUntil = Math.max(game.frenzyUntil || 0, game.time) + 5.5;
    audio.upgrade();
    triggerBanner('⚡ 战意狂暴！', '全军攻速提升 35%（持续 5 秒）', 'gold');
    pushPop(d.x, d.z, '⚡狂暴!', '#fde047', true);
    message = '拾取战意令牌！全军进入 5 秒狂暴攻速！';
  } else {
    gainGold(d.amount);
    spawnCoinFly(d.x, d.z);
    audio.coin(5);
    pushPop(d.x, d.z, '+' + d.amount + '军饷', '#fde047', true);
    message = '拾取战利品宝箱！军饷 +' + d.amount;
  }
}
function drawLootDrops(box) {
  if (!field || !game.lootDrops || !game.lootDrops.length) return;
  const now = performance.now() * 0.001;
  for (const d of game.lootDrops) {
    const [px, py] = field.project(d.x, 0.55, d.z);
    const sx = px / 100 * W;
    const sy = box.top + py / 100 * box.height - Math.abs(Math.sin(now * 5 + d.id)) * 7;
    if (sx < 16 || sx > W - 16 || sy < box.top + 16 || sy > box.top + box.height - 16) continue;
    const pulse = (now * 1.6 + d.id) % 1;
    ctx.beginPath();
    ctx.arc(sx, sy, 14 + pulse * 10, 0, Math.PI * 2);
    ctx.strokeStyle = d.kind === 'frenzy' ? 'rgba(192,132,252,' + (1 - pulse) + ')' : 'rgba(250,204,21,' + (1 - pulse) + ')';
    ctx.lineWidth = 2;
    ctx.stroke();
    fillRoundGrad(sx - 24, sy - 14, 48, 28, 14, d.kind === 'frenzy' ? [[0, '#a855f7'], [1, '#581c87']] : [[0, '#fef08a'], [1, '#ea580c']]);
    strokeRound(sx - 24, sy - 14, 48, 28, 14, '#fffbeb', 1.8);
    text(d.kind === 'frenzy' ? '⚡狂暴' : '🎁+' + d.amount, sx, sy, 10.5, d.kind === 'frenzy' ? '#fff' : '#4a1f03', 'center', 800);
    hit(sx - 28, sy - 24, 56, 48, () => collectLoot(d.id));
  }
}
function drawEnemyHpBars(box) {
  if (!field || !game.enemies.length) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, box.top, W, box.height);
  ctx.clip();
  for (const e of game.enemies) {
    if (e.hp <= 0 || e.leaked) continue;
    const isBoss = e.kind === 'boss';
    const barY = isBoss ? 1.85 * (e.bossScale || 1.1) : e.kind === 'fast' ? 1.52 : e.kind === 'armor' || e.elite ? 1.44 : 1.3;
    const [px, py] = field.project(e.pos[0], barY, e.pos[1]);
    const sx = px / 100 * W;
    const sy = box.top + py / 100 * box.height;
    if (sx < -40 || sx > W + 40 || sy < box.top - 24 || sy > box.top + box.height + 10) continue;
    if (isBoss) {
      const bm = bossMeta(e);
      const label = bm.icon + '【' + bm.rank + '】' + kindNames().boss;
      ctx.font = '800 10.5px ' + FONT;
      const lw = Math.max(66, Math.ceil(ctx.measureText(label).width) + 14);
      fillRoundGrad(sx - lw / 2, sy - 23, lw, 17, 8.5, [[0, bm.bg[0]], [1, bm.bg[1]]]);
      strokeRound(sx - lw / 2, sy - 23, lw, 17, 8.5, bm.border, 1.4);
      text(label, sx, sy - 14.5, 10, bm.text, 'center', 800);
      const bw = Math.round(52 * (0.92 + (e.bossTier || 1) * 0.08));
      const bh = 8;
      const pct = Math.max(0, Math.min(1, e.hp / e.max));
      const bx = sx - bw / 2;
      const by = sy - 3;
      fillRound(bx - 1.5, by - 1.5, bw + 3, bh + 3, (bh + 3) / 2, 'rgba(15,23,42,.92)');
      if (pct > 0) fillRoundGrad(bx, by, Math.max(4, bw * pct), bh, bh / 2, [[0, bm.bar[0]], [1, bm.bar[1]]]);
      strokeRound(bx - 1.5, by - 1.5, bw + 3, bh + 3, (bh + 3) / 2, bm.border, 1.3);
    } else {
      const bw = e.elite ? 32 : 26;
      const bh = 5.5;
      const pct = Math.max(0, Math.min(1, e.hp / e.max));
      const bx = sx - bw / 2;
      const by = sy - bh / 2;
      fillRound(bx - 1, by - 1, bw + 2, bh + 2, (bh + 2) / 2, 'rgba(15,23,42,.85)');
      const fillCol = pct > 0.55 ? '#4ade80' : pct > 0.25 ? '#facc15' : '#ef4444';
      if (pct > 0) fillRound(bx, by, Math.max(3, bw * pct), bh, bh / 2, fillCol);
      if (e.elite) strokeRound(bx - 1, by - 1, bw + 2, bh + 2, (bh + 2) / 2, '#facc15', 1.2);
      if (e.slow > 0) {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(bx - 4, sy, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      if (e.burn > 0) {
        ctx.fillStyle = '#fb923c';
        ctx.beginPath(); ctx.arc(bx + bw + 4, sy, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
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
  ctx.fillStyle = 'rgba(8,16,14,.72)';
  ctx.fillRect(0, 0, W, H);
  hit(0, 0, W, H, () => {});
  drawModalShell(20, 138, W - 40, 474, reward.mode === 'revive' ? '🔥 城破关失' : '🏆 守城成功', false);
  const closeBtn = drawButton(28, 160, 40, 34, 'cream', { r: 17, depth: 2.5 });
  text('‹', 48, closeBtn.cy - 1, 22, '#6a4314', 'center', 800);
  hit(28, 160, 40, 34, () => { reward = null; });
  if (reward.mode === 'revive') {
    drawBrokenGateMini(40, 204, W - 80, 108);
    text('城门失守 · 敌军破关而入', W / 2, 330, 14.5, '#991b1b', 'center', 800);
    const canRevive = !game.revived;
    wrapTextTight(canRevive ? '看一次激励视频可紧急重铸城门：耐久恢复至 8，本波敌军清退重新迎战（每局限 1 次）。' : '本局已使用过重铸复活，请调整军械布局或前往营地强化武将再战！', 40, 356, W - 80, 12.5, '#4a3d31');
    const revBtn = drawButton(40, 434, W - 80, 50, canRevive ? 'gold' : 'disabledLight', { r: 16, depth: 4, borderWidth: 2 });
    if (canRevive) {
      drawSheen(40, 434, W - 80, 46, 16);
      drawVectorIcon('tv', 68, revBtn.cy, 15);
    }
    text(canRevive ? '看视频 · 重铸城门复活' : '本局已使用复活', W / 2 + (canRevive ? 10 : 0), revBtn.cy, 15, revBtn.color, 'center', 800);
    if (canRevive) hit(40, 434, W - 80, 50, () => onRewarded('revive'));
    const retryBtn = drawButton(40, 496, (W - 88) / 2, 44, 'green', { r: 14, depth: 3.5 });
    text('↺ 重开本关', 40 + (W - 88) / 4, retryBtn.cy, 13.5, '#fff', 'center', 800);
    hit(40, 496, (W - 88) / 2, 44, () => { reward = null; resetBattle(); });
    const homeBtn = drawButton(48 + (W - 88) / 2, 496, (W - 88) / 2, 44, 'cream', { r: 14, depth: 3.5 });
    text('返回营地', 48 + (W - 88) * 0.75, homeBtn.cy, 13.5, '#47280d', 'center', 800);
    hit(48 + (W - 88) / 2, 496, (W - 88) / 2, 44, () => { reward = null; leaveBattle(); openScreen('camp'); });
  } else {
    drawVictoryCastleMini(40, 198, W - 80, 98, reward.score || starScore());
    text(reward.detail || '', W / 2, 314, 17, '#b45309', 'center', 800);
    wrapTextTight(reward.body, 40, 336, W - 80, 12, '#3f3a32');
    const bonus = game.earned || 0;
    const canDouble = bonus > 0 && !game.goldDoubled;
    const dblBtn = drawButton(40, 408, W - 80, 42, canDouble ? 'gold' : 'disabledLight', { r: 14, depth: 3.5 });
    if (canDouble) drawSheen(40, 408, W - 80, 38.5, 14);
    text(canDouble ? '📺 看广告军饷翻倍' : '已翻倍', W / 2, dblBtn.cy, 14, dblBtn.color, 'center', 800);
    if (canDouble) hit(40, 408, W - 80, 42, () => onRewarded('double'));
    const hasNext = !game.daily && !game.endless && game.level < levels.length - 1;
    const nxtBtn = drawButton(40, 458, W - 80, 46, 'green', { r: 15, depth: 4 });
    text(hasNext ? '⚔️ 下一关 · ' + levels[game.level + 1] : '凯旋回营', W / 2, nxtBtn.cy, 14.5, '#fff', 'center', 800);
    hit(40, 458, W - 80, 46, () => { if (hasNext) startNextStage(); else { reward = null; leaveBattle(); } });
    const halfW = (W - 88) / 2;
    const shrBtn = drawButton(40, 512, halfW, 40, 'jade', { r: 13, depth: 3 });
    text('📣 分享战果', 40 + halfW / 2, shrBtn.cy, 13, '#fff0bd', 'center', 800);
    hit(40, 512, halfW, 40, () => shareResult());
    const retryBtn = drawButton(48 + halfW, 512, halfW, 40, 'cream', { r: 13, depth: 3 });
    text(!game.daily && !game.endless && starScore() < 3 ? '↺ 再战冲星' : '↺ 再玩一局', 48 + halfW * 1.5, retryBtn.cy, 13, '#47280d', 'center', 800);
    hit(48 + halfW, 512, halfW, 40, () => { reward = null; resetBattle(); });
  }
}
function drawBoon() {
  ctx.fillStyle = 'rgba(8,16,14,.72)';
  ctx.fillRect(0, 0, W, H);
  hit(0, 0, W, H, () => {});
  drawModalShell(20, 168, W - 40, 390, '✨ 肉鸽流派强化 · 三选一', false);
  boonChoices.forEach((choice, i) => {
    const y = 216 + i * 74;
    drawButton(36, y, W - 72, 64, 'cream', { r: 14, depth: 3.5 });
    fillRound(48, y + 10, 52, 20, 10, '#f59e0b');
    text(choice[2], 74, y + 20, 10, '#fff', 'center', 800);
    text(choice[0], 108, y + 20, 14, '#4a1f03', 'left', 800);
    text(choice[1], 48, y + 44, 11, '#6a5338', 'left', 600);
    hit(36, y, W - 72, 64, () => {
      choice[3]();
      if (!game.boonTags.includes(choice[0])) game.boonTags.push(choice[0]);
      game.pendingBoon = false;
      boonChoices = null;
      game.autoWaveClock = 1.6;
      triggerBanner('流派激活！', choice[0] + ' · ' + choice[1], 'gold');
      message = '已激活强化：' + choice[0];
    });
  });
  const allBtn = drawButton(36, 446, W - 72, 54, 'gold', { r: 16, depth: 4, borderWidth: 2 });
  drawSheen(36, 446, W - 72, 50, 16);
  drawVectorIcon('tv', 64, allBtn.cy, 16);
  text('看视频 · 三项流派全都要！', W / 2 + 10, allBtn.cy, 14, '#472004', 'center', 800);
  hit(36, 446, W - 72, 54, () => onRewarded('boonAll'));
}

function drawAd() {
  if (!adOverlay && !globalThis.__MG_AD) return;
  const overlay = adOverlay || { title: '测试广告', body: String(globalThis.__MG_AD && globalThis.__MG_AD.adUnitId) };
  ctx.fillStyle = 'rgba(15,23,42,.74)';
  ctx.fillRect(0, 0, W, H);
  hit(0, 0, W, H, () => {});
  drawModalShell(28, 250, W - 56, 276, overlay.title, false);
  wrapText(overlay.body, 52, 314, W - 104, 14, '#44403c');
  text('PLACEHOLDER', W / 2, 396, 12, '#b45309', 'center', 700);
  const closeBtn = drawButton(52, 438, 120, 46, 'cream', { r: 15, depth: 3.5 });
  text('关闭', 112, closeBtn.cy, 15, '#47280d', 'center', 800);
  hit(52, 438, 120, 46, () => finishOverlay(false));
  const okBtn = drawButton(W - 172, 438, 120, 46, 'gold', { r: 15, depth: 3.5 });
  text(overlay.kind === 'share' ? '确认分享' : '看完', W - 112, okBtn.cy, 15, '#472004', 'center', 800);
  hit(W - 172, 438, 120, 46, () => finishOverlay(true));
}
function finishOverlay(ok) {
  const kind = adOverlay && adOverlay.kind;
  adOverlay = null;
  if (globalThis.__MG_FINISH_AD) globalThis.__MG_FINISH_AD(ok);
  if (kind === 'share' && ok) {
    globalThis.__MG_SHARE_CONFIRMED = true;
    grantCollect('shares');
  } else if (kind === 'ads' || kind === 'rewarded') finishRewardAd('ads', ok);
  else if (['revive', 'double', 'startGold', 'speed3x', 'trialGuan', 'supplyAll', 'boonAll', 'idleDouble'].includes(kind)) finishRewardAd(kind, ok);
  else if (kind) message = kind === 'share' ? '分享未完成，义军令未发放' : '广告未看完，奖励未发放';
  draw();
}

function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
  hits.length = 0;
  if (screenName !== 'home' || ageNoticeOpen || privacyPopup || adOverlay || globalThis.__MG_AD) {
    setGameClubVisible(false);
  }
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
  audio.build();
}
function towerRefund(tower) {
  const base = towers[tower.type].cost;
  const upg = tower.level >= 3 ? 210 : tower.level === 2 ? 70 : 0;
  return Math.round((base + upg) * 0.7);
}
function sellSelected() {
  const idx = game.towers.findIndex(t => t.pad === game.selectedPad);
  if (idx < 0 || game.ended) return;
  const tower = game.towers[idx];
  const refund = towerRefund(tower);
  const [x, z] = pads[tower.pad];
  game.towers.splice(idx, 1);
  game.gold += refund;
  pushPop(x, z, '+' + refund, '#ffe08a', true);
  spawnCoinFly(x, z);
  audio.coin(2);
  message = '已拆除 ' + towers[tower.type].name + '，返还 ' + refund + ' 军饷';
}
function upgradeSelected() {
  const tower = game.towers.find(t => t.pad === game.selectedPad);
  if (!tower || tower.level >= 3 || game.ended) { message = '先点一座已建军械'; return; }
  const cost = 70 * tower.level;
  if (game.gold < cost) { message = '升级需要 ' + cost + ' 军饷'; return; }
  game.gold -= cost;
  tower.level++;
  progression.track('upgrades');
  audio.upgrade();
  const [tx, tz] = pads[tower.pad];
  pushPop(tx, tz, tower.level >= 3 ? '⭐满级神装!' : '⬆️Lv.' + tower.level, '#fde047', true);
  message = towers[tower.type].name + (tower.level >= 3 ? '已升至满级 Lv.3（暴击+15%、攻速大增）！' : '已升级至 Lv.' + tower.level);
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
  triggerBanner('刘备 · 仁德集火令！', '全场军械集火前锋敌军 4 秒', 'gold', 'liu');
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
  triggerShake(7.5);
  triggerBanner('关羽 · 青龙偃月斩！', '刀光横扫 ' + targets.length + ' 名敌军', 'green', 'guan');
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
  triggerShake(6.5);
  triggerBanner(heroNames[kind] + ' · ' + featuredHeroes[kind].skill + '！', '重创 ' + targets.length + ' 名敌军', 'gold', kind);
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
  const initHp = game.daily && game.dailyRule ? game.dailyRule.durability : 20;
  Object.assign(game, {
    towers: [], enemies: [], fallen: [], shots: [], lootDrops: [], lootClock: 7.5, frenzyUntil: 0, selectedPad: -1,
    gold: game.daily && game.dailyRule ? game.dailyRule.gold : 400,
    hp: initHp, maxHp: initHp, gateHitAt: -100,
    wave: 0, waveLeaks: 0, spawning: 0, kills: 0, dailyStartedAt: null, levelStartedAt: null,
    spawnClock: 0, active: false, ended: false, paused: false, speed: 1,
    skillCooldown: 0, focusCooldown: 0, focusUntil: 0, focusId: null,
    heroCooldown: 0, roarCooldown: 0, heroStrike: -100, combo: 0, comboUntil: 0,
    volley: 1, claimedWave: 0, roarUntil: 0, pendingBoon: false, towerDamage: 1, quickSkill: 0,
    guestCooldown: 0, guestStrike: -100, guestAttack: 0, fx: [], earned: 0, revived: false, goldDoubled: false,
    adGoldUsed: false, speed3x: false, trialGuan: false,
    arrowSplit: 0, fireBurn: false, iceFreeze: false, chainLightning: false, fireRate: 1, boonTags: [],
    autoWaveClock: 0,
    time: 0, nextId: 0
  });
  pruneFeaturedSlots();
  reward = null;
  boonChoices = null;
  adOverlay = null;
  pops.length = 0;
  coinFlies.length = 0;
  shakeAmt = 0;
  bannerFx = null;
  defeatAnim = null;
  victoryAnim = null;
  if (campaignMode() && game.level >= 9) game.gold += 100;
  game.gold += (liu.level - 1) * 5 + liu.gear * 10 + liu.skill * 15;
  if (nextPurse) game.gold += nextPurse;
  nextPurse = 0;
  message = placementLine();
}
function beginWave() {
  if (game.active || game.ended || game.paused || game.wave >= waveLimit() || game.pendingBoon) return;
  game.autoWaveClock = 0;
  if (game.wave === 0) game.levelStartedAt = game.time;
  if (game.daily && game.wave === 0) game.dailyStartedAt = game.time;
  game.wave++;
  game.waveLeaks = 0;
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
  const bossTier = kind === 'boss' ? computeBossTier() : 0;
  const bossScale = kind === 'boss' ? BOSS_TIER_META[bossTier].scale : 1;
  game.enemies.push({ id: game.nextId++, kind, hp: max, max, d: 0, pos: [...path[0]], heading: segments[0].heading, slow: 0, hitAt: -100, elite, bossTier, bossScale });
  if (kind === 'boss') {
    const bm = BOSS_TIER_META[bossTier];
    audio.boss();
    triggerShake(7.5);
    triggerBanner(bm.icon + '【' + bm.rank + '】' + kindNames().boss + ' 降临！', '强敌首领压境 · 血量 ' + Math.round(max) + ' · 立即集火！', 'crimson');
  }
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
    const gateDmg = enemy.kind === 'boss' ? 7 : 1;
    game.hp = Math.max(0, game.hp - gateDmg);
    game.gateHitAt = game.time;
    game.waveLeaks = (game.waveLeaks || 0) + 1;
    audio.leak(enemy.kind === 'boss');
    triggerShake(enemy.kind === 'boss' ? 8 : 4.5);
    pushPop(5.35, -2.05, '-' + gateDmg + ' 城楼!', '#ff6b6b', true);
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
function damage(enemy, amount, src = 'tower', isCrit = false) {
  if (enemy.hp <= 0) return;
  if (enemy.elite && enemy.slow <= 0) amount = Math.max(1, Math.round(amount * (game.level >= 15 ? .6 : .7)));
  if (isCrit) amount = Math.round(amount * 1.8);
  enemy.hitAt = game.time;
  enemy.hp = Math.max(0, enemy.hp - amount);
  const kill = enemy.hp === 0;
  let combo = 0;
  if (kill) {
    combo = game.time < (game.comboUntil || 0) ? (game.combo || 0) + 1 : 1;
    game.combo = combo;
    game.comboUntil = game.time + 2.2;
  }
  const popColors = { arrow: '#ffe68a', fire: '#ff9044', ice: '#7ae8ff', lightning: '#c4b5fd', hero: '#6effb2', skill: '#5dffb0' };
  const gold = enemy.kind === 'boss' ? 180 : enemy.elite ? 22 : 12;
  game.fx.push({ t: 'hit', x: enemy.pos[0], z: enemy.pos[1], amount, src, kind: enemy.kind, kill, boss: enemy.kind === 'boss', gold, combo });
  pushPop(enemy.pos[0], enemy.pos[1], (isCrit ? '💥' : '') + String(Math.round(amount)) + (isCrit ? '!' : ''), isCrit ? '#fde047' : (popColors[src] || '#fff7d6'), isCrit || src === 'skill' || src === 'lightning');
  if (isCrit) audio.crit();
  else if (src !== 'skill') audio.hit(src);
  if (kill) {
    game.kills = (game.kills || 0) + 1;
    progression.track('kills');
    gainGold(gold);
    spawnCoinFly(enemy.pos[0], enemy.pos[1]);
    audio.coin(combo);
    if (enemy.elite || enemy.kind === 'boss') spawnLootDrop(enemy.pos[0], enemy.pos[1], enemy.kind === 'boss');
    if (enemy.kind === 'boss') { triggerShake(7); triggerBanner('斩将夺旗！', '已击破敌军首领 ' + kindNames().boss + ' · +' + gold + '军饷', 'gold'); }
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
  game.lootDrops = (game.lootDrops || []).filter(d => d.expires > game.time);
  if (game.active) {
    game.lootClock = (game.lootClock || 8) - dt;
    if (game.lootClock <= 0) {
      game.lootClock = 9 + Math.random() * 4;
      const seg = path[1 + Math.floor(Math.random() * (path.length - 3))];
      spawnLootDrop(seg[0] + (Math.random() - 0.5) * 1.4, seg[1] + (Math.random() - 0.5) * 1.4, false);
    }
  }
  game.enemies = game.enemies.filter(e => e.hp > 0 && move(e, dt));
  for (const enemy of game.enemies) {
    if (enemy.burn > 0 && enemy.hp > 0) {
      enemy.burn -= dt;
      enemy.burnTick = (enemy.burnTick || 0) - dt;
      if (enemy.burnTick <= 0) {
        enemy.burnTick = 0.55;
        damage(enemy, Math.round(9 * game.towerDamage), 'fire');
      }
    }
  }
  if (game.hp <= 0) {
    Object.assign(game, { ended: true, active: false, spawning: 0, enemies: [] });
    game.fx.push({ t: 'defeat' });
    audio.defeat();
    message = '城破关失！可看视频重铸城门复活，或重开本关';
    startDefeatAnim(true);
    return;
  }
  for (const tower of game.towers) {
    tower.cool -= dt;
    if (tower.cool > 0) continue;
    const [x, z] = pads[tower.pad], def = towers[tower.type];
    const marked = orderedTarget();
    const enemy = marked && Math.hypot(marked.pos[0] - x, marked.pos[1] - z) < def.range ? marked : selectTarget(game.enemies, x, z, def.range, tower.order);
    if (!enemy) continue;
    const lvlDmg = tower.level >= 3 ? 2.35 : tower.level === 2 ? 1.65 : 1;
    const amount = def.damage * lvlDmg * game.towerDamage * game.volley;
    const critChance = 0.15 + (game.combo >= 5 && game.time < (game.comboUntil || 0) ? 0.1 : 0) + (tower.level >= 3 ? 0.15 : 0);
    const isCrit = Math.random() < critChance;
    damage(enemy, amount, tower.type, isCrit);
    if (tower.type === 'arrow' && game.arrowSplit > 0) {
      let extra = 0;
      for (const near of game.enemies) {
        if (near !== enemy && near.hp > 0 && Math.hypot(near.pos[0] - x, near.pos[1] - z) < def.range) {
          damage(near, Math.round(amount * .68), 'arrow');
          shot(x, z, near, 'arrow', tower.level);
          if (++extra >= game.arrowSplit) break;
        }
      }
    }
    if (tower.type === 'ice') {
      enemy.slow = Math.max(enemy.slow, game.iceFreeze ? 2.8 : 1.5);
      if (game.iceFreeze) damage(enemy, Math.round(amount * .35), 'ice');
    }
    if (tower.type === 'fire') {
      triggerShake(2.6);
      if (game.fireBurn) enemy.burn = 3;
      for (const near of game.enemies) {
        if (near !== enemy && Math.hypot(near.pos[0] - enemy.pos[0], near.pos[1] - enemy.pos[1]) < .8) {
          damage(near, Math.round(amount * .35), 'fire');
          if (game.fireBurn) near.burn = 3;
        }
      }
    }
    if (tower.type === 'lightning' && game.chainLightning) {
      let chained = 0;
      for (const near of game.enemies) {
        if (near !== enemy && near.hp > 0 && Math.hypot(near.pos[0] - enemy.pos[0], near.pos[1] - enemy.pos[1]) < 1.9) {
          damage(near, Math.round(amount * .55), 'lightning');
          shot(enemy.pos[0], enemy.pos[1], near, 'lightning', tower.level);
          if (++chained >= 2) break;
        }
      }
    }
    shot(x, z, enemy, tower.type, tower.level);
    tower.lastFire = game.time;
    tower.target = [...enemy.pos];
    const lvlSpd = tower.level >= 3 ? 1.32 : tower.level === 2 ? 1.15 : 1;
    const comboSpd = game.combo >= 10 && game.time < (game.comboUntil || 0) ? 1.25 : 1;
    const frenzySpd = (game.frenzyUntil || 0) > game.time ? 1.35 : 1;
    tower.cool = def.delay / ((game.fireRate || 1) * lvlSpd * comboSpd * frenzySpd);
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
      const perfectWave = (game.waveLeaks || 0) === 0;
      if (perfectWave && (game.endless || game.wave < waveLimit())) {
        gainGold(35);
        audio.coin(6);
        pushPop(5.35, -2.05, '完美守波 +35!', '#fde047', true);
      }
      if (game.endless) {
        progression.recordWave(game.wave);
        message = '第 ' + game.wave + ' 波守住了！' + (perfectWave ? '完美无伤赏金 +35！' : '下一波即将来袭');
        game.autoWaveClock = 2.6;
        if (game.wave % 3 === 0) offerBoon();
      } else if (game.wave === waveLimit()) finishStage();
      else {
        message = '第 ' + game.wave + ' 波守住了！' + (perfectWave ? '完美无伤赏金 +35，' : '') + '下一波即将自动来袭';
        game.autoWaveClock = 2.6;
        if (campaignMode() && (game.wave === 2 || game.wave === 4)) offerBoon();
      }
    }
  } else if (game.wave > 0 && game.wave < waveLimit() && !game.pendingBoon && !boonChoices && !reward && !adOverlay && game.autoWaveClock > 0) {
    game.autoWaveClock -= dt / Math.max(1, game.speed);
    if (game.autoWaveClock <= 0) beginWave();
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
      recordLocalWeekly(game.dailyDate, points);
      if (!LOCAL_RANK_ONLY && privacyAgreed()) rankRequest('/daily-score', { method: 'POST', body: JSON.stringify({ date: game.dailyDate, name: getPlayerName(), score: points, hp: game.hp, kills: game.kills, seconds, playerId: getPlayerId() }) }).catch(() => {});
    }
    const winReward = { mode: 'win', score: 3, detail: points + ' 分', body: stageLabel() + '。本关入账 ' + (game.earned || 0) + ' 军饷。每日挑战的 180 铜钱仍照常入账。' };
    startVictoryAnim(winReward, 3);
  } else {
    progression.track('clears');
    stars[game.level] = Math.max(stars[game.level] || 0, score);
    saveStars();
    unlockFeaturedByStars(game.level);
    const seconds = Math.round(game.time - (game.levelStartedAt ?? game.time));
    message = levels[game.level] + '胜利！' + '★'.repeat(score) + '☆'.repeat(3 - score);
    const starsTotal = stars.reduce((sum, n) => sum + n, 0);
    if (!LOCAL_RANK_ONLY && privacyAgreed()) rankRequest('/progress', { method: 'POST', body: JSON.stringify({ playerId: getPlayerId(), name: getPlayerName(), level: game.level + 1, starsTotal, hp: game.hp, kills: game.kills, seconds, clears: Math.max(1, stars.filter(Boolean).length) }) }).catch(() => {});
    const gift = chapterGiftAmount();
    const winReward = {
      mode: 'win',
      score,
      detail: '★'.repeat(score) + '☆'.repeat(3 - score),
      body: stageLabel() + '。本关入账 ' + (game.earned || 0) + ' 军饷。' + starGoalLine(score) + '翻倍的军饷会带到下一关。' + (gift ? '本章第一次守下，额外 ' + gift + ' 军饷一起带去。' : '')
    };
    startVictoryAnim(winReward, score);
  }
}
function offerBoon() {
  game.pendingBoon = true;
  const pool = [...boons];
  const picked = [];
  while (picked.length < 3 && pool.length) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  boonChoices = picked;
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
  game.autoWaveClock = 2.0;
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
    adOverlay = { kind: 'result-share', title: '分享战果（预览）', body: '桃园守城记 · ' + stageLabel() + ' ' + detail };
    draw();
    return;
  }
  await shareGame('桃园守城记 · ' + stageLabel() + ' ' + detail);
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
    globalThis.__MG_ASSET_ROOT = 'subpackages/battle/assets/';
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
  setBannerVisible(false);
  audio.setBgmMode('battle');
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
  const wasEnded = game.ended;
  screenName = 'home';
  setBannerVisible(false);
  audio.setBgmMode('home');
  reward = null;
  defeatAnim = null;
  victoryAnim = null;
  if (wasEnded) maybeShowInterstitial();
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
    scrollable: scrollableScreen() && point.y >= SAFE_TOP + 58 && slotPick < 0 && !reward && !boonChoices,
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
  previewDefeatAnim() {
    game.hp = 0;
    game.ended = true;
    game.revived = false;
    reward = null;
    startDefeatAnim(true);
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
