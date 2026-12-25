// Touch controls for mobile.html: a floating steering slider, thumb buttons, vibration and phone settings.
const $ = (id) => document.getElementById(id);
const BUZZ = { throw: 12, deliver: [25, 30, 55], cookie: 5, restock: 20, crash: 70, smash: 18, steal: [40, 40, 40], turbo: 28, trick: 20, near: 15, win: [40, 60, 40, 60, 120], lose: 160 };

export class Touch {
  // act: { throwGift, useItem, horn, togglePause }, opt: saved settings, keep: saves them
  constructor(act, opt, keep) {
    this.steer = 0; this.brake = false; this.drift = false; this.boost = false; this.opt = opt; this.id = null; this.last = {};
    const zone = $('stick'), base = $('base'), knob = $('knob'), R = 62;
    const move = (e) => {
      const d = Math.max(-R, Math.min(R, e.clientX - this.x)), k = Math.abs(d) / R; knob.style.transform = `translateX(${d}px)`;
      // A small dead zone, then gentle near the middle and full lock at the edge. Left is positive.
      this.steer = k < 0.07 ? 0 : -Math.sign(d) * ((k - 0.07) / 0.93) ** 1.25;
      if (Math.abs(e.clientX - this.x) > R) this.x = e.clientX - Math.sign(d) * R; // the base follows a thumb that slides too far
      base.style.left = `${this.x}px`;
    };
    const drop = (e) => { if (e && e.pointerId !== this.id) return; this.id = null; this.steer = 0; zone.classList.remove('on'); base.style.left = base.style.top = knob.style.transform = ''; };
    zone.addEventListener('pointerdown', (e) => { if (this.id !== null) return; e.preventDefault(); this.id = e.pointerId; try { zone.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } this.x = e.clientX; base.style.top = `${e.clientY}px`; zone.classList.add('on', 'used'); move(e); });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.id) move(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, drop);
    this.keys = {};
    document.querySelectorAll('#touch [data-k]').forEach((b) => {
      const k = b.dataset.k, once = { throw: act.throwGift, item: act.useItem, horn: act.horn }[k];
      const set = (v) => { b.classList.toggle('down', v); if (k === 'left' || k === 'right') { this.keys[k] = v; this.steer = (this.keys.left ? 1 : 0) - (this.keys.right ? 1 : 0); } else if (!once) this[k] = v; };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } set(true); once?.(); });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => set(false));
    });
    this.release = () => { drop(); this.keys = {}; this.brake = this.drift = this.boost = false; document.querySelectorAll('#touch .down').forEach((b) => b.classList.remove('down')); };
    $('pauseBtn').addEventListener('click', act.togglePause);
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, (e) => e.preventDefault());
    // settings
    const row = { setSteer: ['steer', { slide: 'Slide', buttons: 'Buttons' }], setAuto: ['auto', { false: 'Off', true: 'On' }], setBuzz: ['buzz', { true: 'On', false: 'Off' }] };
    const paint = () => { for (const [id, [k, v]] of Object.entries(row)) $(id).textContent = v[opt[k]]; document.body.classList.toggle('pads', opt.steer === 'buttons'); };
    for (const [id, [k, v]] of Object.entries(row)) $(id).onclick = () => { const ks = Object.keys(v), n = ks[(ks.indexOf(String(opt[k])) + 1) % ks.length]; opt[k] = k === 'steer' ? n : n === 'true'; if (k === 'buzz') this.buzz('restock'); this.release(); paint(); keep(); };
    if (!navigator.vibrate) $('setBuzz').parentElement.hidden = true;
    paint();
  }
  buzz(name) { if (this.opt.buzz && BUZZ[name]) navigator.vibrate?.(BUZZ[name]); }
  // Fullscreen and landscape where the browser allows it (Android). iPhones ignore this.
  async immerse() {
    try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch { /* not supported here */ }
    try { this.wake = await navigator.wakeLock?.request('screen'); } catch { /* needs https */ }
  }
  put(id, key, v, fn) { if (this.last[key] !== v) { this.last[key] = v; fn($(id)); } }
  update({ town, sack, lock, item, fuel, boosting }) {
    this.put('bThrow', 'lock', lock >= 0.98 && sack > 0, (b) => b.classList.toggle('ready', lock >= 0.98 && sack > 0));
    this.put('bThrow', 'sack', sack, (b) => { b.querySelector('i').textContent = sack; b.classList.toggle('empty', !sack); });
    this.put('bThrow', 'town', town, (b) => { b.hidden = !town; });
    this.put('bItem', 'item', item, (b) => { b.hidden = !item; b.querySelector('span').textContent = item; });
    const f = Math.round(fuel * 50) / 50; this.put('bBoost', 'fuel', f, (b) => b.style.setProperty('--f', `${f * 360}deg`)); this.put('bBoost', 'on', boosting, (b) => b.classList.toggle('lit', boosting));
  }
}
