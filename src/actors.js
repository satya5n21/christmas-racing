import * as THREE from 'three';
import { Batch, UNIT, MAT, mat, clamp, damp, wrapAngle, lerp } from './util.js';
import { giftGeo, poolMaterial } from './props.js';
import { N, line } from './town.js';

const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // heading = index * 90 degrees
const ok = (i, j) => i >= 0 && j >= 0 && i <= N && j <= N;

function plowMesh() {
  const b = new Batch(), g = new Batch(), O = 0xe8791e;
  b.box(mat(0, 1.0, -0.6), 2.5, 0.7, 6.2, 0x2a2f3c).box(mat(0, 2.1, 1.6), 2.4, 1.9, 1.9, O).box(mat(0, 2.55, 1.65), 2.44, 0.75, 1.5, 0x111a2a).box(mat(0, 1.5, 2.9), 2.1, 0.9, 1, O);
  b.box(mat(0, 2.2, -1.9), 2.5, 1.5, 3.9, 0x39465c).add(UNIT.ico, mat(0, 2.9, -1.9, 0, 1.2, 0.7, 1.9), 0xe4eeff).box(mat(0, 3.1, 1.6), 2.3, 0.12, 1.8, 0xeaf1ff);
  for (let i = -2; i <= 2; i++) b.box(mat(i * 0.75, 0.75, 4.05, 0, 1, 1, 1, -0.25), 0.74, 1.35, 0.16, i % 2 ? 0x1b1d26 : 0xffc21e);
  for (const s of [-1, 1]) { for (const z of [2.2, -1, -2.6]) b.add(UNIT.cyl, mat(s * 1.15, 0.6, z, 0, 0.6, 0.4, 0.6, 0, Math.PI / 2), 0x0c0d12); g.box(mat(s * 0.8, 1.5, 3.43), 0.35, 0.25, 0.05, 0xfff0c8, 4).box(mat(s * 0.9, 1.3, -3.88), 0.35, 0.2, 0.05, 0xff2020, 3); }
  g.add(UNIT.cyl, mat(0, 3.35, 1.6, 0, 0.22, 0.3, 0.22), 0xff9a1a, 5);
  const G = new THREE.Group(); G.add(b.mesh(MAT.solid, { cast: true }), g.mesh(MAT.glow));
  const p = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), poolMaterial(0xff8a1a, 0.5)); p.position.y = 0.12; G.add(p); G.userData.pool = p;
  return G;
}
function elfMesh() {
  const b = new Batch(), g = new Batch(), C = 0x23a455;
  b.box(mat(0, 0.45, 0), 1.3, 0.3, 2.5, C).box(mat(0, 0.6, 1.0), 0.9, 0.3, 0.8, 0xc4212f).box(mat(0, 0.85, -0.75), 1.1, 0.7, 0.25, 0xc4212f);
  for (const s of [-1, 1]) for (const z of [0.95, -0.9]) b.add(UNIT.cyl, mat(s * 0.75, 0.33, z, 0, 0.33, 0.3, 0.33, 0, Math.PI / 2), 0x0c0d12);
  b.add(UNIT.ico, mat(0, 1.05, -0.3, 0, 0.36, 0.48, 0.32), C).add(UNIT.ico, mat(0, 1.68, -0.25, 0, 0.32), 0xf2c09a).add(UNIT.cone, mat(0, 2.15, -0.32, 0, 0.32, 0.8, 0.32, -0.25), C).add(UNIT.cyl, mat(0, 1.86, -0.27, 0, 0.35, 0.12, 0.35), 0xffffff);
  for (const s of [-1, 1]) { b.add(UNIT.cone, mat(s * 0.42, 1.7, -0.25, 0, 0.09, 0.34, 0.09, 0, -s * 1.4), 0xf2c09a).box(mat(s * 0.12, 1.72, 0.05), 0.07, 0.1, 0.04, 0x101014); b.box(mat(s * 0.3, 1.05, 0.12, 0, 1, 1, 1, 0.3), 0.12, 0.12, 0.6, C); }
  g.add(UNIT.ico, mat(0, 2.52, -0.42, 0, 0.12), 0xffd75e, 4).box(mat(0, 0.6, 1.42), 0.8, 0.12, 0.05, 0xb8ff6a, 4);
  const G = new THREE.Group(); G.add(b.mesh(MAT.solid, { cast: true }), g.mesh(MAT.glow));
  const p = new THREE.Mesh(new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2), poolMaterial(0x5cff6a, 0.4)); p.position.y = 0.12; G.add(p);
  const loot = new THREE.Mesh(giftGeo(), MAT.solid); loot.position.set(0, 1.15, -1.0); loot.scale.setScalar(0.75); loot.visible = false; G.add(loot); G.userData.loot = loot;
  return G;
}

