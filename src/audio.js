// All sound is synthesised. Melodies are public-domain carols.
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const note = (s) => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); return SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12; };
const parse = (str) => str.trim().split(/\s+/).map((t) => { const [n, l] = t.split(':'); return { n: n === '-' ? null : note(n), l: +l }; });

const JINGLE = parse(`E5:2 E5:2 E5:4 E5:2 E5:2 E5:4 E5:2 G5:2 C5:3 D5:1 E5:8 F5:2 F5:2 F5:3 F5:1 F5:2 E5:2 E5:2 E5:1 E5:1 E5:2 D5:2 D5:2 E5:2 D5:4 G5:4
 E5:2 E5:2 E5:4 E5:2 E5:2 E5:4 E5:2 G5:2 C5:3 D5:1 E5:8 F5:2 F5:2 F5:3 F5:1 F5:2 E5:2 E5:2 E5:1 E5:1 G5:2 G5:2 F5:2 D5:2 C5:8`);
const DECKA = 'G5:3 F5:1 E5:2 D5:2 C5:2 D5:2 E5:2 C5:2 D5:1 E5:1 F5:1 D5:1 E5:3 D5:1 C5:2 B4:2 C5:4 ';
const DECK = parse(DECKA + DECKA + 'D5:3 E5:1 F5:2 D5:2 E5:3 F5:1 G5:2 D5:2 E5:1 F#5:1 G5:2 A5:1 B5:1 C6:2 B5:2 A5:2 G5:4 G5:3 F5:1 E5:2 D5:2 C5:2 D5:2 E5:2 C5:2 A5:1 A5:1 A5:1 A5:1 G5:3 F5:1 E5:2 D5:2 C5:4');
const R1 = 'Bb5:2 A5:1 Bb5:1 G5:2 ', R2 = 'D6:2 C6:1 D6:1 Bb5:2 ', R3 = 'D6:1 D6:1 D6:1 C6:1 Bb5:1 A5:1 ', R4 = 'G5:1 G5:1 G5:1 A5:1 Bb5:1 G5:1 ';
const CAROL = parse(R1.repeat(8) + R2.repeat(4) + R1.repeat(4) + (R3 + R3 + R4 + R4).repeat(2) + R1.repeat(4));
const maj = (r) => [r, r + 4, r + 7], min = (r) => [r, r + 3, r + 7];
const C = maj(48), F = maj(41), G = maj(43), D7 = maj(50), Gm = min(43), Fm = maj(41), Eb = maj(39), Dm = min(38), Cm = min(48);
const SONGS = {
  town: [{ bar: 8, mel: JINGLE, ch: [C, C, C, C, F, C, D7, G, C, C, C, C, F, C, G, C] }, { bar: 8, mel: DECK, ch: [C, C, G, C, C, C, G, C, G, C, D7, G, C, C, F, C] }],
  avalanche: [{ bar: 6, mel: CAROL, ch: [Gm, Gm, Gm, Gm, Gm, Fm, Eb, Dm, Gm, Fm, Eb, Dm, Gm, Fm, Eb, Dm, Cm, Cm, Gm, Gm, Cm, Cm, Gm, Gm, Gm, Fm, Eb, Dm] }],
};

