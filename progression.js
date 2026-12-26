const retreatTasks = [
  ['clears', '通关战役一关', 1, 25],
  ['kills', '击败敌军', 100, 20],
  ['skills', '命中敌军的青龙斩', 3, 15],
  ['upgrades', '升级军械', 5, 15],
  ['daily', '完成每日挑战', 1, 25]
];
const loginRewards = [[500,0],[120,2],[150,4],[220,2],[200,5],[300,5],[500,8]];
const heroNames = ['刘备','关羽','张飞'];
const chestRewards = [[30,120,2],[60,220,4],[100,400,7]];

export function seasonPrize(rank) {
  if (!Number.isInteger(rank) || rank < 1) return null;
  if (rank <= 3) return {coins:600, shards:4};
  if (rank <= 10) return {coins:400, shards:3};
  if (rank <= 100) return {coins:250, shards:2};
  return {coins:120, shards:1};
}

export function createProgression(storage, key, today) {
  let memory;
  const fresh = () => ({
    coins:0, shards:[0,0,0], loginDay:0, lastClaim:'',
    heroes:heroNames.map(()=>({level:1, gear:0, skill:0})),
    bestWave:0, day:'', counts:{}, chests:[]
  });
  function read() {
    let saved = memory;
    try { saved = JSON.parse(storage()?.getItem(key)) || memory; } catch {}
    const state = saved || fresh();
    const day = today();
    if (state.day !== day) Object.assign(state,{day,counts:{},chests:[]});
    return state;
  }
  function change(edit) {
    const state = read();
    if (!edit(state)) return false;
    memory = state;
    try { storage()?.setItem(key,JSON.stringify(state)); } catch {}
    return true;
  }
  const activity = state => retreatTasks.reduce((sum,[id,,target,points])=>
    sum + ((state.counts[id]||0)>=target ? points : 0),0);
  function grant(state, coins, shards, hero) {
    state.coins += coins;
    state.shards[hero] += shards;
  }
  return {
    read, activity,
    track(id, amount=1) {
      const task = retreatTasks.find(([name])=>name===id);
      if (!task) return;
      change(state=>{
        const prior = state.counts[id] || 0;
        if (prior >= task[2]) return false;
        state.counts[id] = Math.min(task[2],prior+amount);
        return true;
      });
    },
    login() {
      return change(state=>{
        if (state.lastClaim >= state.day || state.loginDay >= loginRewards.length) return false;
        grant(state,...loginRewards[state.loginDay],state.loginDay%3);
        state.loginDay++;
        state.lastClaim = state.day;
        return true;
      });
    },
    chest(index) {
      const reward = chestRewards[index];
      return change(state=>{
        if (!reward || state.chests.includes(index) || activity(state)<reward[0]) return false;
        grant(state,reward[1],reward[2],index);
        state.chests.push(index);
        return true;
      });
    },
    upgrade(index, kind) {
      return change(state=>{
        const hero = state.heroes[index];
        if (!hero) return false;
        if (kind==='level' && hero.level<10 && state.coins>=hero.level*100) {
          state.coins -= hero.level*100;
          hero.level++;
          return true;
        }
        if (kind==='gear' && hero.gear<3 && state.coins>=(hero.gear+1)*250) {
          state.coins -= (hero.gear+1)*250;
          hero.gear++;
          return true;
        }
        if (kind==='skill' && hero.skill<3 && state.shards[index]>=(hero.skill+1)*3) {
          state.shards[index] -= (hero.skill+1)*3;
          hero.skill++;
          return true;
        }
        return false;
      });
    },
    claimSeason(week,rank) {
      const prize=seasonPrize(rank);
      if(!prize || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return false;
      return change(state=>{
        if(state.lastSeason && state.lastSeason>=week) return false;
        state.coins+=prize.coins;
        state.shards=state.shards.map(amount=>amount+prize.shards);
        state.lastSeason=week;
        return true;
      });
    },
    claimDaily(date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date||''))) return false;
      let hero = -1;
      const ok = change(state=>{
        if (state.dailyPaid===date) return false;
        if (!Array.isArray(state.shards) || state.shards.length<3) state.shards=[0,0,0];
        const [year,month,day]=date.split('-').map(Number);
        hero = Math.floor(Date.UTC(year,month-1,day)/86400000)%3;
        state.coins += 180;
        state.shards[hero] += 1;
        state.dailyPaid = date;
        return true;
      });
      return ok ? hero : false;
    },
    recordWave(wave) {
      change(state=>{
        if (wave<=state.bestWave) return false;
        state.bestWave = wave;
        return true;
      });
    }
  };
}

