/* Drift Legends: top-down time attack with drift scoring on three tracks. */
PZ.register({
  id: 'drift', title: 'Drift Legends', category: 'racing', rating: 4.9,
  blurb: 'Pick a car, slide through every corner and beat the shrinking lap clock.',
  instructions: ['↑ / W accelerates, ↓ / S brakes and reverses, ← → or A D steer.', 'Hold Space (handbrake) in a corner to start a drift.',
    'Longer slides build a bigger multiplier. Touching the grass loses the unbanked drift.',
    'Finish every lap before the clock runs out. Each lap gives you less time.', 'Best lap times are saved for each track.'],
  options: [
    { key: 'car', label: 'Car', choices: [{ v: 'falcon', l: 'Falcon · balanced' }, { v: 'viper', l: 'Viper · fast, loose' }, { v: 'mule', l: 'Mule · grippy' }] },
    { key: 'track', label: 'Track', choices: [{ v: 'harbor', l: 'Harbor Loop' }, { v: 'canyon', l: 'Canyon Twist' }, { v: 'frost', l: 'Frost Ring' }] }
  ],
  touch: [[['ArrowLeft', '◀'], ['ArrowRight', '▶']], [['Space', 'Drift'], ['ArrowDown', 'Brake'], ['ArrowUp', 'Gas']]],
  create(api) {
    const { W, H, util } = api;
    const { clamp, circle, rrect, text, dist } = util;
    const WW = 1900, WH = 1200, ROAD = 184;
    const CARS = {
      falcon: { color: '#8b5cf6', accel: 330, top: 450, turn: 3.1, grip: 4.6 },
      viper: { color: '#ff3d68', accel: 380, top: 510, turn: 3.3, grip: 3.2 },
      mule: { color: '#ffb020', accel: 300, top: 405, turn: 2.95, grip: 6.5 }
    };
    const TRACKS = {
      harbor: { grass: '#14452c', road: '#30334a', edge: '#ff4d5e',
        pts: [[300, 300], [800, 200], [1400, 220], [1700, 460], [1600, 860], [1220, 990], [920, 770], [620, 990], [280, 870], [210, 560]] },
      canyon: { grass: '#7a4a2a', road: '#3c3336', edge: '#ffc94d',
        pts: [[250, 260], [620, 200], [850, 420], [1100, 440], [1320, 220], [1680, 260], [1700, 590], [1380, 700], [1650, 960], [1220, 1060], [820, 850], [450, 1030], [210, 820], [420, 540]] },
      frost: { grass: '#b9d8ee', road: '#4a5874', edge: '#2668d8',
        pts: [[420, 210], [1000, 250], [1520, 210], [1730, 460], [1470, 650], [1030, 500], [760, 710], [1340, 840], [1270, 1050], [500, 1040], [230, 820], [220, 400]] }
    };

    /** Closed Catmull-Rom spline through the control points. */
    function spline(pts) {
      const out = [], n = pts.length;
      for (let i = 0; i < n; i++) {
        const [p0, p1, p2, p3] = [-1, 0, 1, 2].map(o => pts[(i + o + n) % n]);
        for (let j = 0; j < 24; j++) {
          const t = j / 24, t2 = t * t, t3 = t2 * t;
          const f = k => .5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3);
          out.push({ x: f(0), y: f(1) });
        }
      }
      return out;
    }

    let s, track, path, base, baseKey;
    const marks = util.layer(WW, WH, () => {});
    const mctx = marks.getContext('2d');

    function paint() {
      return util.layer(WW, WH, c => {
        c.fillStyle = track.grass; c.fillRect(0, 0, WW, WH);
        for (let i = 0; i < 900; i++) circle(c, (i * 797) % WW, (i * 463) % WH, 3 + (i % 5), 'rgba(0,0,0,.09)');
        c.lineJoin = 'round'; c.lineCap = 'round';
        const loop = (width, color, dash) => {
          c.beginPath(); path.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath();
          c.setLineDash(dash || []); c.lineWidth = width; c.strokeStyle = color; c.stroke();
        };
        loop(ROAD + 22, '#f1f3ff');
        c.lineCap = 'butt'; loop(ROAD + 22, track.edge, [26, 26]);
        loop(ROAD, track.road);
        loop(3, 'rgba(255,255,255,.35)', [22, 30]);
        c.setLineDash([]);
        const a = path[0], b = path[2];
        c.save(); c.translate(a.x, a.y); c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
        for (let i = 0; i < 2; i++) for (let j = 0; j < ROAD / 16; j++) {
          c.fillStyle = (i + j) % 2 ? '#111' : '#fff'; c.fillRect(i * 16 - 16, -ROAD / 2 + j * 16, 16, 16);
        }
        c.restore();
      });
    }

    const lapLimit = lap => Math.max(s.length / 340, s.length / 240 + 5 - (lap - 1) * .9);

    function reset(options) {
      const trackKey = TRACKS[options.track] ? options.track : 'harbor';
      track = TRACKS[trackKey];
      if (baseKey !== trackKey) { path = spline(track.pts); base = paint(); baseKey = trackKey; }
      mctx.clearRect(0, 0, WW, WH);
      const start = path[0], ahead = path[3];
      s = { key: trackKey, car: CARS[options.car] || CARS.falcon, x: start.x, y: start.y, a: Math.atan2(ahead.y - start.y, ahead.x - start.x), vx: 0, vy: 0,
        index: 0, travel: 0, lap: 1, lapTime: 0, last: 0, combo: 0, pending: 0, straight: 0, drifting: false, off: false, grass: 0, t: 0, wheels: null, left: 0,
        length: path.reduce((sum, p, i) => sum + dist(p.x, p.y, path[(i + 1) % path.length].x, path[(i + 1) % path.length].y), 0) };
      s.left = lapLimit(1) + 2;
      s.best = (api.progress().laps || {})[trackKey] || 0;
    }

    /** Nearest centre-line point, searched near the previous one so shortcuts do not count. */
    function locate() {
      const n = path.length;
      let best = s.index, bd = Infinity;
      for (let o = -18; o <= 18; o++) {
        const i = (s.index + o + n) % n, d = dist(s.x, s.y, path[i].x, path[i].y);
        if (d < bd) { bd = d; best = i; }
      }
      let delta = best - s.index;
      if (delta > n / 2) delta -= n; else if (delta < -n / 2) delta += n;
      s.index = best; s.travel += delta;
      return bd;
    }

    function bankDrift() {
      if (s.pending > 20) {
        const pts = Math.round(s.pending);
        api.score += pts;
        api.float(W / 2, 170, `DRIFT +${pts}`, '#ffc94d', 30); api.sfx('coin');
      }
      s.pending = 0; s.combo = 0;
    }

    function finishLap() {
      const time = s.lapTime;
      const record = !s.best || time < s.best;
      if (record) { s.best = time; api.save({ laps: { ...(api.progress().laps || {}), [s.key]: time } }); }
      const bonus = 500 + Math.round(s.left * 40);
      api.score += bonus;
      api.float(W / 2, 220, `LAP ${s.lap}: ${time.toFixed(2)}s${record ? ' · RECORD!' : ''}  +${bonus}`, record ? '#3ddc97' : '#fff', 30);
      api.sfx('clear');
      s.lap++; s.last = time; s.lapTime = 0; s.left = lapLimit(s.lap);
    }

    function update(dt) {
      const car = s.car;
      s.t += dt; s.lapTime += dt; s.left -= dt;
      const gas = api.down('ArrowUp', 'KeyW'), brake = api.down('ArrowDown', 'KeyS'), hand = api.down('Space');
      const steer = (api.down('ArrowRight', 'KeyD') ? 1 : 0) - (api.down('ArrowLeft', 'KeyA') ? 1 : 0);

      let fx = Math.cos(s.a), fy = Math.sin(s.a);
      let forward = s.vx * fx + s.vy * fy, side = -s.vx * fy + s.vy * fx;
      if (gas) forward += car.accel * dt;
      if (brake) forward -= (forward > 0 ? 520 : 180) * dt;
      forward *= Math.exp(-(gas ? .12 : .7) * dt);
      if (hand) forward *= Math.exp(-.5 * dt);
      forward = clamp(forward, -140, car.top);

      const grip = hand ? 1.1 : Math.abs(side) > 120 ? car.grip * .6 : car.grip;
      side *= Math.exp(-grip * dt);
      const authority = clamp(Math.abs(forward) / 170, 0, 1) * (forward < 0 ? -1 : 1);
      const turn = steer * car.turn * (hand ? 1.3 : 1) * authority * dt;
      // the velocity is rebuilt from the old heading, so turning creates sideways slip
      s.vx = fx * forward - fy * side; s.vy = fy * forward + fx * side;
      s.a += turn;
      s.x = clamp(s.x + s.vx * dt, 20, WW - 20); s.y = clamp(s.y + s.vy * dt, 20, WH - 20);

      s.off = locate() > ROAD / 2 + 6;
      s.grass = s.off ? s.grass + dt : 0;
      if (s.off) {
        const k = Math.exp(-2.2 * dt);
        s.vx *= k; s.vy *= k;
        if (s.grass > .3) {
          if (s.pending > 20) { api.float(W / 2, 170, 'Drift lost', '#ff6b81'); api.sfx('hurt'); }
          s.pending = 0; s.combo = 0;
        }
        if (Math.hypot(s.vx, s.vy) > 120) api.shake(3);
      }

      fx = Math.cos(s.a); fy = Math.sin(s.a);
      const slip = -s.vx * fy + s.vy * fx, speed = Math.hypot(s.vx, s.vy);
      s.drifting = !s.off && Math.abs(slip) > 75 && speed > 140;
      const wheels = [-1, 1].map(w => ({ x: s.x - fx * 18 - fy * 13 * w, y: s.y - fy * 18 + fx * 13 * w }));
      if (s.drifting) {
        s.straight = 0; s.combo += dt;
        s.pending += Math.abs(slip) * dt * .7 * Math.min(5, 1 + Math.floor(s.combo / 1.2));
        if (s.wheels) {
          mctx.strokeStyle = 'rgba(8,8,14,.45)'; mctx.lineWidth = 6; mctx.beginPath();
          wheels.forEach((w, i) => { mctx.moveTo(s.wheels[i].x, s.wheels[i].y); mctx.lineTo(w.x, w.y); });
          mctx.stroke();
        }
      } else if ((s.straight += dt) > .45) bankDrift();
      s.wheels = s.drifting ? wheels : null;

      if (s.travel >= path.length * s.lap) finishLap();
      if (s.left <= 0) {
        bankDrift(); api.sfx('whistle');
        api.end({ title: 'Time up!', lines: [`Laps completed: <b>${s.lap - 1}</b>`, s.best ? `Best lap on this track: <b>${s.best.toFixed(2)}s</b>` : 'No full lap yet'] });
      }
      api.engine(50 + speed * .4, .05);
    }

    function drawCar(c, x, y, a, color) {
      c.save(); c.translate(x, y); c.rotate(a);
      rrect(c, -24, -12, 52, 30, 8, 'rgba(0,0,0,.3)');
      c.fillStyle = '#0b0b12';
      for (const [wx, wy] of [[-20, -18], [10, -18], [-20, 11], [10, 11]]) c.fillRect(wx, wy, 13, 7);
      rrect(c, -27, -15, 54, 30, 9, color);
      rrect(c, -10, -11, 21, 22, 5, '#10183a');
      c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(-25, -3, 14, 6); c.fillRect(13, -3, 13, 6);
      c.fillStyle = '#fff5b0'; c.fillRect(24, -12, 4, 7); c.fillRect(24, 5, 4, 7);
      c.fillStyle = '#ff2f4d'; c.fillRect(-28, -12, 3, 7); c.fillRect(-28, 5, 3, 7);
      c.restore();
    }

    function render(c) {
      const cx = clamp(s.x - W / 2 + s.vx * .18, 0, WW - W), cy = clamp(s.y - H / 2 + s.vy * .18, 0, WH - H);
      c.drawImage(base, cx, cy, W, H, 0, 0, W, H);
      c.drawImage(marks, cx, cy, W, H, 0, 0, W, H);
      if (s.drifting && Math.random() < .7) api.burst(s.x - Math.cos(s.a) * 22 - cx, s.y - Math.sin(s.a) * 22 - cy, 'rgba(220,225,245,.55)', 1, 60);
      drawCar(c, s.x - cx, s.y - cy, s.a, s.car.color);

      rrect(c, 14, 12, 230, 96, 12, 'rgba(6,8,18,.72)');
      text(c, `LAP ${s.lap}`, 28, 34, 20, '#9fe8ff');
      text(c, `${s.lapTime.toFixed(2)}s`, 228, 34, 22, '#fff', 'right');
      text(c, `Best ${s.best ? s.best.toFixed(2) + 's' : '—'}`, 28, 62, 15, '#c3c8ea');
      text(c, `Time left ${Math.max(0, s.left).toFixed(1)}`, 28, 90, 19, s.left < 4 ? '#ff6b81' : '#ffc94d');
      text(c, `SCORE ${api.score}`, W / 2, 28, 26, '#fff', 'center');
      if (s.pending > 20) text(c, `${Math.round(s.pending)}  x${Math.min(5, 1 + Math.floor(s.combo / 1.2))}`, W / 2, 66, 30, '#ffc94d', 'center');
      text(c, `${Math.round(Math.hypot(s.vx, s.vy) * .5)} km/h`, W - 20, H - 26, 24, '#9fe8ff', 'right');

      // minimap
      const mx = W - 200, my = 14, k = .097;
      rrect(c, mx, my, 186, 118, 10, 'rgba(6,8,18,.72)');
      c.beginPath(); path.forEach((p, i) => i ? c.lineTo(mx + p.x * k + 1, my + p.y * k + 1) : c.moveTo(mx + p.x * k + 1, my + p.y * k + 1));
      c.closePath(); c.strokeStyle = '#c3c8ea'; c.lineWidth = 5; c.stroke();
      circle(c, mx + s.x * k + 1, my + s.y * k + 1, 5, s.car.color);
    }

    return { reset, update, render, get state() { return s; }, get path() { return path; }, road: ROAD };
  }
});
