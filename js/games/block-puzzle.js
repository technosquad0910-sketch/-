/* Block Puzzle: place shapes on a 10×10 board and clear full rows and columns. */
PZ.register({
  id: 'block-puzzle', title: 'Block Puzzle', category: 'puzzle', rating: 4.8,
  blurb: 'Fit shapes, clear lines and chain combos. Your board is saved automatically.',
  instructions: ['Drag a shape from the right onto the board.', 'Keyboard: 1 2 3 choose a shape, arrows move it, Space places it.',
    'Fill a whole row or column to clear it. Clearing several at once, or on consecutive turns, pays more.',
    'The game ends when none of your shapes fit. Bigger shapes appear as your score grows.'],
  touch: [],
  create(api) {
    const { W, H, util } = api;
    const { clamp, rrect, text, pick } = util;
    const N = 10, CELL = 52, OX = 70, OY = 50, TRAY_X = 800, TRAY_Y = [130, 300, 470];
    const COLORS = ['#ff4d8d', '#22b8ff', '#8b5cf6', '#ffc94d', '#3ddc97', '#ff8a3d'];
    const small = ['#', '##', '#|#', '###', '#|#|#', '##|#.', '##|.#', '#.|##', '.#|##', '##|##'];
    const big = ['####', '#|#|#|#', '#####', '#|#|#|#|#', '###|#..|#..', '###|..#|..#', '#..|#..|###', '..#|..#|###',
      '###|###', '##|##|##', '###|###|###', '###|.#.', '.#.|###', '##.|.##', '.##|##.'];
    const parse = str => str.split('|').flatMap((row, y) => [...row].map((ch, x) => ch === '#' ? [x, y] : null).filter(Boolean));
    let s;

    const makePiece = () => {
      const pool = Math.random() < clamp(.25 + api.score / 2500, .25, .7) ? big : small;
      return { shape: pick(pool), color: util.randi(1, COLORS.length) };
    };
    const cellsOf = p => parse(p.shape);
    const sizeOf = p => cellsOf(p).reduce(([w, h], [x, y]) => [Math.max(w, x + 1), Math.max(h, y + 1)], [0, 0]);
    const fits = (p, gx, gy) => cellsOf(p).every(([x, y]) => gx + x >= 0 && gx + x < N && gy + y >= 0 && gy + y < N && !s.board[gy + y][gx + x]);
    const fitsAnywhere = p => s.board.some((row, y) => row.some((_, x) => fits(p, x, y)));

    function validSave(run) {
      return run && Array.isArray(run.board) && run.board.length === N && run.board.every(r => Array.isArray(r) && r.length === N) &&
        Array.isArray(run.tray) && run.tray.length === 3 && run.tray.every(p => p === null || (p && typeof p.shape === 'string'));
    }
    const persist = () => api.save({ run: { board: s.board, tray: s.tray, score: api.score, combo: s.combo, lines: s.lines } });

    function reset(options, fresh) {
      const run = api.progress().run;
      s = { sel: null, drag: false, cursor: [4, 4], combo: 0, lines: 0, flash: [], tray: [], board: [] };
      if (!fresh && validSave(run)) {
        s.board = run.board.map(r => r.slice()); s.tray = run.tray.slice(); s.combo = run.combo || 0; s.lines = run.lines || 0;
        api.score = run.score || 0;
      } else {
        s.board = Array.from({ length: N }, () => Array(N).fill(0));
        deal();
        if (fresh) api.save({ run: null });
      }
    }
    function deal() { s.tray = [makePiece(), makePiece(), makePiece()]; }

    function place(i, gx, gy) {
      const piece = s.tray[i];
      if (!piece || !fits(piece, gx, gy)) { api.sfx('hit'); return false; }
      const cells = cellsOf(piece);
      for (const [x, y] of cells) s.board[gy + y][gx + x] = piece.color;
      s.tray[i] = null; s.sel = null;
      api.score += cells.length;
      api.sfx('place');

      const rows = [], cols = [];
      for (let k = 0; k < N; k++) {
        if (s.board[k].every(Boolean)) rows.push(k);
        if (s.board.every(r => r[k])) cols.push(k);
      }
      const n = rows.length + cols.length;
      if (n) {
        s.combo++; s.lines += n;
        const bonus = 10 * n * (n + 1) / 2 * Math.min(5, s.combo);
        api.score += bonus;
        const clear = (x, y) => {
          if (!s.board[y][x]) return;
          s.flash.push({ x, y, t: .35 });
          api.burst(OX + x * CELL + CELL / 2, OY + y * CELL + CELL / 2, COLORS[s.board[y][x] - 1], 3, 160);
          s.board[y][x] = 0;
        };
        rows.forEach(y => { for (let x = 0; x < N; x++) clear(x, y); });
        cols.forEach(x => { for (let y = 0; y < N; y++) clear(x, y); });
        api.float(OX + CELL * 5, OY + CELL * 5, `+${bonus}${s.combo > 1 ? `  COMBO x${s.combo}` : ''}`, '#ffc94d', 36);
        api.shake(4 + n * 2);
        api.sfx('clear');
      } else s.combo = 0;

      if (s.tray.every(p => !p)) deal();
      if (!s.tray.some(p => p && fitsAnywhere(p))) {
        api.save({ run: null });
        api.end({ title: 'No moves left', lines: [`Lines cleared: <b>${s.lines}</b>`] });
      } else persist();
      return true;
    }

    /** Board cell where the dragged piece would land, centred on the pointer. */
    function dropCell() {
      const [w, h] = sizeOf(s.tray[s.sel]);
      const lift = api.pointer.type === 'touch' ? CELL * 1.6 : 0;
      return [Math.round((api.pointer.x - OX) / CELL - w / 2), Math.round((api.pointer.y - lift - OY) / CELL - h / 2)];
    }

    function select(i) {
      if (!s.tray[i]) return;
      s.sel = i;
      const [w, h] = sizeOf(s.tray[i]);
      s.cursor = [clamp(s.cursor[0], 0, N - w), clamp(s.cursor[1], 0, N - h)];
    }

    function keydown(code) {
      const num = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[code];
      if (num !== undefined) return select(num);
      if (s.sel === null) { const i = s.tray.findIndex(Boolean); if (code.startsWith('Arrow')) select(i); return; }
      const [w, h] = sizeOf(s.tray[s.sel]);
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code];
      if (d) s.cursor = [clamp(s.cursor[0] + d[0], 0, N - w), clamp(s.cursor[1] + d[1], 0, N - h)];
      if (code === 'Space' || code === 'Enter') place(s.sel, ...s.cursor);
    }

    function block(c, x, y, size, color, alpha = 1) {
      c.globalAlpha = alpha;
      rrect(c, x + 2, y + 2, size - 4, size - 4, size * .18, color);
      rrect(c, x + 6, y + 5, size - 12, size * .2, size * .1, 'rgba(255,255,255,.35)');
      c.globalAlpha = 1;
    }
    const drawPiece = (c, p, x, y, size, alpha) => cellsOf(p).forEach(([cx, cy]) => block(c, x + cx * size, y + cy * size, size, COLORS[p.color - 1], alpha));

    function render(c) {
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#1a1248'); g.addColorStop(1, '#0a1630');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      rrect(c, OX - 10, OY - 10, N * CELL + 20, N * CELL + 20, 16, '#080a1c');
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        rrect(c, OX + x * CELL + 2, OY + y * CELL + 2, CELL - 4, CELL - 4, 9, (x + y) % 2 ? '#171c40' : '#1b2149');
        if (s.board[y][x]) block(c, OX + x * CELL, OY + y * CELL, CELL, COLORS[s.board[y][x] - 1]);
      }
      for (const f of s.flash) rrect(c, OX + f.x * CELL, OY + f.y * CELL, CELL, CELL, 10, `rgba(255,255,255,${f.t * 2.5})`);

      TRAY_Y.forEach((ty, i) => {
        rrect(c, TRAY_X - 100, ty - 78, 200, 156, 16, s.sel === i ? '#2c2470' : '#10142f');
        text(c, String(i + 1), TRAY_X - 84, ty - 62, 16, '#949bc4');
        const p = s.tray[i];
        if (!p || (s.drag && s.sel === i)) return;
        const [w, h] = sizeOf(p);
        const size = Math.min(30, 140 / Math.max(w, h));
        drawPiece(c, p, TRAY_X - w * size / 2, ty - h * size / 2, size, fitsAnywhere(p) ? 1 : .3);
      });

      if (s.sel !== null && s.tray[s.sel]) {
        const p = s.tray[s.sel];
        const [gx, gy] = s.drag ? dropCell() : s.cursor;
        if (fits(p, gx, gy)) drawPiece(c, p, OX + gx * CELL, OY + gy * CELL, CELL, .45);
        else if (!s.drag) cellsOf(p).forEach(([x, y]) => rrect(c, OX + (gx + x) * CELL + 4, OY + (gy + y) * CELL + 4, CELL - 8, CELL - 8, 8, 'rgba(255,60,90,.5)'));
        if (s.drag) {
          const [w, h] = sizeOf(p), lift = api.pointer.type === 'touch' ? CELL * 1.6 : 0;
          drawPiece(c, p, api.pointer.x - w * CELL / 2, api.pointer.y - lift - h * CELL / 2, CELL, .85);
        }
      }
      text(c, 'SCORE', 636, 45, 15, '#949bc4', 'center');
      text(c, String(api.score), 636, 76, 30, '#fff', 'center');
      text(c, 'BEST', 636, 130, 15, '#949bc4', 'center');
      text(c, String(Math.max(api.best, api.score)), 636, 158, 24, '#ffc94d', 'center');
      text(c, 'LINES', 636, 212, 15, '#949bc4', 'center');
      text(c, String(s.lines), 636, 240, 24, '#22b8ff', 'center');
    }

    return {
      reset, render, keydown, place,
      update(dt) { s.flash.forEach(f => { f.t -= dt; }); s.flash = s.flash.filter(f => f.t > 0); },
      pointerdown(p) {
        const i = TRAY_Y.findIndex(ty => Math.abs(p.x - TRAY_X) < 100 && Math.abs(p.y - ty) < 78);
        if (i >= 0 && s.tray[i]) { s.sel = i; s.drag = true; api.sfx('click'); }
      },
      pointerup() {
        if (!s.drag) return;
        s.drag = false;
        const [gx, gy] = dropCell();
        const overBoard = api.pointer.x < OX + N * CELL + CELL && s.tray[s.sel];
        if (overBoard) place(s.sel, gx, gy);
        s.sel = null;
      },
      get state() { return s; }
    };
  }
});
