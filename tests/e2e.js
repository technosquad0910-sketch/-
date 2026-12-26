/*
 * End-to-end test in a real Chrome: site features, every game's controls and screens,
 * and bots that play each game. Run:  node tests/e2e.js
 * Needs playwright-core (npm i -D playwright-core), or set PW_PATH to an existing copy.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PW_PATH || 'playwright-core');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = process.env.SHOTS || path.join(ROOT, 'tests', 'screenshots');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };

const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'text/plain' });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/index.html`;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', r => r.failure().errorText !== 'net::ERR_ABORTED' && errors.push('request failed ' + r.url()));
  page.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });

  const go = async hash => { await page.goto(url + hash); await page.waitForTimeout(150); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const state = () => ev(() => PZ.host.state);

  /* ---------- site ---------- */
  await go('');
  check('home: 10 games in All games', await page.locator('#all .card').count() === 10);
  check('home: featured, popular, recent sections', await page.locator('#featured .card').count() === 3 && await page.locator('#popular .card').count() === 5 && await page.locator('#recent').count() === 1);
  check('home: every thumbnail loads', await ev(async () => (await Promise.all([...document.images].map(i => i.decode().then(() => i.naturalWidth > 0, () => false)))).every(Boolean)));
  await page.screenshot({ path: path.join(SHOTS, 'home.png') });

  await page.fill('#searchInput', 'snake');
  check('search: finds Snake', await page.locator('#view .card').count() === 1);
  await page.fill('#searchInput', 'zzzz<img>');
  check('search: empty result message, markup escaped', await page.locator('.empty').count() === 1 && await page.locator('.row h2 img').count() === 0);
  await page.fill('#searchInput', '');
  check('search: clearing returns home', await page.locator('.hero').count() === 1);

  const expected = { racing: 2, action: 2, sports: 2, puzzle: 2, adventure: 2 };
  for (const [cat, n] of Object.entries(expected)) {
    await page.click(`#sidebar a[data-nav="${cat}"]`);
    await page.waitForTimeout(200);
    check(`category ${cat}: ${n} games`, await page.locator('#view .card').count() === n);
  }
  await page.click('#sidebar a[data-nav="all"]');
  await page.waitForTimeout(200);
  await page.click('.card[data-id="drift"] .fav');
  await page.click('.card[data-id="snake"] .fav');
  await page.click('#sidebar a[data-nav="favorites"]');
  await page.waitForTimeout(200);
  check('favorites: two saved', await page.locator('#view .card').count() === 2);
  await page.reload();
  check('favorites: survive reload', await page.locator('#view .card').count() === 2 && await page.locator('#favCount').textContent() === '2');
  await page.click('.card[data-id="snake"] .fav');
  check('favorites: removal updates the page', await page.locator('#view .card').count() === 1);
  await page.click('#globalSound');
  await page.reload();
  check('sound setting persists', await page.locator('#globalSound').textContent() === '🔇');
  await page.click('#globalSound');
  await ev(() => localStorage.setItem('playzone:v1', '{broken'));
  await page.reload();
  check('damaged save data does not break the site', await page.locator('#view').textContent().then(t => t.length > 10));

  /* ---------- shared controls on every game ---------- */
  const ids = await ev(() => PZ.games.map(g => g.id));
  for (const id of ids) {
    const before = errors.length;
    await go(`#/game/${id}`);
    const title = await ev(i => PZ.games.find(g => g.id === i).title, id);
    check(`${title}: start screen`, await state() === 'start' && await page.locator('.overlay .btn.primary').isVisible());
    await page.click('.overlay .btn.primary');
    check(`${title}: Play starts`, await state() === 'playing' && !(await page.locator('.overlay').isVisible()));
    await page.waitForTimeout(700);
    check(`${title}: canvas is drawing`, await ev(() => {
      const d = PZ.host.ctx.getImageData(0, 0, 960, 600).data, seen = new Set();
      for (let i = 0; i < d.length; i += 4 * 997) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
      return seen.size > 5;
    }));
    await page.screenshot({ path: path.join(SHOTS, `${id}.png`) });
    await page.keyboard.press('KeyP');
    check(`${title}: P pauses`, await state() === 'paused');
    const frozen = await ev(() => { const a = JSON.stringify(PZ.host.game.state); PZ.host.advance(1); return a === JSON.stringify(PZ.host.game.state); });
    check(`${title}: nothing moves while paused`, frozen);
    await page.click('.overlay .btn.primary');
    check(`${title}: Resume button`, await state() === 'playing');
    await page.click('#pauseBtn');
    check(`${title}: toolbar pause`, await state() === 'paused');
    await page.click('#pauseBtn');
    await page.click('#restartBtn');
    check(`${title}: Restart button`, await state() === 'playing');
    await page.keyboard.press('KeyR');
    check(`${title}: R restarts`, await state() === 'playing');
    await page.click('#soundBtn');
    const off = (await page.locator('#soundBtn').textContent()).includes('off');
    await page.keyboard.press('KeyM');
    check(`${title}: sound toggle button and M`, off && (await page.locator('#soundBtn').textContent()).includes('on'));
    await page.click('#fullBtn');
    await page.waitForTimeout(350);
    const full = await ev(() => !!document.fullscreenElement || document.getElementById('shell').classList.contains('pseudo-fs'));
    await page.click('#fullBtn');
    await page.waitForTimeout(350);
    check(`${title}: fullscreen enters and leaves`, full && await ev(() => !document.fullscreenElement && !document.getElementById('shell').classList.contains('pseudo-fs')));
    check(`${title}: instructions, best score, related games`, await page.locator('.box li').count() >= 3 && await page.locator('#bestScore').count() === 1 && await page.locator('#related .card').count() === 4);
    check(`${title}: no console errors`, errors.length === before, errors.slice(before).join(' | '));
  }

  /* ---------- gameplay ---------- */
  await ev(() => localStorage.clear());
  await page.reload();
  const open = async (id, options) => {
    await go(`#/game/${id}`);
    await ev(o => { PZStore.setSound(false); Object.assign(PZ.host.options, o || {}); PZ.host.start(); }, options);
  };
  const overScreen = async name => {
    check(`${name}: game-over screen`, await state() === 'over' && await page.locator('.overlay .btn.primary').isVisible());
    const best = await ev(() => PZStore.best(PZ.host.def.id));
    const score = await ev(() => PZ.host.score);
    check(`${name}: best score saved`, score === 0 || best >= score, `score ${score}, best ${best}`);
    await page.click('.overlay .btn.primary');
    check(`${name}: Play again`, await state() === 'playing' && await ev(() => PZ.host.score) === 0);
  };

  // Traffic Racer: a lane-picking bot, then sit still until it crashes out
  await open('traffic-racer');
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(250); await page.keyboard.up('ArrowRight');
  check('Traffic: keyboard steers', await ev(() => PZ.host.game.state.px > .1));
  const traffic = await ev(() => {
    const h = PZ.host, lanes = [-.62, 0, .62];
    h.start();
    for (let f = 0; f < 60 * 60 && h.state === 'playing'; f++) {
      const s = h.game.state;
      const free = l => Math.min(99, ...s.cars.filter(c => c.x === l && c.z > .9).map(c => c.z));
      const goal = lanes.reduce((a, b) => free(b) - Math.abs(b - s.px) * .8 > free(a) - Math.abs(a - s.px) * .8 ? b : a);
      h.keys.clear(); h.keys.add('ArrowUp');
      if (goal - s.px > .06) h.keys.add('ArrowRight'); else if (s.px - goal > .06) h.keys.add('ArrowLeft');
      h.step(1 / 60);
    }
    return { dist: h.game.state.dist, lives: h.game.state.lives, score: h.score };
  });
  check('Traffic: a simple bot drives 60 s (road is passable)', traffic.dist > 1500, JSON.stringify(traffic));
  await ev(() => { const h = PZ.host; h.keys.clear(); if (h.state !== 'playing') h.start(); for (let i = 0; i < 300 && h.state === 'playing'; i++) h.advance(1); });
  await overScreen('Traffic');

  // Zombie Survival
  await open('zombie-survival');
  await page.keyboard.down('KeyD'); await page.waitForTimeout(250); await page.keyboard.up('KeyD');
  check('Zombie: WASD moves', await ev(() => PZ.host.game.state.p.x > 500));
  const zombie = await ev(() => {
    const h = PZ.host; h.start();
    for (let f = 0; f < 60 * 75 && h.state === 'playing'; f++) {
      const s = h.game.state, a = f / 90;
      h.keys.clear(); h.keys.add('Space');
      const tx = 480 + Math.cos(a) * 140, ty = 300 + Math.sin(a) * 110;
      if (tx > s.p.x + 5) h.keys.add('KeyD'); if (tx < s.p.x - 5) h.keys.add('KeyA');
      if (ty > s.p.y + 5) h.keys.add('KeyS'); if (ty < s.p.y - 5) h.keys.add('KeyW');
      h.step(1 / 60);
    }
    return { wave: h.game.state.wave, kills: h.game.state.kills, hp: h.game.state.p.hp };
  });
  check('Zombie: shooting kills and waves advance', zombie.kills > 20 && zombie.wave >= 3, JSON.stringify(zombie));
  await ev(() => { const h = PZ.host; h.keys.clear(); for (let i = 0; i < 400 && h.state === 'playing'; i++) h.advance(1); });
  await overScreen('Zombie');

  // Basketball: find scoring keyboard shots, then drag-shoot with the mouse
  await open('basketball');
  const ball = await ev(() => {
    const h = PZ.host, g = h.game;
    const attempt = (angle, power) => {
      h.start(); g.state.angle = angle; g.state.power = power;
      h.press('Space'); h.lift('Space'); h.advance(3.5);
      return g.state.made === 1;
    };
    let found = null, n = 0;
    for (let a = 40; a <= 70; a += 3) for (let p = 60; p <= 100; p += 2) if (attempt(a, p)) { n++; found = found || [a, p]; }
    return { found, n };
  });
  check('Basketball: shots can score', ball.found, JSON.stringify(ball));
  const box = await page.locator('.stage canvas').boundingBox();
  const at = (x, y) => [box.x + x * box.width / 960, box.y + y * box.height / 600];
  await ev(() => PZ.host.start());
  await page.mouse.move(...at(400, 300)); await page.mouse.down(); await page.mouse.move(...at(320, 410)); await page.mouse.up();
  check('Basketball: mouse drag releases the ball', await ev(() => PZ.host.game.state.ball.live));
  await ev(() => { const h = PZ.host; for (let i = 0; i < 12 && h.state === 'playing'; i++) { h.game.shoot(-100, -100); h.advance(6); } });
  await overScreen('Basketball');

  // Block Puzzle: drag with the mouse, then a greedy bot until no moves remain
  await open('block-puzzle');
  const bbox = await page.locator('.stage canvas').boundingBox();
  const bat = (x, y) => [bbox.x + x * bbox.width / 960, bbox.y + y * bbox.height / 600];
  await page.mouse.move(...bat(800, 130)); await page.mouse.down(); await page.mouse.move(...bat(200, 200), { steps: 5 }); await page.mouse.up();
  check('Block: drag and drop places a piece', await ev(() => PZ.host.game.state.tray.filter(Boolean).length === 2 && PZ.host.score > 0));
  const saved = await ev(() => ({ score: PZ.host.score, board: JSON.stringify(PZ.host.game.state.board) }));
  await page.reload();
  await ev(() => PZ.host.start());
  check('Block: saved board resumes after reload', await ev(s => PZ.host.score === s.score && JSON.stringify(PZ.host.game.state.board) === s.board, saved));
  await page.keyboard.press('Digit2'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Space');
  check('Block: keyboard placement', await ev(s => PZ.host.score > s.score, saved));
  const block = await ev(() => {
    const h = PZ.host, g = h.game; let moves = 0;
    h.start();
    while (h.state === 'playing' && moves < 800) {
      let done = false;
      for (let i = 0; i < 3 && !done; i++) for (let y = 9; y >= 0 && !done; y--) for (let x = 0; x < 10 && !done; x++) {
        const p = g.state.tray[i];
        if (!p) break;
        const cells = p.shape.split('|').flatMap((r, cy) => [...r].map((ch, cx) => ch === '#' ? [cx, cy] : null).filter(Boolean));
        if (cells.every(([cx, cy]) => x + cx < 10 && y + cy < 10 && !g.state.board[y + cy][x + cx])) done = g.place(i, x, y);
      }
      if (!done) break;
      moves++;
    }
    return { moves, lines: g.state.lines, state: h.state };
  });
  check('Block: lines clear and game over is detected', block.lines > 0 && block.state === 'over', JSON.stringify(block));
  await overScreen('Block');

  // Snake
  await open('snake', { theme: 'ice' });
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(400);
  check('Snake: arrows turn', await ev(() => PZ.host.game.state.dir[1] === 1));
  const snake = await ev(() => {
    const h = PZ.host; h.start();
    const names = [['ArrowUp', 0, -1], ['ArrowDown', 0, 1], ['ArrowLeft', -1, 0], ['ArrowRight', 1, 0]];
    for (let f = 0; f < 60 * 90 && h.state === 'playing' && h.game.state.eaten < 13; f++) {
      const s = h.game.state, head = s.body[0];
      if (!s.queue.length) {
        const safe = ([, dx, dy]) => { const x = head.x + dx, y = head.y + dy; return x >= 0 && y >= 0 && x < 32 && y < 20 && !s.body.some(b => b.x === x && b.y === y) && !s.rocks.some(b => b.x === x && b.y === y) && !(dx === -s.dir[0] && dy === -s.dir[1]); };
        const best = names.filter(safe).sort((a, b) => (Math.abs(head.x + a[1] - s.food.x) + Math.abs(head.y + a[2] - s.food.y)) - (Math.abs(head.x + b[1] - s.food.x) + Math.abs(head.y + b[2] - s.food.y)))[0];
        if (best && (best[1] !== s.dir[0] || best[2] !== s.dir[1])) h.press(best[0]), h.lift(best[0]);
      }
      h.step(1 / 60);
    }
    return { eaten: h.game.state.eaten, rocks: h.game.state.rocks.length, len: h.game.state.body.length };
  });
  check('Snake: eating grows it and adds hazards', snake.eaten >= 8 && snake.rocks >= 2 && snake.len > 10, JSON.stringify(snake));
  await ev(() => { const h = PZ.host; if (h.state === 'playing') h.advance(20); });
  await overScreen('Snake');
  await page.reload();
  await page.click('.opt[data-value="ice"]');
  await page.reload();
  check('Snake: chosen theme is remembered', await page.locator('.opt[aria-pressed="true"]').textContent() === 'Ice');

  // Penalty
  await open('penalty');
  await page.keyboard.down('Space'); await page.waitForTimeout(400); await page.keyboard.up('Space');
  check('Penalty: Space charges and shoots', await ev(() => PZ.host.game.state.phase !== 'aim'));
  const pen = await ev(() => {
    const h = PZ.host, g = h.game; let kicks = 0, goals = 0;
    for (let n = 0; n < 200; n++) {
      h.start();
      g.state.aim = { x: n % 2 ? 250 : 710, y: 170 };
      g.pointerdown(g.state.aim); g.state.power = .72; g.pointerup();
      h.advance(1.2); kicks++; goals += g.state.total;
    }
    return { rate: goals / kicks };
  });
  check('Penalty: corner shots usually but not always score', pen.rate > .35 && pen.rate < .95, JSON.stringify(pen));
  await ev(() => { const h = PZ.host, g = h.game; h.start(); for (let i = 0; i < 5 && h.state === 'playing'; i++) { g.pointerdown({ x: 180, y: 120 }); g.state.power = 1; g.state.aim = { x: 180, y: 110 }; g.pointerup(); h.advance(3); } });
  await overScreen('Penalty');

  // Drift: a path-following driver must be able to beat the clock in every car on every track
  await open('drift');
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(500); await page.keyboard.up('ArrowUp');
  check('Drift: throttle moves the car', await ev(() => Math.hypot(PZ.host.game.state.vx, PZ.host.game.state.vy) > 50));
  const drift = await ev(() => {
    const h = PZ.host, out = [];
    for (const track of ['harbor', 'canyon', 'frost']) for (const car of ['falcon', 'viper', 'mule']) {
      Object.assign(h.options, { track, car }); h.start();
      const g = h.game, path = g.path, n = path.length;
      let gap = Infinity; // the road must never overlap another part of itself
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.min(j - i, n - j + i) > 28) gap = Math.min(gap, Math.hypot(path[i].x - path[j].x, path[i].y - path[j].y));
      let offFrames = 0, frames = 0;
      while (h.state === 'playing' && g.state.lap <= 3 && frames < 60 * 150) {
        const s = g.state, target = path[(s.index + 9) % n], far = path[(s.index + 22) % n];
        const diff = a => Math.atan2(Math.sin(a - s.a), Math.cos(a - s.a));
        const d = diff(Math.atan2(target.y - s.y, target.x - s.x)), bendAhead = Math.abs(diff(Math.atan2(far.y - s.y, far.x - s.x)));
        h.keys.clear();
        if (d > .05) h.keys.add('ArrowRight'); if (d < -.05) h.keys.add('ArrowLeft');
        const speed = Math.hypot(s.vx, s.vy);
        if (speed < (bendAhead > .9 ? 230 : bendAhead > .5 ? 310 : 500)) h.keys.add('ArrowUp'); else if (bendAhead > .9) h.keys.add('ArrowDown');
        h.step(1 / 60); frames++; offFrames += s.off;
      }
      out.push({ track, car, laps: g.state.lap - 1, best: +(g.state.best || 0).toFixed(1), off: +(offFrames / frames).toFixed(2), gap: Math.round(gap) });
    }
    return out;
  });
  console.log(drift.map(d => JSON.stringify(d)).join('\n'));
  check('Drift: three laps achievable in every car on every track', drift.every(d => d.laps >= 3));
  check('Drift: tracks never overlap themselves', drift.every(d => d.gap > 200));
  const driftScore = await ev(() => {
    const h = PZ.host; Object.assign(h.options, { track: 'harbor', car: 'viper' }); h.start();
    const g = h.game, path = g.path;
    let top = 0;
    for (let f = 0; f < 60 * 12 && h.state === 'playing'; f++) {
      const s = g.state, t = path[(s.index + 10) % path.length];
      const d = Math.atan2(Math.sin(Math.atan2(t.y - s.y, t.x - s.x) - s.a), Math.cos(Math.atan2(t.y - s.y, t.x - s.x) - s.a));
      h.keys.clear();
      if (Math.hypot(s.vx, s.vy) < 340) h.keys.add('ArrowUp');
      if (d > .05) h.keys.add('ArrowRight'); if (d < -.05) h.keys.add('ArrowLeft');
      if (Math.abs(d) > .22) h.keys.add('Space');
      h.step(1 / 60);
      top = Math.max(top, s.pending);
    }
    const before = h.score;
    h.keys.clear(); h.advance(.7); // straighten up: the slide is banked
    return { longestSlide: Math.round(top), banked: h.score - before };
  });
  check('Drift: handbrake slide earns points', driftScore.longestSlide > 40 && driftScore.banked > 0, JSON.stringify(driftScore));
  check('Drift: best lap time stored', await ev(() => PZStore.progress('drift').laps.harbor > 0));
  await ev(() => { const h = PZ.host; h.keys.clear(); h.advance(80); });
  await overScreen('Drift');

  // Tower Defense: scripted builder
  await open('tower-defense');
  const tbox = await page.locator('.stage canvas').boundingBox();
  const tat = (x, y) => [tbox.x + x * tbox.width / 960, tbox.y + y * tbox.height / 600];
  await page.mouse.click(...tat(150, 150));
  check('Tower: click builds a tower', await ev(() => PZ.host.game.state.towers.length === 1 && PZ.host.game.state.coins === 140));
  await page.mouse.click(...tat(150, 150)); await page.keyboard.press('KeyU');
  check('Tower: upgrade', await ev(() => PZ.host.game.state.towers[0].level === 2));
  await page.keyboard.press('KeyX');
  check('Tower: sell', await ev(() => PZ.host.game.state.towers.length === 0));
  const td = await ev(() => {
    const h = PZ.host, g = h.game; h.start();
    const plan = [[2, 2, 'gunner'], [4, 2, 'gunner'], [4, 5, 'cannon'], [2, 4, 'frost'], [5, 5, 'gunner'], [7, 3, 'cannon'], [5, 3, 'sniper'], [9, 3, 'gunner'], [11, 6, 'cannon'], [9, 6, 'frost'], [12, 6, 'gunner'], [12, 4, 'sniper'], [14, 4, 'cannon'], [9, 4, 'sniper'], [5, 4, 'cannon'], [14, 2, 'gunner']];
    let next = 0;
    for (let t = 0; t < 900 && h.state === 'playing' && g.state.wave < 16; t++) {
      for (;;) {
        const s = g.state;
        if (next < plan.length) { const [x, y, k] = plan[next]; s.build = k; if (g.build(x, y)) { next++; continue; } }
        else { const up = s.towers.find(o => o.level < 3); if (up) { const before = s.coins; s.sel = up; g.keydown('KeyU'); s.sel = null; if (s.coins < before) continue; } }
        break;
      }
      h.advance(1);
    }
    return { wave: g.state.wave, base: g.state.base, towers: g.state.towers.length, state: h.state };
  });
  check('Tower: a sensible build survives 10+ waves', td.wave >= 10, JSON.stringify(td));
  await ev(() => { const h = PZ.host; if (h.state !== 'playing') h.start(); h.game.state.towers = []; h.game.state.coins = 0; for (let i = 0; i < 600 && h.state === 'playing'; i++) h.advance(1); });
  await overScreen('Tower');

  // Red Ball: search the real physics for a way to finish every level
  await open('red-ball');
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(400); await page.keyboard.up('ArrowRight');
  check('Red Ball: arrows roll', await ev(() => PZ.host.game.state.p.x > 130));
  await page.keyboard.down('Space'); await page.waitForTimeout(150);
  check('Red Ball: Space jumps', await ev(() => !PZ.host.game.state.p.ground));
  await page.keyboard.up('Space');
  for (let level = 1; level <= 5; level++) {
    const solved = await ev(level => {
      const h = PZ.host, g = h.game;
      h.options.level = String(level); h.start();
      const snap = () => structuredClone(g.state);
      const restore = s => Object.assign(g.state, structuredClone(s));
      const moving = g.state.map.movers.length > 0;
      const key = s => [Math.round(s.p.x / 14), Math.round(s.p.y / 14), Math.sign(Math.round(s.p.vx / 100)), Math.round(s.p.vy / 200), +s.p.ground, moving ? Math.floor(s.t * 3) % 30 : 0, s.spawn.x].join();
      const buckets = new Map(), seen = new Set();
      const push = node => { const k = Math.floor(node.p.x / 80); (buckets.get(k) || buckets.set(k, []).get(k)).push(node); };
      push(snap());
      let expanded = 0, far = 0;
      while (buckets.size && expanded < 40000) {
        // mostly extend the furthest state, sometimes backtrack
        const keys = [...buckets.keys()].sort((a, b) => b - a);
        const k = expanded % 4 === 3 ? keys[Math.floor(Math.random() * keys.length)] : keys[0];
        const list = buckets.get(k), node = list.pop();
        if (!list.length) buckets.delete(k);
        expanded++;
        for (const dir of [1, 0, -1]) for (const jump of [false, true]) {
          restore(node);
          h.keys.clear();
          if (dir) h.keys.add(dir > 0 ? 'ArrowRight' : 'ArrowLeft');
          if (jump) { h.keys.add('Space'); g.keydown('Space'); }
          const lives = g.state.lives;
          let dead = false;
          for (let f = 0; f < 7; f++) {
            g.update(1 / 60);
            if (h.state !== 'playing' || g.state.level !== level - 1) return { ok: g.state.lives >= lives, expanded };
            if (g.state.lives < lives) { dead = true; break; }
          }
          if (dead) continue;
          far = Math.max(far, g.state.p.x);
          const id = key(g.state);
          if (!seen.has(id)) { seen.add(id); push(snap()); }
        }
      }
      return { ok: false, expanded, farTile: Math.round(far / 40) };
    }, level);
    check(`Red Ball: level ${level} can be completed`, solved.ok, JSON.stringify(solved));
  }
  check('Red Ball: unlocked levels saved', await ev(() => PZStore.progress('red-ball').unlocked === 5));
  await ev(() => { const h = PZ.host; h.options.level = '1'; h.start(); for (let i = 0; i < 5; i++) { h.game.state.p.y = 900; h.advance(.1); } });
  await overScreen('Red Ball');

  // Space Shooter
  await open('space-shooter');
  const x0 = await ev(() => PZ.host.game.state.p.x);
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(250); await page.keyboard.up('ArrowLeft');
  check('Space: arrows fly', await ev(x => PZ.host.game.state.p.x < x, x0));
  const space = await ev(() => {
    const h = PZ.host; h.start(); let bossSeen = false, bossKilled = false;
    for (let f = 0; f < 60 * 150 && h.state === 'playing' && !bossKilled; f++) {
      const s = h.game.state;
      s.p.hp = 100; // invincible bot: this run only checks waves and the boss
      const target = s.boss || [...s.foes].sort((a, b) => b.y - a.y)[0];
      h.keys.clear(); h.keys.add('Space');
      if (target && target.x > s.p.x + 8) h.keys.add('ArrowRight'); else if (target && target.x < s.p.x - 8) h.keys.add('ArrowLeft');
      h.step(1 / 60);
      if (s.boss) bossSeen = true; else if (bossSeen) bossKilled = true;
    }
    return { wave: h.game.state.wave, kills: h.game.state.kills, bossSeen, bossKilled };
  });
  check('Space: waves, kills and a beatable boss', space.bossKilled && space.kills > 15, JSON.stringify(space));
  await ev(() => { const h = PZ.host; h.keys.clear(); for (let i = 0; i < 600 && h.state === 'playing'; i++) h.advance(1); });
  await overScreen('Space');

  const soundError = await ev(() => {
    PZStore.setSound(true);
    try {
      for (const n of ['click', 'shoot', 'hit', 'explode', 'coin', 'jump', 'bounce', 'swish', 'kick', 'place', 'clear', 'power', 'hurt', 'crash', 'win', 'lose', 'whistle']) PZAudio.play(n);
      PZAudio.engine(120); PZAudio.silence();
      return '';
    } catch (e) { return e.message; }
  });
  check('every sound effect plays without errors', !soundError, soundError);

  /* ---------- after play ---------- */
  await go('');
  check('recently played lists the last games', await page.locator('#recent .card').count() === 6 && await page.locator('#recent .card').first().getAttribute('data-id') === 'space-shooter');

  /* ---------- responsive ---------- */
  for (const [name, width, height] of [['mobile', 375, 740], ['tablet', 820, 1100], ['laptop', 1280, 720]]) {
    await page.setViewportSize({ width, height });
    for (const hash of ['', '#/all', '#/favorites', '#/game/drift']) {
      await go(hash);
      const over = await ev(() => document.documentElement.scrollWidth - window.innerWidth);
      check(`${name} ${hash || 'home'}: no sideways scroll`, over <= 0, over > 0 ? `${over}px` : '');
    }
    await page.screenshot({ path: path.join(SHOTS, `${name}-game.png`) });
    await go('');
    await page.screenshot({ path: path.join(SHOTS, `${name}-home.png`) });
  }
  const phone = await browser.newContext({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
  const mp = await phone.newPage();
  mp.on('pageerror', e => errors.push(e.message));
  await mp.goto(url);
  await mp.click('#menuBtn');
  await mp.waitForTimeout(350);
  check('mobile: menu opens', await mp.locator('#sidebar a[data-nav="puzzle"]').isVisible());
  await mp.click('#sidebar a[data-nav="puzzle"]');
  check('mobile: menu navigates and closes', await mp.locator('#view .card').count() === 2 && !(await mp.evaluate(() => document.body.classList.contains('menu-open'))));
  await mp.goto(url + '#/game/traffic-racer');
  await mp.tap('.overlay .btn.primary');
  check('mobile: touch buttons visible', await mp.locator('.touch-btn[data-code="ArrowLeft"]').isVisible());
  const b = await mp.locator('.touch-btn[data-code="ArrowLeft"]').boundingBox();
  await mp.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await mp.mouse.down(); await mp.waitForTimeout(300);
  check('mobile: holding a touch button steers', await mp.evaluate(() => PZ.host.game.state.px < -.1));
  await mp.mouse.up();
  await mp.screenshot({ path: path.join(SHOTS, 'phone-play.png') });

  check('no errors anywhere in the whole run', errors.length === 0, errors.slice(0, 5).join(' | '));
  await browser.close();
  server.close();
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
