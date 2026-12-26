/* Tower Defense: build and upgrade four tower types along a winding road. */
PZ.register({
  id: 'tower-defense', title: 'Tower Defense', category: 'adventure', rating: 4.7,
  blurb: 'Build, upgrade and hold the road against wave after wave.',
  instructions: ['Pick a tower at the bottom (or press 1–4), then click a grass tile to build.',
    'Click a tower to upgrade (U) or sell it (X).', 'Press Next wave (N) to start early for a coin bonus.',
    'Gunner is cheap, Cannon hits groups, Frost slows, Sniper reaches far.',
    'Keyboard: arrows move the cursor, Space builds or selects. ×2 (Q) speeds up.'],
  touch: [],
  create(api) {
    const { W, H, util } = api;
    const { clamp, circle, rrect, text, dist } = util;
    const T = 60, COLS = 16, ROWS = 9;
    const WAY = [[-1, 1], [3, 1], [3, 6], [6, 6], [6, 2], [10, 2], [10, 7], [13, 7], [13, 3], [16, 3]];
    const centre = ([x, y]) => ({ x: x * T + T / 2, y: y * T + T / 2 });
    const ROAD = new Set();
    for (let i = 1; i < WAY.length; i++) {
      let [x, y] = WAY[i - 1];
      const [tx, ty] = WAY[i];
      for (;;) { ROAD.add(`${x},${y}`); if (x === tx && y === ty) break; x += Math.sign(tx - x); y += Math.sign(ty - y); }
    }
    const TOWERS = {
      gunner: { name: 'Gunner', cost: 50, dmg: 9, rate: .38, range: 135, color: '#22b8ff' },
      cannon: { name: 'Cannon', cost: 90, dmg: 24, rate: 1.25, range: 130, splash: 65, color: '#ff8a3d' },
      frost: { name: 'Frost', cost: 70, dmg: 4, rate: .8, range: 120, slow: 1.6, color: '#7df9ff' },
      sniper: { name: 'Sniper', cost: 130, dmg: 75, rate: 1.7, range: 270, color: '#b06bff' }
    };
    const KINDS = Object.keys(TOWERS);
    const BUTTONS = KINDS.map((k, i) => ({ id: k, x: 8 + i * 128, y: 546, w: 122, h: 48 }));
    const UP = { id: 'upgrade', x: 528, y: 546, w: 144, h: 48 }, SELL = { id: 'sell', x: 678, y: 546, w: 108, h: 48 };
    const NEXT = { id: 'next', x: 794, y: 546, w: 158, h: 48 }, FAST = { id: 'fast', x: 896, y: 8, w: 56, h: 34 };
    let s;

    const map = util.layer(W, H, c => {
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        c.fillStyle = (x + y) % 2 ? '#2c6b3d' : '#317544'; c.fillRect(x * T, y * T, T, T);
      }
      c.lineJoin = 'round'; c.lineCap = 'round';
      for (const [width, color] of [[52, '#7c5c38'], [42, '#c09a63']]) {
        c.strokeStyle = color; c.lineWidth = width; c.beginPath();
        WAY.map(centre).forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.stroke();
      }
      for (let i = 0; i < 150; i++) circle(c, (i * 331) % W, (i * 197) % 540, 2, 'rgba(255,255,255,.12)');
    });

    function reset() {
      s = { coins: 190, base: 20, wave: 0, towers: [], enemies: [], shots: [], queue: [], spawnT: 0, countdown: 15,
        build: 'gunner', sel: null, cursor: { x: 1, y: 2 }, hover: null, speed: 1, kills: 0, t: 0, keyboard: false };
    }

    const tile = (x, y) => s.towers.find(t => t.gx === x && t.gy === y);
    const buildable = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && !ROAD.has(`${x},${y}`) && !tile(x, y);
    const upgradeCost = t => Math.round(TOWERS[t.kind].cost * .8 * t.level);

    function build(x, y) {
      const spec = TOWERS[s.build];
      if (!buildable(x, y)) return false;
      if (s.coins < spec.cost) { api.float(x * T + 30, y * T + 10, 'Not enough coins', '#ff6b81', 18); api.sfx('hit'); return false; }
      s.coins -= spec.cost;
      s.towers.push({ gx: x, gy: y, x: x * T + T / 2, y: y * T + T / 2, kind: s.build, level: 1, cool: 0, a: -1.57, spent: spec.cost });
      api.burst(x * T + 30, y * T + 30, spec.color, 14); api.sfx('place');
      return true;
    }
    function upgrade() {
      const t = s.sel;
      if (!t || t.level >= 3) return;
      const cost = upgradeCost(t);
      if (s.coins < cost) { api.float(t.x, t.y - 20, 'Not enough coins', '#ff6b81', 18); api.sfx('hit'); return; }
      s.coins -= cost; t.spent += cost; t.level++;
      api.burst(t.x, t.y, '#ffc94d', 18); api.sfx('power');
    }
    function sell() {
      if (!s.sel) return;
      const back = Math.round(s.sel.spent * .6);
      s.coins += back;
      api.float(s.sel.x, s.sel.y, `+${back}`, '#ffc94d');
      s.towers = s.towers.filter(t => t !== s.sel);
      s.sel = null; api.sfx('coin');
    }

    function nextWave() {
      if (s.queue.length) return;
      if (s.wave > 0 && s.countdown > 0) s.coins += Math.floor(s.countdown);
      s.wave++;
      const n = 7 + s.wave * 2;
      for (let i = 0; i < n; i++) {
        const kind = s.wave >= 4 && i % 5 === 4 ? 'armor' : s.wave >= 2 && i % 3 === 2 ? 'fast' : 'normal';
        s.queue.push(kind);
      }
      if (s.wave % 5 === 0) s.queue.push('boss');
      s.countdown = 0; s.spawnT = 0;
      api.float(W / 2, 80, s.wave % 5 === 0 ? `WAVE ${s.wave} — BOSS!` : `WAVE ${s.wave}`, '#ffc94d', 38);
      api.sfx('power');
    }

    function spawn(kind) {
      const hp = 36 * Math.pow(1.26, s.wave - 1) + s.wave * 8;
      const k = { normal: [1, 62, 13, 6, '#ff4d6d'], fast: [.6, 105, 10, 6, '#ffc94d'], armor: [2.6, 44, 17, 12, '#9aa3c7'], boss: [11, 38, 25, 90, '#8b2fd6'] }[kind];
      const start = centre(WAY[0]);
      s.enemies.push({ kind, x: start.x, y: start.y, hp: hp * k[0], max: hp * k[0], speed: k[1], r: k[2], reward: k[3], color: k[4], wp: 1, slow: 0, progress: 0 });
    }

    function damage(e, amount) {
      if (e.hp <= 0) return;
      e.hp -= amount;
      if (e.hp <= 0) {
        s.coins += e.reward; s.kills++; api.score += e.kind === 'boss' ? 200 : 10;
        api.burst(e.x, e.y, e.color, e.kind === 'boss' ? 50 : 9); api.sfx(e.kind === 'boss' ? 'explode' : 'hit');
      }
    }

    function simulate(dt) {
      s.t += dt;
      if (s.queue.length) {
        s.spawnT -= dt;
        if (s.spawnT <= 0) { spawn(s.queue.shift()); s.spawnT = Math.max(.32, .85 - s.wave * .025); }
      } else if (!s.enemies.length) {
        if (s.wave > 0 && s.countdown <= 0) {
          const bonus = 22 + s.wave * 3;
          s.coins += bonus; api.score += s.wave * 100; s.countdown = 12;
          api.float(W / 2, 120, `Wave cleared +${bonus} coins`, '#3ddc97'); api.sfx('coin');
          api.save({ bestWave: Math.max(api.progress().bestWave || 0, s.wave) });
        }
        s.countdown -= dt;
        if (s.countdown <= 0) { s.countdown = 0; nextWave(); }
      }

      for (const e of s.enemies) {
        e.slow -= dt;
        let step = e.speed * (e.slow > 0 ? .5 : 1) * dt;
        e.progress += step;
        while (step > 0 && e.wp < WAY.length) {
          const p = centre(WAY[e.wp]), d = dist(e.x, e.y, p.x, p.y);
          if (d <= step) { e.x = p.x; e.y = p.y; e.wp++; step -= d; }
          else { e.x += (p.x - e.x) / d * step; e.y += (p.y - e.y) / d * step; step = 0; }
        }
        if (e.wp >= WAY.length && e.hp > 0) {
          e.hp = 0;
          s.base -= e.kind === 'boss' ? 6 : 1;
          api.shake(10); api.sfx('hurt');
        }
      }

      for (const t of s.towers) {
        const spec = TOWERS[t.kind], range = spec.range + (t.level - 1) * 18;
        t.cool -= dt;
        let goal = null;
        for (const e of s.enemies) if (e.hp > 0 && e.x > 0 && dist(t.x, t.y, e.x, e.y) <= range && (!goal || e.progress > goal.progress)) goal = e;
        if (!goal) continue;
        t.a = Math.atan2(goal.y - t.y, goal.x - t.x);
        if (t.cool > 0) continue;
        t.cool = spec.rate * (1 - (t.level - 1) * .08);
        s.shots.push({ x: t.x, y: t.y, target: goal, tx: goal.x, ty: goal.y, spec, dmg: spec.dmg * Math.pow(1.7, t.level - 1), speed: t.kind === 'sniper' ? 1400 : t.kind === 'cannon' ? 400 : 620 });
        if (t.kind === 'sniper' || t.kind === 'cannon') api.sfx('shoot');
      }

      for (const b of s.shots) {
        if (b.target.hp > 0) { b.tx = b.target.x; b.ty = b.target.y; }
        const d = dist(b.x, b.y, b.tx, b.ty), step = b.speed * dt;
        if (d > step) { b.x += (b.tx - b.x) / d * step; b.y += (b.ty - b.y) / d * step; continue; }
        b.done = true;
        if (b.spec.splash) {
          api.burst(b.tx, b.ty, '#ffb020', 10, 150);
          for (const e of s.enemies) if (dist(e.x, e.y, b.tx, b.ty) <= b.spec.splash) damage(e, b.dmg);
        } else if (b.target.hp > 0) {
          if (b.spec.slow) b.target.slow = b.spec.slow;
          damage(b.target, b.dmg);
        }
      }
      s.shots = s.shots.filter(b => !b.done);
      s.enemies = s.enemies.filter(e => e.hp > 0);

      if (s.base <= 0) {
        s.base = 0;
        api.end({ title: 'The base has fallen', lines: [`Reached wave <b>${s.wave}</b>`, `Enemies defeated: <b>${s.kills}</b>`] });
      }
    }

    function update(dt) { for (let i = 0; i < s.speed && s.base > 0; i++) simulate(dt); }

    const inside = (b, p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
    function activate(x, y) {
      const t = tile(x, y);
      if (t) { s.sel = t; api.sfx('click'); } else { s.sel = null; build(x, y); }
    }
    function press(id) {
      if (TOWERS[id]) { s.build = id; s.sel = null; api.sfx('click'); }
      else if (id === 'upgrade') upgrade();
      else if (id === 'sell') sell();
      else if (id === 'next') nextWave();
      else if (id === 'fast') { s.speed = 3 - s.speed; api.sfx('click'); }
    }

    function pointerdown(p) {
      s.keyboard = false;
      const buttons = [...BUTTONS, NEXT, FAST, ...(s.sel ? [UP, SELL] : [])];
      const b = buttons.find(q => inside(q, p));
      if (b) return press(b.id);
      if (p.y < ROWS * T) activate(Math.floor(p.x / T), Math.floor(p.y / T));
    }
    function keydown(code) {
      const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[code];
      if (n !== undefined) return press(KINDS[n]);
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code];
      if (d) { s.keyboard = true; s.cursor = { x: clamp(s.cursor.x + d[0], 0, COLS - 1), y: clamp(s.cursor.y + d[1], 0, ROWS - 1) }; }
      else if (code === 'Space' || code === 'Enter') activate(s.cursor.x, s.cursor.y);
      else if (code === 'KeyU') upgrade();
      else if (code === 'KeyX') sell();
      else if (code === 'KeyN') nextWave();
      else if (code === 'KeyQ') press('fast');
    }

    function button(c, b, title, sub, on, enabled = true) {
      rrect(c, b.x, b.y, b.w, b.h, 10, on ? '#4b37a8' : '#1c2247');
      c.globalAlpha = enabled ? 1 : .45;
      text(c, title, b.x + b.w / 2, b.y + (sub ? 16 : b.h / 2), 16, '#fff', 'center');
      if (sub) text(c, sub, b.x + b.w / 2, b.y + 35, 13, '#ffc94d', 'center');
      c.globalAlpha = 1;
    }

    function drawTower(c, t) {
      const spec = TOWERS[t.kind];
      rrect(c, t.x - 23, t.y - 23, 46, 46, 10, '#2b3154');
      c.save(); c.translate(t.x, t.y); c.rotate(t.a);
      c.fillStyle = '#e9ecf8';
      if (t.kind === 'cannon') c.fillRect(0, -8, 27, 16);
      else if (t.kind === 'sniper') c.fillRect(0, -3, 34, 6);
      else if (t.kind === 'gunner') { c.fillRect(0, -7, 24, 5); c.fillRect(0, 2, 24, 5); }
      circle(c, 0, 0, 13, spec.color);
      if (t.kind === 'frost') text(c, '❄', 0, 1, 18, '#fff', 'center');
      c.restore();
      for (let i = 0; i < t.level; i++) circle(c, t.x - 10 + i * 10, t.y + 19, 3.5, '#ffc94d');
    }

    function render(c) {
      c.drawImage(map, 0, 0);
      rrect(c, 905, 148, 50, 70, 6, '#aab4dd');
      c.fillStyle = '#8b5cf6'; c.beginPath(); c.moveTo(898, 152); c.lineTo(930, 122); c.lineTo(962, 152); c.fill();
      for (const t of s.towers) drawTower(c, t);
      for (const e of s.enemies) {
        circle(c, e.x + 2, e.y + 4, e.r, 'rgba(0,0,0,.3)');
        circle(c, e.x, e.y, e.r, e.color);
        if (e.slow > 0) circle(c, e.x, e.y, e.r, 'rgba(125,249,255,.45)');
        circle(c, e.x - e.r * .35, e.y - e.r * .2, e.r * .2, '#fff'); circle(c, e.x + e.r * .35, e.y - e.r * .2, e.r * .2, '#fff');
        if (e.kind === 'boss') text(c, '♛', e.x, e.y - e.r - 20, 24, '#ffc94d', 'center');
        c.fillStyle = '#111'; c.fillRect(e.x - e.r, e.y - e.r - 9, e.r * 2, 5);
        c.fillStyle = '#3ddc97'; c.fillRect(e.x - e.r, e.y - e.r - 9, e.r * 2 * Math.max(0, e.hp / e.max), 5);
      }
      for (const b of s.shots) circle(c, b.x, b.y, b.spec.splash ? 7 : 4, b.spec.color);

      const ring = (x, y, r, color) => { circle(c, x, y, r, color); c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 2; c.stroke(); };
      if (s.sel) ring(s.sel.x, s.sel.y, TOWERS[s.sel.kind].range + (s.sel.level - 1) * 18, 'rgba(255,255,255,.1)');
      const at = s.keyboard ? s.cursor : s.hover;
      if (at) {
        const ok = buildable(at.x, at.y);
        c.strokeStyle = ok ? '#fff' : '#ff6b81'; c.lineWidth = 3; c.strokeRect(at.x * T + 3, at.y * T + 3, T - 6, T - 6);
        if (ok && !s.sel) ring(at.x * T + 30, at.y * T + 30, TOWERS[s.build].range, 'rgba(255,255,255,.07)');
      }

      c.fillStyle = '#0b0e1f'; c.fillRect(0, ROWS * T, W, H - ROWS * T);
      BUTTONS.forEach((b, i) => button(c, b, `${i + 1} ${TOWERS[b.id].name}`, `${TOWERS[b.id].cost} coins`, s.build === b.id, s.coins >= TOWERS[b.id].cost));
      if (s.sel) {
        const max = s.sel.level >= 3;
        button(c, UP, max ? 'Max level' : 'Upgrade (U)', max ? '' : `${upgradeCost(s.sel)} coins`, false, !max && s.coins >= upgradeCost(s.sel));
        button(c, SELL, 'Sell (X)', `+${Math.round(s.sel.spent * .6)}`, false);
      }
      const busy = s.queue.length || s.enemies.length;
      button(c, NEXT, busy ? `Wave ${s.wave}` : 'Next wave (N)', busy ? `${s.queue.length + s.enemies.length} enemies` : `in ${Math.ceil(s.countdown)}s`, !busy, !s.queue.length);
      button(c, FAST, `×${s.speed}`, '', s.speed === 2);

      rrect(c, 8, 8, 410, 36, 10, 'rgba(6,8,18,.75)');
      text(c, `● ${s.coins}`, 22, 27, 19, '#ffc94d');
      text(c, `♥ ${s.base}`, 120, 27, 19, '#ff6b81');
      text(c, `Wave ${s.wave}`, 195, 27, 19, '#9fe8ff');
      text(c, `Score ${api.score}`, 300, 27, 17);
    }

    return {
      reset, update, render, pointerdown, keydown, build, nextWave,
      pointermove(p) { s.keyboard = false; s.hover = p.y < ROWS * T && p.type === 'mouse' ? { x: Math.floor(p.x / T), y: Math.floor(p.y / T) } : null; },
      get state() { return s; }
    };
  }
});
