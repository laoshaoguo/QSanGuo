import { Battlefield, path, pads, heroSpots } from './battlefield.js?v=34';
import { createProgression, mountProgression, seasonPrize } from './progression.js?v=8.6';
import { createAudio } from './audio.js?v=1';

const get = id => document.getElementById(id);
const audio = createAudio(() => localStorage);
const levels = ['桃园起兵','涿郡保卫','决战张角','汜水截击','虎牢破阵','洛阳护送','官渡前哨','乌巢夜袭','赤壁决战','葭萌关','定军山','汉中决战','猇亭布防','火烧连营','白帝退守','街亭布阵','祁山对峙','五丈原'];
const levelDescriptions = ['刘关张起兵，守住第一道防线。','黄巾军猛攻涿郡，敌军数量增加。','张角亲率精锐来袭。','轻骑抢关，战鼓减速能截住骑队。','重甲先锋开路，用投石车集火。','骑兵与重甲逐波交替，留好技能。','甲士结阵推进，注意密集队列。','夜袭斥候出兵极快，守住转角。','精锐与快骑混编，末波双首领压阵。','奇数波轻骑奔袭，偶数波甲士推进。','每两波出现一名先锋首领，留意斥候回报。','前锋快骑冲阵，终波三名首领分批进军。','连营初成，步卒与轻骑混出，先把江岸守住。','重甲结阵压来，投石溅射比单射划算。','末波两名首领，青龙斩留到他们靠近。','轻骑绕关，战鼓卡在弯道上。','甲士一波比一波厚，升级军械再迎战。','终波三名首领分批进军，连弩与青龙斩一起留着。'];
const chapters = ['黄巾之乱','讨董勤王','群雄争锋','汉中争夺','夷陵鏖兵','北伐祁山'];
const difficulties = [
  {name:'普通',hp:1,speed:1,interval:1},
  {name:'困难',hp:1.25,speed:1.08,interval:.9},
  {name:'噩梦',hp:1.55,speed:1.16,interval:.78}
];
const dailyRules = [
  {name:'黄巾急袭',description:'敌军行军速度提高 20%，初始军饷 380。',speed:1.2,hp:1,gold:380,durability:20},
  {name:'精锐压境',description:'敌军生命提高 25%，初始军饷 460。',speed:1,hp:1.25,gold:460,durability:20},
  {name:'孤城求援',description:'城寨耐久降至 14，敌军生命提高 10%，初始军饷 500。',speed:1,hp:1.1,gold:500,durability:14}
];
const towers = {
  arrow:{name:'弓弩箭楼',cost:80,range:2.7,damage:16,delay:.65},
  fire:{name:'霹雳投石车',cost:110,range:2.4,damage:24,delay:1.1},
  ice:{name:'战鼓营寨',cost:110,range:2.6,damage:11,delay:.8},
  lightning:{name:'诸葛连弩台',cost:140,range:2.8,damage:25,delay:1.2}
};
const segments = path.slice(1).map(([x,z],i)=>{
  const [startX,startZ] = path[i];
  const dx = x-startX, dz = z-startZ;
  return {startX,startZ,dx,dz,length:Math.hypot(dx,dz),heading:Math.atan2(-dx,-dz)};
});
const totalLength = segments.reduce((sum,segment)=>sum+segment.length,0);
const query = new URLSearchParams(location.search);
const qaMode = query.has('qa');
const manual = qaMode && query.has('manual');
const storageKey = manual ? 'mengjiang_v24_test_stars' : 'mengjiang_v22_stars';
const rankApiBase = 'https://mengjiang-friend-rank-api.serenecharm3.chatgpt.site/api';
const playerNameKey = 'mengjiang_v24_player_name';
const playerIdKey = 'mengjiang_v24_player_id';
const dailyPersonalBestKey = 'mengjiang_v24_daily_personal_best';
let volatilePlayerId = '';
const selectedTowers = [...document.querySelectorAll('[data-type]')];
const levelPicker=get('levels');
levelPicker.replaceChildren();
const levelButtons=levels.map((name,i)=>{
  const button=document.createElement('button');
  button.type='button';
  button.dataset.level=i;
  button.textContent=name;
  levelPicker.append(button);
  return button;
});
const difficulty=document.createElement('select');
difficulty.id='difficultySelect';
difficulty.setAttribute('aria-label','战役难度');
difficulties.forEach(({name},i)=>difficulty.add(new Option('战役 · '+name,i)));
get('campaignControls').prepend(difficulty);
const game = {level:0,difficulty:0,stars:Array(levels.length).fill(0),nextId:0,time:0,selected:'arrow',daily:false,dailyRule:null,dailyDate:null};
const rosterKey = qaMode ? 'mengjiang_v26_test_roster' : 'mengjiang_v26_roster';
const heroNames = {liu:'刘备', guan:'关羽', zhang:'张飞', sunjian:'孙坚', zhaoyun:'赵云', huangzhong:'黄忠', xingbao:'关兴·张苞', zhuge:'诸葛亮'};
const heroRoles = {liu:'仁德鼓舞 · 集火令', guan:'青龙斩 · 主将', zhang:'燕人怒吼 · 先锋', sunjian:'猛虎突袭 · 客将', zhaoyun:'七进七出 · 枪阵', huangzhong:'百步穿杨 · 远射', xingbao:'将门合击 · 双璧', zhuge:'八阵图 · 谋主'};
const featuredHeroes = {
  sunjian:{chapter:1, cost:16, skill:'猛虎突袭', blurb:'讨董客将。本章可免费上阵；16 枚义军令（约 4 天），或本章三关都打出三星，即可永久解锁。'},
  zhaoyun:{chapter:2, cost:24, skill:'七进七出', blurb:'群雄援将。本章可免费上阵；24 枚义军令（约 6 天），或本章三关都打出三星，即可永久解锁。'},
  huangzhong:{chapter:3, cost:28, skill:'百步穿杨', blurb:'汉中老将。本章可免费上阵；28 枚义军令（约 7 天），或本章三关都打出三星，即可永久解锁。'},
  xingbao:{chapter:4, cost:32, skill:'将门合击', blurb:'夷陵双璧，两人算一名武将。本章可免费上阵；32 枚义军令（约 8 天），或本章三关都打出三星，即可永久解锁。'},
  zhuge:{chapter:5, cost:36, skill:'八阵图', blurb:'北伐军师。本章可免费上阵；36 枚义军令（约 9 天），或本章三关都打出三星，即可永久解锁。'}
};
const coreHeroes = ['liu','guan','zhang'];
const allHeroes = [...coreHeroes, ...Object.keys(featuredHeroes)];
const slotNames = ['城门', '要道', '转角'];
const slotPosts = [heroSpots.liu, heroSpots.guan, heroSpots.zhang];
const heroCosts = {liu:0, zhang:12, guan:20, sunjian:16, zhaoyun:24, huangzhong:28, xingbao:32, zhuge:36};
function defaultRoster() {
  return {unlocked:{liu:true,guan:false,zhang:false}, slots:['liu',null,null], tokens:0, likes:0, shares:0, ads:0, dailyToken:'', likesDay:'', sharesDay:'', adsDay:''};
}
function readRoster() {
  if (qaMode) return {unlocked:{liu:true,guan:true,zhang:true,sunjian:true,zhaoyun:true,huangzhong:true,xingbao:true,zhuge:true}, slots:['liu','guan','zhang'], tokens:0, likes:0, shares:0, ads:0, dailyToken:'', likesDay:'', sharesDay:'', adsDay:''};
  try {
    const saved = JSON.parse(localStorage.getItem(rosterKey));
    if (!saved || typeof saved !== 'object') return defaultRoster();
    const unlocked = {liu:true, guan:!!saved.unlocked?.guan, zhang:!!saved.unlocked?.zhang};
    for (const kind of Object.keys(featuredHeroes)) unlocked[kind] = !!saved.unlocked?.[kind];
    const slots = [0,1,2].map(i => {
      const kind = saved.slots?.[i];
      return unlocked[kind] || featuredHeroes[kind] ? kind : null;
    });
    if (!slots.includes('liu') && unlocked.liu) {
      const empty = slots.indexOf(null);
      slots[empty < 0 ? 0 : empty] = 'liu';
    }
    return {
      unlocked, slots,
      tokens: Math.max(0, Number(saved.tokens)||0),
      likes: Math.max(0, Number(saved.likes)||0),
      shares: Math.max(0, Number(saved.shares)||0),
      ads: Math.max(0, Number(saved.ads)||0),
      dailyToken: typeof saved.dailyToken==='string' ? saved.dailyToken : '',
      likesDay: typeof saved.likesDay==='string' ? saved.likesDay : '',
      sharesDay: typeof saved.sharesDay==='string' ? saved.sharesDay : '',
      adsDay: typeof saved.adsDay==='string' ? saved.adsDay : ''
    };
  } catch { return defaultRoster(); }
}
let roster = readRoster();
function saveRoster() {
  if (qaMode) return;
  try { localStorage.setItem(rosterKey, JSON.stringify(roster)); } catch {}
}
function heroDeployed(kind) { return roster.slots.includes(kind); }
function heroPost(kind) {
  const slot = roster.slots.indexOf(kind);
  return slot < 0 ? null : slotPosts[slot];
}
function currentChapter() {
  return campaignMode() ? Math.min(5, Math.floor(game.level/3)) : 0;
}
function heroReady(kind) {
  if (!kind) return false;
  if (roster.unlocked[kind]) return true;
  const feat = featuredHeroes[kind];
  return !!(feat && campaignMode() && currentChapter()===feat.chapter);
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
function unlockFeaturedByStars(level) {
  const chapter = Math.floor(level/3);
  const kind = Object.keys(featuredHeroes).find(id => featuredHeroes[id].chapter===chapter);
  if (!kind || roster.unlocked[kind]) return;
  const stars = game.stars.slice(chapter*3, chapter*3+3);
  if (stars.length<3 || stars.some(n => n<3)) return;
  roster.unlocked[kind] = true;
  saveRoster();
  say(heroNames[kind]+'因本章三星通关，永久加入义军。');
}
function syncRoster() {
  game.slots = [...roster.slots];
  game.unlocked = {...roster.unlocked};
}
const campaignMode=()=>!game.daily&&!game.endless;
const rules=()=>difficulties[campaignMode()?game.difficulty:0];
difficulty.onchange=()=>{
  if(game.wave && !game.ended && !window.confirm('切换难度将重新开始本关。继续？')){
    difficulty.value=game.difficulty; return;
  }
  game.difficulty=Number(difficulty.value);
  reset();
};
const progression = createProgression(()=>localStorage,
  qaMode ? 'mengjiang_v25_test_camp' : 'mengjiang_v25_camp', todayKey);
const track = (id, amount) => { if (!qaMode) progression.track(id,amount); };
function campaignWaves(level) {
  const scaled = 5+Math.floor(level/3);
  return level<12 ? scaled : Math.min(9, scaled);
}
const waveLimit = () => game.endless ? Infinity : game.daily ? 5 : campaignWaves(game.level);
function cnCount(n) {
  const digit = ['零','一','二','三','四','五','六','七','八','九'];
  if (n < 10) return digit[n];
  if (n === 10) return '十';
  if (n < 20) return '十'+digit[n-10];
  const tens = Math.floor(n/10), ones = n%10;
  return digit[tens]+'十'+(ones ? digit[ones] : '');
}
function campaignCountLabel() {
  return cnCount(chapters.length)+'章'+cnCount(levels.length)+'关';
}
let rankView = 0;

try {
  const stored = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(stored)) game.stars = game.stars.map((_,i)=>Number.isInteger(stored[i]) ? Math.max(0,Math.min(3,stored[i])):0);
} catch {}