export class Audio {
  constructor() { this.muted = false; this.song = null; this.v = {}; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const c = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; this.master.connect(comp).connect(c.destination);
    this.music = c.createGain(); this.music.gain.value = 0.3; this.music.connect(this.master);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.7; this.sfx.connect(this.master);
    const echo = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); echo.delayTime.value = 0.27; fb.gain.value = 0.32; wet.gain.value = 0.28; this.echo = echo; echo.connect(fb).connect(echo); echo.connect(wet).connect(this.music);
    const nb = this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.sfx); s.start(); return { g: g.gain, f: fl.frequency }; };
    this.v.skid = loop('bandpass', 900, 1.2); this.v.jet = loop('lowpass', 700, 1); this.v.rumble = loop('lowpass', 130, 0.7); this.v.wind = loop('bandpass', 500, 0.6);
    const eg = c.createGain(); eg.gain.value = 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = 2; lp.connect(eg).connect(this.sfx);
    this.eng = [[1, 'sawtooth', 0.5], [0.5, 'square', 0.38], [1.007, 'sawtooth', 0.4]].map(([k, t, a]) => { const o = c.createOscillator(), g = c.createGain(); o.type = t; o.frequency.value = 50; g.gain.value = a; o.connect(g).connect(lp); o.start(); return { o, k }; });
    this.engG = eg.gain; this.engF = lp.frequency;
    setInterval(() => this.schedule(), 60);
  }
  mute() { this.muted = !this.muted; if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.03); return this.muted; }
  engine(speed, gas, boost, skid, on, rumble = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k);
    const gear = [0, 9, 18, 28, 60].findIndex((g) => speed < g), lo = [0, 0, 9, 18, 28][gear] || 0, hi = [9, 9, 18, 28, 52][gear] || 52, r = Math.min(1, (speed - lo) / (hi - lo));
    const f = 46 + r * 62 + (gear || 4) * 7; this.eng.forEach((e) => set(e.o.frequency, f * e.k)); set(this.engF, 260 + r * 500 + (gas ? 380 : 0)); set(this.engG, on ? 0.075 + (gas ? 0.055 : 0) : 0, 0.1);
    set(this.v.skid.g, on ? skid * 0.2 : 0); set(this.v.skid.f, 700 + speed * 16); set(this.v.jet.g, on && boost ? 0.5 : 0, 0.08); set(this.v.wind.g, on ? Math.min(speed / 50, 1) ** 2 * 0.09 : 0); set(this.v.rumble.g, rumble * 1.5, 0.2);
  }
  tone(f, t, len, { type = 'triangle', vol = 0.3, to = null, out = this.sfx, a = 0.004 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(out); if (out === this.music && this.echo && vol > 0.12) g.connect(this.echo); o.start(t); o.stop(t + len + 0.02);
  }
  noise(t, len, { f = 2000, q = 1, vol = 0.3, type = 'bandpass', out = this.sfx, to = null } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; fl.type = type; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + len); fl.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(fl).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len + 0.02);
  }
  bell(n, t, v = 0.22, out = this.sfx) { const f = hz(n); this.tone(f, t, 0.9, { type: 'sine', vol: v, out }); this.tone(f * 2.76, t, 0.35, { type: 'sine', vol: v * 0.35, out }); this.tone(f * 5.4, t, 0.14, { type: 'sine', vol: v * 0.18, out }); }
  play(name) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const S = {
      throw: () => { this.noise(t, 0.22, { f: 700, to: 2600, vol: 0.4 }); this.tone(300, t, 0.18, { to: 760, vol: 0.2 }); },
      deliver: () => { [72, 76, 79, 84, 88].forEach((n, i) => this.bell(n, t + i * 0.065, 0.24)); this.noise(t, 0.3, { f: 300, vol: 0.5, type: 'lowpass' }); },
      miss: () => { this.tone(280, t, 0.35, { to: 120, vol: 0.22, type: 'square' }); },
      cookie: () => { this.bell(88, t, 0.12); this.bell(93, t + 0.05, 0.12); },
      restock: () => [67, 71, 74, 79].forEach((n, i) => this.bell(n, t + i * 0.05, 0.16)),
      crash: () => { this.noise(t, 0.4, { f: 900, to: 120, vol: 0.9, type: 'lowpass' }); this.tone(110, t, 0.25, { to: 40, vol: 0.5, type: 'square' }); },
      smash: () => { this.noise(t, 0.3, { f: 1800, to: 400, vol: 0.55 }); this.bell(84, t, 0.1); },
      steal: () => [76, 74, 71, 66].forEach((n, i) => this.tone(hz(n), t + i * 0.07, 0.12, { type: 'square', vol: 0.12 })),
      turbo: () => { this.noise(t, 0.45, { f: 500, to: 3800, vol: 0.45 }); this.tone(220, t, 0.35, { to: 880, vol: 0.16, type: 'sawtooth' }); },
      near: () => { this.noise(t, 0.2, { f: 2600, to: 900, vol: 0.3 }); this.bell(91, t, 0.1); }, trick: () => [76, 81, 88].forEach((n, i) => this.bell(n, t + i * 0.05, 0.16)),
      train: () => [57, 61, 64, 69].forEach((n) => { for (const [d, l] of [[0, 0.28], [0.36, 0.75]]) this.tone(hz(n), t + d, l, { type: 'sawtooth', vol: 0.07, a: 0.03 }); }),
      fanfare: () => [[67, 0], [67, 0.12], [67, 0.24], [72, 0.36], [76, 0.56], [79, 0.74]].forEach(([n, d]) => { this.tone(hz(n), t + d, 0.24, { type: 'square', vol: 0.09, a: 0.01 }); this.tone(hz(n - 12), t + d, 0.24, { type: 'sawtooth', vol: 0.06, a: 0.01 }); }),
      horn: () => { for (let k = 0; k < 7; k++) { [96, 100, 103].forEach((n) => this.bell(n + (k % 2), t + k * 0.07, 0.09)); } [58, 62].forEach((n) => this.tone(hz(n), t, 0.45, { type: 'sawtooth', vol: 0.09, a: 0.02 })); },
      tick: () => this.tone(520, t, 0.16, { vol: 0.35 }), go: () => { this.tone(1040, t, 0.5, { vol: 0.4 }); this.bell(84, t, 0.2); },
      buy: () => [79, 84, 91].forEach((n, i) => this.bell(n, t + i * 0.07, 0.18)), warn: () => this.tone(660, t, 0.12, { type: 'square', vol: 0.08 }),
      win: () => [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => { this.bell(n + 12, t + i * 0.11, 0.24); this.tone(hz(n), t + i * 0.11, 0.7, { type: 'sawtooth', vol: 0.05 }); }),
      lose: () => [67, 63, 60, 55].forEach((n, i) => this.tone(hz(n), t + i * 0.24, 0.5, { type: 'triangle', vol: 0.26 })),
    }; S[name]?.();
  }
  setSong(name, tempo) { if (this.song !== name) { this.song = name; this.part = 0; this.next = 0; this.step = 0; this.mi = 0; this.wait = 0; } this.tempo = tempo; }
  schedule() {
    if (!this.song || this.ctx.state !== 'running') return; const now = this.ctx.currentTime; if (!this.next || this.next < now - 0.3) this.next = now + 0.08;
    while (this.next < now + 0.18) {
      const p = SONGS[this.song][this.part], s8 = 30 / this.tempo, t = this.next, inBar = this.step % p.bar, ch = p.ch[Math.floor(this.step / p.bar) % p.ch.length], o = this.music, wild = this.song === 'avalanche';
      if (this.wait <= 0) { const m = p.mel[this.mi++]; if (m) { this.wait = m.l; if (m.n) { this.bell(m.n + 12, t, 0.2, o); this.tone(hz(m.n), t, Math.min(m.l * s8 * 1.1, 1.2), { type: 'square', vol: 0.085, out: o }); this.tone(hz(m.n - 12), t, m.l * s8, { type: 'sawtooth', vol: 0.05, out: o }); } } }
      this.wait--;
      const half = p.bar / 2, beat = wild ? inBar % 2 === 0 : inBar % 2 === 0;
      if (wild ? true : beat) this.tone(hz(ch[0] - 12 + (inBar === half ? 7 : 0)), t, s8 * (wild ? 0.9 : 1.6), { type: 'sawtooth', vol: 0.17, out: o });
      if (!wild && !beat || wild && inBar % 3 !== 0) for (const n of ch) this.tone(hz(n + 12), t, s8 * 0.7, { type: 'triangle', vol: 0.08, out: o });
      if (inBar === 0 || (!wild && inBar === 4) || (wild && inBar === 3)) this.tone(130, t, 0.18, { to: 42, vol: 0.55, type: 'sine', out: o });
      if (wild ? inBar === 4 : inBar === 2 || inBar === 6) this.noise(t, 0.13, { f: 1900, q: 0.7, vol: 0.28, out: o });
      this.noise(t, 0.07, { f: 7600, q: 3, vol: beat ? 0.32 : 0.16, out: o }); // sleigh bells
      this.next += s8; this.step++;
      if (this.step >= p.ch.length * p.bar) { this.step = 0; this.mi = 0; this.wait = 0; this.part = (this.part + 1) % SONGS[this.song].length; }
    }
  }
}
