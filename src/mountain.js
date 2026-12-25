import * as THREE from 'three';
import { Batch, UNIT, MAT, mat, makeRng, ColliderGrid, clamp, lerp, scatter, MOBILE } from './util.js';
import { Bulbs, XMAS, Knockables, pineGeo, snowmanGeo, lampGeo, lampGlowGeo, cookieGeo, poolMaterial, poolGeo, candyGeo, house } from './props.js';
import { groundMaterial, spinCookies } from './town.js';

export const LEN = 2500;
const KICK = [330, 640, 980, 1290, 1650, 1980, 2210];
const ease = (z) => clamp((z - 40) / 260, 0, 1) * clamp((LEN + 20 - z) / 260, 0, 1);

const GLSL = /* glsl */`
  float ap=abs(vP), e=gn(w*.5)*1.6-.8;
  float road=1.-smoothstep(10.2,11.4,ap+e);
  float tracks=smoothstep(.55,.2,abs(ap-3.4+gn(w*.05)*1.5))+smoothstep(.5,.2,abs(ap-6.3+gn(w*.05+9.)*1.5));
  vec3 rc=mix(vec3(.46,.54,.70),vec3(.30,.36,.50),smoothstep(.35,.7,gf(vec2(vP*1.3,w.y*.07)))); rc=mix(rc,vec3(.19,.23,.34),clamp(tracks,0.,1.)*.6);
  float ice=smoothstep(.70,.74,gn(vec2(vP*.10+3.,w.y*.028)))*road;
  gCol=mix(gCol,rc,road*.9); gCol=mix(gCol,vec3(.22,.45,.62),ice); gRough=mix(gRough,mix(.6,.12,ice),road); snowAmt=1.-road*.7;
  float rock=smoothstep(.62,.8,1.-vNy)*smoothstep(.35,.6,gn(w*.3)); gCol=mix(gCol,vec3(.14,.15,.2),rock*.8);`;