function say(message) {
  get('message').textContent = message;
}
const hintKey = 'mengjiang_v25_hint';
function firstSession() {
  if (qaMode) return false;
  try { return localStorage.getItem(hintKey) !== '1'; } catch { return false; }
}
function markFirstSession() {
  if (qaMode) return;
  try { localStorage.setItem(hintKey, '1'); } catch {}
}
function placementLine() {
  if (game.daily) return '先点地基，再选军械，迎战今日挑战';
  if (firstSession()) return heroDeployed('guan') ? '首战目标：守住三波。先点地基，再选军械，然后点青龙斩。' : '首战目标：守住桃园。先点地基，再选军械，刘备会下令集火。';
  if (campaignMode() && (game.stars[game.level]||0) < 3) return '本关三星：守城后耐久留到 16。先点地基，再选军械';
  return '先点地基，再选军械';
}

function starScore() {
  return game.hp>=16 ? 3 : game.hp>=9 ? 2 : 1;
}

function starGoalLine(score) {
  if (score>=3) return '三星达成：耐久留到了 16。';
  if (score===2) return '二星。再战并把耐久留到 16，就能拿三星。';
  return '一星。耐久留到 9 拿二星，留到 16 拿三星。';
}

function nextRewardLine() {
  const save = progression.read();
  const claimed = save.lastClaim >= save.day || save.loginDay >= 7;
  const streak = claimed ? '签到 '+Math.min(7, save.loginDay)+'/7' : '今日可签到 · '+save.loginDay+'/7';
  if (!game.stars.some(Boolean)) return '首战：守住桃园拿第一星 · '+streak;
  if (!roster.unlocked.zhang) return '张飞还差 '+Math.max(0, heroCosts.zhang-roster.tokens)+' 枚义军令 · '+streak;
  if (!roster.unlocked.guan) return '关羽还差 '+Math.max(0, heroCosts.guan-roster.tokens)+' 枚义军令 · '+streak;
  const nextFeat = Object.keys(featuredHeroes).find(kind => !roster.unlocked[kind]);
  if (nextFeat) return heroNames[nextFeat]+'还差 '+Math.max(0, heroCosts[nextFeat]-roster.tokens)+' 枚义军令 · '+streak;
  const short = game.stars.findIndex(n => n>0 && n<3);
  if (short>=0) return levels[short]+' 还差三星 · '+streak;
  return '名将已齐 · '+streak;
}

function heroGrowthPoints() {
  return Math.min(9,game.stars.reduce((total, stars) => total + stars, 0));
}

function heroDamage(amount) {
  const guan = game.heroTraining[1];
  const bonus = (guan.level-1)*.025 + guan.gear*.04 + (amount===130 ? guan.skill*.08 : 0);
  return Math.round(amount * (1 + (game.daily ? 0 : heroGrowthPoints() * .04) + bonus));
}

function todayKey() {
  return new Date(Date.now()+8*3600000).toISOString().slice(0,10);
}

function dailyRuleFor(day=todayKey()) {
  const [year,month,date]=day.split('-').map(Number);
  const index=Math.floor(Date.UTC(year,month-1,date)/86400000)%dailyRules.length;
  return dailyRules[index];
}

function getPlayerId() {
  try {
    let id=localStorage.getItem(playerIdKey);
    if (!id) {
      if (crypto.randomUUID) id=crypto.randomUUID();
      else { const bytes=crypto.getRandomValues(new Uint8Array(16)); id=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join(''); }
      localStorage.setItem(playerIdKey,id);
    }
    return id;
  } catch { if (!volatilePlayerId) { try { volatilePlayerId=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''); } catch { volatilePlayerId=Array.from({length:32},()=>Math.floor(Math.random()*16).toString(16)).join(''); } } return volatilePlayerId; }
}

function getPlayerName() {
  const field=get('dailyName');
  const fallback='义军-'+getPlayerId().replace(/[^a-z0-9]/ig,'').slice(-4).toUpperCase();
  let saved;
  try { saved=localStorage.getItem(playerNameKey); } catch {}
  const name=(field?.value||saved||fallback).replace(/[<>]/g,'').trim().slice(0,12)||fallback;
  try { localStorage.setItem(playerNameKey,name); } catch {}
  if (field) field.value=name;
  return name;
}

async function rankRequest(path, options={}) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),9000);
  try {
    const response=await fetch(rankApiBase+path,{...options,signal:controller.signal,headers:{...(options.body?{'content-type':'application/json'}:{}),...(options.headers||{})}});
    const data=await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(data.error||'排行榜服务暂时不可用');
    return data;
  } finally { clearTimeout(timer); }
}

async function drawLeaderboard(mode='campaign') {
  const view = ++rankView;
  const list=get('leaderboardList');
  if (!list) return;
  seasonPanel.replaceChildren();
  const previous=mode==='previous', weekly=previous || mode==='weekly';
  seasonTab.setAttribute('aria-pressed',String(previous));
  list.replaceChildren();
  const loading=document.createElement('li'); loading.textContent='正在加载联网排行…'; list.append(loading);
  get('leaderboardDate').textContent=previous?'上周结算':mode==='weekly'?'每周赛季 · 累计每日挑战最佳分':mode==='daily'?'每日挑战 · '+todayKey():'闯关总榜';
  get('campaignRankTab').setAttribute('aria-pressed',String(mode==='campaign'));
  get('dailyRankTab').setAttribute('aria-pressed',String(mode==='daily'));
  get('weeklyRankTab').setAttribute('aria-pressed',String(mode==='weekly'));
  try {
    const query=mode==='daily'?`?mode=daily&date=${encodeURIComponent(todayKey())}`:previous?'?mode=weekly&period=previous':`?mode=${mode}`;
    const data=await rankRequest('/leaderboard'+query+(weekly?'&playerId='+encodeURIComponent(getPlayerId()):''));
    if (view!==rankView) return;
    list.replaceChildren();
    if (weekly) {
      if(previous && data.closed!==true) throw Error('结算未就绪');
      const personal = data.personal;
      const gap = personal?.gap;
      get('leaderboardDate').textContent = (previous?'上周':'本周') + ` · ${data.week} 起` + (personal ? ` · 我的第 ${personal.rank} 名` : '') + (gap>0 ? ` · 距上一名 ${gap} 分` : '');
    }
    if(previous){
      const rules=document.createElement('p');
      rules.textContent='前 3 名 600 铜钱，前 10 名 400，前 100 名 250，其余参赛者 120。三位武将各得 4、3、2 或 1 枚碎片。奖励在本周内领取。';
      seasonPanel.append(rules);
      const rank=data.personal?.rank, prize=seasonPrize(rank);
      if(prize){
        const button=document.createElement('button');
        const refresh=()=>{
          button.disabled=(progression.read().lastSeason||'')>=data.week;
          button.textContent=button.disabled?'本设备已领取':`领取 ${prize.coins} 铜钱 · 每将 ${prize.shards} 碎片`;
        };
        button.onclick=()=>{
          if(Date.now()>=Date.parse(data.week+'T00:00:00+08:00')+14*86400000){drawLeaderboard('previous');return;}
          progression.claimSeason(data.week,rank);refresh();
        };
        seasonPanel.append(button);
        refresh();
      }else{
        const note=document.createElement('p');note.textContent='上周没有你的挑战成绩。完成本周每日挑战，下周可来领取奖励。';seasonPanel.append(note);
      }
    }
    const entries=data.entries||[];
    if (!entries.length) { const empty=document.createElement('li'); empty.textContent=previous?'上周暂无挑战成绩':mode==='weekly'?'本周暂无挑战成绩':mode==='daily'?'今天还没有人完成挑战':'暂时还没有通关记录'; list.append(empty); return; }
    entries.forEach((entry,index)=>{
      const row=document.createElement('li');
      row.textContent=weekly ? `${entry.name}　${entry.score} 分 · ${entry.days} 天` : mode==='daily'
        ? `${index+1}. ${entry.name}　${entry.score} 分　城寨 ${entry.hp}　${entry.seconds} 秒`
        : `${index+1}. ${entry.name}　通关第 ${entry.highest_level} 关　${entry.stars_total} 星　军功 ${entry.campaign_score}`;
      list.append(row);
    });
  } catch (error) {
    if (view!==rankView) return;
    list.replaceChildren(); const row=document.createElement('li'); row.textContent=error.message==='Failed to fetch'?'无法连接联网排行榜，请检查网络':'联网排行暂时不可用'; list.append(row);
  }
}

async function submitCampaignProgress(level, stars, hp, kills, seconds) {
  if (qaMode) return [];
  const starsTotal=stars.reduce((sum,n)=>sum+n,0);
  const data=await rankRequest('/progress',{method:'POST',body:JSON.stringify({playerId:getPlayerId(),name:getPlayerName(),level:level+1,starsTotal,hp,kills,seconds,clears:Math.max(1,stars.filter(Boolean).length)})});
  return data.entries||[];
}

async function submitDailyScore(entry) {
  if (qaMode) return {entries:[]};
  const bestKey=dailyPersonalBestKey+'_'+entry.date;
  let previous=0;
  try { previous=Number(localStorage.getItem(bestKey)||0); } catch {}
  if (previous>entry.score) return {personalBest:false,entries:null};
  const result=await rankRequest('/daily-score',{method:'POST',body:JSON.stringify({...entry,playerId:getPlayerId(),name:getPlayerName()})});
  try { localStorage.setItem(bestKey,String(Math.max(Number(localStorage.getItem(bestKey)||0),entry.score))); } catch {}
  return result;
}

function openDailyDialog() {
  const day=todayKey(), rule=dailyRuleFor(day);
  get('dailyDate').textContent=day;
  get('dailyRuleName').textContent=rule.name;
  get('dailyRuleDescription').textContent=rule.description;
  getPlayerName();
  let best=0; try { best=Number(localStorage.getItem(dailyPersonalBestKey+'_'+day)||0); } catch {}
  get('dailyBest').textContent=best?`本设备今日最佳：${best} 分`:'本设备今日最佳：尚未通关';
  refreshDailyChip();
  get('dailyDialog').showModal();
}

function refreshLevels() {
  levelButtons.forEach((button,i)=>{
    const locked = i>0 && !game.stars[i-1];
    button.disabled = locked;
    button.classList.toggle('locked',locked);
    button.classList.toggle('current',i===game.level);
    button.setAttribute('aria-current',i===game.level ? 'true':'false');
    button.textContent = (i+1)+' '+levels[i]+(game.stars[i] ? ' '+'★'.repeat(game.stars[i]):locked?' 🔒':'');
  });
  difficulty.disabled=!campaignMode();
  const chapter=Math.floor(game.level/3);
  get('story').querySelector('strong').textContent=campaignMode()?chapters[chapter]:'三国守城';
  get('story').querySelector('span').textContent=campaignMode()?levelDescriptions[game.level]:'布置军械，守住城寨。';
  get('chapter').textContent = game.endless ? '无尽守城' : game.daily ? '每日挑战 · '+game.dailyRule.name : '第'+(game.level+1)+'关 · '+levels[game.level]+' · '+rules().name;
  get('levelDesc').textContent = game.endless ? '每五波迎战首领，每三波选择一个强化。' : game.daily ? game.dailyRule.description : levelDescriptions[game.level];
  renderHome();
}

