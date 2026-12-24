import * as THREE from 'three';
import { Batch, UNIT, MAT, mat, smooth, SH } from './util.js';
import { poolMaterial, poolGeo } from './props.js';

export const ITEMS = {
  magnet: { name: 'Magnet', sub: 'Pulls in cookies, locks throws faster', c: 0xff3048 },
  snow: { name: 'Snowballs', sub: 'Fires at the nearest elf or plow', c: 0x8fd4ff },
  star: { name: 'Overdrive', sub: 'Free boost for 4 seconds', c: 0xffc12e },
};
const icon = {
  magnet() { const b = new Batch(); b.add(new THREE.TorusGeometry(0.42, 0.15, 10, 20, Math.PI), mat(0, 0.05, 0), 0xe0182d); for (const e of [-1, 1]) b.box(mat(e * 0.42, -0.12, 0), 0.3, 0.36, 0.3, 0xe0182d).box(mat(e * 0.42, -0.38, 0), 0.3, 0.2, 0.3, 0xb9c2d4); return b.geometry(); },
  snow() { return new Batch().add(UNIT.ball, mat(0, -0.12, 0.05, 0, 0.36), 0xf4f8ff).add(UNIT.ball, mat(-0.34, -0.2, -0.1, 0, 0.27), 0xf4f8ff).add(UNIT.ball, mat(0.3, -0.24, -0.16, 0, 0.25), 0xf4f8ff).add(UNIT.ball, mat(0, 0.3, -0.05, 0, 0.27), 0xf4f8ff).geometry(); },
  star() { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.27 : 0.62; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); g.translate(0, 0, -0.08); return new Batch().add(g, null, 0xffc12e, 1.5).geometry(); },
};
const GEO = Object.fromEntries(Object.keys(icon).map((k) => [k, icon[k]()]));
const shellGeo = new THREE.SphereGeometry(1.05, 24, 16);
const shell = (c) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c) }, t: SH.time },
  vertexShader: 'varying vec3 n,v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalMatrix*normal; v=-p.xyz; gl_Position=projectionMatrix*p; }',
  fragmentShader: 'varying vec3 n,v; uniform vec3 c; uniform float t; void main(){ float f=pow(1.-abs(dot(normalize(n),normalize(v))),2.2); gl_FragColor=vec4(c*(f*1.9+.10+.05*sin(t*5.)),1.); }' });

// Floating bubbles on the road. spots: [{x, y, z}]
export class Pickups {
  constructor(group, spots, kinds) {
    this.kinds = kinds; this.t = 0;
    this.list = spots.map((s, i) => {
      const g = new THREE.Group(); g.position.set(s.x, s.y + 1.35, s.z); const parts = {};
      for (const k of kinds) { const q = new THREE.Group(), m = new THREE.Mesh(GEO[k], k === 'star' ? MAT.glow : MAT.solid), pool = new THREE.Mesh(poolGeo(3.4), poolMaterial(ITEMS[k].c, 0.6)); pool.position.y = -1.3; q.add(m, new THREE.Mesh(shellGeo, shell(ITEMS[k].c)), pool); q.userData.m = m; g.add(q); parts[k] = q; }
      group.add(g); return { ...s, g, parts, off: 0, n: i };
    });
    this.reset();
  }
  reset() { this.list.forEach((p, i) => { p.off = 0; this.set(p, this.kinds[i % this.kinds.length]); }); }
  set(p, k) { p.kind = k; for (const q in p.parts) p.parts[q].visible = q === k; }
  update(dt, pos) { // returns a kind when one is collected
    this.t += dt; let got = null;
    for (const p of this.list) {
      if (p.off > 0) { p.off -= dt; if (p.off <= 0) this.set(p, this.kinds[Math.floor(Math.random() * this.kinds.length)]); }
      p.g.visible = p.off <= 0; if (!p.g.visible) continue;
      p.g.scale.setScalar(smooth(4, 7.5, p.g.position.distanceTo(SH.cam))); p.g.position.y = p.y + 1.35 + Math.sin(this.t * 2.4 + p.n) * 0.14; p.parts[p.kind].userData.m.rotation.y = this.t * 2 + p.n;
      if (pos && (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2 < 6.8 && Math.abs(pos.y - p.y) < 2.6) { got = p.kind; p.off = 18; }
    }
    return got;
  }
}
