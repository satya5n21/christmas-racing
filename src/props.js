import * as THREE from 'three';
import { Batch, UNIT, MAT, SH, MOBILE, mat } from './util.js';

export const XMAS = [0xff2a2a, 0x22ff66, 0xffc02e, 0x3d8bff, 0xff4fd0];

// Twinkling fairy lights: all bulbs of a level in one draw call.
export class Bulbs {
  constructor() { this.p = []; this.c = []; this.s = []; }
  add(x, y, z, color, size = 0.5, phase = Math.random() * 6.28) {
    const c = new THREE.Color(color);
    this.p.push(x, y, z); this.c.push(c.r, c.g, c.b); this.s.push(size, phase);
  }
  line(a, b, sag, step, size, colors = XMAS) {
    const n = Math.max(2, Math.round(a.distanceTo(b) / step));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      this.add(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t), a.z + (b.z - a.z) * t, colors[i % colors.length], size);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('sp', new THREE.Float32BufferAttribute(this.s, 2));
    this.u = { time: { value: 0 }, px: { value: 800 } };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`attribute vec3 color; attribute vec2 sp; varying vec3 c; uniform float time,px;
        void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
          float d=-mv.z, tw=.72+.28*sin(time*3.+sp.y*3.);
          c=color*tw*exp(-d*.0035); gl_PointSize=clamp(sp.x*px*1.15/max(d,.5),1.6,90.); }`,
      fragmentShader: /* glsl */`varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float core=smoothstep(.38,.18,d), halo=pow(max(1.-d,0.),2.2);
        gl_FragColor=vec4(c*(core*2.6+halo*.55)+vec3(core*.7),1.); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 3;
    return m;
  }
}

// ---- one-off geometries shared by the town and the mountain ----
// One ragged, drooping ring of branches.
function skirt(r, y, h, n, seed, droop) {
  const pos = [], top = [0, y + h, 0], ring = [];
  for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2 + seed, k = (i % 2 ? 0.66 : 1) * (0.9 + 0.2 * Math.abs(Math.sin(i * 7.3 + seed * 9))); ring.push([Math.cos(a) * r * k, y - (i % 2 ? 0 : droop), Math.sin(a) * r * k]); }
  for (let i = 0; i < ring.length; i++) pos.push(...top, ...ring[(i + 1) % ring.length], ...ring[i]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
export function pineGeo(tiers = 3) {
  const b = new Batch(), n = tiers + 1, H = 1.9 + tiers * 1.45;
  b.add(UNIT.cyl, mat(0, 0.7, 0, 0, 0.22, 1.4, 0.22), 0x4a2e1f);
  for (let i = 0; i < n; i++) {
    const t = i / n, r = 2.25 * (1 - t) ** 0.85 + 0.25, y = 1.05 + t * (H - 1.1), h = 2.5 - t * 0.9;
    b.add(skirt(r, y, h, 7, i * 1.3, 0.3), null, i % 2 ? 0x1c5a41 : 0x174c39);
    b.add(skirt(r * 0.72, y + 0.52, h * 0.82, 6, i * 1.3 + 0.4, 0.12), null, 0xe4eeff);
  }
  return b.geometry();
}
export function snowmanGeo() {
  const b = new Batch();
  b.add(UNIT.ball, mat(0, 0.6, 0, 0, 0.78, 0.72, 0.78), 0xf4f8ff).add(UNIT.ball, mat(0, 1.52, 0, 1, 0.55), 0xf4f8ff).add(UNIT.ball, mat(0, 2.28, 0, 2, 0.38), 0xf4f8ff);
  for (const y of [1.35, 1.6, 0.85]) b.add(UNIT.ico, mat(0, y, y < 1 ? 0.74 : 0.53, 0, 0.06), 0x101014);
  b.add(UNIT.cone, mat(0, 2.28, 0.55, 0, 0.09, 0.5, 0.09, Math.PI / 2), 0xff7a1c);
  b.box(mat(0.2, 1.7, 0.42, 0, 1, 1, 1, 0.12, 0.1), 0.17, 0.55, 0.07, 0xc41f2c); b.add(UNIT.cyl, mat(0, 2.62, 0, 0, 0.46, 0.06, 0.46), 0x15161d).add(UNIT.cyl, mat(0, 2.88, 0, 0, 0.29, 0.5, 0.29), 0x15161d);
  b.add(UNIT.cyl, mat(0, 2.7, 0, 0, 0.31, 0.12, 0.31), 0xc41f2c).add(UNIT.cyl, mat(0, 1.98, 0, 0, 0.4, 0.17, 0.4), 0xc41f2c);
  for (const s of [-1, 1]) {
    b.add(UNIT.ico, mat(s * 0.14, 2.38, 0.33, 0, 0.055), 0x101014);
    b.add(UNIT.cyl, mat(s * 0.8, 1.75, 0, 0, 0.04, 0.9, 0.04, 0, -s * 1.1), 0x4a2e1f);
  }
  return b.geometry();
}
export function candyGeo(h = 3.4, r = 0.17, bend = 0.55) {
  const b = new Batch(), n = 9;
  for (let i = 0; i < n; i++) b.add(UNIT.cyl, mat(0, (i + 0.5) * h / n, 0, 0, r, h / n, r), i % 2 ? 0xffffff : 0xe0182d);
  for (let i = 0; i < 7; i++) {
    const a = (i + 0.5) / 7 * Math.PI * 1.1;
    b.add(UNIT.cyl, mat(bend - Math.cos(a) * bend, h + Math.sin(a) * bend, 0, 0, r, bend * 0.55, r, 0, -a), i % 2 ? 0xe0182d : 0xffffff);
  }
  return b.geometry();
}
export function lampGeo() {
  const b = new Batch();
  b.add(UNIT.cyl, mat(0, 0.25, 0, 0, 0.24, 0.5, 0.24), 0x14263a).add(UNIT.cyl, mat(0, 2.4, 0, 0, 0.09, 4.4, 0.09), 0x14263a);
  b.add(UNIT.cone, mat(0, 5.35, 0, 0, 0.46, 0.4, 0.46), 0x14263a).add(UNIT.cone, mat(0, 5.48, 0, 0, 0.42, 0.34, 0.42), 0xeaf2ff);
  b.add(new THREE.TorusGeometry(0.33, 0.1, 5, 10), mat(0, 3.5, 0.08), 0x1f6b3f).box(mat(0, 3.2, 0.2), 0.24, 0.2, 0.1, 0xd11f2f);
  return b.geometry();
}
export function lampGlowGeo() { return new Batch().add(UNIT.cyl, mat(0, 4.85, 0, 0, 0.27, 0.62, 0.27), 0xffb557, 3).geometry(); }
export function giftGeo(c = 0xd3202f, r = 0xffd15c) {
  return new Batch().box(mat(0, 0.5, 0), 1, 1, 1, c).box(mat(0, 0.5, 0), 0.22, 1.04, 1.04, r).box(mat(0, 0.5, 0), 1.04, 1.04, 0.22, r)
    .add(UNIT.ico, mat(-0.2, 1.12, 0, 0, 0.23, 0.14, 0.14), r).add(UNIT.ico, mat(0.2, 1.12, 0, 0, 0.23, 0.14, 0.14), r).geometry();
}
export function cookieGeo() {
  const b = new Batch();
  b.add(UNIT.cyl, mat(0, 0, 0, 0, 0.62, 0.2, 0.62, Math.PI / 2), 0xc98440, 1.2);
  b.add(UNIT.cyl, mat(0, 0, 0, 0, 0.5, 0.26, 0.5, Math.PI / 2), 0xfff2dc, 1.2);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; b.add(UNIT.ico, mat(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0, 0, 0.085, 0.085, 0.17), XMAS[i % 3], 1.6); }
  return b.geometry();
}

// Instanced props the car can send flying.
export class Knockables {
  constructor(group) { this.group = group; this.items = []; this.cells = new Map(); this.active = []; this.types = {}; }
  type(name, parts, opt) { this.types[name] = { parts, list: [], opt }; }
  add(name, x, y, z, ry = 0, s = 1) {
    const T = this.types[name], it = { T, i: T.list.length, x, y, z, ry, s, r: T.opt.r, state: 0, name };
    T.list.push(it); this.items.push(it);
    const k = Math.floor(x / 12) * 4096 + Math.floor(z / 12);
    if (!this.cells.has(k)) this.cells.set(k, []);
    this.cells.get(k).push(it);
  }
  build() {
    for (const T of Object.values(this.types)) {
      T.meshes = T.parts.map(({ geo, mat: m, cast, pool }) => {
        const im = new THREE.InstancedMesh(geo, m, Math.max(1, T.list.length));
        im.count = T.list.length; im.castShadow = !!cast; im.userData.pool = pool; im.frustumCulled = false;
        if (pool) im.renderOrder = 1;
        this.group.add(im); return im;
      });
    }
    this.reset();
  }
  reset() {
    this.active.length = 0;
    for (const it of this.items) { it.state = 0; this.set(it, mat(it.x, it.y, it.z, it.ry, it.s)); }
  }
  set(it, m, hidePool) {
    for (const im of it.T.meshes) { im.setMatrixAt(it.i, hidePool && im.userData.pool ? HIDE : m); im.instanceMatrix.needsUpdate = true; }
  }
  // Props touched by a circle; each is knocked once.
  hit(x, z, r, y) {
    const out = [], ci = Math.floor(x / 12), cj = Math.floor(z / 12);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const l = this.cells.get(i * 4096 + j); if (!l) continue;
      for (const it of l) if (!it.state && y < it.y + 2.6 && (it.x - x) ** 2 + (it.z - z) ** 2 < (r + it.r) ** 2) out.push(it);
    }
    return out;
  }
  knock(it, vx, vz) {
    it.state = 1;
    if (it.T.opt.shatter) { this.set(it, HIDE); return; }
    const sp = Math.hypot(vx, vz);
    this.active.push({ it, x: it.x, y: it.y + 0.2, z: it.z, vx: vx * 0.9, vy: 4 + sp * 0.16, vz: vz * 0.9, ax: vz / (sp + 1), az: -vx / (sp + 1), a: 0, w: 5 + Math.random() * 5, t: 0 });
  }
  update(dt) {
    for (let k = this.active.length - 1; k >= 0; k--) {
      const o = this.active[k]; o.t += dt; o.vy -= 20 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.a += o.w * dt;
      if (o.y < o.it.y + 0.15) { o.y = o.it.y + 0.15; o.vy = Math.abs(o.vy) * 0.3; o.vx *= 0.7; o.vz *= 0.7; o.w *= 0.6; }
      _q.setFromAxisAngle(_v.set(o.ax, 0, o.az).normalize(), o.a);
      const s = o.it.s * Math.min(1, (3.2 - o.t) * 2);
      if (s <= 0) { this.set(o.it, HIDE); this.active.splice(k, 1); continue; }
      this.set(o.it, _mm.compose(_p.set(o.x, o.y, o.z), _q, _s.setScalar(s)), true);
    }
  }
}
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _mm = new THREE.Matrix4();

// Soft pool of light painted on the ground.
export function poolMaterial(color, strength) {
  return new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color).multiplyScalar(strength) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 u; void main(){ u=uv; vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\np=instanceMatrix*p;\n#endif\ngl_Position=projectionMatrix*modelViewMatrix*p; }',
    fragmentShader: 'varying vec2 u; uniform vec3 c; void main(){ float d=1.-min(length(u-.5)*2.,1.); gl_FragColor=vec4(c*d*d,1.); }',
  });
}
export function poolGeo(r) { const g = new THREE.PlaneGeometry(r * 2, r * 2); g.rotateX(-Math.PI / 2); g.translate(0, 0.07, 0); return g; }

export function house(rng, solid, glow, bulbs, x, z, ry, y = 0, big = false) {
  const base = mat(x, y, z, ry), at = (...a) => base.clone().multiply(mat(...a));
  const world = (px, py, pz) => new THREE.Vector3(px, py, pz).applyMatrix4(base);
  const w = rng.range(9.2, 11.2), d = rng.range(7.6, 8.8), two = big || rng() < 0.55, h = two ? rng.range(5.6, 6.4) : rng.range(3.3, 3.9);
  const wall = rng.pick([0xb5473c, 0xd8b98a, 0x4f7f86, 0xe9dcc3, 0x7d8f5b, 0x8a4a5e, 0x3f5f8c, 0xc98a4b]);
  const roof = rng.pick([0x5c2f2c, 0x33415c, 0x40543f, 0x4a3a4f]), trim = 0xf3ead9;
  solid.box(at(0, h / 2, 0), w, h, d, wall).box(at(0, 0.25, 0), w + 0.3, 0.5, d + 0.3, 0x6b7285);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) solid.box(at(sx * w / 2, h / 2, sz * d / 2), 0.35, h, 0.35, trim);
  const gable = rng() < 0.5, rw = gable ? w : d, rl = gable ? d : w, rh = rng.range(3, 4.4);
  const rry = gable ? 0 : Math.PI / 2;
  solid.add(UNIT.prism, at(0, h, 0, rry, rw, rh, rl), wall);
  solid.add(UNIT.prism, at(0, h + 0.02, 0, rry, rw + 1.3, rh + 0.35, rl + 0.9), roof);
  solid.add(UNIT.prism, at(0, h + 0.36, 0, rry, rw + 1.12, rh + 0.42, rl + 1.05), 0xeaf1ff);
  // chimney: the delivery target
  const cx = gable ? rng.pick([-1, 1]) * w * 0.26 : rng.pick([-1, 1]) * w * 0.3, cz = gable ? -d * 0.1 : -0.4;
  const ch = h + rh + 1.1;
  solid.box(at(cx, (h + ch) / 2, cz), 1.35, ch - h, 1.35, 0x8d4537).box(at(cx, ch, cz), 1.7, 0.3, 1.7, 0xeaf1ff);
  glow.box(at(cx, ch + 0.1, cz), 0.85, 0.16, 0.85, 0xff7a26, 1.6);
  // icicles under the eaves, a drift of snow against the walls
  const ez = gable ? 0 : d / 2 + 0.6, nI = 13;
  for (let i = 0; i < nI; i++) for (const e of [-1, 1]) {
    const L = 0.2 + rng() * 0.55, o = (i / (nI - 1) - 0.5);
    if (!MOBILE) solid.add(ICICLE, gable ? at(e * (w / 2 + 0.6), h - 0.02 - L / 2, o * d, 0, 0.07, L, 0.07) : at(o * w, h - 0.02 - L / 2, e * ez, 0, 0.07, L, 0.07), 0xcfe8ff);
  }
  for (let i = 0; i < 7; i++) { const e = i % 2 ? 1 : -1, r = rng.range(0.7, 1.35); solid.add(UNIT.ico, i < 4 ? at(e * (w / 2 + 0.1), 0, rng.range(-0.45, 0.45) * d, 0, r, r * 0.42, r * 1.5) : at(e * w * 0.42, 0, d / 2 + 0.1, 0, r * 1.3, r * 0.36, r * 0.7), 0xeaf1ff); }
  // front: door, wreath, windows
  const fz = d / 2;
  const doorX = rng.pick([-1, 0, 1]) * w * 0.27;
  solid.box(at(doorX, 1.35, fz + 0.04), 1.8, 2.7, 0.16, trim).box(at(doorX, 1.25, fz + 0.12), 1.35, 2.4, 0.14, rng.pick([0xb01e2d, 0x1f5f43, 0x274a7d]));
  solid.add(TORUS, at(doorX, 1.75, fz + 0.24, 0, 0.36), 0x1e7a45).box(at(doorX, 0.2, fz + 0.6), 2.2, 0.4, 1.1, 0xdfe8fa);
  // little porch
  solid.add(UNIT.prism, at(doorX, 2.95, fz + 0.75, 0, 2.9, 0.95, 1.7), roof).add(UNIT.prism, at(doorX, 3.12, fz + 0.75, 0, 2.7, 0.98, 1.8), 0xeaf1ff);
  for (const e of [-1, 1]) solid.box(at(doorX + e * 1.2, 1.5, fz + 1.4), 0.15, 2.95, 0.15, trim);
  const shut = rng.pick([0x1f5f43, 0x7a2230, 0x2b4468, 0x5b4636]);
  const win = (px, py, pz, r, ww = 1.35, wh = 1.45) => {
    const m = at(px, py, pz, r), on = rng() < 0.86;
    solid.add(UNIT.box, m.clone().multiply(mat(0, 0, 0.02, 0, ww + 0.36, wh + 0.36, 0.12)), trim);
    for (const e of [-1, 1]) solid.add(UNIT.box, m.clone().multiply(mat(e * (ww / 2 + 0.45), 0, 0.04, 0, 0.44, wh + 0.3, 0.1)), shut);
    (on ? glow : solid).add(UNIT.box, m.clone().multiply(mat(0, 0, 0.06, 0, ww, wh, 0.12)), on ? rng.pick([0xffb347, 0xffa238, 0xffc36b]) : 0x1b2740, on ? 1.25 : 1);
    solid.add(UNIT.box, m.clone().multiply(mat(0, 0, 0.13, 0, 0.09, wh, 0.05)), trim).add(UNIT.box, m.clone().multiply(mat(0, 0, 0.13, 0, ww, 0.09, 0.05)), trim);
    solid.add(UNIT.box, m.clone().multiply(mat(0, -wh / 2 - 0.16, 0.2, 0, ww + 0.5, 0.18, 0.4)), 0xeaf1ff);
  };
  for (const px of [-0.3, 0, 0.3]) {
    if (Math.abs(px * w - doorX) > 1.8) win(px * w, 1.8, fz, 0);
    if (two) win(px * w, 4.5, fz, 0);
  }
  for (const s of [-1, 1]) { win(s * w / 2, 1.8, 0, s * Math.PI / 2); if (two) win(s * w / 2, 4.5, 0, s * Math.PI / 2); }
  win(0, two ? 4.5 : 1.9, -d / 2, Math.PI);
  // fairy lights along the eaves
  if (rng() < 0.8) {
    const cols = rng.pick([XMAS, [0xffc46b], [0xff2a2a, 0x22ff66], [0x6fb0ff, 0xffffff]]);
    if (gable) {
      const a = world(-rw / 2 - 0.55, h + 0.1, fz + 0.5), b = world(rw / 2 + 0.55, h + 0.1, fz + 0.5), t = world(0, h + rh + 0.2, fz + 0.5);
      bulbs.line(a, t, 0, 0.75, 0.42, cols); bulbs.line(t, b, 0, 0.75, 0.42, cols);
    } else bulbs.line(world(-w / 2 - 0.4, h + 0.02, fz + 0.62), world(w / 2 + 0.4, h + 0.02, fz + 0.62), 0, 0.75, 0.42, cols);
  }
  return { x, z, ry, w, d, chimney: world(cx, ch + 0.2, cz), front: world(0, 0, fz + 6), spill: world(0, 0, fz + 2.6), swap: Math.abs(Math.sin(ry)) > 0.5 };
}
const TORUS = new THREE.TorusGeometry(1, 0.32, 7, 16), ICICLE = new THREE.ConeGeometry(1, 1, 5).rotateX(Math.PI);
export { MAT };

// Chimney smoke, animated entirely on the graphics card.
export function smoke(list) {
  const p = [], r = []; for (const c of list) for (let i = 0; i < 9; i++) { p.push(c.x, c.y + 0.3, c.z); r.push(i / 9 + (c.x * 0.37 % 1), Math.random()); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('r', new THREE.Float32BufferAttribute(r, 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: SH.time, dawn: SH.dawn, px: { value: 800 } },
    vertexShader: 'attribute vec2 r; uniform float time,px; varying float a; void main(){ float t=fract(r.x+time*.09); vec3 p=position; p.y+=t*8.; p.x+=t*t*5.+sin(t*7.+r.y*6.)*.5; p.z+=cos(t*6.+r.y*9.)*.5+t*t*2.; vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min((.9+t*3.6)*px/max(-mv.z,1.),px*.4); a=smoothstep(0.,.12,t)*(1.-t)*.34*smoothstep(170.,90.,-mv.z)*smoothstep(4.,10.,-mv.z); }',
    fragmentShader: 'varying float a; uniform float dawn; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(mix(vec3(.30,.36,.52),vec3(.95,.72,.72),dawn),a*smoothstep(.5,.0,d)); }' }));
  m.frustumCulled = false; m.renderOrder = 3; return m;
}
// Window light falling on the snow in front of the houses.
export function spill(houses) {
  const im = new THREE.InstancedMesh(poolGeo(1), poolMaterial(0xffa03c, 0.3), houses.length); houses.forEach((h, i) => im.setMatrixAt(i, mat(h.spill.x, 0.01, h.spill.z, h.ry, h.w * 0.62, 1, 4.6)));
  im.frustumCulled = false; im.renderOrder = 1; return im;
}