const chapterTags = ['黄巾之乱 · 涿郡起兵', '讨董勤王 · 关隘鏖战', '群雄争锋 · 决战千里', '汉中争夺 · 北伐前哨', '夷陵鏖兵 · 连营火起', '北伐祁山 · 陇右对峙'];

function frontierLevel() {
  const firstOpen = game.stars.findIndex((s, i) => !s && (i === 0 || game.stars[i - 1] > 0));
  return firstOpen >= 0 ? firstOpen : levels.length - 1;
}

const chapterShort = ['黄巾', '讨董', '群雄', '汉中', '夷陵', '北伐'];

function refreshDailyChip() {
  const chip = get('homeDailyPay');
  const line = get('dailyPayout');
  const paid = progression.read().dailyPaid===todayKey();
  if (chip) chip.textContent = paid ? '今日已入账' : '通关领 180 铜钱';
  if (line) line.textContent = paid ? '今日奖励已入账军营。明天通关还能再领 180 铜钱和一枚碎片。' : '通关一次，军营入账 180 铜钱和一枚武将碎片。奖励记在这台设备上，明天还能再领。';
}

function paintHeroHome() {
  for (const kind of ['liu','guan','zhang']) {
    const node = document.querySelector('.chibi-'+kind);
    if (!node) continue;
    node.classList.toggle('is-locked', !roster.unlocked[kind]);
    const lock = node.querySelector('.hero-lock');
    if (lock) lock.style.display = roster.unlocked[kind] ? 'none' : '';
  }
  if (get('homeSpeech') && !roster.unlocked.guan && !roster.unlocked.zhang) {
    get('homeSpeech').textContent = '“主公！刘备已整装待发，收集义军令可请关羽、张飞出山~”';
  }
}

function collectClaimed(kind) {
  return roster[kind+'Day'] === todayKey();
}
function grantCollect(kind) {
  const names = {likes:'点赞', shares:'分享', ads:'看广告'};
  if (collectClaimed(kind)) {
    say('今日'+names[kind]+'已经领过义军令了。');
    paintHeroDialog();
    return;
  }
  roster[kind+'Day'] = todayKey();
  roster.tokens += 1;
  roster[kind] = (roster[kind]||0) + 1;
  saveRoster();
  say(names[kind]+'已记下，义军令 +1。现在有 '+roster.tokens+' 枚。');
  paintHeroDialog();
  paintHeroHome();
  renderHome();
}

function unlockHero(kind) {
  const cost = heroCosts[kind] || 0;
  if (kind==='liu' || roster.unlocked[kind] || roster.tokens < cost) return;
  roster.tokens -= cost;
  roster.unlocked[kind] = true;
  const empty = roster.slots.indexOf(null);
  if (empty >= 0) roster.slots[empty] = kind;
  saveRoster();
  syncRoster();
  say(heroNames[kind]+'已出山。可在武将槽里调整上阵。');
  paintHeroDialog();
  paintHeroHome();
  ui();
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
  paintHeroDialog();
  ui();
}

function paintHeroDialog() {
  const tokens = get('heroTokens');
  if (tokens) tokens.textContent = '义军令 '+roster.tokens+' · 每天签到、点赞、分享、看广告各 +1';
  const checkin = get('heroCheckin');
  if (checkin) {
    const claimed = progression.read().lastClaim >= todayKey() || progression.read().loginDay >= 7;
    checkin.disabled = claimed;
    checkin.textContent = claimed ? '🗓️ 今日已签到' : '🗓️ 每日签到 · 铜钱 + 义军令 +1';
  }
  const collectLabels = {heroLike:['likes','👍 点赞 +1','👍 今日已点赞'], heroShare:['shares','📣 分享 +1','📣 今日已分享'], heroAd:['ads','看广告 +1','今日已看广告']};
  for (const [id, [kind, open, done]] of Object.entries(collectLabels)) {
    const button = get(id);
    if (!button) continue;
    const claimed = collectClaimed(kind);
    button.disabled = claimed;
    button.textContent = claimed ? done : open;
  }
  const slots = get('heroSlots');
  if (slots) {
    slots.replaceChildren();
    roster.slots.forEach((kind, i) => {
      const card = document.createElement('label');
      card.className = 'hero-slot' + (kind ? ' is-filled' : '');
      const title = document.createElement('strong');
      title.textContent = slotNames[i];
      const select = document.createElement('select');
      select.setAttribute('aria-label', slotNames[i]+'武将槽');
      select.add(new Option('空位', ''));
      for (const pick of allHeroes) {
        const guest = featuredHeroes[pick] && !roster.unlocked[pick] && heroReady(pick);
        const option = new Option(heroNames[pick] + (heroReady(pick) ? (guest ? ' · 本章客将' : '') : ' · 未解锁'), pick);
        option.disabled = !heroReady(pick);
        select.add(option);
      }
      select.value = kind || '';
      select.onchange = () => assignSlot(i, select.value || null);
      card.append(title, select);
      slots.append(card);
    });
  }
  const cards = get('heroCards');
  if (cards) {
    cards.replaceChildren();
    for (const kind of allHeroes) {
      const card = document.createElement('div');
      card.className = 'hero-card' + (heroReady(kind) ? '' : ' is-locked');
      const portrait = document.createElement('img');
      portrait.src = './sprites/'+kind+'-front.png?v=6';
      portrait.alt = heroNames[kind];
      const copy = document.createElement('div');
      const title = document.createElement('strong');
      const state = roster.unlocked[kind] ? (heroDeployed(kind) ? ' · 已上阵' : ' · 待命') : heroReady(kind) ? ' · 本章客将' : ' · 未解锁';
      title.textContent = heroNames[kind]+' · '+heroRoles[kind]+state;
      const blurb = document.createElement('p');
      blurb.className = 'muted';
      blurb.textContent = kind==='liu' ? '开局即可上阵，坐镇城门。' : kind==='guan' ? '20 枚义军令解锁，约 5 天。上阵后可放青龙斩。' : kind==='zhang' ? '12 枚义军令解锁，约 3 天。上阵后怒吼减速。' : featuredHeroes[kind].blurb;
      copy.append(title, blurb);
      const skill = document.createElement('p');
      skill.className = 'hero-skill';
      skill.textContent = kind==='liu'
        ? '技能 · 集火令：下令后，能打到的军械集火靠近城门的敌军 4 秒。'
        : kind==='guan'
          ? '技能 · 青龙斩：对周身要道大范围敌军造成爆发伤害。'
          : kind==='zhang'
            ? '技能 · 燕人怒吼：周期性威慑，减缓附近敌军推进。'
            : '技能 · '+featuredHeroes[kind].skill+'：'+featuredSkillText(kind);
      copy.append(skill);
      if (!roster.unlocked[kind] && kind!=='liu') {
        const unlock = document.createElement('button');
        unlock.type = 'button';
        unlock.className = 'btn-primary';
        const cost = heroCosts[kind];
        unlock.textContent = roster.tokens >= cost ? '消耗 '+cost+' 义军令解锁' : '还差 '+(cost-roster.tokens)+' 枚义军令';
        unlock.disabled = roster.tokens < cost;
        unlock.onclick = () => unlockHero(kind);
        copy.append(unlock);
      }
      card.append(portrait, copy);
      cards.append(card);
    }
  }
}

function renderHome() {
  const starsTotal = game.stars.reduce((sum, n) => sum + n, 0);
  const cleared = game.stars.filter(Boolean).length;
  const frontier = frontierLevel();
  const focus = campaignMode() ? game.level : frontier;
  if (get('homeProgress')) get('homeProgress').textContent = `第 ${focus + 1} 关 · ${levels[focus]}`;
  if (get('homeStars')) get('homeStars').textContent = `${starsTotal} / ${levels.length * 3}`;
  if (get('homeReputation')) get('homeReputation').textContent = `伤害 +${heroGrowthPoints() * 4}%`;
  if (get('enterBattleBtn')) get('enterBattleBtn').textContent = cleared > 0 ? `⚔️ 继续第 ${focus + 1} 关 · ${levels[focus]}` : '⚔️ 开始守城！';
  const chapterIndex = Math.min(5, Math.floor(focus / 3));
  const homeMoods = ['麦浪金黄', '尘土攻城', '暮色连营', '山雾栈道', '连营火起', '祁山飞雪'];
  const stage = document.querySelector('.chibi-stage');
  if (stage) stage.dataset.chapter = String(chapterIndex);
  if (get('homeSpeech')) get('homeSpeech').textContent = `“${chapters[chapterIndex]} · ${homeMoods[chapterIndex]}，前往 ${levels[focus]}~”`;
  paintHeroHome();
  const hook = get('homeHook');
  if (hook) hook.textContent = nextRewardLine();
  const countLabel = campaignCountLabel();
  if (get('openRouteBtn')) get('openRouteBtn').textContent = '🗺️ 征战路线图（'+countLabel+'）';
  if (get('homeRouteMore')) get('homeRouteMore').textContent = '全部 '+levels.length+' 关 ›';
  const tagline = document.querySelector('header small');
  if (tagline) tagline.textContent = '三维沙盘策略塔防 · '+countLabel+'征战';
  refreshDailyChip();
  const preview = get('homeRoutePreview');
  if (!preview) return;
  preview.replaceChildren();
  chapters.forEach((chapterName, c) => {
    const start = c * 3;
    const chapterStars = game.stars.slice(start, start + 3).reduce((a, b) => a + b, 0);
    const unlocked = start === 0 || game.stars[start - 1] > 0;
    const active = Math.floor(focus / 3) === c;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'route-mini-chapter' + (active ? ' is-current' : '') + (!unlocked ? ' is-locked' : '');
    card.innerHTML = `<span class="rmc-index">${c + 1}</span><strong>${chapterShort[c]}</strong><span class="rmc-stars">${unlocked ? `★${chapterStars}/9` : '🔒'}</span>`;
    card.title = `${chapterName}（${levels.slice(start, start + 3).join(' → ')}）`;
    card.onclick = () => openRouteDialog();
    preview.append(card);
  });
}

