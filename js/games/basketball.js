/* Basketball Stars: drag-to-aim shooting against a moving hoop and a jumping defender. */
PZ.register({
  id: 'basketball', title: 'Basketball Stars', category: 'sports', rating: 4.5,
  blurb: 'Pull back, let fly, and drain shots as the hoop starts moving.',
  instructions: ['Drag anywhere, pull away from the hoop, then release (slingshot aim).',
    'Keyboard: ↑ ↓ set angle, ← → set power, Space shoots.', 'A clean swish is worth 3; a streak multiplies points.',
    'The hoop moves after 3 baskets and a defender appears after 6.', 'Five misses end the game.'],
  touch: [],
  create(api) {
    const { W, H, util } = api;
    const { clamp, rand, dist, circle, rrect, text } = util;
    const G = 900, R = 20, MAXV = 1150, RIM = 42, FLOOR = 540;
    let s;

    const court = util.layer(W, H, c => {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#101a45'); g.addColorStop(1, '#3a1d52');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      for (let row = 0; row < 7; row++) for (let x = (row % 2) * 12; x < W; x += 24)
        circle(c, x, 230 + row * 34, 9, ['#2a2f66', '#3b2a63', '#263a6e', '#47285a'][(x / 24 + row) & 3]);
      c.fillStyle = '#b5692d'; c.fillRect(0, FLOOR, W, H - FLOOR);
      c.fillStyle = '#93521f';
      for (let x = 0; x < W; x += 60) c.fillRect(x, FLOOR, 3, H - FLOOR);
      c.fillStyle = '#fff'; c.fillRect(0, FLOOR, W, 4);
    });

    function reset() {
      s = { made: 0, misses: 0, streak: 0, hoop: { x: 780, y: 260 }, t: 0, angle: 52, power: 74, drag: null, ball: null, def: null, wait: 0 };
      newBall();
    }
    function newBall() {
      s.ball = { x: s.made < 2 ? 240 : rand(130, 420), y: FLOOR - R - 70, vx: 0, vy: 0, live: false, touched: false, scored: false, age: 0, spin: 0 };
      s.def = s.made >= 6 ? { x: s.ball.x + rand(130, 200), h: 0, jump: 0 } : null;
    }

    function shoot(vx, vy) {
      const b = s.ball;
      if (b.live || s.wait > 0) return;
      b.vx = vx; b.vy = vy; b.live = true;
      if (s.def) s.def.jump = .01;
      api.sfx('swish');
    }
    const keyVelocity = () => {
      const v = s.power / 100 * MAXV, a = s.angle * Math.PI / 180;
      return [Math.cos(a) * v, -Math.sin(a) * v];
    };
    function dragVelocity() {
      let vx = (s.drag.x - api.pointer.x) * 6, vy = (s.drag.y - api.pointer.y) * 6;
      const v = Math.hypot(vx, vy);
      if (v > MAXV) { vx *= MAXV / v; vy *= MAXV / v; }
      return [vx, vy];
    }

    function bounceOff(b, cx, cy, radius, keep) {
      const d = dist(b.x, b.y, cx, cy), min = R + radius;
      if (d >= min || d === 0) return false;
      const nx = (b.x - cx) / d, ny = (b.y - cy) / d, dot = b.vx * nx + b.vy * ny;
      b.x = cx + nx * min; b.y = cy + ny * min;
      if (dot < 0) { b.vx -= (1 + keep) * dot * nx; b.vy -= (1 + keep) * dot * ny; return true; }
      return false;
    }

    function update(dt) {
      s.t += dt;
      const lvl = Math.max(0, s.made - 2);
      if (lvl > 0) {
        s.hoop.y = 260 + Math.sin(s.t * Math.min(2.4, .7 + lvl * .12)) * Math.min(100, 30 + lvl * 9);
        s.hoop.x = 780 - (s.made >= 9 ? (Math.sin(s.t * .8) + 1) * 60 : 0);
      }
      s.angle = clamp(s.angle + ((api.down('ArrowUp') ? 1 : 0) - (api.down('ArrowDown') ? 1 : 0)) * 45 * dt, 15, 82);
      s.power = clamp(s.power + ((api.down('ArrowRight') ? 1 : 0) - (api.down('ArrowLeft') ? 1 : 0)) * 35 * dt, 30, 100);
      if (s.wait > 0) { s.wait -= dt; if (s.wait <= 0) finishShot(); }

      const d = s.def;
      if (d && d.jump > 0) {
        d.jump += dt;
        d.h = Math.max(0, Math.sin(Math.min(1, d.jump / .9) * Math.PI) * Math.min(150, 70 + s.made * 5));
      }

      const b = s.ball;
      if (!b.live) return;
      b.age += dt;
      for (let i = 0; i < 4; i++) {
        const step = dt / 4, prevY = b.y;
        b.vy += G * step; b.x += b.vx * step; b.y += b.vy * step; b.spin += b.vx * step / R;
        const { x: hx, y: hy } = s.hoop;
        let rim = bounceOff(b, hx - RIM, hy, 4, .55);
        rim = bounceOff(b, hx + RIM, hy, 4, .55) || rim;
        if (rim) { b.touched = true; api.sfx('bounce'); }
        const board = hx + RIM + 12;
        if (b.vx > 0 && b.x + R > board && b.x < board + 14 && b.y > hy - 110 && b.y < hy + 14) {
          b.x = board - R; b.vx *= -.6; b.touched = true; api.sfx('bounce');
        }
        if (d && d.jump > 0 && bounceOff(b, d.x, FLOOR - 120 - d.h, 24, .4)) {
          api.sfx('hit'); api.float(b.x, b.y - 30, 'BLOCKED!', '#ff6b81');
        }
        if (!b.scored && b.vy > 0 && prevY < hy && b.y >= hy && Math.abs(b.x - hx) < RIM - 8) score(b);
        if (b.y + R > FLOOR) {
          b.y = FLOOR - R;
          if (b.vy > 90) api.sfx('bounce');
          b.vy *= -.55; b.vx *= .7;
          if (!s.wait) s.wait = .5;
        }
      }
      if ((b.x < -60 || b.x > W + 60 || b.age > 5) && !s.wait) s.wait = .1;
    }

    function score(b) {
      b.scored = true;
      s.made++; s.streak++;
      const mult = Math.min(4, 1 + Math.floor((s.streak - 1) / 2));
      const pts = (b.touched ? 2 : 3) * mult;
      api.score += pts;
      api.float(s.hoop.x, s.hoop.y - 50, `${b.touched ? '' : 'SWISH '}+${pts}${mult > 1 ? ` (x${mult})` : ''}`, '#ffc94d', 30);
      api.burst(s.hoop.x, s.hoop.y + 30, '#ffc94d', 24);
      api.sfx('coin');
      b.vx *= .25; b.vy *= .5;
    }

    function finishShot() {
      s.wait = 0;
      if (!s.ball.scored) {
        s.misses++; s.streak = 0;
        api.float(W / 2, 200, 'Miss', '#ff6b81', 32);
        api.sfx('hurt');
        if (s.misses >= 5) { api.end({ title: 'Full time!', lines: [`Baskets made: <b>${s.made}</b>`] }); return; }
      }
      newBall();
    }

    function preview(c, vx, vy) {
      const b = s.ball;
      for (let i = 1; i <= 11; i++) {
        const t = i * .055;
        circle(c, b.x + vx * t, b.y + vy * t + .5 * G * t * t, 5 - i * .3, `rgba(255,255,255,${.85 - i * .06})`);
      }
    }

    function render(c) {
      c.drawImage(court, 0, 0);
      const { x, y } = s.hoop;
      c.fillStyle = '#59628c'; c.fillRect(x + RIM + 22, y - 50, 14, FLOOR - y + 50);
      rrect(c, x + RIM + 10, y - 112, 14, 126, 4, '#dfe8ff');
      c.strokeStyle = '#ff5a36'; c.lineWidth = 4; c.strokeRect(x + RIM + 12, y - 45, 9, 42);
      // net
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2; c.beginPath();
      for (let i = 0; i <= 4; i++) {
        const top = x - RIM + i * RIM / 2, bottom = x - RIM * .55 + i * RIM * .275;
        c.moveTo(top, y); c.lineTo(bottom, y + 52);
        if (i < 4) { c.moveTo(top, y); c.lineTo(bottom + RIM * .275, y + 52); }
      }
      c.stroke();

      const b = s.ball;
      // shooter
      c.fillStyle = '#22b8ff'; rrect(c, b.x - 40, b.y + 30, 30, 48, 10, '#8b5cf6');
      circle(c, b.x - 25, b.y + 14, 16, '#ffd2a6');
      c.strokeStyle = '#ffd2a6'; c.lineWidth = 9; c.lineCap = 'round';
      c.beginPath(); c.moveTo(b.x - 20, b.y + 42); c.lineTo(b.live ? b.x : b.x - 2, b.live ? b.y + 20 : b.y + 16); c.stroke();
      c.strokeStyle = '#111a3a'; c.beginPath(); c.moveTo(b.x - 32, b.y + 76); c.lineTo(b.x - 38, FLOOR); c.moveTo(b.x - 18, b.y + 76); c.lineTo(b.x - 10, FLOOR); c.stroke();

      if (s.def) {
        const d = s.def, top = FLOOR - 120 - d.h;
        rrect(c, d.x - 18, top + 38, 36, 60, 12, '#e8324f');
        circle(c, d.x, top + 24, 16, '#c98a62');
        circle(c, d.x, top, 24, 'rgba(255,107,129,.35)');
        c.strokeStyle = '#c98a62'; c.lineWidth = 10; c.beginPath(); c.moveTo(d.x - 10, top + 50); c.lineTo(d.x, top); c.stroke();
        c.strokeStyle = '#111a3a'; c.beginPath(); c.moveTo(d.x - 9, top + 98); c.lineTo(d.x - 12, FLOOR - d.h); c.moveTo(d.x + 9, top + 98); c.lineTo(d.x + 12, FLOOR - d.h); c.stroke();
      }

      if (!b.live) {
        if (s.drag && api.pointer.down) preview(c, ...dragVelocity());
        else preview(c, ...keyVelocity());
      }
      c.save(); c.translate(b.x, b.y); c.rotate(b.spin);
      circle(c, 0, 0, R, '#ff8a2a');
      c.strokeStyle = '#4a210a'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-R, 0); c.lineTo(R, 0); c.moveTo(0, -R); c.lineTo(0, R); c.stroke();
      c.beginPath(); c.arc(-R, 0, R * .9, -.9, .9); c.stroke(); c.beginPath(); c.arc(R, 0, R * .9, 2.25, 4.05); c.stroke();
      c.restore();
      // front of the rim is drawn over the ball
      c.strokeStyle = '#ff5a36'; c.lineWidth = 7; c.beginPath(); c.moveTo(x - RIM, y); c.lineTo(x + RIM + 12, y); c.stroke();

      text(c, `SCORE ${api.score}`, 20, 32, 28);
      text(c, `Streak ${s.streak}`, 20, 64, 18, '#ffc94d');
      text(c, `Angle ${Math.round(s.angle)}°  Power ${Math.round(s.power)}%`, W / 2, 28, 17, '#c3c8ea', 'center');
      text(c, 'Lives ' + '●'.repeat(5 - s.misses) + '○'.repeat(s.misses), W - 20, 32, 22, '#ff8a2a', 'right');
    }

    return {
      reset, update, render,
      pointerdown(p) { if (!s.ball.live) s.drag = { x: p.x, y: p.y }; },
      pointerup() {
        if (!s.drag) return;
        const [vx, vy] = dragVelocity();
        s.drag = null;
        if (Math.hypot(vx, vy) > 250) shoot(vx, vy); // ignore accidental taps
      },
      keydown(code) { if (code === 'Space') shoot(...keyVelocity()); },
      shoot,
      get state() { return s; }
    };
  }
});
