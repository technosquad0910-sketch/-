/* All persistence: favorites, recents, best scores, per-game progress and settings. */
window.PZStore = (() => {
  const KEY = 'playzone:v1';
  const blank = () => ({ favorites: [], recent: [], best: {}, plays: {}, progress: {}, settings: { sound: true } });
  let data = blank();

  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function load() {
    data = blank();
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      if (!isObj(raw)) return;
      // accept only fields of the expected shape so a damaged save cannot break the site
      for (const k of Object.keys(data)) {
        if (Array.isArray(data[k]) && Array.isArray(raw[k])) data[k] = raw[k].filter(x => typeof x === 'string');
        else if (isObj(data[k]) && isObj(raw[k])) Object.assign(data[k], raw[k]);
      }
    } catch (e) { /* unreadable or unavailable storage: keep defaults */ }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* private mode / quota */ }
  }
  load();
  window.addEventListener('storage', e => { if (e.key === KEY) load(); });

  return {
    favorites: () => data.favorites.slice(),
    isFavorite: id => data.favorites.includes(id),
    toggleFavorite(id) {
      const on = !data.favorites.includes(id);
      data.favorites = on ? [...data.favorites, id] : data.favorites.filter(x => x !== id);
      save();
      return on;
    },
    recent: () => data.recent.slice(),
    addRecent(id) {
      data.recent = [id, ...data.recent.filter(x => x !== id)].slice(0, 6);
      save();
    },
    plays: id => data.plays[id] || 0,
    countPlay(id) { data.plays[id] = (data.plays[id] || 0) + 1; save(); },
    best: id => Number(data.best[id]) || 0,
    /** Returns true when the score beats the stored record. */
    submitScore(id, score) {
      score = Math.floor(score);
      if (!(score > this.best(id))) return false;
      data.best[id] = score;
      save();
      return true;
    },
    progress: id => ({ ...(data.progress[id] || {}) }),
    saveProgress(id, patch) {
      data.progress[id] = { ...(data.progress[id] || {}), ...patch };
      save();
    },
    sound: () => data.settings.sound !== false,
    setSound(on) { data.settings.sound = !!on; save(); },
    reload: load
  };
})();