function renderRouteMap() {
  const starsTotal = game.stars.reduce((sum, n) => sum + n, 0);
  const cleared = game.stars.filter(Boolean).length;
  const summary = get('routeSummary');
  const container = get('routeChapters');
  if (!summary || !container) return;
  summary.innerHTML = `<div class="route-progress-meta"><span>已征服 <strong>${cleared} / ${levels.length}</strong> 关 · 累计星级 <strong>${starsTotal} / ${levels.length * 3} ★</strong></span><span>当前难度：<strong>${rules().name}</strong></span></div><div class="activity-bar" aria-hidden="true"><span style="width:${Math.round((cleared / levels.length) * 100)}%"></span></div>`;
  container.replaceChildren();
  chapters.forEach((chapterName, c) => {
    const start = c * 3;
    const chapterStars = game.stars.slice(start, start + 3).reduce((a, b) => a + b, 0);
    const chapterUnlocked = start === 0 || game.stars[start - 1] > 0;
    const section = document.createElement('section');
    section.className = 'route-chapter' + (!chapterUnlocked ? ' is-locked' : '');
    section.innerHTML = `<div class="route-chapter-head"><div><span class="route-chap-badge">第 ${c + 1} 章</span><strong>${chapterName}</strong><span class="muted">${chapterTags[c]} · 每关 ${campaignWaves(start)} 波</span></div><span class="retreat-tag">${chapterUnlocked ? `★ ${chapterStars} / 9` : '🔒 待解锁'}</span></div>`;
    const trackEl = document.createElement('div');
    trackEl.className = 'route-track';
    for (let offset = 0; offset < 3; offset++) {
      const idx = start + offset;
      const locked = idx > 0 && !game.stars[idx - 1];
      const current = campaignMode() && idx === game.level;
      const starCount = game.stars[idx];
      const node = document.createElement('button');
      node.type = 'button';
      node.disabled = locked;
      node.className = 'route-node' + (current ? ' is-current' : '') + (starCount ? ' is-cleared' : '') + (locked ? ' is-locked' : '');
      node.innerHTML = `<span class="rn-num">第 ${idx + 1} 关</span><strong class="rn-name">${levels[idx]}</strong><span class="rn-desc">${levelDescriptions[idx]}</span><span class="rn-stars">${starCount ? '★'.repeat(starCount) + '☆'.repeat(3 - starCount) : locked ? '🔒 需前关通关' : '⚔️ 可出战'}</span>`;
      node.onclick = () => {
        if (locked) return;
        game.daily = false;
        game.dailyRule = null;
        game.dailyDate = null;
        game.endless = false;
        game.level = idx;
        reset();
        get('routeDialog').close();
        get('homeView').hidden = true;
        say(`已选定第 ${idx + 1} 关 · ${levels[idx]}，请布置军械迎敌！`);
      };
      trackEl.append(node);
      if (offset < 2) {
        const link = document.createElement('span');
        link.className = 'route-connector' + (starCount ? ' is-active' : '');
        link.setAttribute('aria-hidden', 'true');
        link.textContent = '➜';
        trackEl.append(link);
      }
    }
    section.append(trackEl);
    container.append(section);
  });
}

function openRouteDialog() {
  renderRouteMap();
  get('routeDialog').showModal();
}

const scouting = document.createElement('p');
scouting.id = 'scouting';
const supplies = document.createElement('section');
supplies.id = 'fieldSupply';
supplies.setAttribute('aria-label','战地补给');
const supplyTitle = document.createElement('strong');
supplyTitle.textContent = '🎁 战地补给 · 备战三选一';
supplies.append(supplyTitle);
const supplyOptions = [
  ['粮车到账', '军饷 +80', ()=>{gainGold(80);}],
  ['擂鼓助战', '下一波军械伤害 +30%', ()=>{game.volley=1.3;}],
  ['抢修城门', '恢复 4 耐久', ()=>{game.hp=Math.min(20,game.hp+4);}]
];
const supplyButtons = supplyOptions.map(([name,description,apply],i)=>{
  const button=document.createElement('button');
  button.type='button';
  button.textContent=name+' · '+description;
  button.onclick=()=>{
    if(!supplyAvailable() || (i===2 && game.hp===20)) return;
    apply();
    game.claimedWave=game.wave;
    say(name+'：'+description);
    ui();
  };
  supplies.append(button);
  return button;
});
function supplyAvailable(){
  return campaignMode() && !game.active && !game.ended && [2,4].includes(game.wave) && game.claimedWave!==game.wave;
}
get('actions').before(scouting,supplies);
const padButtons = pads.map((_,i)=>{
  const button = document.createElement('button');
  button.hidden = true;
  button.dataset.pad = i;
  button.onclick = ()=>choosePad(i);
  get('pads').append(button);
  return button;
});
const heroPadButtons = slotNames.map((name,i)=>{
  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className = 'hero-pad';
  marker.dataset.slot = String(i);
  marker.innerHTML = `<span class="hero-pad-crest" aria-hidden="true"><span class="hero-pad-glyph"></span></span><span class="hero-pad-banner">${name}</span>`;
  marker.onclick = ()=>openHeroSlot(i);
  get('heroPads').append(marker);
  return marker;
});
function paintHeroPads() {
  heroPadButtons.forEach((marker,i)=>{
    const kind = roster.slots[i];
    marker.classList.toggle('is-filled', !!kind);
    marker.classList.toggle('is-empty', !kind);
    marker.dataset.hero = kind || '';
    const crest = marker.querySelector('.hero-pad-glyph');
    crest.textContent = kind==='liu' ? '旗' : kind==='guan' ? '龙' : kind==='zhang' ? '虎' : kind==='sunjian' ? '坚' : kind==='zhaoyun' ? '云' : kind==='huangzhong' ? '忠' : kind==='xingbao' ? '双' : kind==='zhuge' ? '亮' : '将';
    marker.querySelector('.hero-pad-banner').textContent = kind ? heroNames[kind] : slotNames[i];
    marker.setAttribute('aria-label', kind ? slotNames[i]+'，'+heroNames[kind]+'，点按调整武将' : slotNames[i]+'空位，点按安排武将');
  });
}
function openHeroSlot(slot) {
  paintHeroDialog();
  get('heroDialog').showModal();
  const select = get('heroSlots')?.querySelectorAll('select')[slot];
  select?.focus();
}

const targetOrder=document.createElement('select');
targetOrder.id='targetOrder';
targetOrder.setAttribute('aria-label','当前军械瞄准指令');
for(const [value,label] of [['auto','🎯 自动瞄准'],['gate','🏰 拦截近城敌军'],['heavy','🛡️ 集火高血量敌军']]){
  targetOrder.add(new Option(label,value));
}
get('stats').after(targetOrder);
targetOrder.onchange=()=>{
  const tower=game.towers.find(t=>t.pad===game.selectedPad);
  if(tower && !game.ended) tower.order=targetOrder.value;
};

function waveRoster(wave) {
  const counts = {normal:0,fast:0,armor:0,boss:0};
  for (let remaining=waveSize(wave); remaining>0; remaining--) counts[enemyKind(wave,remaining)]++;
  return counts;
}
const chapterKindNames = [
  {normal:'黄巾步卒',fast:'黄巾快兵',armor:'黄巾力士',boss:'张角'},
  {normal:'西凉步卒',fast:'西凉铁骑',armor:'董卓甲士',boss:'董卓'},
  {normal:'诸侯矛兵',fast:'诸侯弓手',armor:'诸侯盾卫',boss:'袁绍'},
  {normal:'曹军矛兵',fast:'曹军轻骑',armor:'曹军盾兵',boss:'夏侯渊'},
  {normal:'吴军船兵',fast:'吴军火兵',armor:'吴军盾卫',boss:'陆逊'},
  {normal:'魏军矛兵',fast:'魏军弩手',armor:'魏军重甲',boss:'司马懿'}
];
function kindNames() {
  return chapterKindNames[campaignMode() ? Math.min(5, Math.floor(game.level/3)) : 0];
}
function rosterText(counts) {
  const names = kindNames();
  return Object.entries(counts).filter(([,n])=>n).map(([k,n])=>names[k]+' ×'+n).join('　');
}
function wavePlan(counts) {
  if (counts.boss) return {type:'lightning', cost:140, tip:'留青龙斩打首领，连弩台能压血'};
  if (counts.fast>=counts.armor && counts.fast>=2) return {type:'ice', cost:110, tip:'轻骑会先到，战鼓能截住'};
  if (counts.armor>=2) return {type:'fire', cost:110, tip:'重甲厚，投石溅射比弓弩划算'};
  return {type:'arrow', cost:80, tip:'步卒为主，弓弩速射，军饷可留给下一波'};
}
function planLine(plan) {
  const short = game.gold<plan.cost ? '还差 '+(plan.cost-game.gold) : '军饷够';
  return plan.tip+'（'+plan.cost+'，'+short+'）';
}
function featuredSkillText(kind) {
  return {
    sunjian:'对身边敌军猛砍一圈，适合堵住路口。',
    zhaoyun:'连续刺击附近多名敌军，专打冲在前面的人。',
    huangzhong:'向远处连射，优先打走得最远的敌军。',
    xingbao:'两人同时出手，近处敌军连吃两下。',
    zhuge:'布下八阵，范围内敌军减速并受到火攻。'
  }[kind] || '';
}
function deployedFeatured() {
  return roster.slots.find(kind => featuredHeroes[kind] && heroReady(kind)) || null;
}
function featuredTargets(kind) {
  const post = heroPost(kind);
  if (!post) return [];
  const [sx,sz] = post;
  const range = kind==='huangzhong' ? 8.2 : kind==='zhaoyun' ? 5.4 : kind==='zhuge' ? 4.4 : 3.4;
  let list = game.enemies.filter(e=>e.hp>0 && !e.leaked && Math.hypot(e.pos[0]-sx,e.pos[1]-sz)<range);
  if (kind==='huangzhong') list = list.sort((a,b)=>b.d-a.d).slice(0,4);
  if (kind==='zhaoyun') list = list.sort((a,b)=>b.d-a.d).slice(0,5);
  return list;
}
function skillTargets() {
  const post = heroPost('guan');
  if (!post) return [];
  const [sx,sz] = post;
  return game.enemies.filter(e=>e.hp>0 && !e.leaked && Math.hypot(e.pos[0]-sx,e.pos[1]-sz)<4.5);
}
function pathEnemies() {
  return game.enemies.filter(e=>e.hp>0 && !e.leaked);
}
function orderedTarget() {
  if (!(game.focusUntil>game.time)) return null;
  const alive = game.enemies.find(e=>e.id===game.focusId && e.hp>0 && !e.leaked);
  if (alive) return alive;
  let next=null;
  for (const enemy of pathEnemies()) if (!next || enemy.d>next.d) next=enemy;
  if (next) game.focusId=next.id;
  return next;
}

function selectTarget(enemies,x,z,range,order){
  let best=null;
  for(const e of enemies){
    if(e.hp<=0 || e.leaked || Math.hypot(e.pos[0]-x,e.pos[1]-z)>=range) continue;
    if(!order || order==='auto') return e;
    if(!best || (order==='heavy' ? e.hp>best.hp || (e.hp===best.hp && e.d>best.d) : e.d>best.d)) best=e;
  }
  return best;
}

