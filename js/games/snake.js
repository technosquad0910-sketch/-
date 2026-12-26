/* Snake Evolution: grid snake with themes, golden fruit and growing hazards. */
PZ.register({
  id: 'snake', title: 'Snake Evolution', category: 'puzzle', rating: 4.4,
  blurb: 'A modern snake that speeds up, evolves colour and dodges falling rocks.',
  instructions: ['Steer with the arrow keys or WASD. Swipe on touch screens.', 'Eat fruit to grow. Golden fruit is worth five times more but vanishes.',
    'Every 4 fruits the snake evolves: it gets faster and a new rock appears.', 'Avoid walls, rocks and your own tail.'],
  options: [{ key: 'theme', label: 'Theme', choices: [{ v: 'neon', l: 'Neon' }, { v: 'jungle', l: 'Jungle' }, { v: 'lava', l: 'Lava' }, { v: 'ice', l: 'Ice' }] }],
  touch: [[['ArrowLeft', '◀'], ['ArrowUp', '▲'], ['ArrowDown', '▼'], ['ArrowRight', '▶']]],
  create(api) {
    const { W, H, util } = api;
    const { circle, rrect, text, randi } = util;
    const CELL = 30, COLS = W / CELL, ROWS = H / CELL;
    const THEMES = {
      neon: { a: '#0a0d24', b: '#0d1130', hue: 265, food: '#ff4d8d', rock: '#3d4677' },
      jungle: { a: '#12351f', b: '#153d24', hue: 80, food: '#ff5a3d', rock: '#6b5a41' },
      lava: { a: '#210c0c', b: '#2a0f0d', hue: 12, food: '#4de1ff', rock: '#56383a' },
      ice: { a: '#cfe8fb', b: '#dff1ff', hue: 205, food: '#e8324f', rock: '#7f9bb8' }
    };
    const DIRS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
    let s, theme, swipe = null;

    const same = (a, b) => a && b && a.x === b.x && a.y === b.y;
    const occupied = p => s.body.some(b => same(b, p)) || s.rocks.some(r => same(r, p)) || same(s.food, p) || same(s.gold, p);
    function freeCell(minDist = 0) {
      for (let i = 0; i < 500; i++) {
        const p = { x: randi(0, COLS - 1), y: randi(0, ROWS - 1) };
        if (!occupied(p) && Math.abs(p.x - s.body[0].x) + Math.abs(p.y - s.body[0].y) >= minDist) return p;
      }
      return null;
    }

    function reset(options) {
      theme = THEMES[options.theme] || THEMES.neon;
      s = { body: [{ x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }], dir: [1, 0], queue: [], acc: 0, eaten: 0, rocks: [], food: null, gold: null, goldT: 0, t: 0 };
      s.food = { x: 16, y: 10 };
    }
    const stage = () => 1 + Math.floor(s.eaten / 4);
    const interval = () => Math.max(.058, .14 - (stage() - 1) * .011);

    function turn(d) {
      const last = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
      if (s.queue.length < 3 && (d[0] !== -last[0] || d[1] !== -last[1]) && (d[0] !== last[0] || d[1] !== last[1])) s.queue.push(d);
    }

    function move() {
      if (s.queue.length) s.dir = s.queue.shift();
      const head = { x: s.body[0].x + s.dir[0], y: s.body[0].y + s.dir[1] };
      const eats = same(head, s.food), golden = same(head, s.gold);
      const tail = eats || golden ? s.body : s.body.slice(0, -1); // the tail moves out of the way
      if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS || tail.some(b => same(b, head)) || s.rocks.some(r => same(r, head))) {
        api.sfx('crash'); api.shake(14);
        api.end({ title: 'Crunch!', lines: [`Fruit eaten: <b>${s.eaten}</b>`, `Evolution stage: <b>${stage()}</b>`, `Length: ${s.body.length}`] });
        return;
      }
      s.body.unshift(head);
      if (!eats && !golden) { s.body.pop(); return; }

      const px = head.x * CELL + CELL / 2, py = head.y * CELL + CELL / 2;
      if (golden) {
        api.score += 50; s.gold = null;
        api.float(px, py, '+50', '#ffc94d', 30); api.burst(px, py, '#ffc94d', 20); api.sfx('power');
        return;
      }
      s.eaten++; api.score += 10;
      api.burst(px, py, theme.food, 12); api.float(px, py, '+10', theme.food); api.sfx('coin');
      s.food = null; s.food = freeCell(3);
      if (s.eaten % 4 === 0) {
        const rock = freeCell(8);
        if (rock) s.rocks.push(rock);
        api.float(W / 2, 80, `EVOLUTION ${stage()}`, '#ffc94d', 34); api.sfx('clear');
      }
      if (s.eaten % 3 === 0 && !s.gold) { s.gold = freeCell(4); s.goldT = 6; }
      if (!s.food) api.end({ title: 'Board filled!', win: true });
    }

    function update(dt) {
      s.t += dt;
      if (s.gold) { s.goldT -= dt; if (s.goldT <= 0) s.gold = null; }
      s.acc += dt;
      if (s.acc >= interval()) { s.acc -= interval(); move(); } // the shortest step is longer than one frame
    }

    function render(c) {
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        c.fillStyle = (x + y) % 2 ? theme.a : theme.b; c.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
      for (const r of s.rocks) { rrect(c, r.x * CELL + 2, r.y * CELL + 3, 26, 25, 10, theme.rock); circle(c, r.x * CELL + 11, r.y * CELL + 11, 4, 'rgba(255,255,255,.25)'); }
      if (s.food) {
        const x = s.food.x * CELL + 15, y = s.food.y * CELL + 16, r = 11 + Math.sin(s.t * 6) * 1.5;
        circle(c, x, y, r + 5, 'rgba(255,255,255,.14)'); circle(c, x, y, r, theme.food); circle(c, x - 4, y - 4, 3, '#fff');
        rrect(c, x - 1, y - r - 6, 3, 8, 1, '#3ddc97');
      }
      if (s.gold) {
        const x = s.gold.x * CELL + 15, y = s.gold.y * CELL + 15;
        circle(c, x, y, 17, 'rgba(255,201,77,.3)'); circle(c, x, y, 11, '#ffc94d');
        c.strokeStyle = '#ffc94d'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 18, -1.57, -1.57 + Math.PI * 2 * s.goldT / 6); c.stroke();
      }
      const n = s.body.length, shift = (stage() - 1) * 28;
      for (let i = n - 1; i >= 0; i--) {
        const b = s.body[i], k = 1 - i / n * .35;
        const size = (CELL - 3) * k;
        rrect(c, b.x * CELL + (CELL - size) / 2, b.y * CELL + (CELL - size) / 2, size, size, size * .42,
          `hsl(${theme.hue + shift + i * 3}, 85%, ${i ? 55 : 66}%)`);
      }
      const h = s.body[0], hx = h.x * CELL + 15, hy = h.y * CELL + 15, [dx, dy] = s.dir;
      for (const side of [-1, 1]) {
        const ex = hx + dx * 5 - dy * 7 * side, ey = hy + dy * 5 + dx * 7 * side;
        circle(c, ex, ey, 5, '#fff'); circle(c, ex + dx * 2, ey + dy * 2, 2.5, '#111');
      }
      text(c, `SCORE ${api.score}`, 14, 22, 22);
      text(c, `Stage ${stage()}  ·  Length ${n}`, W - 14, 22, 18, '#fff', 'right');
    }

    return {
      reset, update, render,
      keydown(code) { if (DIRS[code]) turn(DIRS[code]); },
      pointerdown(p) { swipe = { x: p.x, y: p.y }; },
      pointermove(p) {
        if (!swipe || !p.down) return;
        const dx = p.x - swipe.x, dy = p.y - swipe.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 45) return;
        turn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
        swipe = { x: p.x, y: p.y };
      },
      get state() { return s; }
    };
  }
});
