/* Space Shooter: waves of four enemy types with a boss every third wave. */
PZ.register({
  id: 'space-shooter', title: 'Space Shooter', category: 'action', rating: 4.8,
  blurb: 'Blast through alien squadrons, grab upgrades and take down the dreadnoughts.',
  instructions: ['Move with the arrow keys or WASD, or drag with the mouse or a finger.', 'Hold Space or the mouse button to fire.',
    'W upgrades your cannons, S adds a shield, ✚ repairs the hull.', 'A boss arrives every third wave. Taking a hit downgrades your cannons.'],
  touch: [[['ArrowLeft', '◀'], ['ArrowUp', '▲'], ['ArrowDown', '▼'], ['ArrowRight', '▶']], [['Space', 'Fire']]],
  create(api) {
    const { W, H, util } = api;
    const { clamp, rand, pick, dist, circle, rrect, text } = util;
    const FOES = {
      drone: { hp: 1, r: 17, pts: 20, color: '#ffb020' },
      weaver: { hp: 2, r: 19, pts: 35, color: '#3ddc97' },
      gunner: { hp: 4, r: 23, pts: 60, color: '#ff4d6d' },
      hunter: { hp: 2, r: 16, pts: 45, color: '#c06bff' }
    };
    let s;

    const nebula = util.layer(W, H, c => {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#050718'); g.addColorStop(1, '#160a30');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      for (const [x, y, r, col] of [[180, 140, 220, '90,40,170'], [760, 380, 260, '20,90,170'], [520, 60, 160, '150,30,110']]) {
        const n = c.createRadialGradient(x, y, 0, x, y, r);
        n.addColorStop(0, `rgba(${col},.35)`); n.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = n; c.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    const stars = Array.from({ length: 110 }, () => ({ x: rand(0, W), y: rand(0, H), z: pick([.3, .6, 1]) }));

    function reset() {
      s = { p: { x: W / 2, y: H - 80, hp: 100 }, shots: [], foes: [], enemyShots: [], drops: [], boss: null, wave: 0, queue: 0,
        spawnT: 0, rest: 1.5, cool: 0, weapon: 1, shield: 0, invuln: 0, kills: 0, t: 0 };
    }

    function startWave() {
      s.wave++;
      if (s.wave % 3 === 0) {
        const hp = 90 + s.wave * 22;
        s.boss = { x: W / 2, y: -90, hp, max: hp, t: 0, cool: 2, r: 70 };
        api.float(W / 2, 220, 'WARNING: DREADNOUGHT', '#ff6b81', 40); api.sfx('hurt');
      } else {
        s.queue = 7 + s.wave * 3;
        api.float(W / 2, 220, `WAVE ${s.wave}`, '#9fe8ff', 44); api.sfx('power');
      }
      s.spawnT = 1;
    }

    function spawn() {
      const options = ['drone', 'drone'];
      if (s.wave >= 2) options.push('weaver', 'weaver');
      if (s.wave >= 2) options.push('gunner');
      if (s.wave >= 4) options.push('hunter', 'hunter');
      const kind = pick(options), x = rand(50, W - 50);
      s.foes.push({ kind, x, x0: x, y: -30, t: 0, hp: FOES[kind].hp + Math.floor(s.wave / 6), cool: rand(.8, 1.8), stop: rand(80, 200), flash: 0 });
    }

    function fire() {
      s.cool = .17;
      const p = s.p;
      const lanes = s.weapon === 1 ? [[0, 0]] : s.weapon === 2 ? [[-12, 0], [12, 0]] : [[0, 0], [-14, -110], [14, 110]];
      for (const [dx, vx] of lanes) s.shots.push({ x: p.x + dx, y: p.y - 24, vx, vy: -760 });
      api.sfx('shoot');
    }

    function enemyFire(x, y, angle, speed = 250) { s.enemyShots.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed }); }

    function hurt(amount) {
      if (s.invuln > 0) return;
      if (s.shield > 0) { s.shield = 0; s.invuln = 1; api.float(s.p.x, s.p.y - 40, 'Shield broken', '#7df9ff', 18); api.sfx('hit'); return; }
      s.p.hp -= amount; s.invuln = .8; s.weapon = Math.max(1, s.weapon - 1);
      api.shake(12); api.sfx('hurt'); api.burst(s.p.x, s.p.y, '#ff6b81', 16);
    }

    function drop(x, y, type) { s.drops.push({ x, y, type: type || pick(['weapon', 'shield', 'health']) }); }

    function update(dt) {
      const p = s.p;
      s.t += dt; s.cool -= dt; s.invuln -= dt;
      for (const st of stars) { st.y += st.z * 110 * dt; if (st.y > H) { st.y = 0; st.x = rand(0, W); } }

      let mx = (api.down('ArrowRight', 'KeyD') ? 1 : 0) - (api.down('ArrowLeft', 'KeyA') ? 1 : 0);
      let my = (api.down('ArrowDown', 'KeyS') ? 1 : 0) - (api.down('ArrowUp', 'KeyW') ? 1 : 0);
      p.x += mx * 390 * dt; p.y += my * 320 * dt;
      if (api.pointer.down) {
        const ty = api.pointer.y - (api.pointer.type === 'touch' ? 70 : 0);
        const d = dist(p.x, p.y, api.pointer.x, ty), step = Math.min(d, 520 * dt);
        if (d > 1) { p.x += (api.pointer.x - p.x) / d * step; p.y += (ty - p.y) / d * step; }
      }
      p.x = clamp(p.x, 26, W - 26); p.y = clamp(p.y, 80, H - 30);
      if (s.cool <= 0 && (api.down('Space') || api.pointer.down)) fire();

      if (!s.boss && !s.queue && !s.foes.length) { s.rest -= dt; if (s.rest <= 0) { s.rest = 2.2; startWave(); } }
      s.spawnT -= dt;
      if (s.queue && s.spawnT <= 0) { spawn(); s.queue--; s.spawnT = Math.max(.28, .95 - s.wave * .06); }

      const speedUp = 1 + Math.min(.7, s.wave * .05);
      for (const f of s.foes) {
        f.t += dt; f.flash -= dt; f.cool -= dt;
        if (f.kind === 'drone') f.y += 140 * speedUp * dt;
        else if (f.kind === 'weaver') { f.y += 90 * speedUp * dt; f.x = clamp(f.x0 + Math.sin(f.t * 3) * 130, 20, W - 20); }
        else if (f.kind === 'gunner') {
          if (f.t < 8) f.y += (f.stop - f.y) * dt * 1.5; else f.y += 120 * dt;
          if (f.cool <= 0 && f.y > 20) { enemyFire(f.x, f.y + 18, Math.atan2(p.y - f.y, p.x - f.x)); f.cool = Math.max(.9, 2.1 - s.wave * .1); }
        } else {
          f.y += 150 * speedUp * dt;
          if (f.y < p.y - 60) f.x += clamp(p.x - f.x, -170 * dt, 170 * dt);
        }
        if (dist(f.x, f.y, p.x, p.y) < FOES[f.kind].r + 16) { f.hp = 0; hurt(20); api.burst(f.x, f.y, FOES[f.kind].color, 18); }
      }

      const b = s.boss;
      if (b) {
        b.t += dt; b.cool -= dt;
        b.y += (120 - b.y) * dt * 1.2;
        b.x = W / 2 + Math.sin(b.t * (.6 + s.wave * .02)) * 330;
        if (b.cool <= 0 && b.y > 60) {
          const enraged = b.hp < b.max / 2;
          if (Math.floor(b.t / 4) % 2) { for (let i = -3; i <= 3; i++) enemyFire(b.x, b.y + 40, Math.PI / 2 + i * .22, 210); b.cool = enraged ? .8 : 1.15; }
          else { const a = Math.atan2(p.y - b.y, p.x - b.x); enemyFire(b.x - 40, b.y + 30, a, 340); enemyFire(b.x + 40, b.y + 30, a, 340); b.cool = enraged ? .28 : .45; }
        }
        if (dist(b.x, b.y, p.x, p.y) < b.r) hurt(30);
      }

      for (const q of s.shots) {
        q.x += q.vx * dt; q.y += q.vy * dt;
        for (const f of s.foes) {
          if (f.hp > 0 && dist(q.x, q.y, f.x, f.y) < FOES[f.kind].r + 4) {
            f.hp--; f.flash = .08; q.dead = true;
            if (f.hp <= 0) {
              const t = FOES[f.kind];
              s.kills++; api.score += t.pts; api.burst(f.x, f.y, t.color, 18); api.sfx('explode');
              if (Math.random() < .09) drop(f.x, f.y);
            }
            break;
          }
        }
        if (!q.dead && s.boss && dist(q.x, q.y, s.boss.x, s.boss.y) < s.boss.r) {
          q.dead = true; s.boss.hp--; api.burst(q.x, q.y, '#ffd27a', 3, 120);
          if (s.boss.hp <= 0) {
            api.score += 500 + s.wave * 100;
            api.burst(s.boss.x, s.boss.y, '#ffb020', 90, 420); api.shake(20); api.sfx('explode');
            api.float(s.boss.x, s.boss.y, 'BOSS DESTROYED', '#ffc94d', 32);
            drop(s.boss.x - 30, s.boss.y, 'weapon'); drop(s.boss.x + 30, s.boss.y, 'health');
            s.boss = null; s.enemyShots = [];
          }
        }
      }
      s.shots = s.shots.filter(q => !q.dead && q.y > -20);
      s.foes = s.foes.filter(f => f.hp > 0 && f.y < H + 40);

      for (const q of s.enemyShots) {
        q.x += q.vx * dt; q.y += q.vy * dt;
        if (dist(q.x, q.y, p.x, p.y) < 17) { q.dead = true; hurt(12); }
      }
      s.enemyShots = s.enemyShots.filter(q => !q.dead && q.x > -20 && q.x < W + 20 && q.y > -20 && q.y < H + 20);

      for (const d of s.drops) {
        d.y += 95 * dt;
        if (dist(d.x, d.y, p.x, p.y) < 34) {
          d.dead = true; api.sfx('coin');
          if (d.type === 'weapon') { if (s.weapon < 3) s.weapon++; else api.score += 150; api.float(d.x, d.y, 'Cannons up', '#ffc94d', 20); }
          else if (d.type === 'shield') { s.shield = 1; api.float(d.x, d.y, 'Shield', '#7df9ff', 20); }
          else { p.hp = Math.min(100, p.hp + 30); api.float(d.x, d.y, '+30 hull', '#3ddc97', 20); }
        }
      }
      s.drops = s.drops.filter(d => !d.dead && d.y < H + 30);

      if (p.hp <= 0) { p.hp = 0; api.end({ title: 'Ship destroyed', lines: [`Reached wave <b>${s.wave}</b>`, `Enemies destroyed: <b>${s.kills}</b>`] }); }
    }

    function ship(c, x, y, scale, color, flip) {
      c.save(); c.translate(x, y); c.scale(scale, scale * flip);
      c.fillStyle = color; c.beginPath();
      [[0, -26], [8, -4], [25, 13], [7, 10], [0, 16], [-7, 10], [-25, 13], [-8, -4]].forEach(([a, b], i) => i ? c.lineTo(a, b) : c.moveTo(a, b));
      c.fill();
      circle(c, 0, -5, 5, '#c9f3ff');
      c.restore();
    }

    function render(c) {
      c.drawImage(nebula, 0, 0);
      for (const st of stars) { c.fillStyle = `rgba(255,255,255,${st.z})`; c.fillRect(st.x, st.y, st.z * 2.4, st.z * 2.4); }
      for (const q of s.shots) rrect(c, q.x - 3, q.y - 9, 6, 18, 3, '#7df9ff');
      for (const f of s.foes) {
        const t = FOES[f.kind];
        ship(c, f.x, f.y, t.r / 22, f.flash > 0 ? '#fff' : t.color, -1);
      }
      const b = s.boss;
      if (b) {
        c.save(); c.translate(b.x, b.y);
        c.fillStyle = '#7a2bb5'; c.beginPath(); c.moveTo(0, 62); c.lineTo(100, -8); c.lineTo(60, -44); c.lineTo(-60, -44); c.lineTo(-100, -8); c.closePath(); c.fill();
        rrect(c, -48, -30, 96, 48, 18, '#a83fd6');
        circle(c, 0, -4, 18 + Math.sin(b.t * 6) * 2, '#ff4d6d'); circle(c, -68, -10, 9, '#ffc94d'); circle(c, 68, -10, 9, '#ffc94d');
        c.restore();
        rrect(c, W / 2 - 200, 52, 400, 14, 6, 'rgba(0,0,0,.6)');
        rrect(c, W / 2 - 197, 55, 394 * b.hp / b.max, 8, 4, '#ff4d6d');
      }
      for (const q of s.enemyShots) { circle(c, q.x, q.y, 7, '#ff4d8d'); circle(c, q.x, q.y, 3, '#fff'); }
      for (const d of s.drops) {
        circle(c, d.x, d.y, 15, d.type === 'weapon' ? '#e79b12' : d.type === 'shield' ? '#1793c9' : '#27a86f');
        text(c, d.type === 'weapon' ? 'W' : d.type === 'shield' ? 'S' : '✚', d.x, d.y + 1, 17, '#fff', 'center');
      }
      const p = s.p;
      if (s.invuln <= 0 || Math.floor(s.t * 14) % 2) {
        circle(c, p.x, p.y + 20 + Math.sin(s.t * 40) * 2, 6, '#ffb020');
        ship(c, p.x, p.y, 1.05, '#22b8ff', 1);
      }
      if (s.shield > 0) { c.strokeStyle = '#7df9ff'; c.lineWidth = 3; circle(c, p.x, p.y, 34); c.stroke(); }

      rrect(c, 14, 12, 210, 22, 8, 'rgba(0,0,0,.6)');
      if (p.hp > 0) rrect(c, 17, 15, 204 * p.hp / 100, 16, 6, p.hp > 35 ? '#3ddc97' : '#ff4d6d');
      text(c, `HULL ${Math.ceil(p.hp)}`, 119, 24, 13, '#fff', 'center');
      text(c, `Wave ${s.wave} · Cannon ${s.weapon}`, 16, H - 20, 16, '#c3c8ea');
      text(c, `SCORE ${api.score}`, W - 18, 26, 24, '#fff', 'right');
    }

    return { reset, update, render, get state() { return s; } };
  }
});
