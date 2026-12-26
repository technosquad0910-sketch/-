/* Traffic Racer: pseudo-3D highway dodging. */
PZ.register({
  id: 'traffic-racer', title: 'Traffic Racer', category: 'racing', rating: 4.7,
  blurb: 'Weave through evening traffic on a winding pseudo-3D highway.',
  instructions: ['Steer with ← → or A D.', '↑ / W accelerates, ↓ / S brakes. Faster driving scores faster.',
    'Overtake cars for bonus points; pass very close for a near-miss bonus.', 'You have 3 lives. Traffic gets denser with distance.'],
  touch: [[['ArrowLeft', '◀'], ['ArrowRight', '▶']], [['ArrowDown', 'Brake'], ['ArrowUp', 'Gas']]],
  create(api) {
    const { W, H, util } = api;
    const { clamp, rand, pick, rrect, text } = util;
    const HY = 220, DEPTH = 360, ROAD = 430, PLAYER_Z = 1.15, LANES = [-0.62, 0, 0.62];
    const COLORS = ['#22b8ff', '#ffc94d', '#3ddc97', '#e9ecf8', '#b06bff', '#ff8a3d'];
    let s;

    const sky = util.layer(W, HY + 1, c => {
      const g = c.createLinearGradient(0, 0, 0, HY);
      g.addColorStop(0, '#1b1150'); g.addColorStop(.7, '#8a3a86'); g.addColorStop(1, '#ff8a66');
      c.fillStyle = g; c.fillRect(0, 0, W, HY + 1);
      util.circle(c, W * .68, HY - 26, 52, '#ffd27a');
      for (let x = 0; x < W; x += 34) {
        const h = 24 + ((x * 37) % 71);
        c.fillStyle = '#171036'; c.fillRect(x, HY - h, 30, h + 1);
        c.fillStyle = '#ffd98a';
        for (let y = HY - h + 7; y < HY - 8; y += 12) if ((x + y) % 3) c.fillRect(x + 6 + (y % 2) * 10, y, 4, 4);
      }
    });

    function reset() {
      s = { px: 0, speed: 100, dist: 0, cars: [], next: 5, lives: 3, invuln: 0, curve: 0, curveTo: 0, curveT: 3, bonus: 0, t: 0 };
    }
    const level = () => 1 + Math.floor(s.dist / 700);

    function spawnRow() {
      const blocked = Math.random() < clamp(.18 + level() * .08, 0, .65) ? 2 : 1;
      const lanes = [0, 1, 2].sort(() => Math.random() - .5).slice(0, blocked);
      for (const lane of lanes) s.cars.push({ x: LANES[lane], z: 15, color: pick(COLORS), truck: Math.random() < .18, passed: false });
    }

    function update(dt) {
      s.t += dt;
      const top = Math.min(300, 210 + level() * 12);
      if (api.down('ArrowUp', 'KeyW')) s.speed += 75 * dt;
      else if (api.down('ArrowDown', 'KeyS')) s.speed -= 190 * dt;
      else s.speed += (140 - s.speed) * .6 * dt;
      const offroad = Math.abs(s.px) > 1.02;
      if (offroad) { s.speed -= 120 * dt; api.shake(3); }
      s.speed = clamp(s.speed, 90, top);

      const steer = (api.down('ArrowRight', 'KeyD') ? 1 : 0) - (api.down('ArrowLeft', 'KeyA') ? 1 : 0);
      s.px = clamp(s.px + (steer * 1.9 - s.curve * (s.speed / 300) * .45) * dt, -1.3, 1.3);

      s.curveT -= dt;
      if (s.curveT <= 0) { s.curveTo = pick([-1, -.6, 0, 0, .6, 1]); s.curveT = rand(3, 6); }
      s.curve += (s.curveTo - s.curve) * dt * .8;

      const rel = (s.speed - 70) / 30;       // closing speed in depth units per second
      s.dist += s.speed / 3.6 * dt;
      s.next -= rel * dt;
      if (s.next <= 0) { spawnRow(); s.next = Math.max(3.4, 6.2 - level() * .35) + rand(0, 1); }
      s.invuln = Math.max(0, s.invuln - dt);

      for (const car of s.cars) {
        car.z -= rel * dt;
        const dx = Math.abs(car.x - s.px);
        if (s.invuln <= 0 && Math.abs(car.z - PLAYER_Z) < (car.truck ? .2 : .15) && dx < .37) crash(car);
        else if (!car.passed && car.z < PLAYER_Z - .2) {
          car.passed = true;
          const near = dx < .52;
          s.bonus += near ? 120 : 50;
          api.float(W / 2, 400, near ? 'Near miss +120' : '+50', near ? '#ffc94d' : '#9fe8ff', near ? 26 : 20);
        }
      }
      s.cars = s.cars.filter(c => c.z > .75);
      api.score = Math.floor(s.dist / 3) + s.bonus;
      api.engine(55 + s.speed * .55, .05);
    }

    function crash(car) {
      s.lives--;
      s.invuln = 2.2;
      s.speed = 90;
      s.cars = s.cars.filter(c => c !== car && c.z > 6);
      api.sfx('crash'); api.shake(18);
      api.burst(W / 2, 520, '#ffb020', 40, 420);
      if (s.lives <= 0) api.end({ title: 'Wrecked!', lines: [`Distance: <b>${(s.dist / 1000).toFixed(2)} km</b>`, `Traffic level reached: ${level()}`] });
    }

    const bend = z => s.curve * 420 * Math.pow(1 - 1 / Math.max(1, z), 2);
    const center = z => W / 2 - (s.px * ROAD) / z + bend(z);

    function drawRoad(c) {
      for (let y = HY; y < H; y += 4) {
        const z = DEPTH / (y - HY + 2), half = ROAD / z, cx = center(z);
        const odd = Math.floor((z * 2 + s.dist / 6)) % 2 === 0;
        c.fillStyle = odd ? '#17422f' : '#1b4d37'; c.fillRect(0, y, W, 4);
        c.fillStyle = odd ? '#ff4d6d' : '#f1f3ff'; c.fillRect(cx - half * 1.09, y, half * 2.18, 4);
        c.fillStyle = odd ? '#2c2e44' : '#31334b'; c.fillRect(cx - half, y, half * 2, 4);
        if (odd) {
          c.fillStyle = '#eef0ff';
          for (const l of [-.31, .31]) c.fillRect(cx + l * half - 4 / z, y, 8 / z + 1, 4);
        }
      }
      // roadside lamps give the sense of speed
      for (let i = 9; i >= 0; i--) {
        const z = 1 + ((i * 1.6 - (s.dist / 12) % 1.6) + 1.6);
        const half = ROAD / z, y = HY + DEPTH / z, h = 210 / z;
        for (const side of [-1, 1]) {
          const x = center(z) + side * half * 1.28;
          c.fillStyle = '#8d93b8'; c.fillRect(x - 3 / z, y - h, 7 / z, h);
          util.circle(c, x, y - h, 11 / z, '#ffe9a8');
        }
      }
    }

    function drawCar(c, x, y, k, color, truck) {
      c.save(); c.translate(x, y); c.scale(k, k);
      c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.ellipse(0, 0, 104, 18, 0, 0, 7); c.fill();
      c.fillStyle = '#0c0c14'; c.fillRect(-90, -36, 34, 36); c.fillRect(56, -36, 34, 36);
      if (truck) {
        rrect(c, -88, -190, 176, 168, 10, color);
        c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(-4, -182, 8, 150);
      } else {
        rrect(c, -92, -76, 184, 58, 18, color);
        c.fillStyle = color; c.beginPath(); c.moveTo(-66, -74); c.lineTo(-44, -122); c.lineTo(44, -122); c.lineTo(66, -74); c.fill();
        c.fillStyle = '#10183a'; c.beginPath(); c.moveTo(-54, -77); c.lineTo(-37, -112); c.lineTo(37, -112); c.lineTo(54, -77); c.fill();
      }
      rrect(c, -80, -60, 36, 15, 5, '#ff2f4d'); rrect(c, 44, -60, 36, 15, 5, '#ff2f4d');
      rrect(c, -24, -48, 48, 18, 3, '#eef0ff');
      c.restore();
    }

    function render(c) {
      c.drawImage(sky, 0, 0);
      drawRoad(c);
      for (const car of [...s.cars].sort((a, b) => b.z - a.z)) {
        drawCar(c, center(car.z) + car.x * ROAD / car.z, HY + DEPTH / car.z, 1 / car.z, car.color, car.truck);
      }
      if (s.invuln <= 0 || Math.floor(s.invuln * 10) % 2) {
        const tilt = (api.down('ArrowRight', 'KeyD') ? 1 : 0) - (api.down('ArrowLeft', 'KeyA') ? 1 : 0);
        c.save(); c.translate(W / 2, HY + DEPTH / PLAYER_Z + Math.sin(s.t * 30) * .7); c.rotate(tilt * .045);
        drawCar(c, 0, 0, 1 / PLAYER_Z, '#ff3d68');
        c.restore();
      }
      rrect(c, 16, 14, 250, 76, 12, 'rgba(6,8,18,.7)');
      text(c, `${Math.round(s.speed)} km/h`, 30, 38, 28, '#9fe8ff');
      text(c, `${(s.dist / 1000).toFixed(2)} km · level ${level()}`, 30, 70, 16, '#c3c8ea');
      text(c, `SCORE ${Math.floor(api.score)}`, W - 20, 32, 24, '#fff', 'right');
      text(c, '♥'.repeat(Math.max(0, s.lives)), W - 20, 66, 28, '#ff4d6d', 'right');
    }

    return { reset, update, render, get state() { return s; } };
  }
});