export function mountProgression(progress, startEndless, onLogin) {
  const actions = document.getElementById('modeActions');
  actions.insertAdjacentHTML('beforeend','<button id="retreatBtn" type="button">⛺ 义军营地</button>');
  const dialog = document.createElement('dialog');
  dialog.id = 'retreatDialog';
  dialog.setAttribute('aria-labelledby','retreatTitle');
  dialog.innerHTML = '<div class="dialog-head"><form method="dialog" class="dialog-back"><button type="submit" aria-label="返回"><span aria-hidden="true">‹</span></button></form><h2 id="retreatTitle">义军营地</h2><span class="dialog-head-balance" aria-hidden="true"></span></div><div id="retreatContent"></div>';
  document.body.append(dialog);
  const content = dialog.querySelector('#retreatContent');
  function draw() {
    const state = progress.read();
    const points = progress.activity(state);
    content.innerHTML = `<div class="retreat-wallet"><span>军营铜钱</span><strong>🪙 ${state.coins}</strong></div>
      <section class="retreat-section">
        <div class="retreat-head"><h3>🗓️ 七日签到</h3><span class="retreat-tag">${state.loginDay} / 7 天</span></div>
        <p class="muted">每天领一档铜钱，并送 1 枚义军令。漏签保留进度。</p>
        <button data-action="login" ${state.lastClaim>=state.day||state.loginDay>=7?'disabled':''}>${state.loginDay>=7?'七日奖励领完':state.lastClaim===state.day?'今日已领':`领取第 ${state.loginDay+1} 天奖励 · 义军令 +1`}</button>
      </section>
      <section class="retreat-section">
        <div class="retreat-head"><h3>📋 每日任务</h3><span class="retreat-tag">${points} / 100 活跃</span></div>
        <div class="activity-bar" aria-hidden="true"><span style="width:${Math.min(100,points)}%"></span></div>
        <ul class="retreat-tasks">${retreatTasks.map(([id,label,target,score])=>{
          const cur=state.counts[id]||0, done=cur>=target;
          return `<li class="${done?'task-done':''}"><span>${done?'✅ ':'• '}${label}</span><span>${cur}/${target} · +${score}</span></li>`;
        }).join('')}</ul>
        <div class="chest-row">${chestRewards.map(([threshold],i)=>`<button data-action="chest" data-index="${i}" ${points<threshold||state.chests.includes(i)?'disabled':''}>${threshold} 活跃 · ${state.chests.includes(i)?'已领':'🎁 宝箱'}</button>`).join('')}</div>
      </section>
      <section class="retreat-section">
        <h3>⚔️ 武将养成</h3>
        <p class="muted">养成加成于下一局战役或无尽守城生效。</p>
        <div class="hero-upgrade-list">${state.heroes.map(({level,gear,skill},i)=>`<div class="hero-upgrade-card">
          <div class="hero-upgrade-info"><strong>${heroNames[i]}</strong><span>Lv.${level} · 装备 ${gear} · 技能 ${skill} · 碎片 ${state.shards[i]}</span></div>
          <div class="hero-upgrade-btns">
            <button data-action="level" data-index="${i}" ${level>=10||state.coins<level*100?'disabled':''}>${level>=10?'等级满':'升级 '+level*100+'铜钱'}</button>
            <button data-action="gear" data-index="${i}" ${gear>=3||state.coins<(gear+1)*250?'disabled':''}>${gear>=3?'装备满':'强化 '+(gear+1)*250+'铜钱'}</button>
            <button data-action="skill" data-index="${i}" ${skill>=3||state.shards[i]<(skill+1)*3?'disabled':''}>${skill>=3?'技能满':'技能 '+(skill+1)*3+'碎片'}</button>
          </div>
        </div>`).join('')}</div>
      </section>
      <section class="retreat-section retreat-endless">
        <div class="retreat-head"><h3>🔥 无尽守城</h3><span class="retreat-tag">纪录 ${state.bestWave} 波</span></div>
        <button data-action="endless" class="btn-primary">开始无尽守城</button>
      </section>`;
  }
  document.getElementById('retreatBtn').onclick = ()=>{
    draw();
    dialog.showModal();
  };
  content.onclick = event=>{
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled) return;
    const {action,index} = button.dataset;
    if (action==='endless') { if(startEndless()) dialog.close(); return; }
    if (action==='login') { if (progress.login()) onLogin?.(); }
    else if (action==='chest') progress.chest(Number(index));
    else progress.upgrade(Number(index),action);
    draw();
  };
}