export class Mountain {
  constructor() {
    this.group = new THREE.Group(); this.col = new ColliderGrid(); this.t = 0;
    const rng = makeRng(77), b = this.bulbs = new Bulbs(), solid = new Batch(), glow = new Batch();
    this.terrain();
    const K = this.knock = new Knockables(this.group);
    K.type('lamp', [{ geo: lampGeo(), mat: MAT.solid }, { geo: lampGlowGeo(), mat: MAT.glow }, { geo: poolGeo(9), mat: poolMaterial(0xff9a42, 0.34), pool: true }], { r: 0.3 });
    K.type('snowman', [{ geo: snowmanGeo(), mat: MAT.solid, cast: !MOBILE }], { r: 0.9, shatter: true });
    K.type('candy', [{ geo: candyGeo(4.2, 0.22, 0.7), mat: MAT.solid, cast: true }], { r: 0.4 });
    const at = (z, p) => { const x = this.cx(z) + p * this.sec(z); return [x, this.height(x, z), z]; };
    for (let z = 30; z < LEN - 40; z += 36) { const s = (z / 36 | 0) % 2 ? 1 : -1; const [x, y] = at(z, s * 12); K.add('lamp', x, y, z, s > 0 ? -1.57 : 1.57); const [x2, y2] = at(z + 18, -s * 12); K.add('candy', x2, y2, z + 18, s > 0 ? 0 : Math.PI); }
    // hazards: boulders and fallen logs, always leaving a clear lane
    const near = (z) => KICK.some((k) => z > k - 40 && z < k + 75);
    for (let z = 230; z < LEN - 130; z += rng.range(38, 62)) {
      if (near(z)) continue;
      const lane = rng.pick([-6.5, 0, 6.5]), kind = rng();
      if (kind < 0.5) { const [x, y] = at(z, lane), r = rng.range(1.3, 2.1); solid.add(UNIT.ico, mat(x, y + r * 0.35, z, rng() * 6, r, r * 0.9, r), 0x4c5268).add(UNIT.ico, mat(x, y + r * 0.72, z, rng() * 6, r * 0.8, r * 0.62, r * 0.8), 0xeaf1ff); this.col.circle(x, z, r * 0.92, 2.4); } else if (kind < 0.75) for (const o of [-1.6, 0, 1.6]) { const [x, y] = at(z, lane + o * 1.3); K.add('snowman', x, y, z, Math.PI); } else {
        const [x, y] = at(z, lane), a = Math.atan(this.dc(z)); solid.add(UNIT.cyl, mat(x, y + 0.45, z, a, 0.5, 5.6, 0.5, 0, Math.PI / 2), 0x5a3a26).add(UNIT.cyl, mat(x, y + 0.72, z, a, 0.4, 5.2, 0.3, 0, Math.PI / 2), 0xeaf1ff);
        for (const o of [-2, -0.7, 0.7, 2]) this.col.circle(x + Math.cos(a) * o, z - Math.sin(a) * o, 0.65, 1.2);
      }
    }
    // candy-cane boost gates
    this.gates = [];
    for (let z = 160; z < LEN - 150; z += 290) {
      const c = this.cx(z), s = this.sec(z), y = this.base(z), a = Math.atan(this.dc(z)), R = 9.4; this.gates.push({ z, hit: false });
      const n = 26; for (let i = 0; i < n; i++) { const th = (i + 0.5) / n * Math.PI, px = -Math.cos(th) * R, py = Math.sin(th) * R; solid.add(UNIT.box, mat(c + px * Math.cos(a), y + py, z - px * Math.sin(a), a, 0.7, 1.26, 0.7, 0, -(th - Math.PI / 2) - Math.PI / 2), i % 2 ? 0xe0182d : 0xffffff); b.add(c + px * Math.cos(a), y + py + 0.1, z - px * Math.sin(a) - 0.5, XMAS[i % 5], 0.8); }
      this.gates[this.gates.length - 1].w = R * s;
    }
    // trees
    const n = MOBILE ? 850 : 1700, list = [];
    for (let i = 0; i < n; i++) {
      const z = rng.range(-120, LEN + 190), sd = rng() < 0.5 ? -1 : 1, p = sd * (14.5 + rng() ** 1.7 * 75);
      const [x, y] = at(z, p), s = rng.range(1.1, 2.5);
      if (z > LEN - 90 && Math.abs(p) < 40) continue;
      list.push({ z, m: mat(x, y - 0.3, z, rng() * 6, s) }); if (Math.abs(p) < 24) this.col.circle(x, z, 0.6, 30);
    }
    scatter(this.group, pineGeo(4), MAT.solid, list, (t) => Math.floor(t.z / 130));
    this.home(solid, glow, b, rng);
    this.group.add(solid.mesh(MAT.solid, { cast: true, receive: true }), glow.mesh(MAT.glow));
    K.build(); this.bulbMesh = b.build(); this.group.add(this.bulbMesh);
    this.cookies = [];
    for (let z = 120; z < LEN - 120; z += 74) { const l = rng.range(-7, 7); for (let c = 0; c < 5; c++) { const [x, y] = at(z + c * 5, l * Math.cos(c * 0.2)); this.cookies.push({ x, y: y + 1.1, z: z + c * 5, off: 0 }); } }
    this.cookieM = new THREE.InstancedMesh(cookieGeo(), MAT.solid, this.cookies.length); this.cookieM.frustumCulled = false; this.group.add(this.cookieM);
    this.avalanche(rng);
  }
  cx(z) { return ease(z) * (34 * Math.sin(z * 0.0125) + 26 * Math.sin(z * 0.0071 + 1.3) + 9 * Math.sin(z * 0.027 + 0.5)); }
  dc(z) { return (this.cx(z + 1) - this.cx(z - 1)) / 2; }
  sec(z) { const d = this.dc(z); return Math.sqrt(1 + d * d); }
  base(z) {
    const zz = clamp(z, -200, LEN - 60);
    let h = -0.15 * zz + 2.6 * Math.sin(zz * 0.021) + 1.1 * Math.sin(zz * 0.052);
    for (const k of KICK) if (z > k - 15 && z < k + 5) h += 2 * (z < k ? (z - k + 15) / 15 : 1 - (z - k) / 5);
    return h;
  }
  height(x, z) {
    const p = Math.abs(x - this.cx(z)) / this.sec(z), o = p - 11.5;
    let h = this.base(z);
    if (o > 0) h += Math.min(o ** 1.3 * 0.42, 60) * (0.8 + 0.3 * Math.sin(z * 0.018 + (x > 0 ? 2 : 0)));
    if (o > 12) h += (o - 12) * 0.22 * (1 + Math.sin(x * 0.09) * Math.cos(z * 0.07));
    return h;
  }
  perp(x, z) { return (x - this.cx(z)) / this.sec(z); }
  surface(x, z) { return Math.abs(this.perp(x, z)) < 11.5 ? R : S; }
  bounds(c) {
    const p = this.perp(c.pos.x, c.pos.z), L = 19;
    if (Math.abs(p) > L) { c.pos.x = this.cx(c.pos.z) + Math.sign(p) * L * this.sec(c.pos.z); const d = this.dc(c.pos.z), s = this.sec(c.pos.z); c.bounce(-Math.sign(p) / s, Math.sign(p) * d / s, 0.1); }
    if (c.pos.z < 0) { c.pos.z = 0; c.bounce(0, 1); }
    if (c.pos.z > LEN + 70) { c.pos.z = LEN + 70; c.bounce(0, -1, 0); }
  }
  terrain() {
    const cols = 44, z0 = -140, step = 2.5, rows = Math.ceil((LEN + 340 - z0) / step), CH = 160, m = groundMaterial('mountain', GLSL);
    for (let r0 = 0; r0 < rows; r0 += CH) {
      const n = Math.min(CH, rows - r0), pos = [], uv = [], idx = [];
      for (let r = 0; r <= n; r++) for (let c = 0; c <= cols; c++) {
        const t = c / cols * 2 - 1, p = Math.sign(t) * (Math.abs(t) * 16 + Math.abs(t) ** 3 * 125), z = z0 + (r0 + r) * step, x = this.cx(z) + p * this.sec(z);
        pos.push(x, this.height(x, z), z); uv.push(p, 0);
        if (r < n && c < cols) { const a = r * (cols + 1) + c, b = a + cols + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const me = new THREE.Mesh(g, m); me.receiveShadow = true; this.group.add(me);
    }
  }
  home(solid, glow, b, rng) {
    const z = LEN, x = this.cx(z), y = this.base(z);
    for (const s of [-1, 1]) for (let i = 0; i < 10; i++) solid.add(UNIT.cyl, mat(x + s * 10.5, y + 0.5 + i, z, 0, 0.55, 1, 0.55), i % 2 ? 0xffffff : 0xd3202f);
    solid.box(mat(x, y + 10.6, z), 23.5, 3.4, 0.8, 0x7d1f28).box(mat(x, y + 12.5, z), 24, 0.6, 1.4, 0xeaf1ff);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 140; const c = cv.getContext('2d'); c.fillStyle = '#7d1f28'; c.fillRect(0, 0, 1024, 140); c.fillStyle = '#ffe7b0'; c.font = '108px "Lilita One", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HOME FOR CHRISTMAS', 512, 76);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(22, 3), new THREE.MeshBasicMaterial({ map: tx, color: new THREE.Color(1.5, 1.5, 1.5) })); sign.position.set(x, y + 10.6, z - 0.42); sign.rotation.y = Math.PI; this.group.add(sign);
    b.line(new THREE.Vector3(x - 11.5, y + 12.2, z - 0.8), new THREE.Vector3(x + 11.5, y + 12.2, z - 0.8), 0, 0.7, 0.8); b.line(new THREE.Vector3(x - 11.5, y + 9, z - 0.8), new THREE.Vector3(x + 11.5, y + 9, z - 0.8), 0, 0.7, 0.8);
    for (const [dx, dz, r] of [[-20, 40, 1.9], [20, 40, -1.9], [0, 92, Math.PI], [-22, 74, 2.3], [22, 74, -2.3]]) house(rng, solid, glow, b, x + dx, z + dz, r, this.height(x + dx, z + dz) - 0.3, true);
    const p = pineGeo(4); for (const s of [-1, 1]) { solid.add(p, mat(x + s * 13, y, z + 62, 0, 2.4), 0xffffff); for (let n = 0; n < 90; n++) { const t = n / 90, a = n * 0.7, q = 4.9 * (1 - t) + 0.3; b.add(x + s * 13 + Math.cos(a) * q, y + 3 + t * 15, z + 62 + Math.sin(a) * q, XMAS[n % 5], 0.8); } }
  }
  avalanche(rng) {
    const n = MOBILE ? 260 : 420; this.balls = Array.from({ length: n }, () => ({ p: rng.range(-1, 1), d: rng() ** 1.4, r: rng.range(2.2, 7), h: rng(), s: rng.range(0.6, 1.6), a: rng() * 6 }));
    this.av = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, MOBILE ? 1 : 2), new THREE.MeshStandardMaterial({ color: 0xeaf1ff, roughness: 1, flatShading: true, emissive: 0x2b4478, emissiveIntensity: 0.45 }), n);
    this.av.frustumCulled = false; this.group.add(this.av); this.front = -90;
  }
  reset() { this.knock.reset(); this.cookies.forEach((c) => { c.off = 0; }); this.gates.forEach((g) => { g.hit = false; }); this.front = -75; this.run = 0; }
  advance(dt, car, level) {
    this.run += dt;
    const gap = car.pos.z - this.front; let v = clamp(16 + this.run * 2.6, 0, 32 + level * 1.2 + this.run * 0.05);
    if (gap > 75) v += (gap - 75) * 0.3; if (gap < 42) v *= 0.86; if (gap < 22) v *= 0.93;
    this.front = Math.min(this.front + v * dt, LEN - 95); return gap;
  }
  update(dt, px, puffs) {
    this.t += dt; this.bulbs.u.time.value = this.t; this.bulbs.u.px.value = px; this.knock.update(dt); spinCookies(this.cookies, this.cookieM, this.t, dt);
    this.balls.forEach((b, i) => {
      b.a += dt * b.s * 2.4; const z = this.front - 4 - b.d * 46 + Math.sin(b.a) * 3, x = this.cx(z) + b.p * 44 * this.sec(z);
      const y = lerp(this.base(z), this.height(x, z), 0.75) + (1 - Math.abs(b.p) * 0.5) * (2 + Math.sqrt(b.d) * 17) * (0.35 + 0.65 * b.h) + Math.sin(b.a * 1.3) * 1.6;
      _o.position.set(x, y, z); _o.rotation.set(b.a, i, 0); _o.scale.setScalar(b.r); _o.updateMatrix(); this.av.setMatrixAt(i, _o.matrix);
    });
    this.av.instanceMatrix.needsUpdate = true;
    if (puffs) for (let k = 0; k < 5; k++) { const z = this.front + Math.random() * 5, p = (Math.random() * 2 - 1) * 24, x = this.cx(z) + p, y = this.height(x, z); puffs.emit(x, y + Math.random() * 5, z, (Math.random() - 0.5) * 8, 3 + Math.random() * 7, 16 + Math.random() * 12, { size: 5, grow: 10, ttl: 1.5, a: 0.4, r: 0.72, g: 0.79, b: 0.95 }); }
  }
}
const _o = new THREE.Object3D(), R = { grip: 0.85, drag: 0, name: 'road' }, S = { grip: 0.6, drag: 0.3, name: 'snow' };
