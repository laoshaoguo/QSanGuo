const retreatTasks = [
  ['clears', '通关战役一关', 1, 25],
  ['kills', '击败敌军', 100, 20],
  ['skills', '命中敌军的青龙斩', 3, 15],
  ['upgrades', '升级军械', 5, 15],
  ['daily', '完成每日挑战', 1, 25]
];
const loginRewards = [[500, 0], [120, 2], [150, 4], [220, 2], [200, 5], [300, 5], [500, 8]];
const heroNames = ['刘备', '关羽', '张飞'];
const chestRewards = [[30, 120, 2], [60, 220, 4], [100, 400, 7]];

export { retreatTasks, loginRewards, chestRewards, heroNames };

export function seasonPrize(rank) {
  if (!Number.isInteger(rank) || rank < 1) return null;
  if (rank <= 3) return { coins: 600, shards: 4 };
  if (rank <= 10) return { coins: 400, shards: 3 };
  if (rank <= 100) return { coins: 250, shards: 2 };
  return { coins: 120, shards: 1 };
}

export function createProgression(storage, key, today) {
  let memory;
  const fresh = () => ({
    coins: 0, shards: [0, 0, 0], loginDay: 0, lastClaim: '',
    heroes: heroNames.map(() => ({ level: 1, gear: 0, skill: 0 })),
    bestWave: 0, day: '', counts: {}, chests: []
  });
  function read() {
    let saved = memory;
    try { saved = JSON.parse(storage()?.getItem(key)) || memory; } catch {}
    const state = saved || fresh();
    const day = today();
    if (state.day !== day) Object.assign(state, { day, counts: {}, chests: [] });
    if (!Array.isArray(state.heroes) || state.heroes.length < 3) state.heroes = fresh().heroes;
    if (!Array.isArray(state.shards) || state.shards.length < 3) state.shards = [0, 0, 0];
    if (!Array.isArray(state.chests)) state.chests = [];
    if (!state.counts || typeof state.counts !== 'object') state.counts = {};
    return state;
  }
  function change(edit) {
    const state = read();
    if (!edit(state)) return false;
    memory = state;
    try { storage()?.setItem(key, JSON.stringify(state)); } catch {}
    return true;
  }
  const activity = state => retreatTasks.reduce((sum, [id, , target, points]) =>
    sum + ((state.counts[id] || 0) >= target ? points : 0), 0);
  function grant(state, coins, shards, hero) {
    state.coins += coins;
    state.shards[hero] += shards;
  }
  return {
    read, activity,
    track(id, amount = 1) {
      const task = retreatTasks.find(([name]) => name === id);
      if (!task) return;
      change(state => {
        const prior = state.counts[id] || 0;
        if (prior >= task[2]) return false;
        state.counts[id] = Math.min(task[2], prior + amount);
        return true;
      });
    },
    login() {
      return change(state => {
        if (state.lastClaim >= state.day || state.loginDay >= loginRewards.length) return false;
        grant(state, ...loginRewards[state.loginDay], state.loginDay % 3);
        state.loginDay++;
        state.lastClaim = state.day;
        return true;
      });
    },
    chest(index) {
      const reward = chestRewards[index];
      return change(state => {
        if (!reward || state.chests.includes(index) || activity(state) < reward[0]) return false;
        grant(state, reward[1], reward[2], index);
        state.chests.push(index);
        return true;
      });
    },
    upgrade(index, kind) {
      return change(state => {
        const hero = state.heroes[index];
        if (!hero) return false;
        if (kind === 'level' && hero.level < 10 && state.coins >= hero.level * 100) {
          state.coins -= hero.level * 100;
          hero.level++;
          return true;
        }
        if (kind === 'gear' && hero.gear < 3 && state.coins >= (hero.gear + 1) * 250) {
          state.coins -= (hero.gear + 1) * 250;
          hero.gear++;
          return true;
        }
        if (kind === 'skill' && hero.skill < 3 && state.shards[index] >= (hero.skill + 1) * 3) {
          state.shards[index] -= (hero.skill + 1) * 3;
          hero.skill++;
          return true;
        }
        return false;
      });
    },
    claimSeason(week, rank) {
      const prize = seasonPrize(rank);
      if (!prize || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return false;
      return change(state => {
        if (state.lastSeason && state.lastSeason >= week) return false;
        state.coins += prize.coins;
        state.shards = state.shards.map(amount => amount + prize.shards);
        state.lastSeason = week;
        return true;
      });
    },
    claimDaily(date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return false;
      let hero = -1;
      const ok = change(state => {
        if (state.dailyPaid === date) return false;
        if (!Array.isArray(state.shards) || state.shards.length < 3) state.shards = [0, 0, 0];
        const [year, month, day] = date.split('-').map(Number);
        hero = Math.floor(Date.UTC(year, month - 1, day) / 86400000) % 3;
        state.coins += 180;
        state.shards[hero] += 1;
        state.dailyPaid = date;
        return true;
      });
      return ok ? hero : false;
    },
    recordWave(wave) {
      change(state => {
        if (wave <= state.bestWave) return false;
        state.bestWave = wave;
        return true;
      });
    }
  };
}