function ui() {
  get('hp').textContent = '❤️ '+game.hp;
  get('gold').textContent = '军饷 '+game.gold;
  get('wave').textContent = '⚔️ 第 '+Math.max(1,game.wave)+(game.endless?' 波':' / '+waveLimit()+' 波');
  const next=game.wave+1;
  scouting.hidden=game.active || game.ended;
  if(!scouting.hidden){
    const counts=waveRoster(next);
    const plan=wavePlan(counts);
    const twist = campaignMode() && game.level>=15 ? '飞雪里精锐更硬，先减速再打。'
      : campaignMode() && game.level>=12 ? '连营火起，敌军走到中段会加速。精锐要先减速。'
      : campaignMode() && game.level>=9 ? '本关有精锐，减速后更好打。' : '';
    scouting.textContent='斥候报信 · 第'+next+'波｜'+rosterText(counts)+'。'+planLine(plan)+(twist?' '+twist:'');
  }
  for (const button of selectedTowers) {
    const type=button.dataset.type;
    const nextPlan=wavePlan(waveRoster(next));
    button.classList.toggle('short', game.gold<towers[type].cost && !game.ended);
    button.classList.toggle('advise', !game.active && !game.ended && game.wave<waveLimit() && type===nextPlan.type);
  }
  supplies.hidden=!supplyAvailable();
  supplyButtons[2].disabled=game.hp>=20;
  const chosen = game.towers.find(t=>t.pad===game.selectedPad);
  targetOrder.hidden=!chosen;
  targetOrder.disabled=game.ended;
  targetOrder.value=chosen?.order||'auto';
  get('stats').innerHTML = `<span class="stat-row"><span>军饷</span><strong>${game.gold}</strong></span><span class="stat-row"><span>军械</span><strong>${game.towers.length} / 8</strong></span><span class="stat-row"><span>选中</span><strong>${chosen ? 'Lv.'+chosen.level+' '+towers[chosen.type].name : '无'}</strong></span>`;
  get('start').disabled = game.active || game.ended || game.paused || game.wave>=waveLimit() || game.pendingBoon;
  get('start').textContent = game.ended ? '本关已结束':game.active?'战斗中…':'迎战第'+(game.wave+1)+'波';
  get('upgrade').disabled = !chosen || chosen.level>=3 || game.ended;
  get('upgrade').textContent = chosen && chosen.level<3 ? '升级 '+70*chosen.level:'升级军械';
  get('pause').disabled = game.ended;
  get('pause').textContent = game.paused ? '继续':'暂停';
  get('speed').textContent = '速度 ×'+game.speed;
  get('skill').disabled = !heroDeployed('guan') || game.skillCooldown>0 || game.ended || game.paused;
  const skillLabel = !heroDeployed('guan') ? '未上阵' : game.skillCooldown>0 ? Math.ceil(game.skillCooldown)+' 秒' : (skillTargets().length ? '斩 '+skillTargets().length : '待命');
  get('skill').querySelector('.fab-label').textContent = skillLabel;
  const guest = get('guestSkill');
  if (guest) {
    const kind = deployedFeatured();
    guest.hidden = !kind;
    guest.disabled = !kind || game.guestCooldown>0 || game.ended || game.paused;
    guest.querySelector('.fab-icon').textContent = kind==='huangzhong' ? '🏹' : kind==='zhuge' ? '🪶' : kind==='zhaoyun' ? '枪' : kind==='xingbao' ? '双' : '虎';
    guest.querySelector('.fab-label').textContent = !kind ? '客将' : game.guestCooldown>0 ? Math.ceil(game.guestCooldown)+' 秒' : featuredHeroes[kind].skill;
    guest.setAttribute('aria-label', kind ? heroNames[kind]+'技能 '+featuredHeroes[kind].skill : '客将技能');
  }
  const orderButton = get('order');
  if (orderButton) {
    const focusing = game.focusUntil>game.time;
    const waiting = pathEnemies().length;
    orderButton.disabled = !heroDeployed('liu') || game.focusCooldown>0 || game.ended || game.paused;
    orderButton.querySelector('.fab-label').textContent = game.ended ? '结束' : focusing ? '集火' : game.focusCooldown>0 ? Math.ceil(game.focusCooldown)+' 秒' : waiting ? '令 '+waiting : '待命';
  }
  get('heroGrowth').textContent = '义军声望 '+heroGrowthPoints()+' / 9 星 · 武将伤害 +'+heroGrowthPoints()*4+'%';
  paintHeroHome();
  paintHeroPads();
  if (get('heroDialog')?.open) paintHeroDialog();
  get('reset').textContent=game.daily?'重开挑战':'重开本关';
  for (const [i,button] of padButtons.entries()) {
    const built = game.towers.find(t=>t.pad===i);
    button.disabled = game.ended;
    button.textContent = built ? 'Lv.'+built.level:'＋';
    button.classList.toggle('built',!!built);
    button.classList.toggle('chosen',i===game.selectedPad);
    button.setAttribute('aria-label',built?'地基 '+(i+1)+'，'+towers[built.type].name+' Lv.'+built.level:'选择地基 '+(i+1)+'，再选军械');
  }
  const emptyPad = game.selectedPad>=0 && !game.towers.some(t=>t.pad===game.selectedPad);
  document.querySelector('.towers')?.classList.toggle('awaiting', emptyPad && !game.ended);
}

let nextPurse = 0;
function reset() {
  const training = progression.read().heroes;
  game.heroTraining = (game.daily || qaMode) ? training.map(()=>({level:1,gear:0,skill:0})) : training;
  const liu = game.heroTraining[0];
  syncRoster();
  Object.assign(game,{towers:[],enemies:[],fallen:[],shots:[],selectedPad:-1,gold:game.daily&&game.dailyRule?game.dailyRule.gold:400,hp:game.daily&&game.dailyRule?game.dailyRule.durability:20,wave:0,spawning:0,kills:0,dailyStartedAt:null,
    spawnClock:0,active:false,ended:false,paused:false,speed:1,skillCooldown:0,focusCooldown:0,focusUntil:0,focusId:null,heroCooldown:0,roarCooldown:0,heroStrike:-100,heroTarget:null,combo:0,comboUntil:0,
    volley:1,claimedWave:0,roarUntil:0,pendingBoon:false,towerDamage:1,quickSkill:0,guestCooldown:0,guestStrike:-100,guestAttack:0,fx:[],earned:0,revived:false,goldDoubled:false});
  pruneFeaturedSlots();
  document.getElementById('rewardDialog')?.close();
  if(campaignMode() && game.level>=9) game.gold+=100;
  game.gold += (liu.level-1)*5 + liu.gear*10 + liu.skill*15;
  if (nextPurse) game.gold += nextPurse;
  nextPurse = 0;
  say(placementLine());
  refreshLevels();
  ui();
  battleView?.setChapter(campaignMode() ? Math.min(5, Math.floor(game.level/3)) : 0);
}

function choosePad(i) {
  if (game.ended) return;
  game.selectedPad = i;
  const built = game.towers.find(t=>t.pad===i);
  if (built) say(towers[built.type].name+' Lv.'+built.level+'，可升级或改瞄准');
  else say('已选地基，再点下方军械建造');
  ui();
}

function buildOnSelectedPad(type) {
  const pad = game.selectedPad;
  if (pad < 0) {
    say('先点地图上的地基，再选军械');
    return false;
  }
  if (game.towers.some(t=>t.pad===pad)) {
    say('这块地基已有军械。先点空地基，再选军械');
    return false;
  }
  const def = towers[type];
  if (game.gold < def.cost) {
    say('军饷不足，需要 '+def.cost+' 军饷');
    return false;
  }
  game.gold -= def.cost;
  game.towers.push({pad,type,level:1,cool:0,lastFire:-10,target:null});
  say('已建造 '+def.name);
  markFirstSession();
  return true;
}

function begin() {
  if (game.active || game.ended || game.paused || game.wave>=waveLimit() || game.pendingBoon) return;
  if (game.wave===0) game.levelStartedAt=game.time;
  if (game.daily && game.wave===0) game.dailyStartedAt=game.time;
  game.wave++;
  game.spawning = waveSize(game.wave);
  game.spawnClock = 0;
  game.active = true;
  emit({t:'wave',wave:game.wave,boss:game.endless ? game.wave%5===0 : game.wave===waveLimit()});
  const arrived = waveRoster(game.wave);
  say('第 '+game.wave+' 波：'+rosterText(arrived)+'。'+wavePlan(arrived).tip);
  ui();
}

function waveSize(wave){
  if(game.endless) return Math.min(32,7+wave*2);
  return wave===waveLimit()?12+game.level*3:7+wave*2+game.level*2;
}
function enemyKind(wave,remaining){
  const bossWave = game.endless ? wave%5===0 : wave===waveLimit();
  const lateStage=campaignMode()?game.level:0;
  if(lateStage>=12){
    const finalBoss = bossWave && (remaining===1 || (lateStage===14 && remaining===8) || (lateStage===17 && (remaining===10 || remaining===20)));
    if(finalBoss) return 'boss';
    if(lateStage===12 || lateStage===15) return remaining%2===0 ? 'fast' : 'normal';
    if(lateStage===13 || lateStage===16) return remaining%3===0 ? 'fast' : 'armor';
    return remaining%3===0 ? 'fast' : remaining%2===0 ? 'armor' : 'normal';
  }
  if(lateStage>=9){
    const isLeader=(bossWave && remaining===1) || (lateStage===10 && wave%2===0 && remaining===4)
      || (lateStage===11 && bossWave && [9,18].includes(remaining));
    if(isLeader) return 'boss';
    if(lateStage===9) return remaining%3===0?'normal':wave%2?'fast':'armor';
    if(lateStage===10) return remaining%3===0?'normal':'armor';
    return remaining%4===0?'normal':remaining%2===0?'armor':'fast';
  }
  const boss = bossWave && (remaining===1 || (lateStage===8 && remaining===7));
  const cavalry=[3,7].includes(lateStage)||(lateStage===5&&wave%2===1);
  const armored=[4,6,8].includes(lateStage)||(lateStage===5&&wave%2===0);
  return boss?'boss':remaining%(armored?2:5)===0?'armor':remaining%(cavalry?2:3)===0?'fast':'normal';
}
function spawn() {
  const kind=enemyKind(game.wave,game.spawning);
  const growth = game.endless ? 1+(game.wave-1)*.12 : 1+game.level*.22;
  const leaderScale=campaignMode() && game.level>=10 && kind==='boss' ? .85 : 1;
  const bossBase = game.endless ? 720 : 440;
  let max = (kind==='boss' ? bossBase : {armor:115,fast:42,normal:65}[kind])*leaderScale*growth*rules().hp*(game.daily?game.dailyRule.hp:1);
  const elite = campaignMode() && game.level>=9 && kind!=='boss' && game.spawning%4===0;
  if (elite) max = Math.round(max*1.45);
  game.enemies.push({id:game.nextId++,kind,hp:max,max,d:0,pos:[...path[0]],heading:segments[0].heading,slow:0,hitAt:-100,elite});
}

