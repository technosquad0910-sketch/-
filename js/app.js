/* Pages, routing, search, favorites and the game page. */
(() => {
  const view = document.getElementById('view');
  const searchInput = document.getElementById('searchInput');
  const byId = id => PZ.games.find(g => g.id === id);
  const CATEGORIES = { racing: 'Racing', action: 'Action', sports: 'Sports', puzzle: 'Puzzle', adventure: 'Adventure' };
  const FEATURED = ['drift', 'space-shooter', 'tower-defense'];
  const thumb = g => `assets/images/${g.id}.svg`;

  /* ---------- building blocks ---------- */
  function card(g) {
    const fav = PZStore.isFavorite(g.id);
    return `<article class="card" data-id="${g.id}">
      <button class="fav" type="button" data-fav="${g.id}" aria-pressed="${fav}" aria-label="Favorite ${g.title}">${fav ? '♥' : '♡'}</button>
      <a class="thumb" href="#/game/${g.id}" aria-label="Play ${g.title}"><img src="${thumb(g)}" alt="${g.title}" loading="lazy"><span class="play">▶</span></a>
      <a class="meta" href="#/game/${g.id}" tabindex="-1" style="display:block">
        <h3>${g.title}</h3>
        <span class="info"><span>${CATEGORIES[g.category]}</span><span class="rating">★ ${g.rating.toFixed(1)}</span></span>
      </a>
    </article>`;
  }
  function row(title, list, { id = '', cls = '', empty = 'No games here yet.' } = {}) {
    const body = list.length ? `<div class="grid ${cls}">${list.map(card).join('')}</div>` : `<div class="empty">${empty}</div>`;
    return `<section class="row"${id ? ` id="${id}"` : ''}><h2>${title}<small>${list.length} game${list.length === 1 ? '' : 's'}</small></h2>${body}</section>`;
  }
  function chips(active) {
    const items = [['all', 'All', '#/all'], ...Object.entries(CATEGORIES).map(([k, v]) => [k, v, `#/category/${k}`])];
    return `<nav class="chips" aria-label="Filter by category">${items.map(([k, label, href]) =>
      `<a href="${href}" class="${k === active ? 'active' : ''}">${label}</a>`).join('')}</nav>`;
  }
  const popular = () => [...PZ.games].sort((a, b) =>
    (b.rating + Math.min(PZStore.plays(b.id), 50) * .1) - (a.rating + Math.min(PZStore.plays(a.id), 50) * .1)).slice(0, 5);

  /* ---------- pages ---------- */
  function home() {
    const last = byId(PZStore.recent()[0]);
    const hero = last || byId('traffic-racer');
    return `
      <div class="hero">
        <img src="${thumb(hero)}" alt="">
        <div>
          <span class="badge">${last ? 'Jump back in' : 'Game of the week'}</span>
          <h1>${hero.title}</h1>
          <p>${hero.blurb}</p>
          <a class="btn primary" href="#/game/${hero.id}">▶ Play now</a>
          <a class="btn" href="#/all">Browse all games</a>
        </div>
      </div>
      ${chips('')}
      ${row('Featured games', FEATURED.map(byId), { id: 'featured', cls: 'featured' })}
      ${row('Popular games', popular(), { id: 'popular' })}
      ${row('Recently played', PZStore.recent().map(byId).filter(Boolean), { id: 'recent', empty: 'Games you open will show up here.' })}
      ${row('All games', PZ.games, { id: 'all' })}`;
  }
  const allPage = () => chips('all') + row('All games', PZ.games);
  const categoryPage = key => chips(key) + row(`${CATEGORIES[key]} games`, PZ.games.filter(g => g.category === key));
  const favoritesPage = () => row('Your favorites', PZStore.favorites().map(byId).filter(Boolean),
    { empty: 'No favorites yet. Press ♡ on any game card to keep it here.' });

  function searchPage(query, scope) {
    const q = query.toLowerCase();
    const list = PZ.games.filter(g => `${g.title} ${CATEGORIES[g.category]} ${g.blurb}`.toLowerCase().includes(q));
    const safe = query.replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
    return chips(scope) + row(`Results for “${safe}”`, list, { empty: 'No game matches your search.' });
  }

  function gamePage(g) {
    const fav = PZStore.isFavorite(g.id);
    const related = [...PZ.games.filter(o => o !== g && o.category === g.category),
      ...PZ.games.filter(o => o !== g && o.category !== g.category).sort((a, b) => b.rating - a.rating)].slice(0, 4);
    return `
      <div class="game-head">
        <a href="#/" class="btn small">← Back</a>
        <div><h1>${g.title}</h1><p><a href="#/category/${g.category}">${CATEGORIES[g.category]}</a> · <span class="rating">★ ${g.rating.toFixed(1)}</span></p></div>
        <button type="button" class="btn small" id="favBtn" data-fav="${g.id}" data-label="1" aria-pressed="${fav}">${fav ? '♥ In favorites' : '♡ Add to favorites'}</button>
      </div>
      <div class="game-layout">
        <div class="shell" id="shell">
          <div class="stage" id="stage"></div>
          <div class="touchbar" id="touchbar"></div>
          <div class="toolbar">
            <button type="button" class="btn small" id="pauseBtn">⏸ Pause</button>
            <button type="button" class="btn small" id="restartBtn">↻ Restart</button>
            <button type="button" class="btn small" id="soundBtn"></button>
            <button type="button" class="btn small" id="fullBtn">⛶ Fullscreen</button>
          </div>
        </div>
        <aside class="game-side">
          <div class="box best"><span>Best score</span><strong id="bestScore">${PZStore.best(g.id)}</strong></div>
          <div class="box"><h2>How to play</h2><ul>${g.instructions.map(i => `<li>${i}</li>`).join('')}</ul>
            <p class="keys"><kbd>P</kbd> pause · <kbd>R</kbd> restart · <kbd>M</kbd> sound · <kbd>F</kbd> fullscreen</p></div>
        </aside>
      </div>
      ${row('Related games', related, { id: 'related' })}`;
  }

  /* ---------- sound & fullscreen ---------- */
  function syncSound() {
    const on = PZStore.sound();
    document.getElementById('globalSound').textContent = on ? '🔊' : '🔇';
    const b = document.getElementById('soundBtn');
    if (b) b.textContent = on ? '🔊 Sound on' : '🔇 Sound off';
  }
  function toggleSound() {
    PZStore.setSound(!PZStore.sound());
    if (!PZStore.sound()) PZAudio.silence(); else PZAudio.play('click');
    syncSound();
  }
  function toggleFullscreen() {
    const shell = document.getElementById('shell');
    if (!shell) return;
    if (document.fullscreenElement) return document.exitFullscreen();
    if (shell.classList.contains('pseudo-fs')) return shell.classList.remove('pseudo-fs');
    const fallback = () => shell.classList.add('pseudo-fs'); // e.g. iPhone Safari or a sandboxed frame
    if (!shell.requestFullscreen) return fallback();
    shell.requestFullscreen().catch(fallback);
  }
  document.addEventListener('fullscreenchange', () => {
    const b = document.getElementById('fullBtn');
    if (b) b.textContent = document.fullscreenElement ? '⤢ Exit fullscreen' : '⛶ Fullscreen';
    if (PZ.host) PZ.host.fit();
  });

  /* ---------- router ---------- */
  function parseRoute() {
    const [, a, b] = location.hash.split('/');
    if (a === 'game' && byId(b)) return { page: 'game', id: b, nav: byId(b).category };
    if (a === 'category' && CATEGORIES[b]) return { page: 'category', id: b, nav: b };
    if (a === 'all') return { page: 'all', nav: 'all' };
    if (a === 'favorites') return { page: 'favorites', nav: 'favorites' };
    return { page: 'home', nav: 'home' };
  }

  function render() {
    const route = parseRoute();
    const query = searchInput.value.trim();
    if (PZ.host) { PZ.host.destroy(); PZ.host = null; }

    document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === route.nav));
    document.getElementById('favCount').textContent = PZStore.favorites().length;
    document.body.classList.remove('menu-open');

    if (route.page === 'game') {
      const g = byId(route.id);
      PZStore.addRecent(g.id);
      view.innerHTML = gamePage(g);
      mountGame(g);
    } else if (query) {
      const scope = route.page === 'category' ? route.id : 'all';
      view.innerHTML = searchPage(query, scope);
    } else {
      view.innerHTML = { home, all: allPage, favorites: favoritesPage, category: () => categoryPage(route.id) }[route.page]();
    }
    document.title = route.page === 'game' ? `${byId(route.id).title} — PLAYZONE` : 'PLAYZONE — Free Browser Games';
    syncSound();
  }

  function mountGame(g) {
    const pauseBtn = document.getElementById('pauseBtn');
    PZ.host = new PZ.GameHost(g, document.getElementById('stage'), document.getElementById('touchbar'), {
      onSound: toggleSound,
      onFullscreen: toggleFullscreen,
      onChange: state => {
        pauseBtn.textContent = state === 'paused' ? '▶ Resume' : '⏸ Pause';
        pauseBtn.disabled = state !== 'playing' && state !== 'paused';
        document.getElementById('bestScore').textContent = PZStore.best(g.id);
      }
    });
    pauseBtn.disabled = true;
    const bind = (id, fn) => document.getElementById(id).addEventListener('click', e => { e.currentTarget.blur(); fn(); });
    bind('pauseBtn', () => PZ.host.togglePause());
    bind('restartBtn', () => PZ.host.start());
    bind('soundBtn', toggleSound);
    bind('fullBtn', toggleFullscreen);
  }

  /* ---------- global events ---------- */
  document.addEventListener('click', e => {
    const fav = e.target.closest('[data-fav]');
    if (!fav) return;
    const id = fav.dataset.fav;
    const on = PZStore.toggleFavorite(id);
    PZAudio.play('click');
    document.getElementById('favCount').textContent = PZStore.favorites().length;
    for (const b of document.querySelectorAll(`[data-fav="${id}"]`)) {
      b.setAttribute('aria-pressed', on);
      b.textContent = b.dataset.label ? (on ? '♥ In favorites' : '♡ Add to favorites') : (on ? '♥' : '♡');
    }
    fav.blur();
    if (parseRoute().page === 'favorites') render();
  });

  searchInput.addEventListener('input', () => {
    if (parseRoute().page === 'game' && searchInput.value.trim()) location.hash = '#/all';
    else render();
  });
  searchInput.addEventListener('keydown', e => { if (e.key === 'Escape') { searchInput.value = ''; render(); } });

  // choosing a navigation link leaves search mode
  document.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#/"]');
    if (!link || !searchInput.value) return;
    searchInput.value = '';
    if (link.getAttribute('href') === (location.hash || '#/')) render();
  });

  const menuBtn = document.getElementById('menuBtn');
  menuBtn.addEventListener('click', () => {
    menuBtn.setAttribute('aria-expanded', document.body.classList.toggle('menu-open'));
  });
  document.getElementById('scrim').addEventListener('click', () => document.body.classList.remove('menu-open'));
  document.getElementById('sidebar').addEventListener('click', e => { if (e.target.closest('a')) document.body.classList.remove('menu-open'); });
  document.getElementById('globalSound').addEventListener('click', e => { e.currentTarget.blur(); toggleSound(); });

  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
  render();
})();
