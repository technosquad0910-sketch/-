/*
 * Shared game framework.
 * A game calls PZ.register({id, title, category, ..., create(api)}) and create() returns
 * { reset(options), update(dt), render(ctx), keydown?, keyup?, pointerdown?, pointermove?, pointerup? }.
 * The GameHost here owns the loop, input, start/pause/game-over screens and records.
 */
window.PZ = (() => {
  const W = 960, H = 600;
  const games = [];

  const util = {
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    rand: (a, b) => a + Math.random() * (b - a),
    randi: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
    pick: a => a[Math.floor(Math.random() * a.length)],
    dist: (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by),
    rrect(c, x, y, w, h, r, fill) {
      r = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
      c.closePath();
      if (fill) { c.fillStyle = fill; c.fill(); }
    },
    circle(c, x, y, r, fill) {
      c.beginPath(); c.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
      if (fill) { c.fillStyle = fill; c.fill(); }
    },
    text(c, str, x, y, size = 20, color = '#fff', align = 'left') {
      c.font = `800 ${size}px "Segoe UI", system-ui, sans-serif`;
      c.textAlign = align; c.textBaseline = 'middle';
      c.lineWidth = Math.max(3, size / 6); c.strokeStyle = 'rgba(5,6,13,.75)'; c.lineJoin = 'round';
      c.strokeText(str, x, y);
      c.fillStyle = color; c.fillText(str, x, y);
    },
    /** Off-screen canvas for backgrounds that never change. */
    layer(w, h, draw) {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      draw(cv.getContext('2d'));
      return cv;
    }
  };

  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  };

  const CAPTURED = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

  class GameHost {
    constructor(def, stage, touchBar, hooks = {}) {
      this.def = def; this.stage = stage; this.hooks = hooks;
      this.state = 'start'; this.keys = new Set(); this.particles = []; this.floaters = [];
      this.score = 0; this.shakeAmt = 0; this.overAt = 0; this.lastT = 0;
      this.pointer = { x: W / 2, y: H / 2, down: false, type: 'mouse' };
      this.options = {};
      const saved = PZStore.progress(def.id);
      for (const o of def.options || []) {
        const ok = o.choices.some(c => c.v === saved[o.key]);
        this.options[o.key] = ok ? saved[o.key] : o.choices[0].v;
      }

      this.canvas = el('canvas');
      this.canvas.width = W; this.canvas.height = H;
      this.canvas.setAttribute('aria-label', def.title + ' game area');
      this.ctx = this.canvas.getContext('2d');
      this.overlay = el('div', 'overlay');
      stage.append(this.canvas, this.overlay);

      this.game = def.create(this.makeApi());
      this.game.reset(this.options);
      this.bind(touchBar);
      this.showStart();
      this.fit();
      this.raf = requestAnimationFrame(t => this.loop(t));
    }

    makeApi() {
      const host = this;
      return {
        W, H, util,
        down: (...codes) => codes.some(c => host.keys.has(c)),
        pointer: host.pointer,
        sfx: n => PZAudio.play(n),
        engine: (f, v) => PZAudio.engine(f, v),
        get score() { return host.score; },
        set score(v) { if (host.state !== 'over') host.score = v; },
        get best() { return PZStore.best(host.def.id); },
        progress: () => PZStore.progress(host.def.id),
        save: patch => PZStore.saveProgress(host.def.id, patch),
        end: info => host.gameOver(info),
        shake: n => { host.shakeAmt = Math.max(host.shakeAmt, n); },
        burst(x, y, color, n = 12, speed = 220) {
          for (let i = 0; i < n && host.particles.length < 350; i++) {
            const a = Math.random() * Math.PI * 2, s = util.rand(speed * .25, speed);
            host.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: util.rand(.3, .7), r: util.rand(2, 5), color });
          }
        },
        float(x, y, str, color = '#fff', size = 24) { host.floaters.push({ x, y, str, color, size, t: 1 }); }
      };
    }

    /* ----- state changes ----- */
    /** Keep a record reached in a run that is abandoned by restarting or leaving. */
    bank() {
      if ((this.state === 'playing' || this.state === 'paused') && this.score > 0) PZStore.submitScore(this.def.id, this.score);
    }
    start() {
      this.bank();
      const fresh = this.state !== 'start'; // true for restart / play again
      this.score = 0; this.particles = []; this.floaters = []; this.shakeAmt = 0;
      this.keys.clear(); this.pointer.down = false;
      PZAudio.silence();
      this.game.reset(this.options, fresh);
      this.state = 'playing';
      this.hideOverlay();
      PZStore.countPlay(this.def.id);
      PZAudio.play('click');
      this.notify();
    }
    pause() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.release();
      PZAudio.silence();
      this.showPanel(`<h3>Paused</h3><p class="score-line">Score <b>${Math.floor(this.score)}</b></p>`,
        [['Resume', () => this.resume(), true], ['Restart', () => this.start()]]);
      this.notify();
    }
    resume() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      this.hideOverlay();
      this.notify();
    }
    togglePause() { this.state === 'paused' ? this.resume() : this.pause(); }

    gameOver(info = {}) {
      if (this.state !== 'playing') return;
      this.state = 'over';
      this.overAt = performance.now();
      this.release();
      PZAudio.silence();
      const score = Math.floor(info.score !== undefined ? info.score : this.score);
      this.score = score;
      const record = PZStore.submitScore(this.def.id, score);
      PZAudio.play(info.win || record ? 'win' : 'lose');
      const lines = (info.lines || []).map(l => `<p>${l}</p>`).join('');
      this.showPanel(
        `<h3>${info.title || 'Game Over'}</h3>${record ? '<span class="badge gold">New best score!</span>' : ''}
         <p class="score-line">Score <b>${score}</b> · Best <b>${PZStore.best(this.def.id)}</b></p>${lines}`,
        [['Play again', () => this.start(), true]], true);
      this.notify();
    }

    /* ----- overlay screens ----- */
    hideOverlay() { this.overlay.hidden = true; this.overlay.innerHTML = ''; }
    showPanel(html, buttons, withOptions) {
      const panel = el('div', 'panel', html);
      if (withOptions) this.addOptions(panel);
      const row = el('div', 'panel-actions');
      for (const [label, fn, primary] of buttons) {
        const b = el('button', 'btn' + (primary ? ' primary' : ''), label);
        b.type = 'button';
        b.addEventListener('click', fn);
        row.append(b);
      }
      panel.append(row);
      this.overlay.innerHTML = '';
      this.overlay.append(panel);
      this.overlay.hidden = false;
    }
    addOptions(panel) {
      for (const o of this.def.options || []) {
        const group = el('div', 'options', `<span>${o.label}</span>`);
        for (const c of o.choices) {
          const b = el('button', 'opt', c.l);
          b.type = 'button';
          b.dataset.value = c.v;
          b.setAttribute('aria-pressed', this.options[o.key] === c.v);
          b.addEventListener('click', () => {
            this.options[o.key] = c.v;
            PZStore.saveProgress(this.def.id, { [o.key]: c.v });
            for (const s of group.querySelectorAll('.opt')) s.setAttribute('aria-pressed', s === b);
            if (this.state === 'start') this.game.reset(this.options);
            PZAudio.play('click');
          });
          group.append(b);
        }
        panel.append(group);
      }
    }
    showStart() {
      const best = PZStore.best(this.def.id);
      this.showPanel(
        `<h3>${this.def.title}</h3><p>${this.def.blurb}</p>${best ? `<p class="score-line">Best <b>${best}</b></p>` : ''}`,
        [['▶ Play', () => this.start(), true]], true);
    }

    notify() { if (this.hooks.onChange) this.hooks.onChange(this.state); }

    /* ----- input ----- */
    press(code) {
      if (this.state !== 'playing') return;
      this.keys.add(code);
      if (this.game.keydown) this.game.keydown(code);
    }
    lift(code) {
      if (!this.keys.delete(code)) return;
      if (this.game.keyup && this.state === 'playing') this.game.keyup(code);
    }
    release() { this.keys.clear(); this.pointer.down = false; }

    point(e) {
      const r = this.canvas.getBoundingClientRect();
      this.pointer.x = (e.clientX - r.left) * W / (r.width || W);
      this.pointer.y = (e.clientY - r.top) * H / (r.height || H);
      this.pointer.type = e.pointerType || 'mouse';
      return this.pointer;
    }

    bind(touchBar) {
      this.offs = [];
      const on = (target, type, fn, opts) => {
        target.addEventListener(type, fn, opts);
        this.offs.push(() => target.removeEventListener(type, fn, opts));
      };
      on(window, 'keydown', e => {
        const tag = e.target.tagName;
        if (tag === 'INPUT' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
        if (CAPTURED.includes(e.code)) e.preventDefault();
        if (e.repeat) return;
        if (e.code === 'KeyM') return this.hooks.onSound && this.hooks.onSound();
        if (e.code === 'KeyF') return this.hooks.onFullscreen && this.hooks.onFullscreen();
        if (e.code === 'KeyP' || e.code === 'Escape') return this.togglePause();
        if (e.code === 'KeyR') { if (this.state !== 'start') this.start(); return; }
        if (e.code === 'Enter' && tag === 'BUTTON') return; // the button handles it
        if (this.state === 'start' && (e.code === 'Enter' || e.code === 'Space')) return this.start();
        if (this.state === 'over') {
          if (e.code === 'Enter' && performance.now() - this.overAt > 500) this.start();
          return;
        }
        if (this.state === 'paused') { if (e.code === 'Enter') this.resume(); return; }
        this.press(e.code);
      });
      on(window, 'keyup', e => this.lift(e.code));
      on(window, 'pagehide', () => this.bank());
      on(window, 'blur', () => this.pause());
      on(document, 'visibilitychange', () => { if (document.hidden) this.pause(); });
      on(this.canvas, 'pointerdown', e => {
        if (this.state !== 'playing') return;
        e.preventDefault();
        try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic event */ }
        const p = this.point(e);
        p.down = true;
        if (this.game.pointerdown) this.game.pointerdown(p, e.button);
      });
      on(this.canvas, 'pointermove', e => {
        const p = this.point(e);
        if (this.state === 'playing' && this.game.pointermove) this.game.pointermove(p);
      });
      const up = e => {
        const p = this.point(e);
        const was = p.down;
        p.down = false;
        if (was && this.state === 'playing' && this.game.pointerup) this.game.pointerup(p);
      };
      on(this.canvas, 'pointerup', up);
      on(this.canvas, 'pointercancel', up);
      on(this.canvas, 'contextmenu', e => e.preventDefault());

      // on-screen buttons for touch devices
      touchBar.innerHTML = '';
      for (const group of this.def.touch || []) {
        const box = el('div', 'touch-group');
        for (const [code, label] of group) {
          const b = el('button', 'touch-btn', label);
          b.type = 'button';
          b.dataset.code = code;
          on(b, 'pointerdown', e => {
            e.preventDefault();
            try { b.setPointerCapture(e.pointerId); } catch (err) { /* synthetic event */ }
            this.press(code);
          });
          for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(b, t, () => this.lift(code));
          on(b, 'contextmenu', e => e.preventDefault());
          box.append(b);
        }
        touchBar.append(box);
      }

      this.observer = new ResizeObserver(() => this.fit());
      this.observer.observe(this.stage);
    }

    /** Letterbox the fixed 960×600 canvas inside the stage. */
    fit() {
      const w = this.stage.clientWidth, h = this.stage.clientHeight;
      if (!w || !h) return;
      const s = Math.min(w / W, h / H);
      this.canvas.style.width = Math.floor(W * s) + 'px';
      this.canvas.style.height = Math.floor(H * s) + 'px';
    }

    /* ----- loop ----- */
    step(dt) {
      if (this.state !== 'playing') return;
      this.game.update(dt);
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 40);
      for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .96; p.vy *= .96; p.t -= dt; }
      this.particles = this.particles.filter(p => p.t > 0);
      for (const f of this.floaters) { f.y -= 45 * dt; f.t -= dt; }
      this.floaters = this.floaters.filter(f => f.t > 0);
    }
    draw() {
      const c = this.ctx;
      c.save();
      if (this.shakeAmt > 0 && this.state === 'playing') c.translate(util.rand(-1, 1) * this.shakeAmt, util.rand(-1, 1) * this.shakeAmt);
      this.game.render(c);
      for (const p of this.particles) {
        c.globalAlpha = Math.min(1, p.t * 2.5);
        util.circle(c, p.x, p.y, p.r, p.color);
      }
      for (const f of this.floaters) {
        c.globalAlpha = Math.min(1, f.t * 2);
        util.text(c, f.str, f.x, f.y, f.size, f.color, 'center');
      }
      c.restore();
      c.globalAlpha = 1;
    }
    loop(t) {
      const dt = this.lastT ? Math.min(.05, (t - this.lastT) / 1000) : 1 / 60;
      this.lastT = t;
      this.step(dt);
      this.draw();
      this.raf = requestAnimationFrame(n => this.loop(n));
    }
    /** Advance the simulation by a fixed amount of time (used by the automated tests). */
    advance(seconds) {
      for (let i = 0; i < Math.round(seconds * 60); i++) this.step(1 / 60);
      this.draw();
    }

    destroy() {
      this.bank();
      cancelAnimationFrame(this.raf);
      this.observer.disconnect();
      this.offs.forEach(off => off());
      PZAudio.silence();
      this.stage.innerHTML = '';
      this.state = 'destroyed';
    }
  }

  return { W, H, util, games, GameHost, register: def => games.push(def), host: null };
})();