function move(enemy,dt) {
  if (enemy.leaked) return game.time < enemy.leakUntil;
  enemy.slow = Math.max(0,enemy.slow-dt);
  const speed = {boss:.52,fast:1.6,armor:.75,normal:1}[enemy.kind];
  const fireRush = campaignMode() && game.level>=12 && game.level<=14 && enemy.d>totalLength*.34 && enemy.d<totalLength*.68 ? 1.32 : 1;
  enemy.d += dt*speed*fireRush*rules().speed*(game.daily?game.dailyRule.speed:1)*(enemy.slow>0?.45:1);
  if (enemy.d>=totalLength) {
    enemy.d = totalLength;
    const [gateX,gateZ] = path[path.length-1];
    enemy.pos = [gateX,gateZ];
    enemy.heading = segments[segments.length-1].heading;
    enemy.leaked = true;
    enemy.leakUntil = game.time+.68;
    game.hp = Math.max(0,game.hp-(enemy.kind==='boss'?7:1));
    audio.leak(enemy.kind==='boss');
    emit({t:'leak',x:gateX,z:gateZ,boss:enemy.kind==='boss'});
    return true;
  }
  let remaining = enemy.d;
  for (const segment of segments) {
    if (remaining<=segment.length) {
      const portion = remaining/segment.length;
      enemy.pos = [segment.startX+segment.dx*portion,segment.startZ+segment.dz*portion];
      enemy.heading = segment.heading;
      break;
    }
    remaining -= segment.length;
  }
  return true;
}

function emit(event) {
  if (game.fx.length < 96) game.fx.push(event);
}

function damage(enemy,amount,src='tower') {
  if (enemy.hp<=0) return;
  if (enemy.elite && enemy.slow<=0) amount = Math.max(1, Math.round(amount*(game.level>=15 ? .6 : .7)));
  enemy.hitAt = game.time;
  enemy.hp = Math.max(0,enemy.hp-amount);
  const kill = enemy.hp===0;
  let combo = 0;
  if (kill) {
    combo = game.time < (game.comboUntil||0) ? (game.combo||0)+1 : 1;
    game.combo = combo;
    game.comboUntil = game.time+1.7;
  }
  const gold = enemy.kind==='boss' ? 180 : enemy.elite ? 22 : 12;
  emit({t:'hit',x:enemy.pos[0],z:enemy.pos[1],amount,src,kind:enemy.kind,kill,boss:enemy.kind==='boss',gold,combo});
  if (src!=='skill') audio.hit();
  if (kill) {
    game.kills=(game.kills||0)+1;
    track('kills');
    gainGold(gold);
    game.fallen.push({...enemy,expires:game.time+1.05});
  }
}

function shot(x,z,enemy,type,silent) {
  const flight = {fire:.58,arrow:.44,lightning:.28,ice:.42,hero:.36};
  game.shots.push({x,z,tx:enemy.pos[0],tz:enemy.pos[1],type,time:game.time,duration:flight[type]||.3});
  if (!silent) audio.shot(type);
}

function heroAttack(enemy,amount,src='hero') {
  const post = heroPost('guan');
  if (!post) return;
  damage(enemy,heroDamage(amount),src);
  shot(post[0],post[1],enemy,'hero');
  game.heroTarget = [...enemy.pos];
}

function update(dt) {
  if (dt<=0) return;
  game.time += dt;
  game.skillCooldown = Math.max(0,game.skillCooldown-dt);
  game.guestCooldown = Math.max(0,(game.guestCooldown||0)-dt);
  game.focusCooldown = Math.max(0,game.focusCooldown-dt);
  if (game.focusUntil && game.time>=game.focusUntil) {
    game.focusUntil = 0;
    game.focusId = null;
  }
  game.fallen = game.fallen.filter(e=>e.expires>game.time);
  game.shots = game.shots.filter(s=>game.time-s.time<s.duration);
  game.enemies = game.enemies.filter(e=>e.hp>0 && move(e,dt));
  if (game.hp<=0) {
    Object.assign(game,{ended:true,active:false,spawning:0,enemies:[]});
    emit({t:'defeat'});
    audio.defeat();
    say('💔 城寨失守，点击重开本关再挑战');
    ui();
    if (!game.revived) openReward('revive');
    return;
  }
  for (const tower of game.towers) {
    tower.cool -= dt;
    if (tower.cool>0) continue;
    const [x,z] = pads[tower.pad], def = towers[tower.type];
    const marked = orderedTarget();
    const enemy = marked && Math.hypot(marked.pos[0]-x,marked.pos[1]-z)<def.range ? marked : selectTarget(game.enemies,x,z,def.range,tower.order);
    if (!enemy) continue;
    const amount = def.damage*(1+.6*(tower.level-1))*game.towerDamage*game.volley;
    damage(enemy,amount);
    if (tower.type==='ice') enemy.slow = 1.5;
    if (tower.type==='fire') {
      for (const near of game.enemies) {
        if (near!==enemy && Math.hypot(near.pos[0]-enemy.pos[0],near.pos[1]-enemy.pos[1])<.8) damage(near,amount*.35);
      }
    }
    shot(x,z,enemy,tower.type);
    tower.lastFire = game.time;
    tower.target = [...enemy.pos];
    tower.cool = def.delay;
  }
  game.heroCooldown -= dt;
  if (game.heroCooldown<=0) {
    const post = heroPost('guan');
    if (post) {
      const [gx,gz] = post;
      const enemy = game.enemies.find(e=>e.hp>0 && Math.hypot(e.pos[0]-gx,e.pos[1]-gz)<2.2);
      if (enemy) {
        game.heroStrike = game.time;
        heroAttack(enemy,20);
        game.heroCooldown = .8;
      }
    }
  }
  const guestKind = deployedFeatured();
  if (guestKind) {
    game.guestAttack = (game.guestAttack||0) - dt;
    if (game.guestAttack<=0) {
      const post = heroPost(guestKind);
      if (post) {
        const [gx,gz] = post;
        const reach = guestKind==='huangzhong' ? 6.4 : 2.4;
        const enemy = game.enemies.find(e=>e.hp>0 && Math.hypot(e.pos[0]-gx,e.pos[1]-gz)<reach);
        if (enemy) {
          game.guestStrike = game.time;
          heroAttack(enemy, guestKind==='xingbao' ? 16 : 14);
          if (guestKind==='xingbao') heroAttack(enemy, 12);
          game.guestAttack = guestKind==='huangzhong' ? 1.15 : 1.35;
        }
      }
    }
  }
  game.roarCooldown -= dt;
  if (game.roarCooldown<=0) {
    const roarPost = heroPost('zhang');
    if (!roarPost) { game.roarCooldown = 1; }
    else {
    const [roarX,roarZ] = roarPost;
    const inRange=game.enemies.filter(e=>e.hp>0 && Math.hypot(e.pos[0]-roarX,e.pos[1]-roarZ)<4);
    if (inRange.length) {
      const zhang = game.heroTraining[2];
      for (const enemy of inRange) enemy.slow=Math.max(enemy.slow,1.8+zhang.skill*.2+zhang.gear*.1);
      game.roarCooldown=12-(zhang.level-1)*.3;
      game.roarUntil=game.time+1;
      emit({t:'roar',x:roarX,z:roarZ,radius:4});
      audio.roar();
    }
    }
  }
  game.enemies = game.enemies.filter(e=>e.hp>0);
  if (game.active) {
    game.spawnClock -= dt;
    if (game.spawning>0 && game.spawnClock<=0) {
      spawn();
      game.spawning--;
      const packed = game.wave<=2 && game.spawning>=waveSize(game.wave)-3;
      game.spawnClock = (packed?.4:.82)*rules().interval*(campaignMode()&&game.level===7?.78:1);
    }
    if (!game.spawning && !game.enemies.length) {
      game.active = false;
      game.volley = 1;
      if (game.endless) {
        if (!qaMode) progression.recordWave(game.wave);
        say('第 '+game.wave+' 波守住了！');
        if (game.wave%3===0) offerBoon();
      } else if (game.wave===waveLimit()) {
        game.ended = true;
        const score = starScore();
        emit({t:'victory',stars:'★'.repeat(score)+'☆'.repeat(3-score)});
        audio.victory();
        if (game.daily) {
          track('daily');
          const seconds=Math.round(game.time-(game.dailyStartedAt??game.time));
          const points=Math.max(0,game.hp*100+game.kills*20+Math.max(0,1800-seconds)*3);
          let name=(get('dailyName').value||'义军').trim().slice(0,12)||'义军';
          try { localStorage.setItem(playerNameKey,name); } catch {}
          const hero = qaMode ? false : progression.claimDaily(game.dailyDate);
          const tokenNote = !qaMode && hero!==false && grantDailyToken() ? '、义军令 +1' : '';
          const payout = qaMode ? '' : hero===false ? '今日铜钱已入账' : `军营入账 180 铜钱、${['刘备','关羽','张飞'][hero]}碎片 ×1${tokenNote}`;
          const base = `🏆 每日挑战完成！${points} 分`+(payout ? ' · '+payout : '');
          say(base);
          refreshDailyChip();
          submitDailyScore({date:game.dailyDate,name,score:points,hp:game.hp,kills:game.kills,seconds}).then(result=>{
            const status = qaMode ? '测试模式' : result.personalBest===false ? '未超过本机最佳' : '已同步联网榜';
            say(base+' · '+status);
            if (get('leaderboardDialog').open) drawLeaderboard('daily');
          }).catch(()=>say(base+'；联网提交失败，铜钱已在本机入账'));
          openReward('win', points+' 分');
        } else {
          track('clears');
          game.stars[game.level] = Math.max(game.stars[game.level],score);
          try {localStorage.setItem(storageKey,JSON.stringify(game.stars))} catch {}
          unlockFeaturedByStars(game.level);
          const seconds=Math.round(game.time-(game.levelStartedAt??game.time));
          const victory = '🏆 '+levels[game.level]+'胜利！'+'★'.repeat(score)+'☆'.repeat(3-score);
          say(victory);
          if (!qaMode) {
            const round = game.towers;
            const status = message=>{ if (game.towers===round) say(victory+' · '+message); };
            submitCampaignProgress(game.level,game.stars,game.hp,game.kills,seconds)
              .then(()=>status('已更新联网总榜')).catch(()=>status('联网排名提交失败'));
          }
          refreshLevels();
          openReward('win', '★'.repeat(score)+'☆'.repeat(3-score));
        }
      } else { emit({t:'clear'}); say('第 '+game.wave+' 波守住了！可升级军械，再迎战'); }
    }
  }
  const summary = [game.hp,game.gold,game.wave,game.active,game.ended,Math.ceil(game.skillCooldown)].join();
  if (summary!==lastSummary) {
    lastSummary = summary;
    ui();
  }
}

