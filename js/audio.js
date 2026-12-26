/* Synthesised sound effects (Web Audio), so the project needs no audio files. */
window.PZAudio = (() => {
  let ac = null, master = null, noiseBuf = null, drone = null;

  function ctx() {
    if (!PZStore.sound()) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ac) {
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.35;
      master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  function envelope(vol, t, dur) {
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    g.connect(master);
    return g;
  }
  function tone(f0, f1, dur, type = 'square', vol = 0.3, delay = 0) {
    const t = ac.currentTime + delay, o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.connect(envelope(vol, t, dur));
    o.start(t); o.stop(t + dur);
  }
  function noise(dur, freq, vol = 0.4) {
    const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter();
    s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = freq;
    s.connect(f); f.connect(envelope(vol, t, dur));
    s.start(t); s.stop(t + dur);
  }
  const notes = (list, type) => list.forEach((f, i) => tone(f, f, 0.16, type, 0.3, i * 0.09));

  const fx = {
    click: () => tone(600, 500, 0.06, 'triangle'),
    shoot: () => tone(700, 160, 0.09, 'square', 0.15),
    hit: () => noise(0.08, 1800, 0.35),
    explode: () => { noise(0.45, 900, 0.7); tone(120, 40, 0.4, 'sawtooth', 0.3); },
    coin: () => { tone(988, 988, 0.07); tone(1319, 1319, 0.18, 'square', 0.25, 0.07); },
    jump: () => tone(260, 620, 0.15, 'square', 0.18),
    bounce: () => tone(190, 80, 0.12, 'sine', 0.7),
    swish: () => noise(0.25, 3500, 0.3),
    kick: () => { tone(150, 50, 0.15, 'sine', 0.9); noise(0.06, 1200); },
    place: () => tone(330, 220, 0.09, 'triangle', 0.5),
    clear: () => notes([523, 659, 784, 1047], 'triangle'),
    power: () => notes([392, 523, 784], 'square'),
    hurt: () => tone(220, 70, 0.25, 'sawtooth', 0.35),
    crash: () => { noise(0.5, 2200, 0.8); tone(200, 50, 0.3, 'sawtooth'); },
    whistle: () => { tone(1800, 2100, 0.18, 'square', 0.2); tone(1800, 2100, 0.35, 'square', 0.2, 0.22); },
    win: () => notes([523, 659, 784, 1047, 1319], 'square'),
    lose: () => notes([392, 330, 262, 196], 'sawtooth')
  };

  return {
    play(name) { if (ctx() && fx[name]) fx[name](); },
    /** Continuous engine hum; call every frame with the wanted pitch. */
    engine(freq, vol = 0.06) {
      if (!ctx()) return this.silence();
      if (!drone) {
        const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
        o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 420;
        o.connect(f); f.connect(g); g.connect(master); o.start();
        drone = { o, g };
      }
      drone.o.frequency.setTargetAtTime(freq, ac.currentTime, 0.05);
      drone.g.gain.setTargetAtTime(vol, ac.currentTime, 0.05);
    },
    silence() {
      if (!drone) return;
      try { drone.o.stop(); drone.g.disconnect(); } catch (e) { /* already stopped */ }
      drone = null;
    }
  };
})();
