/* Zombie Survival: top-down arena shooter with waves. */
PZ.register({
  id: 'zombie-survival', title: 'Zombie Survival', category: 'action', rating: 4.6,
  blurb: 'Hold the graveyard against growing waves of the undead.',
  instructions: ['Move with WASD or the arrow keys.', 'Aim with the mouse and hold the button to shoot.',
    'Space shoots at the nearest zombie (no mouse needed).', 'Grab ✚ for health, S for spread shot, R for rapid fire.',
    'Runners are fast, brutes are tough. Waves never stop growing.'],
  touch: [[['ArrowLeft', '◀'], ['ArrowUp', '▲'], ['ArrowDown', '▼'], ['ArrowRight', '▶']], [['Space', 'Fire']]],
  create(api) {
    const { W, H, util } = api;
    const { clamp, rand, pick, dist, circle, rrect, text } = util;
    const CRATES = [{ x: 250, y: 180, r: 34 }, { x: 710, y: 180, r: 34 }, { x: 250, y: 430, r: 34 }, { x: 710, y: 430, r: 34 }];
    const TYPES = {
      walker: { hp: 2, speed: 58, r: 17, dmg: 10, pts: 10, color: '#6fbf5a' },
      runner: { hp: 1, speed: 118, r: 13, dmg: 7, pts: 15, color: '#c6d94a' },
      brute: { hp: 9, speed: 38, r: 28, dmg: 24, pts: 45, color: '#4f8f6d' }
    };
    let s;

    const ground = util.layer(W, H, c => {
      c.fillStyle = '#17251d'; c.fillRect(0, 0, W, H);
      for (let i = 0; i < 700; i++) circle(c, rand(0, W), rand(0, H), rand(1, 4), pick(['#1f3326', '#122018', '#263d2c']));
      for (let i = 0; i < 14; i++) {
        const x = rand(40, W - 60), y = rand(40, H - 60);
        rrect(c, x, y, 22, 30, 11, '#3b4350'); c.fillStyle = '#242a33'; c.fillRect(x + 9, y + 8, 4, 16); c.fillRect(x + 4, y + 13, 14, 4);
      }
      for (const k of CRATES) {
        rrect(c, k.x - k.r, k.y - k.r, k.r * 2, k.r * 2, 6, '#8a5a32');
        c.strokeStyle = '#5a3818'; c.lineWidth = 6; c.strokeRect(k.x - k.r + 4, k.y - k.r + 4, k.r * 2 - 8, k.r * 2 - 8);
        c.beginPath(); c.moveTo(k.x - k.r + 6, k.y - k.r + 6); c.lineTo(k.x + k.r - 6, k.y + k.r - 6); c.stroke();
      }
    });

    function reset() {
      s = { p: { x: W / 2, y: H / 2, a: 0, hp: 100 }, zombies: [], bullets: [], drops: [], wave: 0, queue: 0,
        spawnT: 0, rest: 2, cool: 0, spread: 0, rapid: 0, mouse: false, kills: 0, hurtT: 0, t: 0 };
    }

    function pushOut(o, r) {
      for (const k of CRATES) {
        const d = dist(o.x, o.y, k.x, k.y), min = k.r + r;
        if (d < min && d > 0) { o.x = k.x + (o.x - k.x) / d * min; o.y = k.y + (o.y - k.y) / d * min; }
      }
    }

    function spawn() {
      const side = util.randi(0, 3);
      const x = side === 0 ? -30 : side === 1 ? W + 30 : rand(0, W);
      const y = side === 2 ? -30 : side === 3 ? H + 30 : rand(0, H);
      const roll = Math.random();
      const kind = s.wave >= 3 && roll < Math.min(.22, s.wave * .03) ? 'brute' : s.wave >= 2 && roll < .45 ? 'runner' : 'walker';
      const t = TYPES[kind];
      const hp = t.hp + (kind === 'walker' ? Math.floor(s.wave / 5) : kind === 'brute' ? s.wave - 3 : 0);
      s.zombies.push({ x, y, kind, hp, max: hp, speed: t.speed * (1 + Math.min(.6, s.wave * .04)) * rand(.9, 1.1), bite: 0, flash: 0, wob: rand(0, 6) });
    }

    const nearest = () => s.zombies.reduce((best, z) => {
      const d = dist(z.x, z.y, s.p.x, s.p.y);
      return !best || d < best.d ? { z, d } : best;
    }, null);

    function fire() {
      s.cool = s.rapid > 0 ? .09 : .24;
      const angles = s.spread > 0 ? [-.2, 0, .2] : [0];
      for (const off of angles) {
        const a = s.p.a + off + rand(-.02, .02);
        s.bullets.push({ x: s.p.x + Math.cos(a) * 24, y: s.p.y + Math.sin(a) * 24, vx: Math.cos(a) * 760, vy: Math.sin(a) * 760, life: .9 });
      }
      api.sfx('shoot');
    }

    function update(dt) {
      const p = s.p;
      s.t += dt;
      let mx = (api.down('KeyD', 'ArrowRight') ? 1 : 0) - (api.down('KeyA', 'ArrowLeft') ? 1 : 0);
      let my = (api.down('KeyS', 'ArrowDown') ? 1 : 0) - (api.down('KeyW', 'ArrowUp') ? 1 : 0);
      const len = Math.hypot(mx, my) || 1;
      p.x = clamp(p.x + mx / len * 230 * dt, 18, W - 18);
      p.y = clamp(p.y + my / len * 230 * dt, 18, H - 18);
      pushOut(p, 16);

      if (s.queue === 0 && s.zombies.length === 0) {
        s.rest -= dt;
        if (s.rest <= 0) {
          s.wave++; s.queue = 5 + s.wave * 3; s.spawnT = 0; s.rest = 3;
          api.float(W / 2, 150, `WAVE ${s.wave}`, '#ff6b81', 46);
          api.sfx('power');
        }
      }
      s.spawnT -= dt;
      if (s.queue > 0 && s.spawnT <= 0) { spawn(); s.queue--; s.spawnT = Math.max(.22, 1.1 - s.wave * .08); }

      // aiming: held Space auto-aims, otherwise follow the mouse
      const auto = api.down('Space');
      if (auto) { const n = nearest(); if (n) p.a = Math.atan2(n.z.y - p.y, n.z.x - p.x); else if (mx || my) p.a = Math.atan2(my, mx); }
      else if (s.mouse) p.a = Math.atan2(api.pointer.y - p.y, api.pointer.x - p.x);
      else if (mx || my) p.a = Math.atan2(my, mx);

      s.cool -= dt; s.spread -= dt; s.rapid -= dt; s.hurtT -= dt;
      if (s.cool <= 0 && (auto || api.pointer.down)) fire();

      for (const b of s.bullets) {
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (CRATES.some(k => dist(b.x, b.y, k.x, k.y) < k.r)) b.life = 0;
        for (const z of s.zombies) {
          if (b.life <= 0) break;
          if (z.hp > 0 && dist(b.x, b.y, z.x, z.y) < TYPES[z.kind].r + 4) {
            b.life = 0; z.hp--; z.flash = .08;
            z.x += b.vx * .008; z.y += b.vy * .008;
            api.burst(b.x, b.y, '#a7ff83', 5, 140);
            if (z.hp <= 0) kill(z); else api.sfx('hit');
          }
        }
      }
      s.bullets = s.bullets.filter(b => b.life > 0 && b.x > -20 && b.x < W + 20 && b.y > -20 && b.y < H + 20);
      s.zombies = s.zombies.filter(z => z.hp > 0);

      for (const z of s.zombies) {
        const t = TYPES[z.kind], d = dist(z.x, z.y, p.x, p.y) || 1;
        z.flash -= dt; z.bite -= dt; z.wob += dt * 6;
        if (d > t.r + 14) { z.x += (p.x - z.x) / d * z.speed * dt; z.y += (p.y - z.y) / d * z.speed * dt; }
        else if (z.bite <= 0) {
          z.bite = .8; p.hp -= t.dmg; s.hurtT = .25;
          api.sfx('hurt'); api.shake(9);
        }
        pushOut(z, t.r);
        for (const o of s.zombies) {
          if (o === z) continue;
          const g = dist(z.x, z.y, o.x, o.y), min = (t.r + TYPES[o.kind].r) * .85;
          if (g > 0 && g < min) { z.x += (z.x - o.x) / g * (min - g) * .25; z.y += (z.y - o.y) / g * (min - g) * .25; }
        }
      }

      for (const d of s.drops) {
        d.life -= dt;
        if (dist(d.x, d.y, p.x, p.y) < 30) {
          d.life = 0;
          if (d.type === 'hp') p.hp = Math.min(100, p.hp + 30); else if (d.type === 'spread') s.spread = 10; else s.rapid = 10;
          api.float(d.x, d.y, d.type === 'hp' ? '+30 HP' : d.type === 'spread' ? 'SPREAD SHOT' : 'RAPID FIRE', '#ffc94d');
          api.sfx('coin');
        }
      }
      s.drops = s.drops.filter(d => d.life > 0);

      if (p.hp <= 0) { p.hp = 0; api.end({ title: 'Overrun!', lines: [`Waves survived: <b>${Math.max(0, s.wave - 1)}</b>`, `Zombies down: <b>${s.kills}</b>`] }); }
    }

    function kill(z) {
      s.kills++;
      api.score += TYPES[z.kind].pts;
      api.burst(z.x, z.y, '#5fd16a', 16);
      api.sfx('explode');
      if (Math.random() < .1) s.drops.push({ x: clamp(z.x, 30, W - 30), y: clamp(z.y, 30, H - 30), type: pick(['hp', 'hp', 'spread', 'rapid']), life: 9 });
    }

    function render(c) {
      c.drawImage(ground, 0, 0);
      for (const d of s.drops) {
        const y = d.y + Math.sin(s.t * 5) * 3;
        circle(c, d.x, y, 15, d.type === 'hp' ? '#e8324f' : d.type === 'spread' ? '#8b5cf6' : '#e79b12');
        text(c, d.type === 'hp' ? '✚' : d.type === 'spread' ? 'S' : 'R', d.x, y + 1, 18, '#fff', 'center');
      }
      for (const z of s.zombies) {
        const t = TYPES[z.kind], a = Math.atan2(s.p.y - z.y, s.p.x - z.x);
        c.save(); c.translate(z.x, z.y); c.rotate(a + Math.sin(z.wob) * .12);
        c.fillStyle = 'rgba(0,0,0,.35)'; circle(c, 2, 5, t.r, 'rgba(0,0,0,.35)');
        c.strokeStyle = t.color; c.lineWidth = t.r * .36; c.lineCap = 'round';
        for (const side of [-1, 1]) { c.beginPath(); c.moveTo(0, side * t.r * .7); c.lineTo(t.r * 1.35, side * t.r * .5); c.stroke(); }
        circle(c, 0, 0, t.r, z.flash > 0 ? '#fff' : t.color);
        circle(c, t.r * .45, -t.r * .35, t.r * .18, '#ff2f45'); circle(c, t.r * .45, t.r * .35, t.r * .18, '#ff2f45');
        c.restore();
        if (z.hp < z.max) {
          c.fillStyle = '#000'; c.fillRect(z.x - t.r, z.y - t.r - 10, t.r * 2, 4);
          c.fillStyle = '#ff4d6d'; c.fillRect(z.x - t.r, z.y - t.r - 10, t.r * 2 * z.hp / z.max, 4);
        }
      }
      c.fillStyle = '#ffe27a';
      for (const b of s.bullets) circle(c, b.x, b.y, 3.5, '#ffe27a');
      c.save(); c.translate(s.p.x, s.p.y); c.rotate(s.p.a);
      circle(c, 2, 5, 17, 'rgba(0,0,0,.35)');
      rrect(c, 6, 3, 30, 8, 2, '#cdd3e6');
      circle(c, 0, 0, 16, s.hurtT > 0 ? '#ff7a7a' : '#2f8fe8');
      circle(c, 0, 0, 9, '#ffd2a6');
      c.restore();

      rrect(c, 16, 14, 230, 22, 8, 'rgba(0,0,0,.6)');
      if (s.p.hp > 0) rrect(c, 19, 17, 224 * s.p.hp / 100, 16, 6, s.p.hp > 35 ? '#3ddc97' : '#ff4d6d');
      text(c, `HP ${Math.ceil(s.p.hp)}`, 131, 26, 13, '#fff', 'center');
      text(c, `WAVE ${s.wave} · ${s.zombies.length + s.queue} left`, 18, 56, 18, '#c3f0c9');
      if (s.spread > 0) text(c, `Spread ${Math.ceil(s.spread)}s`, 18, 82, 16, '#c9a7ff');
      if (s.rapid > 0) text(c, `Rapid ${Math.ceil(s.rapid)}s`, 130, 82, 16, '#ffc94d');
      text(c, `SCORE ${api.score}`, W - 18, 28, 24, '#fff', 'right');
    }

    const track = () => { s.mouse = true; };
    return { reset, update, render, pointerdown: track, pointermove: p => { if (p.type === 'mouse') track(); }, get state() { return s; } };
  }
});