export class Traffic {
  constructor(group, n = 7) {
    this.group = group; this.t = 0;
    this.list = Array.from({ length: n }, () => { const m = plowMesh(); group.add(m); return { m, x: 0, z: 0, yaw: 0, cool: 0 }; });
  }
  reset() {
    const s = [[0, 1], [7, 6], [2, 7], [5, 0], [1, 5], [6, 2], [4, 6]];
    this.list.forEach((p, k) => { [p.i, p.j] = s[k % s.length]; p.d = k % 4; p.cool = 0; p.stun = 0; this.choose(p); p.x = line(p.i); p.z = line(p.j); p.yaw = p.d * Math.PI / 2; });
  }
  choose(p) {
    const o = [p.d, p.d, (p.d + 1) % 4, (p.d + 3) % 4].filter((d) => ok(p.i + DIRS[d][0], p.j + DIRS[d][1]));
    p.d = o.length ? o[Math.floor(Math.random() * o.length)] : (p.d + 2) % 4;
    p.ni = p.i + DIRS[p.d][0]; p.nj = p.j + DIRS[p.d][1];
  }
  update(dt, car, onHit) {
    this.t += dt;
    for (const p of this.list) {
      // Right-hand lane: right of heading (sin,cos) is (-cos,sin).
      const [dx, dz] = DIRS[p.d], tx = line(p.ni) - dz * 4 - dx * 5, tz = line(p.nj) + dx * 4 - dz * 5;
      const want = Math.atan2(tx - p.x, tz - p.z), dist = Math.hypot(tx - p.x, tz - p.z);
      if (!(p.stun > 0)) p.yaw += clamp(wrapAngle(want - p.yaw), -2 * dt, 2 * dt);
      p.stun = Math.max(0, (p.stun || 0) - dt); const v = p.stun > 0 ? 0 : 8 * (Math.abs(wrapAngle(want - p.yaw)) > 0.5 ? 0.45 : 1);
      p.x += Math.sin(p.yaw) * v * dt; p.z += Math.cos(p.yaw) * v * dt;
      if (dist < 3) { p.i = p.ni; p.j = p.nj; this.choose(p); }
      p.m.position.set(p.x, 0, p.z); p.m.rotation.y = p.yaw; p.m.userData.pool.scale.setScalar(0.75 + 0.35 * Math.sin(this.t * 7 + p.i));
      p.cool -= dt;
      if (!car || car.pos.y > 2.6) continue;
      for (const o of [2.8, 0, -2.6]) {
        const ex = car.pos.x - (p.x + Math.sin(p.yaw) * o), ez = car.pos.z - (p.z + Math.cos(p.yaw) * o), d = Math.hypot(ex, ez) || 1e-3, r = 2.9;
        if (d < r) {
          const nx = ex / d, nz = ez / d; car.pos.x += nx * (r - d); car.pos.z += nz * (r - d);
          const pushed = Math.max(0, Math.sin(p.yaw) * nx + Math.cos(p.yaw) * nz) * v, f = car.bounce(nx, nz, 0.5); car.vel.x += nx * pushed * 0.5; car.vel.z += nz * pushed * 0.5;
          if (f > 6 && p.cool <= 0) { p.cool = 1.2; onHit(f); }
        }
      }
    }
  }
}