let lastSummary = '';
selectedTowers.forEach(button=>button.onclick=()=>{
  game.selected = button.dataset.type;
  selectedTowers.forEach(b=>{
    b.classList.toggle('selected',b===button);
    b.setAttribute('aria-pressed',String(b===button));
  });
  buildOnSelectedPad(game.selected);
  ui();
});
levelButtons.forEach((button,i)=>button.onclick=()=>{
  if (i>0 && !game.stars[i-1]) return;
  game.daily=false; game.dailyRule=null; game.dailyDate=null;
  game.endless=false;
  game.level = i;
  reset();
});
get('start').onclick = begin;
get('reset').onclick = reset;
get('homeBtn').onclick = ()=>{ renderHome(); get('homeView').hidden = false; };
get('enterBattleBtn').onclick = ()=>{ get('homeView').hidden = true; };
get('openRouteBtn').onclick = openRouteDialog;
get('homeRouteMore').onclick = openRouteDialog;
get('campaignRouteBtn').onclick = openRouteDialog;
get('homeDailyBtn').onclick = openDailyDialog;
get('homeRankBtn').onclick = ()=>{ get('leaderboardDialog').showModal(); drawLeaderboard('campaign'); };
get('homeHeroBtn').onclick = ()=>{ paintHeroDialog(); get('heroDialog').showModal(); };
get('homeHook')?.addEventListener('click', ()=>{
  if (!roster.unlocked.zhang || !roster.unlocked.guan) {
    paintHeroDialog();
    get('heroDialog').showModal();
    return;
  }
  get('retreatBtn')?.click();
});
get('homeRetreatBtn').onclick = ()=>get('retreatBtn')?.click();
get('heroBtn').onclick = ()=>{ paintHeroDialog(); get('heroDialog').showModal(); };
get('heroLike').onclick = ()=>grantCollect('likes');
get('heroShare').onclick = ()=>grantCollect('shares');
get('heroAd').onclick = ()=>grantCollect('ads');
function grantDailyToken() {
  const day = todayKey();
  if (roster.dailyToken === day) return false;
  roster.dailyToken = day;
  roster.tokens += 1;
  saveRoster();
  return true;
}
get('heroCheckin').onclick = ()=>{
  if (!progression.login()) {
    say('今日签到已经领过了。');
    paintHeroDialog();
    return;
  }
  grantDailyToken();
  say('每日签到完成，铜钱已入账，义军令 +1。现在有 '+roster.tokens+' 枚。');
  paintHeroDialog();
  paintHeroHome();
  renderHome();
};
get('dailyBtn').onclick=openDailyDialog;
get('leaderboardBtn').onclick=()=>{get('leaderboardDialog').showModal();drawLeaderboard('campaign')};
get('campaignRankTab').onclick=()=>drawLeaderboard('campaign');
get('dailyRankTab').onclick=()=>drawLeaderboard('daily');
const weeklyTab = document.createElement('button');
weeklyTab.id = 'weeklyRankTab';
weeklyTab.type = 'button';
weeklyTab.textContent = '每周赛季';
weeklyTab.setAttribute('aria-pressed','false');
weeklyTab.onclick = ()=>drawLeaderboard('weekly');
const seasonTab=document.createElement('button');
seasonTab.type='button';
seasonTab.textContent='上周结算';
seasonTab.onclick=()=>drawLeaderboard('previous');
const seasonPanel=document.createElement('div');
seasonPanel.id='seasonPanel';
get('leaderboardList').before(seasonPanel);
get('dailyRankTab').after(weeklyTab,seasonTab);
get('openDailyRanks').onclick=()=>{get('dailyDialog').close();get('leaderboardDialog').showModal();drawLeaderboard('daily')};
get('startDaily').onclick=()=>{
  game.endless=false;
  game.daily=true;
  game.dailyDate=todayKey();
  game.dailyRule=dailyRuleFor(game.dailyDate);
  game.level=2;
  reset();
  get('dailyDialog').close();
  get('homeView').hidden=true;
  say('今日挑战：'+game.dailyRule.name+' · 先布置军械，再迎战');
};
get('upgrade').onclick = ()=>{
  const tower = game.towers.find(t=>t.pad===game.selectedPad);
  if (!tower || tower.level>=3 || game.ended) return;
  const cost = 70*tower.level;
  if (game.gold<cost) {
    say('升级需要 '+cost+' 军饷');
    return;
  }
  game.gold -= cost;
  tower.level++;
  track('upgrades');
  say(towers[tower.type].name+'已升级至 Lv.'+tower.level);
  ui();
};
get('pause').onclick = ()=>{
  if (game.ended) return;
  game.paused = !game.paused;
  say(game.paused?'战斗已暂停':'继续守城！');
  ui();
};
get('speed').onclick = ()=>{
  game.speed = game.speed===1 ? 2:1;
  ui();
};
const muteBtn = get('muteBtn');
function paintMute() {
  muteBtn.textContent = audio.muted ? '静' : '声';
  muteBtn.setAttribute('aria-pressed', String(audio.muted));
  muteBtn.setAttribute('aria-label', audio.muted ? '打开声音' : '关闭声音');
}
paintMute();
muteBtn.onclick = ()=>{
  audio.unlock();
  audio.setMuted(!audio.muted);
  paintMute();
  say(audio.muted ? '声音已关闭' : '声音已打开');
};
document.addEventListener('pointerdown', ()=>audio.unlock());
get('skill').onclick = ()=>{
  if (!heroDeployed('guan') || game.skillCooldown>0 || game.paused || game.ended) return;
  const targets = skillTargets();
  if (!targets.length) {
    say('青龙斩圈里没有敌军。等他们走进关羽身边，冷却还在。');
    ui();
    return;
  }
  game.skillCooldown = 20-game.quickSkill;
  game.heroStrike = game.time;
  const [sx,sz] = heroPost('guan');
  emit({t:'skill',x:sx,z:sz,radius:4.5});
  audio.skill();
  for (const enemy of targets) {
    damage(enemy,heroDamage(130),'skill');
    shot(sx,sz,enemy,'hero',true);
  }
  game.heroTarget = [...targets[targets.length-1].pos];
  say('青龙斩击中 '+targets.length+' 名，冷却 '+Math.ceil(game.skillCooldown)+' 秒');
  track('skills');
  ui();
};
get('guestSkill')?.addEventListener('click', ()=>{
  const kind = deployedFeatured();
  if (!kind || game.guestCooldown>0 || game.paused || game.ended) return;
  const targets = featuredTargets(kind);
  if (!targets.length) {
    say(featuredHeroes[kind].skill+'范围内没有敌军。冷却还在。');
    ui();
    return;
  }
  const [sx,sz] = heroPost(kind);
  game.guestCooldown = kind==='zhuge' ? 16 : kind==='huangzhong' ? 12 : 13;
  game.guestStrike = game.time;
  emit({t:'skill',x:sx,z:sz,radius:kind==='huangzhong'?8:4});
  audio.skill();
  for (const enemy of targets) {
    if (kind==='zhuge') enemy.slow = Math.max(enemy.slow, 2.6);
    const amount = kind==='sunjian' ? 78 : kind==='zhaoyun' ? 52 : kind==='huangzhong' ? 86 : kind==='xingbao' ? 46 : 42;
    damage(enemy, heroDamage(amount), 'skill');
    if (kind==='xingbao') damage(enemy, heroDamage(34), 'skill');
    shot(sx,sz,enemy,'hero',true);
  }
  say(heroNames[kind]+'使出'+featuredHeroes[kind].skill+'，击中 '+targets.length+' 名');
  track('skills');
  ui();
});
get('order').onclick = ()=>{
  if (!heroDeployed('liu') || game.focusCooldown>0 || game.paused || game.ended) return;
  const waiting = pathEnemies();
  if (!waiting.length) {
    say('路上没有敌军。等他们出现再下集火令，冷却还在。');
    ui();
    return;
  }
  let front = waiting[0];
  for (const enemy of waiting) if (enemy.d>front.d) front=enemy;
  game.focusId = front.id;
  game.focusUntil = game.time+4;
  game.focusCooldown = 14;
  emit({t:'order',x:front.pos[0],z:front.pos[1]});
  audio.order();
  say('刘备下令集火靠近城门的敌军，能打到的军械转向 4 秒。');
  ui();
};

const boons = [
  ['军械伤害 +15%', ()=>{game.towerDamage*=1.15;}],
  ['城寨恢复 5 耐久', ()=>{game.hp=Math.min(20,game.hp+5);}],
  ['青龙斩冷却缩短 2 秒', ()=>{game.quickSkill=Math.min(10,game.quickSkill+2);}],
  ['获得 180 军饷', ()=>{gainGold(180);}]
];
const boonDialog = document.createElement('dialog');
boonDialog.id = 'boonDialog';
boonDialog.className = 'panel';
boonDialog.setAttribute('aria-label','选择守城强化');
boonDialog.addEventListener('cancel',event=>event.preventDefault());
document.body.append(boonDialog);

