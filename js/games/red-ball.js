/* Red Ball Adventure: five-level platformer with checkpoints, moving platforms and enemies. */
PZ.register({
  id: 'red-ball', title: 'Red Ball Adventure', category: 'adventure', rating: 4.6,
  blurb: 'Roll, jump and stomp through five worlds to reach the purple flag.',
  instructions: ['Move with ← → or A D. Jump with Space, W or ↑ (hold for a higher jump).',
    'Collect coins, stomp the spiky blobs from above and avoid spikes and pits.',
    'Yellow flags are checkpoints. Reach the purple flag to finish a level.', 'You have 5 lives. Unlocked levels are saved.'],
  get options() {
    const unlocked = Math.min(5, Math.max(1, PZStore.progress('red-ball').unlocked || 1));
    return [{ key: 'level', label: 'Start level', choices: Array.from({ length: unlocked }, (_, i) => ({ v: String(i + 1), l: String(i + 1) })) }];
  },
  touch: [[['ArrowLeft', '◀'], ['ArrowRight', '▶']], [['Space', 'Jump']]],
  create(api) {
    const { W, H, util } = api;
    const { clamp, circle, rrect, text } = util;
    const T = 40, R = 16, GRAV = 1900, JUMP = 700, SPEED = 270;

    /* Units are tiles; row 12 is the normal ground. ground:[x0,x1,row] plat:[x,row,len] spikes:[x,row,len]
       movers:[x,row,len,dx,dy,seconds] foes:[x0,x1,row] coins:[x,row,count] checks:[x,row] goal:[x,row] */
    const LEVELS = [
      { sky: ['#4aa8ff', '#cdeeff'], ground: [[0, 14, 12], [17, 30, 12], [33, 48, 12]], plat: [[9, 10, 3], [22, 9, 3], [38, 10, 3]],
        spikes: [[26, 12, 2]], movers: [], foes: [[41, 46, 12]], coins: [[6, 11, 3], [9, 9, 3], [15, 10, 2], [22, 8, 3], [31, 10, 2], [38, 9, 3]], checks: [[19, 12], [34, 12]], goal: [46, 12] },
      { sky: ['#ff9a6b', '#ffe2b8'], ground: [[0, 9, 12], [12, 20, 12], [31, 40, 12], [44, 60, 12]], plat: [[15, 10, 3], [35, 10, 2], [38, 8, 3], [48, 10, 3]],
        spikes: [[18, 12, 2], [52, 12, 2]], movers: [[21, 11, 3, 6, 0, 4]], foes: [[13, 17, 12], [45, 50, 12]], coins: [[10, 10, 2], [15, 9, 3], [23, 9, 5], [38, 7, 3], [41, 9, 3], [52, 10, 2]], checks: [[32, 12], [45, 12]], goal: [58, 12] },
      { sky: ['#2b2a66', '#8a5bbf'], ground: [[0, 8, 12], [11, 16, 10], [19, 26, 12], [40, 46, 12], [49, 52, 10], [55, 66, 12]], plat: [[29, 10, 2], [58, 10, 3], [61, 8, 2]],
        spikes: [[23, 12, 2], [44, 12, 1], [59, 12, 2]], movers: [[33, 10, 2, 4, 0, 3.4]], foes: [[12, 15, 10], [19, 22, 12], [63, 65, 12]], coins: [[9, 9, 2], [13, 9, 3], [29, 9, 2], [34, 8, 3], [49, 9, 3], [58, 9, 3], [61, 7, 2]], checks: [[20, 12], [41, 12]], goal: [65, 12] },
      { sky: ['#1f5f54', '#a6e3c2'], ground: [[0, 7, 12], [23, 30, 8], [34, 44, 12], [58, 72, 12]], plat: [[10, 10, 3], [15, 9, 3], [20, 8, 2], [47, 10, 2], [52, 9, 2], [62, 10, 2], [65, 8, 2], [68, 6, 2]],
        spikes: [[27, 8, 1], [38, 12, 2], [42, 12, 1], [64, 12, 2]], movers: [[31, 9, 2, 0, 3, 3.2], [54, 10, 3, 1, 0, 2.5]], foes: [[34, 37, 12], [66, 69, 12]], coins: [[10, 9, 3], [15, 8, 3], [24, 7, 3], [39, 10, 2], [47, 9, 2], [52, 8, 2], [68, 5, 2]], checks: [[23, 8], [34, 12], [58, 12]], goal: [71, 12] },
      { sky: ['#0b0f2e', '#5b2a6e'], ground: [[0, 6, 12], [20, 25, 12], [28, 31, 10], [45, 52, 12], [68, 82, 12]], plat: [[9, 11, 2], [13, 9, 2], [17, 11, 1], [34, 8, 2], [55, 10, 2], [59, 8, 2], [63, 10, 2]],
        spikes: [[23, 12, 1], [49, 12, 2], [72, 12, 2], [77, 12, 2]], movers: [[37, 9, 2, 5, 0, 3.6], [65, 9, 2, 0, 2, 2.6]], foes: [[20, 22, 12], [45, 48, 12], [68, 71, 12], [74, 76, 12]], coins: [[9, 10, 2], [13, 8, 2], [28, 9, 3], [34, 7, 2], [39, 7, 3], [55, 9, 2], [59, 7, 2], [72, 10, 2], [77, 10, 2]], checks: [[21, 12], [45, 12], [68, 12]], goal: [81, 12] }
    ];
    const RUN = [-1, 0, 1];
    let s;

    function build(index) {
      const d = LEVELS[index];
      return {
        sky: d.sky,
        solids: [...d.ground.map(([a, b, r]) => ({ x: a * T, y: r * T, w: (b - a + 1) * T, h: H - r * T + 80, ground: true })),
          ...d.plat.map(([x, r, n]) => ({ x: x * T, y: r * T, w: n * T, h: 20 }))],
        movers: d.movers.map(([x, r, n, dx, dy, per]) => ({ x0: x * T, y0: r * T, x: x * T, y: r * T, w: n * T, h: 18, dx: dx * T, dy: dy * T, per })),
        spikes: d.spikes.map(([x, r, n]) => ({ x: x * T, y: r * T - 20, w: n * T, h: 20 })),
        coins: d.coins.flatMap(([x, r, n]) => Array.from({ length: n }, (_, i) => ({ x: (x + i) * T + T / 2, y: r * T + T / 2 }))),
        foes: d.foes.map(([a, b, r], i) => ({ min: a * T + 16, max: (b + 1) * T - 16, x: (b + 1) * T - 20, y: r * T - 15, dir: -1, speed: 60 + index * 12 + i * 4 })),
        checks: d.checks.map(([x, r]) => ({ x: x * T + T / 2, y: r * T, on: false })),
        goal: { x: d.goal[0] * T + T / 2, y: d.goal[1] * T },
        width: Math.max(...d.ground.map(g => g[1] + 1)) * T
      };
    }

    function load(index) {
      s.level = index;
      s.map = build(index);
      s.spawn = { x: 2 * T, y: 12 * T - R };
      respawn();
      s.banner = 2;
    }
    function respawn() {
      s.p = { x: s.spawn.x, y: s.spawn.y, vx: 0, vy: 0, ground: true, spin: 0, coyote: 0, on: null };
      s.buffer = 0; s.cam = clamp(s.p.x - W * .4, 0, s.map.width - W);
    }
    function reset(options) {
      s = { lives: 5, coins: 0, t: 0, mt: 0 };
      load(clamp((Number(options.level) || 1) - 1, 0, LEVELS.length - 1));
    }

    const overlap = (p, r) => p.x + R > r.x && p.x - R < r.x + r.w && p.y + R > r.y && p.y - R < r.y + r.h;

    function die() {
      s.lives--;
      api.sfx('hurt'); api.shake(12);
      api.burst(s.p.x - s.cam, Math.min(s.p.y, H - 20), '#ff3b4d', 26, 300);
      if (s.lives <= 0) api.end({ title: 'Out of lives', lines: [`Reached level <b>${s.level + 1}</b>`, `Coins: <b>${s.coins}</b>`] });
      else respawn();
    }

    function complete() {
      const bonus = 500 + s.lives * 100;
      api.score += bonus;
      api.sfx('win');
      api.save({ unlocked: Math.max(api.progress().unlocked || 1, Math.min(5, s.level + 2)) });
      if (s.level === LEVELS.length - 1) {
        api.end({ title: 'Adventure complete!', win: true, lines: [`Coins collected: <b>${s.coins}</b>`, `Lives left: <b>${s.lives}</b>`] });
        return;
      }
      api.float(W / 2, 200, `Level complete +${bonus}`, '#ffc94d', 34);
      load(s.level + 1);
    }

    function update(dt) {
      s.t += dt; s.banner -= dt;
      const m = s.map, p = s.p;
      for (const k of m.movers) {
        const phase = (1 - Math.cos(s.t * Math.PI * 2 / k.per)) / 2;
        const nx = k.x0 + k.dx * phase, ny = k.y0 + k.dy * phase;
        if (p.on === k) { p.x += nx - k.x; p.y += ny - k.y; }
        k.x = nx; k.y = ny;
      }

      const dir = (api.down('ArrowRight', 'KeyD') ? 1 : 0) - (api.down('ArrowLeft', 'KeyA') ? 1 : 0);
      const holdJump = api.down('Space', 'ArrowUp', 'KeyW');
      p.vx += clamp(RUN[dir + 1] * SPEED - p.vx, -2000 * dt, 2000 * dt);
      p.coyote = p.ground ? .09 : p.coyote - dt;
      s.buffer -= dt;
      if (s.buffer > 0 && p.coyote > 0) {
        p.vy = -JUMP; p.ground = false; p.coyote = 0; p.on = null; s.buffer = 0;
        api.sfx('jump');
      }
      if (!holdJump && p.vy < -260) p.vy = -260;
      p.vy = Math.min(900, p.vy + GRAV * dt);

      const blocks = [...m.solids, ...m.movers];
      p.x = clamp(p.x + p.vx * dt, R, m.width - R);
      for (const b of blocks) if (b.ground && overlap(p, b)) { p.x = p.vx > 0 ? b.x - R : b.x + b.w + R; p.vx = 0; }
      const prevBottom = p.y + R;
      p.y += p.vy * dt;
      p.ground = false; p.on = null;
      for (const b of blocks) {
        if (!overlap(p, b)) continue;
        if (p.vy >= 0 && prevBottom <= b.y + 12) { p.y = b.y - R; p.vy = 0; p.ground = true; if (b.per) p.on = b; }
        else if (b.ground && p.vy < 0) { p.y = b.y + b.h + R; p.vy = 0; }
      }
      p.spin += p.vx * dt / R;

      for (const f of m.foes) {
        if (f.dead) continue;
        f.x += f.dir * f.speed * dt;
        if (f.x < f.min) { f.x = f.min; f.dir = 1; } else if (f.x > f.max) { f.x = f.max; f.dir = -1; }
        if (Math.hypot(p.x - f.x, p.y - f.y) < R + 13) {
          if (p.vy > 60 && p.y < f.y - 4) {
            f.dead = true; p.vy = -460;
            api.score += 100; api.sfx('hit'); api.burst(f.x - s.cam, f.y, '#8b5cf6', 14);
            api.float(f.x - s.cam, f.y - 24, '+100', '#c9a7ff');
          } else return die();
        }
      }
      for (const coin of m.coins) {
        if (!coin.taken && Math.hypot(p.x - coin.x, p.y - coin.y) < R + 12) {
          coin.taken = true; s.coins++; api.score += 50;
          api.sfx('coin'); api.burst(coin.x - s.cam, coin.y, '#ffc94d', 8, 120);
        }
      }
      for (const k of m.checks) {
        if (!k.on && Math.abs(p.x - k.x) < 26 && Math.abs(p.y + R - k.y) < 70) {
          k.on = true; s.spawn = { x: k.x, y: k.y - R };
          api.float(k.x - s.cam, k.y - 90, 'Checkpoint!', '#ffc94d'); api.sfx('power');
        }
      }
      for (const k of m.spikes) if (p.x + 10 > k.x && p.x - 10 < k.x + k.w && p.y + R > k.y + 6 && p.y - R < k.y + k.h) return die();
      if (p.y > H + 60) return die();
      if (Math.abs(p.x - m.goal.x) < 24 && p.y > m.goal.y - 110 && p.y < m.goal.y + 10) return complete();

      s.cam += (clamp(p.x - W * .4, 0, m.width - W) - s.cam) * Math.min(1, dt * 8);
    }

    function flag(c, x, y, color) {
      c.fillStyle = '#eef0ff'; c.fillRect(x - 3, y - 92, 6, 92);
      c.fillStyle = color; c.beginPath(); c.moveTo(x + 3, y - 92); c.lineTo(x + 46, y - 76 + Math.sin(s.t * 6) * 3); c.lineTo(x + 3, y - 60); c.fill();
    }

    function render(c) {
      const m = s.map, cam = s.cam;
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, m.sky[0]); g.addColorStop(1, m.sky[1]);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 9; i++) {
        const x = ((i * 260 - cam * .25) % 2340 + 2340) % 2340 - 160, y = 60 + (i * 53) % 130;
        circle(c, x, y, 24, 'rgba(255,255,255,.55)'); circle(c, x + 28, y - 10, 32, 'rgba(255,255,255,.55)'); circle(c, x + 60, y, 23, 'rgba(255,255,255,.55)');
      }
      for (let i = 0; i < 8; i++) circle(c, ((i * 330 - cam * .5) % 2640 + 2640) % 2640 - 200, 620, 190, 'rgba(20,90,70,.35)');
      c.save(); c.translate(-Math.round(cam), 0);
      for (const b of m.solids) {
        if (b.ground) { c.fillStyle = '#8a5630'; c.fillRect(b.x, b.y, b.w, b.h); c.fillStyle = '#3fa34d'; c.fillRect(b.x, b.y, b.w, 14);
          c.fillStyle = 'rgba(0,0,0,.14)'; for (let x = b.x + 12; x < b.x + b.w - 8; x += 46) c.fillRect(x, b.y + 30 + (x % 3) * 14, 16, 9);
        } else { rrect(c, b.x, b.y, b.w, b.h, 6, '#b5793f'); rrect(c, b.x, b.y, b.w, 7, 3, '#5fc56b'); }
      }
      for (const k of m.movers) { rrect(c, k.x, k.y, k.w, k.h, 8, '#8b5cf6'); rrect(c, k.x + 6, k.y + 4, k.w - 12, 4, 2, '#d4c2ff'); }
      c.fillStyle = '#e5e9f7'; c.strokeStyle = '#59628c'; c.lineWidth = 2;
      for (const k of m.spikes) for (let x = k.x; x < k.x + k.w; x += 20) {
        c.beginPath(); c.moveTo(x, k.y + 20); c.lineTo(x + 10, k.y); c.lineTo(x + 20, k.y + 20); c.closePath(); c.fill(); c.stroke();
      }
      for (const k of m.checks) flag(c, k.x, k.y, k.on ? '#ffc94d' : '#b7bfd9');
      flag(c, m.goal.x, m.goal.y, '#8b5cf6');
      for (const coin of m.coins) if (!coin.taken) {
        const w = Math.abs(Math.cos(s.t * 3 + coin.x * .02)) * 9 + 3;
        c.fillStyle = '#ffc94d'; c.strokeStyle = '#a86f00'; c.lineWidth = 3;
        c.beginPath(); c.ellipse(coin.x, coin.y, w, 12, 0, 0, 7); c.fill(); c.stroke();
      }
      for (const f of m.foes) if (!f.dead) {
        circle(c, f.x, f.y, 15, '#4b2a86');
        c.fillStyle = '#4b2a86';
        for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(f.x + i * 11 - 6, f.y - 10); c.lineTo(f.x + i * 11, f.y - 24); c.lineTo(f.x + i * 11 + 6, f.y - 10); c.fill(); }
        circle(c, f.x - 5 + f.dir * 2, f.y - 2, 4, '#fff'); circle(c, f.x + 6 + f.dir * 2, f.y - 2, 4, '#fff');
      }
      const p = s.p;
      circle(c, p.x, p.y, R + 1, '#ff3b4d');
      c.save(); c.translate(p.x, p.y); c.rotate(p.spin); circle(c, -7, -7, 5, 'rgba(255,255,255,.35)'); circle(c, 8, 8, 3, 'rgba(0,0,0,.15)'); c.restore();
      const look = Math.sign(p.vx) * 3;
      circle(c, p.x - 5 + look, p.y - 3, 4.5, '#fff'); circle(c, p.x + 7 + look, p.y - 3, 4.5, '#fff');
      circle(c, p.x - 4 + look, p.y - 3, 2, '#111'); circle(c, p.x + 8 + look, p.y - 3, 2, '#111');
      c.restore();

      rrect(c, 14, 12, 300, 38, 10, 'rgba(6,8,18,.65)');
      text(c, `Level ${s.level + 1}/5`, 26, 32, 18);
      text(c, `● ${s.coins}`, 140, 32, 18, '#ffc94d');
      text(c, '♥'.repeat(Math.max(0, s.lives)), 205, 32, 20, '#ff6b81');
      text(c, `SCORE ${api.score}`, W - 18, 30, 24, '#fff', 'right');
      if (s.banner > 0) text(c, `LEVEL ${s.level + 1}`, W / 2, 120, 46, '#fff', 'center');
    }

    return {
      reset, update, render, LEVELS,
      keydown(code) { if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') s.buffer = .12; },
      get state() { return s; }
    };
  }
});