export class Elves {
  constructor(group, max = 5) {
    this.list = Array.from({ length: max }, () => { const m = elfMesh(); m.visible = false; group.add(m); return { m, on: false, x: 0, z: 0, vx: 0, vz: 0, yaw: 0 }; });
  }
  reset() { this.list.forEach((e) => { e.on = false; e.m.visible = false; e.loot = false; e.m.userData.loot.visible = false; }); }
  get active() { return this.list.filter((e) => e.on); }
  spawn(car) {
    const e = this.list.find((q) => !q.on); if (!e) return null;
    const c = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const d = Math.hypot(line(i) - car.pos.x, line(j) - car.pos.z); if (d > 75 && d < 150) c.push([i, j]); }
    const [i, j] = c[Math.floor(Math.random() * c.length)];
    Object.assign(e, { on: true, x: line(i), z: line(j), vx: 0, vz: 0, yaw: 0, state: 'chase', t: 0, spin: 0, scare: 0, loot: false, node: [i, j], cool: 1 });
    e.m.visible = true; return e;
  }
  target(e, tx, tz, flee) {
    // Drive intersection to intersection, picking the neighbour that best closes on (or opens from) the player.
    const nx = line(e.node[0]), nz = line(e.node[1]);
    if (Math.hypot(e.x - nx, e.z - nz) < 6) {
      let best = null, bs = Infinity;
      for (const [dx, dz] of DIRS) {
        const i = e.node[0] + dx, j = e.node[1] + dz; if (!ok(i, j)) continue;
        const s = Math.hypot(line(i) - tx, line(j) - tz) * (flee ? -1 : 1) + Math.random() * 14; if (s < bs) { bs = s; best = [i, j]; }
      }
      e.node = best;
    }
    return [line(e.node[0]), line(e.node[1])];
  }
  nearest(e) { e.node = [clamp(Math.round(e.x / 64 + 3.5), 0, N), clamp(Math.round(e.z / 64 + 3.5), 0, N)]; }
  // Knocked out from a distance.
  strike(e, vx, vz, ev) { e.spin = 1.3; e.vx = vx; e.vz = vz; ev.rammed(e); e.loot = false; e.m.userData.loot.visible = false; }
  scareAll(x, z, r) { let n = 0; for (const e of this.active) if (Math.hypot(e.x - x, e.z - z) < r && e.state === 'chase') { e.scare = 3.5; n++; } return n; }
  update(dt, car, world, level, ev) {
    for (const e of this.list) {
      if (!e.on) continue;
      e.t += dt; e.cool -= dt; e.scare = Math.max(0, e.scare - dt);
      const dx = car.pos.x - e.x, dz = car.pos.z - e.z, d = Math.hypot(dx, dz);
      if (e.spin > 0) {
        e.spin -= dt; e.yaw += dt * 16 * Math.min(1, e.spin); e.vx *= Math.exp(-1.6 * dt); e.vz *= Math.exp(-1.6 * dt);
        if (e.spin <= 0) { e.on = false; e.m.visible = false; ev.poof(e); continue; }
      } else {
        const flee = e.state === 'flee' || e.scare > 0, direct = !flee && d < 26 && !blocked(world, e.x, e.z, car.pos.x, car.pos.z);
        let tx, tz;
        if (direct) { tx = car.pos.x + car.vel.x * 0.35; tz = car.pos.z + car.vel.z * 0.35; e.was = true; } else { if (e.was) { this.nearest(e); e.was = false; } [tx, tz] = this.target(e, car.pos.x, car.pos.z, flee); }
        const want = Math.atan2(tx - e.x, tz - e.z), dy = wrapAngle(want - e.yaw); e.yaw += clamp(dy, -4.2 * dt, 4.2 * dt);
        const top = (flee ? 25 : 27 + level) * (Math.abs(dy) > 0.6 ? 0.45 : 1);
        const v = lerp(Math.hypot(e.vx, e.vz), top, 1 - Math.exp(-1.8 * dt)); e.vx = damp(e.vx, Math.sin(e.yaw) * v, 6, dt); e.vz = damp(e.vz, Math.cos(e.yaw) * v, 6, dt);
        // Stuck against scenery: head back to the closest junction.
        e.px ??= e.x; e.pz ??= e.z; e.st = (e.st || 0) + dt;
        if (e.st > 1.5) { if (Math.hypot(e.x - e.px, e.z - e.pz) < 3) this.nearest(e); e.px = e.x; e.pz = e.z; e.st = 0; }
        if (e.state === 'flee' && e.t > 14) { e.on = false; e.m.visible = false; ev.escaped(e); continue; }
      }
      e.x += e.vx * dt; e.z += e.vz * dt;
      const h = world.col.hit(e.x, e.z, 0.9); if (h) { e.x += h.nx * h.depth; e.z += h.nz * h.depth; }
      e.m.position.set(e.x, world.height(e.x, e.z), e.z); e.m.rotation.y = e.yaw;
      if (d < 2.7 && car.pos.y < 2.2 && e.spin <= 0 && e.cool <= 0) {
        // Whoever drives into the other wins: fast and nose-first beats the elf.
        const rvx = car.vel.x - e.vx, rvz = car.vel.z - e.vz, closing = -(rvx * dx + rvz * dz) / (d || 1);
        const facing = -(Math.sin(car.yaw) * dx + Math.cos(car.yaw) * dz) / (d || 1);
        if ((facing > 0.35 && closing > 5) || car.boosting) { e.spin = 1.3; e.vx = car.vel.x * 1.15; e.vz = car.vel.z * 1.15; car.vel.x *= 0.92; car.vel.z *= 0.92; ev.rammed(e); e.loot = false; e.m.userData.loot.visible = false; } else if (e.state === 'chase') {
          e.cool = 1.5;
          if (ev.steal(e)) { e.loot = true; e.m.userData.loot.visible = true; e.state = 'flee'; e.t = 0; this.nearest(e); } else { e.vx = -dx * 5; e.vz = -dz * 5; }
        }
      }
    }
  }
}
function blocked(w, x0, z0, x1, z1) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 3); for (let i = 1; i < n; i++) { const t = i / n; if (w.col.hit(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 0.8)) return true; } return false; }
