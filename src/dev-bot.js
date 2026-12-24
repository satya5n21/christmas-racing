// Development only: a simple autopilot used to playtest whole runs quickly.
import { line, N } from './town.js';
import { clamp, wrapAngle } from './util.js';
import { LEN } from './mountain.js';

export function makeBot(G, { skill = 1 } = {}) {
  const { g, car, town, mountain } = G; let node = null, prev = null, stuck = 0, back = 0;
  const near = (v) => clamp(Math.round(v / 64 + 3.5), 0, N);
  return (inp) => {
    inp.drift = inp.boost = false;
    const drive = (tx, tz, vmax) => {
      const dy = wrapAngle(Math.atan2(tx - car.pos.x, tz - car.pos.z) - car.yaw), sp = car.speed; inp.steer = clamp(dy * 2.4, -1, 1);
      const cap = Math.abs(dy) > 0.9 ? 9 : Math.abs(dy) > 0.4 ? 17 : vmax; inp.gas = sp > cap + 2 ? -1 : 1; inp.boost = Math.abs(dy) < 0.12 && vmax > 30 && car.boost > 20 && skill > 0.8;
      stuck = sp < 2 && g.freeze <= 0 ? stuck + 1 : 0; if (stuck > 70) { back = 45; stuck = 0; } if (back > 0) { back--; inp.gas = -1; inp.steer = -inp.steer; inp.boost = false; }
    };
    if (g.phase === 'mountain') { const z = car.pos.z + 12 + car.speed * 0.55; let p = 0; if (skill > 0.5) for (let d = 8; d < 45; d += 3) { const zz = car.pos.z + d; for (const o of [0, 5, -5]) if (!town.x && mountain.col.hit(mountain.cx(zz) + o, zz, 1.6, 0.5) && o === 0) { p = 6; break; } } drive(mountain.cx(z) + p, z, 60 * skill); return; }
    if (g.phase !== 'town') return;
    let goal; if (!g.sack) goal = town.depots.reduce((a, b) => (Math.hypot(a.x - car.pos.x, a.z - car.pos.z) < Math.hypot(b.x - car.pos.x, b.z - car.pos.z) ? a : b)); else goal = g.targets.reduce((a, b) => ((a.dist ?? 999) < (b.dist ?? 999) ? a : b));
    const t = G.aim(); if (t && t.lock >= 0.98 && g.sack) G.throwGift();
    if (!node) { node = [near(car.pos.x), clamp(near(car.pos.z) + 1, 0, N)]; prev = node; }
    let nx = line(node[0]), nz = line(node[1]); const d = Math.hypot(nx - car.pos.x, nz - car.pos.z);
    if (d > 80) { node = [near(car.pos.x), near(car.pos.z)]; }
    if (d < 11) { let best = null, bs = 1e9; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = node[0] + a, j = node[1] + b; if (i < 0 || j < 0 || i > N || j > N) continue; const uturn = i === prev[0] && j === prev[1], s = Math.hypot(line(i) - goal.x, line(j) - goal.z) + (uturn ? 40 : 0); if (s < bs) { bs = s; best = [i, j]; } } prev = node; node = best; nx = line(node[0]); nz = line(node[1]); }
    if (!g.sack && Math.hypot(goal.x - car.pos.x, goal.z - car.pos.z) < 46) { node = null; drive(goal.x, goal.z, 16); return; }
    const alongX = Math.abs(nx - car.pos.x) > Math.abs(nz - car.pos.z), L = 14; const tx = alongX ? car.pos.x + Math.sign(nx - car.pos.x) * L : nx, tz = alongX ? nz : car.pos.z + Math.sign(nz - car.pos.z) * L;
    drive(d < 16 ? nx : tx, d < 16 ? nz : tz, d < 30 ? 18 * skill + 4 : 32 * skill);
  };
}
// Runs the game without drawing until it ends; returns a short log.
export function playthrough(G, { skill = 1, limit = 400 } = {}) {
  const { g } = G; g.manual = true; G.startRun(); g.bot = makeBot(G, { skill }); const log = []; let t = 0, ph = '', done = 0, minT = 99, gapMin = 999, vmax = 0;
  while (t < limit) { G.step(1 / 60); t += 1 / 60; if (g.phase !== ph) { log.push([+t.toFixed(1), g.phase, +g.time.toFixed(0)]); ph = g.phase; } if (g.done !== done) { done = g.done; log.push([+t.toFixed(1), 'd' + done, +g.time.toFixed(0)]); } if (g.phase === 'town') minT = Math.min(minT, g.time); if (g.phase === 'mountain') { gapMin = Math.min(gapMin, g.gap); vmax = Math.max(vmax, G.car.speed); } if (!isFinite(G.car.pos.x + G.car.pos.y)) { log.push('NaN'); break; } if (g.phase === 'result') break; }
  g.bot = null; return { end: g.endKind, t: +t.toFixed(0), log, minT: +minT.toFixed(0), gapMin: +gapMin.toFixed(0), vmax: +vmax.toFixed(0), z: +G.car.pos.z.toFixed(0), score: g.score, cookies: g.runCookies, rams: g.rams, LEN };
}
