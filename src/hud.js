import * as THREE from 'three';
import { clamp } from './util.js';
import { N, P, line } from './town.js';

export const $ = (id) => document.getElementById(id);
const GIFT = '<svg viewBox="0 0 24 24"><path fill="#e5283a" d="M3 10h18v12H3z"/><path fill="#ff5a66" d="M2 6h20v5H2z"/><path fill="#ffcb52" d="M10 6h4v16h-4zM12 6C9 0 4 2 6 5c1 1 4 1 6 1zm0 0c3-6 8-4 6-1-1 1-4 1-6 1z"/></svg>';
const text = (el, v) => { if (el._t !== v) { el.textContent = v; el._t = v; } };
const _v = new THREE.Vector3();

export class Hud {
  constructor() {
    this.marks = []; [this.mx, this.my] = document.body.classList.contains('m') ? [46, 58] : [70, 110]; this.map = $('map').getContext('2d'); this.shown = 0;
    // The town never changes, so its map is drawn once and rotated each frame.
    const c = this.base = document.createElement('canvas'), S = this.S = 1.6, R = this.R = 300; c.width = c.height = R * 2 * S; const g = c.getContext('2d'); g.scale(S, S); g.translate(R, R);
    g.fillStyle = '#1b2c5e'; g.fillRect(-R, -R, R * 2, R * 2); g.fillStyle = '#2a3f7a'; g.fillRect(-232, -232, 464, 464);
    g.strokeStyle = '#a9bce8'; g.lineWidth = 13; for (let k = 0; k <= N; k++) { g.beginPath(); g.moveTo(line(k), -230); g.lineTo(line(k), 230); g.moveTo(-230, line(k)); g.lineTo(230, line(k)); g.stroke(); }
    g.fillStyle = '#6fc3f2'; g.beginPath(); g.roundRect(103, -152, 50, 112, 12); g.fill(); g.fillStyle = '#a9bce8'; g.fillRect(-24, -24, 48, 48); g.fillStyle = '#2f9e62'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
  }
  marker(i) {
    if (this.marks[i]) return this.marks[i];
    const d = document.createElement('div'); d.className = 'mk';
    d.innerHTML = '<svg viewBox="0 0 76 76"><path class="arr" d="M70 38l-13-9v18z" transform="translate(16 0)"/><circle class="ring" cx="38" cy="38" r="32"/><circle class="lock" cx="38" cy="38" r="32"/><path class="ic"/></svg><span></span>';
    $('markers').append(d); return this.marks[i] = { d, s: d.querySelector('span'), l: d.querySelector('.lock'), a: d.querySelector('.arr'), ic: d.querySelector('.ic'), type: null };
  }
  // list: [{pos, lock, type, dist}]
  markers(list, cam) {
    const W = innerWidth, H = innerHeight;
    list.forEach((t, i) => {
      const m = this.marker(i); m.d.hidden = false; _v.copy(t.pos).project(cam);
      let x = _v.x * W / 2, y = -_v.y * H / 2; const behind = _v.z > 1; if (behind) { x = -x; y = Math.abs(y) + H; }
      const mx = W / 2 - this.mx, my = H / 2 - this.my, off = behind || Math.abs(x) > mx || Math.abs(y) > my;
      if (off) { const k = Math.min(mx / (Math.abs(x) || 1), my / (Math.abs(y) || 1)); x *= k; y *= k; m.a.style.transform = `rotate(${Math.atan2(y, x)}rad)`; }
      const near = clamp(1.25 - t.dist / 260, 0.62, 1); m.d.style.transform = `translate(${W / 2 + x}px,${H / 2 + y}px) scale(${near})`;
      m.d.className = `mk ${t.type}${off ? ' off' : ''}${t.lock >= 0.98 ? ' full' : ''}`;
      if (m.type !== t.type) { m.type = t.type; m.ic.setAttribute('d', t.type === 'depot' ? 'M26 34h24v18H26zM24 28h28v7H24zM36 28h4v24h-4z' : 'M22 40l16-14 16 14h-5v12H27V40zM44 25h5v8h-5z'); }
      m.l.style.strokeDashoffset = 201 * (1 - t.lock); text(m.s, `${Math.round(t.dist)} m`);
    });
    for (let i = list.length; i < this.marks.length; i++) this.marks[i].d.hidden = true;
  }
  minimap(car, targets, depots, plows, elves) {
    const g = this.map, z = 1.15, S = this.S; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 360, 360); g.save(); g.translate(180, 200); g.scale(z, z); g.rotate(Math.PI + car.yaw); g.translate(-car.pos.x, -car.pos.z);
    g.drawImage(this.base, -this.R, -this.R, this.R * 2, this.R * 2);
    const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    for (const d of depots) dot(d.x, d.z, 7, '#37e08a'); for (const p of plows) dot(p.x, p.z, 5, '#ff9a2e'); for (const e of elves) { dot(e.x, e.z, 8, '#0c1530'); dot(e.x, e.z, 6, '#c6ff5c'); }
    // Targets outside the map stick to its rim.
    for (const t of targets) { let dx = t.x - car.pos.x, dz = t.z - car.pos.z; const d = Math.hypot(dx, dz), m = 138; if (d > m) { dx *= m / d; dz *= m / d; } dot(car.pos.x + dx, car.pos.z + dz, 11, '#0c1530'); dot(car.pos.x + dx, car.pos.z + dz, 8, '#ffcb52'); }
    g.restore(); g.fillStyle = '#fff'; g.strokeStyle = '#e5283a'; g.lineWidth = 5; g.beginPath(); g.moveTo(180, 180); g.lineTo(194, 214); g.lineTo(180, 206); g.lineTo(166, 214); g.closePath(); g.stroke(); g.fill();
  }
  pop(msg, sub = '', color = '#fff') { const d = document.createElement('div'); d.textContent = msg; d.style.color = color; if (sub) { const s = document.createElement('small'); s.textContent = sub; d.append(s); } const p = $('pops'); while (p.children.length > 0) p.firstChild.remove(); p.append(d); setTimeout(() => d.remove(), 1500); }
  // Small stacked notes for tricks and near misses, clear of the big delivery popups.
  note(msg, color = '#fff') { const d = document.createElement('div'); d.textContent = msg; d.style.color = color; const f = $('feed'); f.prepend(d); while (f.children.length > 4) f.lastChild.remove(); setTimeout(() => d.remove(), 2200); }
  hint(t) { text($('hint'), t); }
  banner(t, sub = '') { const e = $('count3'); e.replaceChildren(); if (!t) return; const d = document.createElement('div'); d.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; d.append(s); } e.append(d); }
  sack(n, max) { const k = `${n}/${max}`; if (this._sk === k) return; this._sk = k; $('sack').innerHTML = Array.from({ length: max }, (_, i) => GIFT.replace('<svg', `<svg class="${i < n ? '' : 'no'}"`)).join(''); }
  frame(g, dt) {
    const c = g.car; this.shown += (g.score - this.shown) * Math.min(1, dt * 9); if (Math.abs(g.score - this.shown) < 1) this.shown = g.score;
    text($('score'), Math.round(this.shown).toLocaleString('en-US')); text($('combo'), g.combo > 1 && g.phase === 'town' ? `Combo x${g.combo}` : ''); text($('cookies'), String(g.runCookies)); text($('speed'), String(Math.round(c.speed * 4.2)));
    const b = $('boost'); b.classList.toggle('on', c.boosting); b.firstChild.style.width = `${c.boost / c.stats.boostMax * 100}%`;
  }
}
