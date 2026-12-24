import * as THREE from 'three';
import { Batch, UNIT, MAT, mat, clamp, lerp, damp } from './util.js';
import { XMAS, giftGeo, poolMaterial } from './props.js';

// A smooth shell swept through rounded-rectangle sections: [z, half width, bottom, top].
function loft(st, { n = 5, tuck = 0.06, rows = 64, segs = 44 } = {}) {
  const at = (t) => { // Catmull-Rom through the stations
    const f = t * (st.length - 1), i = Math.min(Math.floor(f), st.length - 2), u = f - i, g = (k) => st[clamp(k, 0, st.length - 1)];
    return st[0].map((_, c) => { const p0 = g(i - 1)[c], p1 = g(i)[c], p2 = g(i + 1)[c], p3 = g(i + 2)[c]; return p1 + 0.5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0))); });
  };
  const pos = [], idx = [];
  for (let r = 0; r <= rows; r++) {
    const [z, w, y0, y1] = at(r / rows), h = (y1 - y0) / 2, m = (y1 + y0) / 2;
    for (let k = 0; k < segs; k++) { const a = k / segs * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), Y = Math.sign(q) * Math.abs(q) ** (2 / n); pos.push(Math.sign(c) * Math.abs(c) ** (2 / n) * w * (1 - tuck * (Y + 1) / 2), m + h * Y, z); }
    if (r < rows) for (let k = 0; k < segs; k++) { const p = r * segs + k, o = r * segs + (k + 1) % segs; idx.push(p, o, p + segs, o, o + segs, p + segs); }
  }
  for (const r of [0, rows]) { // flat end caps
    const c = pos.length / 3, [z, , y0, y1] = at(r / rows), base = pos.length / 3 + 1; pos.push(0, (y0 + y1) / 2, z);
    for (let k = 0; k < segs; k++) pos.push(pos[(r * segs + k) * 3], pos[(r * segs + k) * 3 + 1], z);
    for (let k = 0; k < segs; k++) { const o = base + k, p = base + (k + 1) % segs; r ? idx.push(c, o, p) : idx.push(c, p, o); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// Paint shader: stripes, shut lines, windows and wheel arches are drawn in car space.
function paintMaterial(envMap, cabin) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xc4141f, metalness: 0.45, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.04, envMap, envMapIntensity: 1.25, side: cabin ? THREE.FrontSide : THREE.DoubleSide });
  m.userData.stripe = { value: new THREE.Color(0xf4f4f8) }; m.userData.candy = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uStripe = m.userData.stripe; s.uniforms.uCandy = m.userData.candy;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL,vLN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position; vLN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL,vLN; uniform vec3 uStripe; uniform float uCandy;')
      .replace('#include <color_fragment>', /* glsl */`
        vec3 ln=normalize(vLN); float ax=abs(vL.x), sR=1., gl=0.;
        diffuseColor.rgb*=.86+.14*smoothstep(.3,1.,vL.y);
        float str=smoothstep(.125,.115,abs(ax-.24))*smoothstep(.35,.6,ln.y); diffuseColor.rgb=mix(diffuseColor.rgb,uStripe,str*(1.-uCandy));
        float cd=fract((vL.z+vL.y*.9)*1.55), cw=fwidth((vL.z+vL.y*.9)*1.55)+.004; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.008,.018),uCandy*smoothstep(.5-cw,.5+cw,cd)*smoothstep(1.,1.-cw*2.,cd));
        ${cabin ? /* glsl */`
        float tw=.665-(vL.y-1.)*.30;
        float side=step(.55,abs(ln.x))*smoothstep(1.05,1.065,vL.y)*smoothstep(1.475,1.46,vL.y)*smoothstep(-1.32+(vL.y-1.05)*.75,-1.30+(vL.y-1.05)*.75,vL.z)*smoothstep(.70-(vL.y-1.05)*1.15,.68-(vL.y-1.05)*1.15,vL.z)*smoothstep(.03,.045,abs(vL.z+.42));
        float fr=step(abs(ln.x),.55)*smoothstep(tw-.06,tw-.075,ax)*step(1.03,vL.y)*(step(.12,ln.z)*smoothstep(1.49,1.475,vL.y)+step(ln.z,-.12)*smoothstep(1.47,1.455,vL.y));
        gl=clamp(side+fr,0.,1.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006,.009,.016),gl);` : /* glsl */`
        for(int i=0;i<2;i++){ float cz=i==0?1.42:-1.4; if(length(vec2(vL.z-cz,vL.y-.42))<.545&&ax>.5) discard; }
        if(!gl_FrontFacing) diffuseColor.rgb=vec3(.01);
        float sd=step(.6,abs(ln.x)), ln1=min(abs(vL.z-.66),abs(vL.z+.60)); float seam=sd*smoothstep(.011,.004,ln1)*step(.48,vL.y);
        seam=max(seam,sd*smoothstep(.009,.003,abs(vL.y-.50))*step(abs(vL.z-.03),.63));
        seam=max(seam,step(.5,ln.y)*max(smoothstep(.010,.004,abs(ax-.70))*step(.95,vL.z)*step(vL.z,2.15),smoothstep(.010,.004,abs(vL.z-2.15))*step(ax,.7)));
        diffuseColor.rgb*=1.-.88*seam; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),smoothstep(.45,.43,vL.y)*sd);`}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.05,gl);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*(1.-gl);');
  };
  m.customProgramCacheKey = () => `paint-${cabin}`;
  return m;
}
const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

export function buildCar(envMap) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const paint = paintMaterial(envMap, false), cabin = paintMaterial(envMap, true);
  const shell = new THREE.Mesh(loft([[-2.44, 0.82, 0.52, 0.98], [-2.36, 0.90, 0.44, 1.08], [-2.0, 0.95, 0.37, 1.13], [-1.4, 0.985, 0.34, 1.12], [-0.7, 0.93, 0.33, 1.05], [0.1, 0.915, 0.33, 1.03], [0.8, 0.93, 0.33, 1.03], [1.42, 0.965, 0.34, 1.0], [2.0, 0.93, 0.37, 0.94], [2.34, 0.87, 0.43, 0.88], [2.46, 0.78, 0.5, 0.82]]), paint);
  const top = new THREE.Mesh(loft([[-2.0, 0.60, 0.92, 1.05], [-1.72, 0.66, 0.92, 1.18], [-1.25, 0.69, 0.92, 1.44], [-0.8, 0.70, 0.92, 1.56], [-0.3, 0.70, 0.92, 1.585], [0.1, 0.69, 0.92, 1.53], [0.52, 0.69, 0.92, 1.29], [0.98, 0.64, 0.92, 1.0]], { n: 5, tuck: 0.22 }), cabin);
  shell.castShadow = top.castShadow = true; body.add(shell, top);
  const P = new Batch(); // small painted parts
  P.add(loft([[0.78, 0.2, 0.98, 1.12], [0.9, 0.27, 0.96, 1.19], [1.35, 0.27, 0.93, 1.13], [1.7, 0.2, 0.9, 0.97]], { n: 4, rows: 16, segs: 24 }), null, 0xffffff);
  P.add(loft([[-0.2, 0.93, 0, 0.04], [0, 0.95, -0.01, 0.075], [0.26, 0.93, 0.01, 0.05]], { n: 4, rows: 8, segs: 24 }), mat(0, 1.42, -2.3, 0, 1, 1, 1, -0.1), 0xffffff);
  for (const e of [-1, 1]) {
    P.add(UNIT.ball, mat(e * 1.03, 1.17, 0.5, 0, 0.14, 0.09, 0.08), 0xffffff);
    for (const z of [1.42, -1.4]) P.add(new THREE.TorusGeometry(0.555, 0.045, 8, 26, Math.PI * 1.06), mat(e * (z > 0 ? 0.945 : 0.965), 0.42, z, Math.PI / 2, 1).multiply(mat(0, 0, 0, 0, 1, 1, 1, 0, -0.09)), 0xffffff);
  }
  const small = new THREE.MeshPhysicalMaterial({ metalness: 0.45, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.05, envMap, envMapIntensity: 1.25 }); small.color = paint.color;
  const pm = P.mesh(small, { cast: true }); pm.geometry.deleteAttribute('color'); body.add(pm);

  const D = new Batch(), G = new Batch(), dark = 0x0c0d12, chrome = 0xb9c2d4;
  D.box(mat(0, 0.62, 0), 1.45, 0.5, 4.3, dark); // wheel wells and floor
  D.add(loft([[-0.09, 0.93, -0.06, 0.06], [0, 0.98, -0.08, 0.08], [0.1, 0.9, -0.05, 0.05]], { n: 3, rows: 8, segs: 24 }), mat(0, 0.47, 2.46), chrome).add(loft([[-0.1, 0.9, -0.05, 0.05], [0, 0.98, -0.085, 0.085], [0.09, 0.95, -0.06, 0.06]], { n: 3, rows: 8, segs: 24 }), mat(0, 0.5, -2.46), chrome);
  D.box(mat(0, 0.68, 2.44), 1.42, 0.2, 0.07, dark).box(mat(0, 0.79, 2.475), 1.5, 0.025, 0.03, chrome).box(mat(0, 0.575, 2.475), 1.5, 0.025, 0.03, chrome);
  for (let i = -5; i <= 5; i++) D.box(mat(i * 0.11, 0.68, 2.475), 0.018, 0.18, 0.02, chrome);
  D.box(mat(0, 0.8, -2.44), 1.6, 0.24, 0.05, dark).box(mat(0, 0.8, -2.475), 0.42, 0.17, 0.02, 0xf3ead9);
  for (const e of [-1, 1]) {
    D.box(mat(e * 0.7, 1.27, -2.2), 0.05, 0.32, 0.16, dark).box(mat(e * 0.945, 0.83, -0.4), 0.03, 0.035, 0.2, chrome).add(UNIT.cyl, mat(e * 0.93, 0.36, -0.02, 0, 0.05, 1.75, 0.05, Math.PI / 2), chrome);
    D.add(new THREE.TorusGeometry(0.15, 0.028, 8, 24), mat(e * 0.6, 0.69, 2.49), chrome); G.add(UNIT.ball, mat(e * 0.6, 0.69, 2.47, 0, 0.135, 0.135, 0.05), 0xfff2d0, 5);
    for (const k of [0, 1, 2]) { G.add(new THREE.TorusGeometry(0.066, 0.022, 8, 20), mat(e * (0.36 + k * 0.185), 0.8, -2.475), 0xff0000, 1.5); G.add(UNIT.ball, mat(e * (0.36 + k * 0.185), 0.8, -2.465, 0, 0.045, 0.045, 0.02), 0xd00000, 0.8); }
    // rocket nozzles: bell, collar, glowing throat
    const nz = mat(e * 0.46, 0.6, -2.4, 0, 1, 1, 1, -Math.PI / 2);
    D.add(lathe([[0.15, -0.1], [0.19, 0], [0.2, 0.22], [0.14, 0.32], [0.17, 0.46], [0.235, 0.64], [0.25, 0.7], [0.225, 0.7], [0.15, 0.46], [0.02, 0.4]]), nz, chrome).add(new THREE.TorusGeometry(0.205, 0.028, 8, 24), mat(e * 0.46, 0.6, -2.52), 0xd9b25a).add(new THREE.TorusGeometry(0.2, 0.02, 8, 24), mat(e * 0.46, 0.6, -2.62), 0xd9b25a);
    G.add(UNIT.ball, mat(e * 0.46, 0.6, -2.84, 0, 0.13, 0.13, 0.04), 0xff3a08, 0.75);
    // antlers
    const curve = new THREE.CatmullRomCurve3([[0.3, 1.52, 0], [0.52, 1.88, -0.05], [0.68, 2.3, 0.08], [0.6, 2.68, 0.28]].map(([x, y, z]) => new THREE.Vector3(x * e, y, z - 0.05)));
    D.add(new THREE.TubeGeometry(curve, 18, 0.05, 8), null, 0x8a5a34);
    for (const [y0, x1, y1, z1] of [[1.98, 0.98, 2.28, 0.24], [2.36, 1.0, 2.66, 0.02], [2.2, 0.5, 2.5, -0.22]]) { const p = curve.getPoint((y0 - 1.52) / 1.16); D.add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p, new THREE.Vector3((p.x + e * x1) / 2 + e * 0.04, p.y + 0.06, (p.z + z1) / 2), new THREE.Vector3(e * x1, y1, z1)), 8, 0.036, 7), null, 0x8a5a34); }
  }
  G.add(UNIT.ball, mat(0, 0.72, 2.6, 0, 0.17), 0xff0004, 1.25); // Rudolph nose
  D.add(new THREE.TorusGeometry(0.26, 0.08, 8, 26), mat(0, 0.72, 2.51), 0x1f7a45); for (let i = 0; i < 7; i++) { const q = i / 7 * 6.283; D.add(UNIT.ball, mat(Math.cos(q) * 0.27, 0.72 + Math.sin(q) * 0.27, 2.59, 0, 0.03), 0xc41f2c); }
  // sack of presents strapped on the back
  D.add(lathe([[0, -0.42], [0.42, -0.4], [0.62, -0.18], [0.64, 0.08], [0.5, 0.32], [0.4, 0.4]]), mat(0, 1.42, -1.62), 0x9c2430).add(new THREE.TorusGeometry(0.41, 0.085, 10, 28), mat(0, 1.82, -1.62, 0, 1, 1, 1, Math.PI / 2), 0xeaf1ff);
  body.add(D.mesh(MAT.solid, { cast: true }), G.mesh(MAT.glow));
  const gifts = [[-0.2, 1.72, -1.5, 0.36, 0], [0.2, 1.74, -1.7, 0.34, 1], [0.02, 1.96, -1.56, 0.32, 2], [-0.22, 1.98, -1.8, 0.28, 1], [0.24, 2.05, -1.5, 0.26, 0], [0, 2.22, -1.7, 0.26, 2]].map(([x, y, z, k, c]) => {
    const m = new THREE.Mesh(giftGeo([0x1f8a4c, 0x2a62c4, 0xf0f0f4][c], [0xffd15c, 0xffffff, 0xd3202f][c]), MAT.solid); m.position.set(x, y, z); m.scale.setScalar(k); m.rotation.set(0.1, x * 5, x); body.add(m); return m;
  });
  // fairy lights along the beltline
  const L = new Batch(); for (let i = 0; i < 12; i++) for (const e of [-1, 1]) L.add(UNIT.ico, mat(e * (0.90 + 0.045 * Math.cos((2.0 - i * 0.37) * 2.2)), 0.985 + (i % 2) * 0.03, 2.0 - i * 0.37, 0, 0.032), XMAS[i % 5], 3.4);
  body.add(L.mesh(MAT.glow));

  const wheels = [], tyre = new Batch(), axle = (x = 0) => mat(x, 0, 0, 0, 1, 1, 1, 0, Math.PI / 2);
  tyre.add(lathe([[0.29, -0.15], [0.38, -0.165], [0.415, -0.13], [0.425, -0.05], [0.425, 0.05], [0.415, 0.13], [0.38, 0.165], [0.29, 0.15]], 36), axle(), 0x0c0d12);
  tyre.add(lathe([[0.295, -0.155], [0.31, -0.165], [0.28, -0.14], [0.25, -0.05], [0.25, 0.05], [0.28, 0.14], [0.31, 0.165], [0.295, 0.155]], 36), axle(), 0xd9b25a).add(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 24), axle(), 0x454c5e);
  for (let i = 0; i < 36; i++) tyre.box(mat(0, 0, 0, 0, 1, 1, 1, i / 36 * Math.PI * 2).multiply(mat(0, 0.424, 0, i % 2 ? 0.4 : -0.4)), 0.24, 0.014, 0.022, 0x0c0d12);
  for (const e of [-1, 1]) { for (let i = 0; i < 5; i++) for (const o of [-0.13, 0.13]) tyre.box(mat(e * 0.115, 0, 0, 0, 1, 1, 1, i / 5 * Math.PI * 2 + o).multiply(mat(0, 0.16, 0)), 0.045, 0.25, 0.034, 0xd9b25a); tyre.add(new THREE.CylinderGeometry(0.055, 0.07, 0.06, 16), axle(e * 0.14), 0xb9c2d4); }
  const tg = tyre.geometry();
  for (const [x, z] of [[-0.83, 1.42], [0.83, 1.42], [-0.84, -1.4], [0.84, -1.4]]) {
    const h = new THREE.Group(), m = new THREE.Mesh(tg, MAT.solid); m.castShadow = true; h.position.set(x, 0.425, z); h.add(m); g.add(h); wheels.push({ h, m });
  }
  // rocket flames
  const fm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 } },
    vertexShader: 'varying float v; uniform float t,k; void main(){ v=uv.y; vec3 p=position; p.xy*=1.+.25*sin(t*50.+p.z*9.); p.z*=k*(.85+.25*sin(t*37.)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: 'varying float v; uniform float k; void main(){ float a=1.-v; gl_FragColor=vec4(mix(vec3(1.,.25,.05),vec3(.7,.9,1.6),smoothstep(.45,1.,a))*a*3.2*k,1.); }' });
  const fg = new THREE.ConeGeometry(0.21, 2.6, 14, 4, true); fg.translate(0, 1.3, 0); fg.rotateX(-Math.PI / 2);
  for (const e of [-1, 1]) { const f = new THREE.Mesh(fg, fm); f.position.set(e * 0.46, 0.6, -2.95); body.add(f); }
  // headlights
  const spot = new THREE.SpotLight(0xffe6bd, 190, 80, 0.5, 0.7, 1.5); spot.position.set(0, 1.1, 2.2); spot.target.position.set(0, -0.6, 22); body.add(spot, spot.target);
  const tail = new THREE.PointLight(0xff2a2a, 6, 9, 1.8); tail.position.set(0, 0.9, -3.2); body.add(tail);
  const cg = new THREE.ConeGeometry(2.6, 13, 20, 1, true); cg.translate(0, -6.5, 0); cg.rotateX(-Math.PI / 2);
  const cm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float v; void main(){ v=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float v; void main(){ gl_FragColor=vec4(vec3(1.,.86,.62)*v*v*.075,1.); }' });
  const cones = new THREE.Group(); body.add(cones);
  for (const e of [-1, 1]) { const c = new THREE.Mesh(cg, cm); c.position.set(e * 0.6, 0.69, 2.5); cones.add(c); }
  const under = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 7).rotateX(-Math.PI / 2), poolMaterial(0xff2a3c, 0.1)); under.position.y = 0.1; g.add(under);
  return { g, body, paint, cabin, wheels, flame: fm, gifts, spot, tail, cones };
}

const G = 24;
export class Car {
  constructor(scene, envMap) {
    this.model = buildCar(envMap); this.group = this.model.g; scene.add(this.group);
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.group.rotation.order = 'YXZ';
    this.kind = { scale: [1, 1, 1], lift: 0, wheel: 1, wide: 1 };
    this.stats = { top: 34, acc: 20, boostMax: 100, boostPow: 17, grip: 1 };
    this.reset(0, 0, 0, 0);
  }
  reset(x, y, z, yaw) {
    this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.yawRate = 0; this.steer = 0; this.grounded = true; this.prevG = y; this.air = 0;
    this.drifting = false; this.slip = 0; this.boost = this.stats.boostMax * 0.5; this.boosting = false; this.pitch = 0; this.roll = 0; this.lean = 0; this.squat = 0; this.spin = 0; this.slow = 0;
    this.driftT = 0; this.surf = null; this.vf = 0; this.impact = 0;
    this.turbo = 0; this.released = 0; this.trick = null; this.tricks = 0; this.trickDone = 0; this.botched = false; this.held = false;
  }
  setKind(k) {
    this.kind = k; const m = this.model; m.body.scale.set(...k.scale);
    m.wheels.forEach((w, i) => { w.h.position.set((i % 2 ? 1 : -1) * 0.835 * k.wide, 0.425 * k.wheel, i < 2 ? 1.42 * k.scale[2] : -1.4 * k.scale[2]); w.m.scale.set(k.wheel > 1.2 ? 1.5 : 1, k.wheel, k.wheel); });
  }
  // 0 none, 1 blue, 2 orange, 3 pink
  get tier() { return this.driftT > 2.3 ? 3 : this.driftT > 1.35 ? 2 : this.driftT > 0.6 ? 1 : 0; }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
  bounce(nx, nz, rest = 0.3) {
    const vn = this.vel.x * nx + this.vel.z * nz;
    if (vn >= 0) return 0;
    this.vel.x -= vn * (1 + rest) * nx; this.vel.z -= vn * (1 + rest) * nz;
    const f = Math.max(0.55, 1 + vn * 0.012); this.vel.x *= f; this.vel.z *= f;
    // Glancing hits turn the nose along the wall instead of leaving the car stuck.
    const cross = Math.cos(this.yaw) * nx - Math.sin(this.yaw) * nz;
    this.yawRate += clamp(cross * -vn * 0.12, -2.2, 2.2);
    this.impact = Math.max(this.impact, -vn); if (vn < -9) this.driftT = 0;
    return -vn;
  }
  update(dt, inp, world) {
    const st = this.stats, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    this.steer = damp(this.steer, inp.steer, Math.abs(inp.steer) > Math.abs(this.steer) ? 7 : 11, dt);
    let vf = this.vel.x * sn + this.vel.z * cs, vl = this.vel.x * -cs + this.vel.z * sn;
    const sp = this.speed, surf = this.surf = world.surface(this.pos.x, this.pos.z);
    this.slow = Math.max(0, this.slow - dt);
    this.turbo = this.slow > 0 ? 0 : Math.max(0, this.turbo - dt); const free = this.turbo > 0, press = inp.drift && !this.held; this.held = inp.drift;
    this.boosting = free || (inp.boost && this.boost > 0 && inp.gas >= 0 && this.slow <= 0);
    if (this.boosting && !free) this.boost = Math.max(0, this.boost - 27 * dt);
    const top = (st.top + (this.boosting ? st.boostPow : 0)) * (this.slow > 0 ? 0.45 : 1);
    if (this.grounded) {
      const gas = this.boosting ? 1 : inp.gas;
      if (gas > 0) vf += vf < 0 ? 42 * dt : (st.acc + (this.boosting ? 24 : 0)) * gas * clamp(1.05 - vf / top, -0.6, 1) * (surf.grip < 0.3 ? 0.6 : 1) * dt;
      else if (gas < 0) vf += vf > 1 ? -38 * dt * Math.max(surf.grip, 0.35) : -14 * clamp(1 + vf / 11, 0, 1) * dt;
      else vf *= Math.exp(-0.45 * dt);
      if (vf > top) vf = damp(vf, top, 0.9, dt);
      if (!this.boosting && !this.drifting && vf > 14) vf *= Math.exp(-surf.drag * dt);
      // Letting go of a long drift fires a turbo and snaps the car straight.
      if (this.drifting && !inp.drift && this.tier) { this.released = this.tier; this.turbo = Math.max(this.turbo, [0, 0.5, 0.95, 1.6][this.tier]); vf += 2 + this.tier * 2; this.drifting = false; this.driftT = 0; }
      if (inp.drift && sp > 9 && (Math.abs(this.steer) > 0.2 || this.drifting)) this.drifting = true;
      else if (!inp.drift && (Math.abs(this.slip) < 0.2 || sp < 7)) this.drifting = false;
      if (inp.drift && sp <= 9) vf = damp(vf, 0, 3, dt);
      const turn = this.steer * lerp(2.75, 1.45, clamp(sp / 40, 0, 1)) * clamp(vf / 7, -1, 1) * (this.drifting ? 1.32 : 1);
      this.yawRate = damp(this.yawRate, turn, this.drifting ? 5 : 8, dt);
      const k = (this.drifting ? 1.9 : 8.5 * st.grip) * (surf.grip < 0.3 ? surf.grip * (st.grip * 1.4) : surf.grip);
      const s0 = Math.hypot(vf, vl);
      vl *= Math.exp(-k * dt);
      const keep = Math.sign(vf || 1) * Math.sqrt(Math.max(0, s0 * s0 - vl * vl));
      vf = lerp(vf, keep, this.drifting ? 0.94 : 0.8);
      // roll downhill
      const e = 0.8, gx = (world.height(this.pos.x + e, this.pos.z) - world.height(this.pos.x - e, this.pos.z)) / (2 * e), gz = (world.height(this.pos.x, this.pos.z + e) - world.height(this.pos.x, this.pos.z - e)) / (2 * e);
      this.vel.x = sn * vf - cs * vl - gx * G * 0.45 * dt; this.vel.z = cs * vf + sn * vl - gz * G * 0.45 * dt;
      this.slip = sp > 5 ? Math.atan2(vl, Math.abs(vf)) : 0;
    } else {
      this.yawRate = damp(this.yawRate, this.steer * 1.2, 1.5, dt);
      if (press && !this.trick) { const s = this.steer; this.trick = { t: 0, axis: Math.abs(s) > 0.3 ? 'z' : 'x', dir: s > 0.3 ? -1 : s < -0.3 ? 1 : -1 }; }
      if (this.trick) { this.trick.t += dt / 0.5; if (this.trick.t >= 1) { this.trick = null; this.tricks++; } }
      if (this.boosting) { this.vel.x += sn * 12 * dt; this.vel.z += cs * 12 * dt; }
    }
    this.vf = vf;
    this.yaw += this.yawRate * dt;
    if (this.drifting && this.grounded && Math.abs(this.slip) > 0.18) {
      this.driftT += dt; this.boost = Math.min(st.boostMax, this.boost + clamp(Math.abs(this.slip), 0.2, 0.9) * clamp(sp / 24, 0.4, 1.4) * 34 * dt);
    } else if (!this.drifting) this.driftT = 0;

    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    for (const o of [1.35, -1.35]) {
      const x = this.pos.x + Math.sin(this.yaw) * o, z = this.pos.z + Math.cos(this.yaw) * o, h = world.col.hit(x, z, 1.0, this.pos.y - (world.base ? world.base(z) : 0));
      if (h) { this.pos.x += h.nx * h.depth; this.pos.z += h.nz * h.depth; this.bounce(h.nx, h.nz); }
    }
    world.bounds(this);

    const gh = world.height(this.pos.x, this.pos.z), gv = (gh - this.prevG) / dt;
    this.landed = 0;
    if (this.grounded) {
      const fall = this.pos.y + (this.vel.y - G * dt) * dt;
      if (fall > gh + 0.12 || (this.vel.y - gv > 2.5 && this.vel.y > 1 && fall > gh)) { this.grounded = false; this.air = 0; this.vel.y -= G * dt; this.pos.y = fall; } else { this.pos.y = gh; this.vel.y = clamp(gv, -30, 13); }
    } else {
      this.air += dt; this.vel.y -= G * dt; this.pos.y += this.vel.y * dt;
      if (this.pos.y <= gh) { this.landed = this.air; if (this.trick) { if (this.trick.t > 0.72) this.tricks++; else { this.botched = true; this.slow = 0.7; this.vel.x *= 0.6; this.vel.z *= 0.6; } this.trick = null; } this.trickDone = this.botched ? 0 : this.trickDone + this.tricks; this.tricks = 0; this.squat = clamp(gv - this.vel.y, 0, 14) * 0.03; this.pos.y = gh; this.vel.y = clamp(gv, -30, 13); this.grounded = true; }
    }
    this.prevG = gh;
    this.animate(dt, world, inp);
  }
  animate(dt, world, inp) {
    const m = this.model, s = Math.sin(this.yaw), c = Math.cos(this.yaw), H = (f, r) => world.height(this.pos.x + s * f - c * r, this.pos.z + c * f + s * r);
    if (this.grounded) {
      this.pitch = damp(this.pitch, -Math.atan2(H(1.4, 0) - H(-1.4, 0), 2.8), 14, dt); this.roll = damp(this.roll, Math.atan2(H(0, 0.9) - H(0, -0.9), 1.8) * -1, 14, dt);
    } else { this.pitch = damp(this.pitch, clamp(-this.vel.y * 0.022, -0.3, 0.4), 3, dt); this.roll = damp(this.roll, 0, 3, dt); }
    this.group.position.copy(this.pos); this.group.rotation.set(this.pitch, this.yaw, this.roll);
    if (this.trick) { const k = this.trick.t, a = k * k * (3 - 2 * k) * Math.PI * 2 * this.trick.dir; this.group.position.y += 0.9; if (this.trick.axis === 'x') this.group.rotateX(a); else this.group.rotateZ(a); this.group.translateY(-0.9); }
    this.lean = damp(this.lean, clamp(this.yawRate * this.vf * 0.0028, -0.13, 0.13), 7, dt);
    this.squat = damp(this.squat, 0, 7, dt);
    m.body.rotation.z = this.lean; m.body.rotation.x = damp(m.body.rotation.x, this.boosting ? -0.045 : inp.gas < 0 && this.vf > 3 ? 0.04 : 0, 6, dt);
    m.body.position.y = this.kind.lift - this.squat + Math.sin(performance.now() * 0.05) * 0.004;
    this.spin += this.vf * dt / (0.42 * this.kind.wheel);
    m.wheels.forEach((w, i) => { w.m.rotation.x = this.spin; if (i < 2) w.h.rotation.y = damp(w.h.rotation.y, this.steer * 0.5 - (this.drifting ? this.slip * 0.4 : 0), 14, dt); });
    m.flame.uniforms.t.value += dt; m.flame.uniforms.k.value = damp(m.flame.uniforms.k.value, this.boosting ? 1 : 0, 12, dt);
    m.tail.color.setHex(this.boosting ? 0xff8a3a : 0xff2a2a); m.tail.intensity = this.boosting ? 22 : inp.gas < 0 ? 9 : 2.5;
  }
}