function gainGold(amount) {
  game.gold += amount;
  game.earned = (game.earned||0) + amount;
}
function stageLabel() {
  if (game.daily) return '每日挑战 · '+(game.dailyRule?.name||'今日');
  return '第'+(game.level+1)+'关 · '+levels[game.level];
}
const rewardDialog = document.createElement('dialog');
rewardDialog.id = 'rewardDialog';
rewardDialog.setAttribute('aria-labelledby','rewardTitle');
document.body.append(rewardDialog);
function grantRevive() {
  if (game.revived || !game.ended) return;
  game.revived = true;
  game.ended = false;
  game.active = false;
  game.paused = false;
  game.hp = 8;
  game.spawning = 0;
  game.enemies = [];
  game.wave = Math.max(0, game.wave-1);
  rewardDialog.close();
  say('看完广告，耐久回到 8。再守这一波。');
  ui();
}
function grantDouble() {
  if (game.goldDoubled || !(game.earned>0)) return;
  const bonus = game.earned;
  game.gold += bonus;
  game.goldDoubled = true;
  const ad = rewardDialog.querySelector('#rewardAd');
  if (ad) {
  ad.disabled = true;
  ad.textContent = '已翻倍';
  }
  say('看完广告，本关军饷翻倍，额外入账 '+bonus+'。');
  ui();
}
async function shareResult(detail) {
  const text = `萌将守三国 · ${stageLabel()} ${detail}`.replace(/\s+/g,' ').trim();
  const shareBtn = rewardDialog.querySelector('#rewardShare');
  try {
    if (navigator.share) {
      await navigator.share({title:'萌将守三国', text});
      if (shareBtn) shareBtn.textContent = '已分享';
      return;
    }
  } catch (error) {
    if (error && error.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text);
    if (shareBtn) shareBtn.textContent = '已复制战果';
    say('战果已复制，可以粘贴分享。');
  } catch {
    say(text);
  }
}
function openReward(mode, detail='') {
  rewardDialog.replaceChildren();
  const head = document.createElement('div');
  head.className = 'dialog-head';
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'dialog-back-btn';
  back.setAttribute('aria-label', '返回');
  back.innerHTML = '<span aria-hidden="true">‹</span>';
  back.onclick = ()=>rewardDialog.close();
  const title = document.createElement('h2');
  title.id = 'rewardTitle';
  const balance = document.createElement('span');
  balance.className = 'dialog-head-balance';
  balance.setAttribute('aria-hidden', 'true');
  head.append(back, title, balance);
  rewardDialog.append(head);
  const body = document.createElement('p');
  const actions = document.createElement('div');
  actions.className = 'dialog-actions reward-actions';
  const ad = document.createElement('button');
  ad.id = 'rewardAd';
  ad.type = 'button';
  ad.className = 'btn-primary';
  if (mode === 'revive') {
    title.textContent = '城寨失守';
    body.textContent = '看一次广告，可以复活一次：耐久回到 8，这一波重新再守。每关只能复活一次。';
    ad.textContent = '看广告 · 复活一次';
    ad.onclick = grantRevive;
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.textContent = '先不复活';
    dismiss.onclick = ()=>rewardDialog.close();
    actions.append(ad, dismiss);
    rewardDialog.append(body, actions);
  } else {
    const bonus = game.earned||0;
    const stars = document.createElement('p');
    stars.className = 'reward-stars';
    stars.textContent = detail;
    const nextLevel = game.level+1;
    const opensChapter = !game.daily && !game.endless && nextLevel<levels.length && Math.floor(nextLevel/3)!==Math.floor(game.level/3);
    const gift = chapterGiftAmount();
    title.textContent = '守城成功';
    body.textContent = stageLabel()+'。本关入账 '+bonus+' 军饷。'+(!game.daily && !game.endless ? starGoalLine(starScore()) : '')+(game.daily?'每日挑战的 180 铜钱仍照常入账。':'翻倍的军饷会带到下一关。')+(opensChapter?'下一关换到「'+chapters[Math.floor(nextLevel/3)]+'」的战场。':'')+(gift?'本章第一次守下，额外 '+gift+' 军饷一起带去。':'');
    ad.textContent = bonus>0 && !game.goldDoubled ? '看广告翻倍' : '已翻倍';
    ad.disabled = !(bonus>0) || game.goldDoubled;
    ad.onclick = grantDouble;
    const share = document.createElement('button');
    share.id = 'rewardShare';
    share.type = 'button';
    share.textContent = '分享战果';
    share.onclick = ()=>shareResult(detail);
    actions.append(share);
    const next = document.createElement('button');
    next.id = 'rewardNext';
    next.type = 'button';
    const hasNext = !game.daily && !game.endless && game.level < levels.length-1;
    next.textContent = !hasNext ? '完成' : opensChapter ? '下一章 · '+chapters[Math.floor(nextLevel/3)] : '下一关 · '+levels[nextLevel];
    next.onclick = ()=> hasNext ? startNextStage() : rewardDialog.close();
    actions.append(next);
    if (!game.daily && !game.endless && starScore()<3) {
      const replay = document.createElement('button');
      replay.id = 'rewardReplay';
      replay.type = 'button';
      replay.textContent = '再战冲星';
      replay.onclick = ()=>{ rewardDialog.close(); reset(); };
      actions.append(replay);
    }
    actions.prepend(ad);
    rewardDialog.append(stars, body, actions);
  }
  if (!rewardDialog.open) rewardDialog.showModal();
}
const chapterGiftKey = 'mengjiang_v25_chapter_gift';
function chapterGiftAmount() {
  if (game.daily || game.endless || (game.level%3)!==2) return 0;
  let claimed = [];
  try { claimed = JSON.parse(localStorage.getItem(chapterGiftKey))||[]; } catch {}
  return claimed.includes(Math.floor(game.level/3)) ? 0 : 120;
}
function takeChapterGift() {
  const amount = chapterGiftAmount();
  if (!amount) return 0;
  let claimed = [];
  try { claimed = JSON.parse(localStorage.getItem(chapterGiftKey))||[]; } catch {}
  claimed.push(Math.floor(game.level/3));
  try { localStorage.setItem(chapterGiftKey, JSON.stringify(claimed)); } catch {}
  return amount;
}
function startNextStage() {
  if (game.daily || game.endless || game.level >= levels.length-1) {
    rewardDialog.close();
    return;
  }
  nextPurse = (game.goldDoubled ? (game.earned||0) : 0) + takeChapterGift();
  game.daily = false;
  game.dailyRule = null;
  game.dailyDate = null;
  game.endless = false;
  game.level += 1;
  reset();
  get('homeView').hidden = true;
}
function offerBoon() {
  game.pendingBoon = true;
  const first = Math.floor(Math.random()*boons.length);
  const second = (first+1+Math.floor(Math.random()*(boons.length-1)))%boons.length;
  boonDialog.replaceChildren();
  const title = document.createElement('h3');
  title.className = 'boon-title';
  title.textContent = '⚡ 守城强化 · 任选其一';
  const choices = document.createElement('div');
  choices.className = 'boon-choices';
  for (const [label,apply] of [boons[first],boons[second]]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = ()=>{
      if (!game.pendingBoon) return;
      apply();
      game.pendingBoon = false;
      boonDialog.close();
      ui();
    };
    choices.append(button);
  }
  boonDialog.append(title, choices);
  boonDialog.showModal();
}
mountProgression(progression,()=>{
  if (game.active && !window.confirm('结束当前战斗，进入无尽守城？')) return false;
  game.endless = true;
  game.daily = false;
  game.level = 0;
  reset();
  get('homeView').hidden = true;
  return true;
},()=>{
  grantDailyToken();
  say('每日签到完成，铜钱已入账，义军令 +1。');
  paintHeroDialog();
});

let battleView = null;
async function main() {
  if (qaMode) get('homeView').hidden = true;
  const canvas = get('gl'), loading = get('load'), progress = loading.querySelector('span');
  let field;
  try {
    field = battleView = new Battlefield(canvas,padButtons,heroPadButtons);
    await field.load((count,total)=>{
      progress.textContent='正在载入模型与贴图 '+count+' / '+total;
      if (get('homeReadyState')) get('homeReadyState').textContent='三维模型载入中 '+count+' / '+total;
    });
    reset();
    field.render(game,0);
  } catch(error) {
    console.error(error);
    field?.renderer.dispose();
    progress.textContent = field ? '模型加载失败。请从本地服务或静态站点打开，并保留 assets 目录。':'当前浏览器无法创建 WebGL 2 场景。请启用硬件加速并使用新版浏览器。';
    if (get('homeReadyState')) get('homeReadyState').textContent='模型载入失败';
    get('retry').hidden = false;
    get('retry').onclick = ()=>location.reload();
    return;
  }
  loading.hidden = true;
  const modeLabel = field.mode==='WebGL 2' ? 'WebGL 2':'3D 兼容模式';
  get('render-mode').textContent = modeLabel;
  if (get('homeReadyState')) get('homeReadyState').textContent = `✅ ${field.mode==='WebGL 2'?'3D就绪':'兼容就绪'}`;
  get('sidebar').inert = false;
  padButtons.forEach(button=>{button.hidden=false});
  let pointer = null;
  const touches = new Map();
  let pinch = 0;
  const zoomBy = factor => { field.zoom = Math.min(1.3,Math.max(.72,field.zoom*factor)); };
  canvas.addEventListener('pointerdown',event=>{
    touches.set(event.pointerId,event.clientX+','+event.clientY);
    if (touches.size===2) {
      const [a,b] = [...touches.values()].map(v=>v.split(',').map(Number));
      pinch = Math.hypot(a[0]-b[0],a[1]-b[1]);
      pointer = null;
      return;
    }
    if (!event.isPrimary || event.button!==0) return;
    pointer = {id:event.pointerId,x:event.clientX};
    if (event.isTrusted) canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    if (touches.has(event.pointerId)) touches.set(event.pointerId,event.clientX+','+event.clientY);
    if (touches.size===2 && pinch) {
      const [a,b] = [...touches.values()].map(v=>v.split(',').map(Number));
      const span = Math.hypot(a[0]-b[0],a[1]-b[1]);
      zoomBy(pinch/span);
      pinch = span;
      return;
    }
    if (pointer?.id!==event.pointerId) return;
    field.angle -= (event.clientX-pointer.x)*.006;
    pointer.x = event.clientX;
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(name,event=>{
      touches.delete(event.pointerId);
      if (touches.size<2) pinch = 0;
      if (pointer?.id===event.pointerId) pointer=null;
    });
  }
  canvas.addEventListener('wheel',event=>{
    if (!event.ctrlKey && !event.altKey) return;
    event.preventDefault();
    zoomBy(event.deltaY>0 ? 1.06 : 1/1.06);
  },{passive:false});
  const skillButton = get('skill');
  let skillCharge = -1;
  if (query.has('listen')) {
    window.__audio = audio;
    window.__battle = ()=>({
      shots:game.shots.map(s=>s.type),
      flight:game.shots.map(s=>({type:s.type,p:+((game.time-s.time)/s.duration).toFixed(2)})),
      hp:game.hp, gold:game.gold, wave:game.wave,
      active:game.active, ended:game.ended, paused:game.paused,
      message:get('message').textContent, skill:get('skill').querySelector('.fab-label').textContent
    });
  }
  if (qaMode) {
    window.battleDiagnostics = ()=>({
      ...field.diagnostics(), state:structuredClone(game)
    });
    if (manual) window.advanceBattle = seconds => {
      for (let left=seconds;left>.00001;) {
        const dt = Math.min(left,.025);
        left -= dt;
        if (!game.paused && !game.ended) update(dt);
      }
      field.render(game,game.paused ? 0:Math.min(seconds,.05));
    };
  }
  let last = performance.now();
  const battleCovered = () => {
    const home = get('homeView');
    return !!home && !home.hidden || !!document.querySelector('dialog[open]');
  };
  function frame(now) {
    const dt = Math.min(.1, Math.max(0,(now-last)/1000))*game.speed;
    last = now;
    const covered = battleCovered();
    audio.ambience(game.active && !game.paused && !game.ended && !covered);
    if (!manual && !game.paused && !game.ended && !covered) update(dt);
    field.render(game,manual || game.paused || covered ? 0:dt);
    const charge = Math.round((1-game.skillCooldown/(20-game.quickSkill))*100);
    const inRange = heroDeployed('guan') && game.skillCooldown<=0 && !game.ended ? skillTargets().length : 0;
    const label = !heroDeployed('guan') ? '未上阵' : game.ended ? '结束' : game.skillCooldown>0 ? Math.ceil(game.skillCooldown)+' 秒' : inRange ? '斩 '+inRange : '待命';
    if (charge!==skillCharge || skillButton.dataset.label!==label) {
      skillCharge = charge;
      skillButton.dataset.label = label;
      skillButton.style.setProperty('--charge',charge+'%');
      skillButton.classList.toggle('ready',heroDeployed('guan') && charge>=100 && !game.ended);
      skillButton.classList.toggle('hot',inRange>=2);
      skillButton.querySelector('.fab-label').textContent = label;
      skillButton.setAttribute('aria-label', !heroDeployed('guan') ? '关羽尚未上阵' : inRange ? '青龙斩，圈内 '+inRange+' 名敌军' : '青龙斩，等敌军走进圈内');
    }
    const orderButton = get('order');
    const focusing = game.focusUntil>game.time;
    const waiting = pathEnemies().length;
    const orderLabel = game.ended ? '结束' : focusing ? '集火' : game.focusCooldown>0 ? Math.ceil(game.focusCooldown)+' 秒' : waiting ? '令 '+waiting : '待命';
    if (orderButton.dataset.label!==orderLabel) {
      orderButton.dataset.label = orderLabel;
      orderButton.disabled = game.focusCooldown>0 || game.ended || game.paused;
      orderButton.classList.toggle('ready', !game.ended && !focusing && game.focusCooldown<=0 && waiting>0);
      orderButton.classList.toggle('hot', focusing);
      orderButton.querySelector('.fab-label').textContent = orderLabel;
      orderButton.setAttribute('aria-label', focusing ? '集火令生效中' : waiting ? '集火令，路上 '+waiting+' 名敌军' : '集火令，等敌军出现');
    }
    for (const [i,button] of padButtons.entries()) {
      const tower = game.towers.find(t=>t.pad===i);
      if (!tower) continue;
      button.textContent = i===game.selectedPad && tower.cool>0.05 ? tower.cool.toFixed(1) : 'Lv.'+tower.level;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
main();
