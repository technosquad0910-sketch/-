/* Penalty Challenge: aim, charge the shot and beat a keeper who learns. */
PZ.register({
  id: 'penalty', title: 'Penalty Challenge', category: 'sports', rating: 4.3,
  blurb: 'Five kicks a round against a keeper who gets sharper every time.',
  instructions: ['Aim with the mouse (or arrow keys).', 'Hold the mouse button or Space to charge, release to shoot.',
    'More power is harder to save, but near the red zone the ball sprays.', 'Each round has 5 kicks. Score the target number to advance.',
    'The keeper reads repeated corners, so mix them up.'],
  touch: [],
  create(api) {
    const { W, H, util } = api;
    const { clamp, lerp, rand, dist, circle, rrect, text } = util;
    const GOAL = { l: 210, r: 750, t: 130, b: 390 }, SPOT = { x: 480, y: 520 }, HOME = { x: 480, y: 300 };
    let s;

    const pitch = util.layer(W, H, c => {
      c.fillStyle = '#10184a'; c.fillRect(0, 0, W, 210);
      for (let i = 0; i < 1400; i++) circle(c, rand(0, W), rand(30, 290), 4, util.pick(['#ff4d8d', '#22b8ff', '#ffc94d', '#8b5cf6', '#e9ecf8', '#2a2f66', '#2a2f66']));
      c.fillStyle = 'rgba(8,12,40,.45)'; c.fillRect(0, 0, W, 300);
      for (let i = 0; i < 7; i++) { c.fillStyle = i % 2 ? '#1d7f3f' : '#1a7239'; c.fillRect(0, 300 + i * 45, W, 45); }
      c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(0, GOAL.b + 2); c.lineTo(W, GOAL.b + 2); c.moveTo(120, GOAL.b); c.lineTo(20, H); c.moveTo(840, GOAL.b); c.lineTo(940, H); c.stroke();
      circle(c, SPOT.x, SPOT.y + 22, 8, '#fff');
      c.strokeStyle = 'rgba(220,230,255,.35)'; c.lineWidth = 1; c.beginPath();
      for (let x = GOAL.l; x <= GOAL.r; x += 20) { c.moveTo(x, GOAL.t); c.lineTo(x, GOAL.b); }
      for (let y = GOAL.t; y <= GOAL.b; y += 20) { c.moveTo(GOAL.l, y); c.lineTo(GOAL.r, y); }
      c.stroke();
      c.strokeStyle = '#fff'; c.lineWidth = 10; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(GOAL.l, GOAL.b); c.lineTo(GOAL.l, GOAL.t); c.lineTo(GOAL.r, GOAL.t); c.lineTo(GOAL.r, GOAL.b); c.stroke();
    });

    const target = () => Math.min(4, s.round < 3 ? 3 : 4);

    function reset() {
      s = { round: 1, kicks: [], goals: 0, total: 0, phase: 'aim', aim: { x: 480, y: 240 }, power: 0, charging: false, pdir: 1,
        shot: null, t: 0, wait: 0, message: '', history: [], keeper: { x: HOME.x, y: HOME.y, lean: 0 } };
    }

    function charge() { if (s.phase === 'aim' && !s.charging) { s.charging = true; s.power = 0; s.pdir = 1; } }

    function shoot() {
      if (s.phase !== 'aim' || !s.charging) return;
      s.charging = false;
      const p = Math.max(.12, s.power);
      const err = 6 + Math.max(0, p - .8) * 420 + Math.max(0, .3 - p) * 120;
      const end = { x: s.aim.x + rand(-err, err), y: s.aim.y + rand(-err, err) * .7 - Math.max(0, p - .9) * 250 };
      const flight = lerp(.85, .36, p);

      // the keeper either reads the shot or guesses, favouring the side you used before
      const skill = clamp(.12 + s.round * .1, 0, .7);
      let dive;
      if (Math.random() < skill) dive = { x: end.x + rand(-45, 45), y: end.y + rand(-35, 35) };
      else {
        const lean = s.history.reduce((a, x) => a + Math.sign(x - 480), 0);
        const side = lean && Math.random() < .65 ? Math.sign(lean) : util.pick([-1, 0, 1]);
        dive = { x: 480 + side * rand(130, 210), y: rand(190, 320) };
      }
      dive.x = clamp(dive.x, GOAL.l + 40, GOAL.r - 40);
      dive.y = clamp(dive.y, GOAL.t + 45, HOME.y + 40);
      s.history = [...s.history, s.aim.x].slice(-4);

      const from = { x: s.keeper.x, y: s.keeper.y };
      const d = dist(from.x, from.y, dive.x, dive.y);
      const reachable = d ? clamp((flight - .06) * (560 + s.round * 40) / d, 0, 1) : 1;
      s.shot = { end, flight, t: 0, from, to: { x: lerp(from.x, dive.x, reachable), y: lerp(from.y, dive.y, reachable) }, power: p };
      s.phase = 'flight';
      api.sfx('kick');
    }

    /** Where did the ball end up: 'goal', 'save', 'post' or 'wide'. */
    function judge() {
      const { end, to } = s.shot;
      const inX = end.x > GOAL.l && end.x < GOAL.r, inY = end.y > GOAL.t;
      const post = (Math.abs(end.x - GOAL.l) < 14 || Math.abs(end.x - GOAL.r) < 14) && end.y > GOAL.t - 14 ||
        Math.abs(end.y - GOAL.t) < 12 && end.x > GOAL.l - 14 && end.x < GOAL.r + 14;
      // keeper reach is an ellipse stretched in the direction of the dive
      const dx = end.x - to.x, dy = end.y - to.y, reach = 60 + Math.min(16, s.round * 3);
      if ((dx / (reach * 1.25)) ** 2 + (dy / reach) ** 2 < 1 && inX) return 'save';
      if (post) return 'post';
      return inX && inY ? 'goal' : 'wide';
    }

    function resolve() {
      const result = judge(), { end } = s.shot;
      const goal = result === 'goal';
      s.kicks.push(goal);
      if (goal) {
        s.goals++; s.total++;
        const corner = Math.abs(end.x - 480) > 190 && (end.y < 210 || end.y > 320);
        const pts = 100 * s.round + (corner ? 50 : 0) + Math.round(s.shot.power * 30);
        api.score += pts;
        s.message = corner ? `TOP CLASS! +${pts}` : `GOAL! +${pts}`;
        api.burst(end.x, end.y, '#ffc94d', 34, 300); api.sfx('win'); api.shake(8);
      } else {
        s.message = { save: 'SAVED!', post: 'OFF THE FRAME!', wide: 'MISSED!' }[result];
        api.sfx(result === 'post' ? 'bounce' : 'hurt');
      }
      s.result = result; s.phase = 'result'; s.wait = 1.5;
    }

    function next() {
      s.shot = null; s.keeper = { x: HOME.x, y: HOME.y, lean: 0 }; s.phase = 'aim'; s.message = '';
      if (s.kicks.length < 5) return;
      if (s.goals >= target()) {
        s.round++; s.goals = 0; s.kicks = [];
        api.float(W / 2, 250, `ROUND ${s.round}`, '#22b8ff', 52); api.sfx('power');
      } else api.end({ title: 'Knocked out', lines: [`Reached round <b>${s.round}</b>`, `Goals scored: <b>${s.total}</b>`] });
    }

    function update(dt) {
      s.t += dt;
      const move = 280 * dt;
      s.aim.x = clamp(s.aim.x + ((api.down('ArrowRight') ? 1 : 0) - (api.down('ArrowLeft') ? 1 : 0)) * move, GOAL.l - 30, GOAL.r + 30);
      s.aim.y = clamp(s.aim.y + ((api.down('ArrowDown') ? 1 : 0) - (api.down('ArrowUp') ? 1 : 0)) * move, GOAL.t - 20, GOAL.b - 12);
      if (s.phase === 'aim') {
        if (s.charging) {
          s.power += s.pdir * dt * (.9 + s.round * .08);
          if (s.power >= 1) { s.power = 1; s.pdir = -1; } else if (s.power <= 0) { s.power = 0; s.pdir = 1; }
        }
        // from round 3 the keeper shuffles along the line before the kick
        if (s.round >= 3) s.keeper.x = 480 + Math.sin(s.t * (1.4 + s.round * .15)) * Math.min(90, s.round * 16);
      } else if (s.phase === 'flight') {
        const k = s.shot;
        k.t += dt;
        const p = Math.min(1, k.t / k.flight);
        s.keeper.x = lerp(k.from.x, k.to.x, p); s.keeper.y = lerp(k.from.y, k.to.y, p);
        s.keeper.lean = clamp((k.to.x - 480) / 150, -1.3, 1.3) * p;
        if (p >= 1) resolve();
      } else {
        s.wait -= dt;
        if (s.wait <= 0) next();
      }
    }

    function drawKeeper(c) {
      const k = s.keeper;
      c.save(); c.translate(k.x, k.y); c.rotate(k.lean);
      c.lineCap = 'round';
      c.strokeStyle = '#111a3a'; c.lineWidth = 17; c.beginPath(); c.moveTo(-10, 28); c.lineTo(-20, 85); c.moveTo(10, 28); c.lineTo(20, 85); c.stroke();
      c.strokeStyle = '#ffc94d'; c.lineWidth = 14; c.beginPath(); c.moveTo(-18, -14); c.lineTo(-48, -44); c.moveTo(18, -14); c.lineTo(48, -44); c.stroke();
      circle(c, -52, -49, 12, '#3ddc97'); circle(c, 52, -49, 12, '#3ddc97');
      rrect(c, -24, -28, 48, 62, 16, '#ffc94d');
      text(c, '1', 0, 4, 22, '#fff', 'center');
      circle(c, 0, -46, 18, '#ffd2a6');
      c.fillStyle = '#4a2a12'; c.beginPath(); c.arc(0, -50, 18, Math.PI, 0); c.fill();
      c.restore();
    }

    function drawBall(c, x, y, r, spin) {
      circle(c, x, y, r, '#fff');
      c.save(); c.translate(x, y); c.rotate(spin);
      circle(c, 0, 0, r * .36, '#151a30');
      for (let i = 0; i < 5; i++) { const a = i * 1.2566; circle(c, Math.cos(a) * r * .75, Math.sin(a) * r * .75, r * .17, '#151a30'); }
      c.restore();
    }

    function render(c) {
      c.drawImage(pitch, 0, 0);
      drawKeeper(c);
      if (s.shot) {
        const p = Math.min(1, s.shot.t / s.shot.flight), e = s.shot.end;
        let x = lerp(SPOT.x, e.x, p), y = lerp(SPOT.y, e.y, p) - Math.sin(p * Math.PI) * 50;
        if (s.phase === 'result' && s.result !== 'goal') {
          const f = 1.5 - s.wait; // rebound
          x += (e.x - s.shot.to.x) * f * 1.3; y += f * f * 190 - f * 90;
        }
        drawBall(c, x, y, lerp(22, 14, p), s.shot.t * 14);
      } else {
        circle(c, SPOT.x, SPOT.y + 20, 16, 'rgba(0,0,0,.3)');
        drawBall(c, SPOT.x, SPOT.y, 22, 0);
        c.strokeStyle = '#ff4d8d'; c.lineWidth = 3;
        circle(c, s.aim.x, s.aim.y, 17); c.stroke();
        c.beginPath(); c.moveTo(s.aim.x - 26, s.aim.y); c.lineTo(s.aim.x + 26, s.aim.y); c.moveTo(s.aim.x, s.aim.y - 26); c.lineTo(s.aim.x, s.aim.y + 26); c.stroke();
      }
      rrect(c, 30, 450, 30, 130, 8, 'rgba(0,0,0,.6)');
      const fill = 122 * s.power;
      if (fill > 2) rrect(c, 34, 576 - fill, 22, fill, 5, s.power > .8 ? '#ff4d6d' : s.power > .45 ? '#ffc94d' : '#3ddc97');
      text(c, 'POWER', 45, 436, 13, '#fff', 'center');

      text(c, `SCORE ${api.score}`, 20, 30, 26);
      text(c, `Round ${s.round} · need ${target()} of 5`, 20, 62, 18, '#c3c8ea');
      for (let i = 0; i < 5; i++) {
        const x = W - 190 + i * 40;
        circle(c, x, 36, 15, s.kicks[i] === undefined ? 'rgba(255,255,255,.18)' : s.kicks[i] ? '#3ddc97' : '#ff4d6d');
        if (s.kicks[i] !== undefined) text(c, s.kicks[i] ? '✓' : '✕', x, 37, 18, '#fff', 'center');
      }
      if (s.message) text(c, s.message, W / 2, 80, 44, s.result === 'goal' ? '#ffc94d' : '#ff6b81', 'center');
    }

    function aimAt(p) {
      if (s.phase === 'aim') s.aim = { x: clamp(p.x, GOAL.l - 30, GOAL.r + 30), y: clamp(p.y, GOAL.t - 20, GOAL.b - 12) };
    }

    return {
      reset, update, render,
      pointermove: aimAt,
      pointerdown(p) { aimAt(p); charge(); },
      pointerup: shoot,
      keydown(code) { if (code === 'Space') charge(); },
      keyup(code) { if (code === 'Space') shoot(); },
      get state() { return s; }
    };
  }
});
