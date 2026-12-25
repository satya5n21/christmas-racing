import * as THREE from 'three';
import { Batch, UNIT, MAT, SH, NOISE_GLSL, mat, makeRng, ColliderGrid, clamp, smooth, scatter, MOBILE } from './util.js';
import { Bulbs, XMAS, Knockables, pineGeo, snowmanGeo, candyGeo, lampGeo, lampGlowGeo, giftGeo, cookieGeo, poolMaterial, poolGeo, house, smoke, spill } from './props.js';

export const N = 7, P = 64, RW = 8, EDGE = 236;
export const line = (k) => (k - 3.5) * P;        // road centre lines, k = 0..N
const bc = (i) => (i - 3) * P;                   // block centres, i = 0..N-1
const LAKE = { x0: 102, x1: 154, z0: -154, z1: -38 };

// Planar reflection of the town, filled in by reflect.js.
export const REFL = { tex: { value: null }, mat: { value: new THREE.Matrix4() }, on: { value: 0 } };

export function groundMaterial(key, body, planar = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: SH.time, uDawn: SH.dawn, uRefl: REFL.tex, uReflM: REFL.mat, uReflOn: REFL.on });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying float vP,vNy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz; vP=uv.x; vNy=normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying float vP,vNy; uniform float uTime,uDawn,uReflOn; uniform sampler2D uRefl; uniform mat4 uReflM;\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */`vec2 w=vW.xz; float dist=length(cameraPosition-vW), gRough=.92, snowAmt=1., wet=0.; vec3 gCol=vec3(.74,.81,.95)*(.86+.2*gf(w*.35));\n${body}
        float wisp=smoothstep(.56,.8,gn(vec2(w.x*.10-uTime*.75,w.y*.34+sin(w.x*.05+uTime*.3)))*.7+gn(vec2(w.x*.35-uTime*2.2,w.y*.9))*.3)*smoothstep(110.,30.,dist);
        gCol=mix(gCol,vec3(.72,.8,.95),wisp*.38); wet*=1.-wisp*.6; diffuseColor.rgb=gCol;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      // drifts and ruts: tilt the normal by the slope of a noise height field, fading out with distance
      .replace('#include <normal_fragment_maps>', /* glsl */`{ float nf=smoothstep(85.,12.,dist), e=.07; vec2 p=w*1.15; float h0=gf(p)+gn(w*5.)*.16; vec2 g=vec2(gf(p+vec2(e,0.))+gn((w+vec2(e/1.15,0.))*5.)*.16,gf(p+vec2(0.,e))+gn((w+vec2(0.,e/1.15))*5.)*.16)-h0;
        vec3 bump=vec3(-g.x,0.,-g.y)/e*.30*nf*mix(.18,1.,snowAmt); normal=normalize(normal+(viewMatrix*vec4(bump,0.)).xyz); }`)
      .replace('#include <emissivemap_fragment>', /* glsl */`totalEmissiveRadiance+=vec3(.75,.88,1.2)*sparkle(w,dist)*snowAmt;
        float au=gn(w*.013+vec2(uTime*.05,0.)); totalEmissiveRadiance+=mix(vec3(.02,.20,.12),vec3(.10,.05,.24),gn(w*.02-uTime*.03))*au*au*.30*snowAmt*(1.-smoothstep(.1,.7,uDawn));
        ${planar ? /* glsl */`if(uReflOn>.5&&wet>.01){
          vec4 rp=uReflM*vec4(vW,1.); vec2 ruv=rp.xy/rp.w, jit=(vec2(gn(w*2.6),gn(w*2.6+17.))-.5)*(.012+gRough*.035);
          vec3 rc3=vec3(0.); float gd=gh(gl_FragCoord.xy*.37); for(int i=0;i<5;i++){ float o=(float(i)+gd)/5.; rc3+=clamp(texture2D(uRefl,ruv+jit+vec2(0.,-o*(.02+gRough*.16)),1.5+gRough*2.5).rgb,vec3(0.),vec3(6.)); }
          float fr=.10+.80*pow(1.-clamp(dot(normalize(cameraPosition-vW),vec3(0.,1.,0.)),0.,1.),2.6); totalEmissiveRadiance+=rc3/5.*fr*wet; }` : ''}`);
  };
  m.customProgramCacheKey = () => `ground-${key}`;
  return m;
}

const TOWN_GLSL = /* glsl */`
  vec2 q=abs(fract(w/64.+3.5+.5)-.5)*64.;
  float ext=max(abs(w.x),abs(w.y)); float rd=min(q.x,q.y);
  float plaza=step(max(abs(w.x),abs(w.y)),24.5);
  float edge=gn(w*.8)*.9-.45;
  float road=(1.-smoothstep(7.4,8.1,rd+edge*.7))*step(ext,232.+edge);
  bool alongZ=q.x<q.y; vec2 sw=alongZ? w*vec2(1.6,.12) : w.yx*vec2(1.6,.12);
  float streak=gf(sw), patchy=gf(w*.13+4.);
  float cover=smoothstep(.46,.80,streak*.6+patchy*.55);
  float lane=abs(rd-3.9); cover=mix(cover,cover*.35,smoothstep(1.5,.4,abs(lane-.1)));
  vec3 asphalt=mix(vec3(.075,.09,.135),vec3(.105,.12,.17),gn(w*3.));
  float along=alongZ? w.y : w.x, other=max(q.x,q.y);
  float dash=(1.-smoothstep(.12,.2,rd))*step(.45,fract(along/6.))*step(12.,other); asphalt=mix(asphalt,vec3(.75,.55,.2),dash*.8);
  float cross_=step(9.2,other)*step(other,12.)*step(.5,fract((alongZ?w.x:w.y)/1.5)); asphalt=mix(asphalt,vec3(.6,.63,.7),cross_*.75);
  vec3 rc=mix(asphalt,vec3(.42,.49,.66),cover*.7);
  float walk=(1.-smoothstep(10.6,11.3,rd+edge))*step(ext,235.);
  gCol=mix(gCol,vec3(.47,.53,.68)*(.9+.15*step(.06,fract(w.x*.6))*step(.06,fract(w.y*.6))),walk*.7);
  gCol=mix(gCol,rc,road); gRough=mix(gRough,mix(.34,.85,cover),road); snowAmt=1.-road*(1.-cover*.5);
  // cobbled plaza
  float ring=fract(length(w)/3.); vec3 pc=mix(vec3(.30,.27,.33),vec3(.42,.36,.40),step(.5,ring)); pc=mix(pc,vec3(.6,.66,.8),smoothstep(.4,.65,gf(w*.22)));
  gCol=mix(gCol,pc,plaza);
  // frozen lake
  vec2 lc=vec2(128.,-96.), lh=vec2(25.,57.); vec2 ld=abs(w-lc)-lh+8.; float lsd=length(max(ld,0.))+min(max(ld.x,ld.y),0.)-8.+gf(w*.12)*5.-2.5;
  float ice=1.-smoothstep(-.6,.2,lsd);
  float cr=abs(gn(w*.16)-.5)+abs(gn(w*.5+7.)-.5)*.25; vec3 ic=mix(vec3(.10,.24,.40),vec3(.22,.42,.6),gf(w*.09)); ic=mix(vec3(.55,.75,.92),ic,smoothstep(.0,.03,cr)); ic=mix(ic,vec3(.65,.75,.9),smoothstep(.55,.75,gf(w*.2+20.)));
  gCol=mix(gCol,ic,ice); gRough=mix(gRough,.10,ice); snowAmt*=1.-ice; float puddle=smoothstep(.50,.62,gf(w*.21+31.)); gRough=mix(gRough,.12,puddle*road*(1.-cover)); wet=max(road*(1.-cover*.85)*(.45+.55*puddle),ice*.95); wet=max(wet,plaza*(.30+.5*puddle)); wet*=step(ext,232.);`;

export class Town {
  constructor() {
    this.group = new THREE.Group();
    this.col = new ColliderGrid();
    this.houses = []; this.t = 0;
    const rng = this.rng = makeRng(2412), bulbs = this.bulbs = new Bulbs();
    this.ramps = [
      [line(2), 0, 0], [line(5), 0, 0], [0, line(2), 1], [0, line(5), 1], [line(1), -128, 0], [-128, line(6), 1], [line(6), 64, 0], [64, line(1), 1], [line(3), 128, 0], [-64, line(3), 1],
    ].map(([x, z, d]) => ({ x, z, d }));
    this.ice = [];
    for (let i = 0; i < 16; i++) {
      const k = line(1 + Math.floor(rng() * 6)), o = bc(Math.floor(rng() * N)) + rng.range(-18, 18), side = rng.pick([-3.6, 3.6]);
      const [x, z] = rng() < 0.5 ? [k + side, o] : [o, k + side];
      if (this.ramps.every((r) => Math.hypot(r.x - x, r.z - z) > 20)) this.ice.push({ x, z, r: rng.range(3.6, 5) });
    }
    const K = this.knock = new Knockables(this.group);
    K.type('lamp', [{ geo: lampGeo(), mat: MAT.solid }, { geo: lampGlowGeo(), mat: MAT.glow }, { geo: poolGeo(9), mat: poolMaterial(0xff9a42, 0.34), pool: true }], { r: 0.3 });
    K.type('snowman', [{ geo: snowmanGeo(), mat: MAT.solid, cast: !MOBILE }], { r: 0.9, shatter: true });
    K.type('candy', [{ geo: candyGeo(), mat: MAT.solid }], { r: 0.35 });
    this.ground();
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) this.block(i, j, rng);
    this.streets(rng);
    this.outskirts(rng);
    K.build();
    this.bulbMesh = bulbs.build(); this.group.add(this.bulbMesh);
    this.pickups(rng);
    this.smoke = smoke(this.houses.map((h) => h.chimney)); this.group.add(this.smoke, spill(this.houses));
  }

  bump(x, z) {
    let h = 0;
    for (const r of this.ramps) {
      const a = r.d ? x - r.x : z - r.z, b = r.d ? z - r.z : x - r.x;
      if (Math.abs(a) > 10 || Math.abs(b) > 4.2) continue;
      h = Math.max(h, 2.1 * clamp((10 - Math.abs(a)) / 8.2, 0, 1) * (1 - smooth(2.6, 4.2, Math.abs(b))));
    }
    return h;
  }
  hills(x, z) {
    const r = Math.max(Math.abs(x), Math.abs(z)) - EDGE + 3;
    return r > 0 ? Math.min(r * r * 0.012 + r * 0.12, 46) * (0.85 + 0.25 * Math.sin(x * 0.03) * Math.cos(z * 0.037)) : 0;
  }
  height(x, z) { return this.bump(x, z) + this.hills(x, z); }
  onLake(x, z) { return x > LAKE.x0 && x < LAKE.x1 && z > LAKE.z0 && z < LAKE.z1; }
  surface(x, z) {
    if (this.onLake(x, z)) return ICE;
    for (const i of this.ice) if ((x - i.x) ** 2 + (z - i.z) ** 2 < i.r * i.r) return ICE;
    const q = (v) => Math.abs(((v / P + 4) % 1 + 1) % 1 - 0.5) * P;
    if (Math.min(q(x), q(z)) < 10 || (Math.abs(x) < 25 && Math.abs(z) < 25)) return ROAD;
    return SNOW;
  }
  bounds(c) {
    const L = EDGE - 1;
    if (Math.abs(c.pos.x) > L) { c.pos.x = clamp(c.pos.x, -L, L); c.bounce(-Math.sign(c.pos.x), 0); }
    if (Math.abs(c.pos.z) > L) { c.pos.z = clamp(c.pos.z, -L, L); c.bounce(0, -Math.sign(c.pos.z)); }
  }

  ground() {
    const m = groundMaterial('town', TOWN_GLSL, true);
    const g = new THREE.PlaneGeometry(1100, 1100, ...(MOBILE ? [100, 100] : [150, 150])); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, this.hills(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; this.group.add(mesh); this.groundMesh = mesh;
    this.banks();
    // snow ramps, sampled from the same height function the physics uses
    const solid = new Batch(), glow = new Batch();
    for (const r of this.ramps) {
      const pg = new THREE.PlaneGeometry(8.4, 20, 14, 24); pg.rotateX(-Math.PI / 2); if (r.d) pg.rotateY(Math.PI / 2); pg.translate(r.x, 0, r.z);
      const pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) pp.setY(i, this.bump(pp.getX(i), pp.getZ(i)) + 0.02);
      pg.computeVertexNormals(); solid.add(pg, null, 0xdfe9ff);
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) for (const e of [-1, 1]) {
        const a = s * (8.2 - k * 2.4), y = this.bump(r.x + (r.d ? a : 0), r.z + (r.d ? 0 : a)) + 0.12;
        const ry = (r.d ? Math.PI / 2 : 0) + e * s * 0.7, off = e * 0.95;
        glow.box(mat(r.x + (r.d ? a : off), y, r.z + (r.d ? off : a), ry * 1, 1, 1, 1, 0), 2.5, 0.05, 0.42, 0xff3344, 1.5);
      }
    }
    this.group.add(solid.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { receive: true, cast: true }), glow.mesh(MAT.glow));
    const ig = new THREE.CircleGeometry(1, 20); ig.rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(ig, new THREE.MeshStandardMaterial({ color: 0x9fdcff, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.62, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), this.ice.length);
    this.ice.forEach((c, i) => im.setMatrixAt(i, mat(c.x, 0.04, c.z, i, c.r, 1, c.r * 0.92)));
    im.frustumCulled = false; this.group.add(im);
  }

  // Ploughed snow heaped along both kerbs, broken at the junctions.
  banks() {
    const b = new Batch(), hn = (x, z) => 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(z * 0.7) * 2) * Math.cos(z * 1.1 + x * 0.35);
    for (let k = 0; k <= N; k++) for (let j = 0; j < N; j++) for (const d of [0, 1]) for (const s of [-1, 1]) {
      const L = line(k), c = bc(j), mx = d ? c : L + s * 8.7, mz = d ? L + s * 8.7 : c;
      if (this.onLake(mx, mz) || Math.max(Math.abs(mx), Math.abs(mz)) > 236) continue;
      const g = new THREE.PlaneGeometry(1.9, 43, MOBILE ? 4 : 6, MOBILE ? 20 : 36); g.rotateX(-Math.PI / 2); if (d) g.rotateY(Math.PI / 2); g.translate(mx, 0, mz);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), a = d ? z - mz : x - mx, l = d ? x - mx : z - mz, t = Math.max(0, 1 - (a / 0.95) ** 2);
        p.setY(i, -0.03 + t * (0.22 + 0.42 * hn(x, z)) * smooth(21.5, 17, Math.abs(l)));
      }
      g.computeVertexNormals(); b.add(g, null, 0xeaf1ff);
    }
    this.group.add(b.mesh(MAT.solid, { receive: true, cast: false }));
  }
  flush(solid, glow) {
    this.group.add(solid.mesh(MAT.solid, { cast: true, receive: true }), glow.mesh(MAT.glow));
  }

  block(i, j, rng) {
    const X = bc(i), Z = bc(j), solid = new Batch(), glow = new Batch(), b = this.bulbs, K = this.knock, key = `${i},${j}`;
    if (key === '3,3') this.plaza(solid, glow);
    else if (key === '5,1' || key === '5,2') {
      for (let k = 0; k < 5; k++) K.add('snowman', X + rng.range(-16, 16), 0, Z + rng.range(-16, 16), rng() * 6);
    } else if (key === '1,1') this.fair(X, Z, solid, glow);
    else if (key === '1,4' || key === '4,5' || key === '5,4') {
      const pine = pineGeo(4);
      for (let k = 0; k < 15; k++) {
        const x = X + rng.range(-20, 20), z = Z + rng.range(-20, 20), s = rng.range(0.9, 1.7);
        solid.add(pine, mat(x, 0, z, rng() * 6, s), 0xffffff); this.col.circle(x, z, 0.75);
        if (k % 3 === 0) for (let n = 0; n < 26; n++) { const t = n / 26, a = n * 1.1, r = 2.0 * s * (1 - t) + 0.15; b.add(x + Math.cos(a) * r, (1.4 + t * 6) * s, z + Math.sin(a) * r, XMAS[n % 5], 0.42); }
      }
      for (let k = 0; k < 6; k++) K.add('snowman', X + rng.range(-20, 20), 0, Z + rng.range(-20, 20), rng() * 6);
    } else if (key === '2,1') this.church(X, Z, solid, glow);
    else {
      const put = (dx, dz, ry) => {
        const h = house(rng, solid, glow, b, X + dx, Z + dz, ry);
        this.col.box(h.x, h.z, (h.swap ? h.d : h.w) / 2 + 0.2, (h.swap ? h.w : h.d) / 2 + 0.2, 9);
        this.houses.push(h);
      };
      for (const s of [-1, 1]) {
        for (const dx of [-15.2, 0, 15.2]) put(dx, s * 15.2, s > 0 ? 0 : Math.PI);
        put(s * 15.4, 0, s * Math.PI / 2);
      }
      for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) if (rng() < 0.55) K.add('snowman', X + sx * 7.6, 0, Z + sz * 21.6, sz > 0 ? 0 : Math.PI);
      const s = rng.range(0.7, 1); solid.add(pineGeo(3), mat(X, 0, Z, 0, s), 0xffffff); this.col.circle(X, Z, 0.8);
    }
    this.flush(solid, glow);
  }

  plaza(solid, glow) {
    const b = this.bulbs, H = 34;
    solid.add(UNIT.cyl, mat(0, 0.5, 0, 0, 8, 1, 8), 0x8c2a30).add(UNIT.cyl, mat(0, 1.05, 0, 0, 7.7, 0.2, 7.7), 0xeaf1ff).add(UNIT.cyl, mat(0, 3, 0, 0, 1.3, 5, 1.3), 0x4a2e1f);
    const cone = new THREE.ConeGeometry(1, 1, 14);
    for (let i = 0; i < 7; i++) {
      const t = i / 7, r = 8.6 * (1 - t) + 1, y = 5.6 + t * 24;
      solid.add(cone, mat(0, y, 0, i * 0.4, r, 7.4, r), i % 2 ? 0x1a6244 : 0x14523a).add(cone, mat(0, y + 1.5, 0, i * 0.4 + 0.2, r * 0.66, 4.9, r * 0.66), 0xe4eeff);
    }
    for (let i = 0; i < 620; i++) {
      const t = i / 620, a = t * Math.PI * 22, y = 2.6 + t * 28.5, r = 9.4 * (1 - t) + 0.5;
      b.add(Math.cos(a) * r, y, Math.sin(a) * r, i % 4 ? 0xffc46b : XMAS[(i >> 2) % 5], i % 4 ? 0.5 : 1.0);
    }
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      glow.add(UNIT.cone, mat(Math.sin(a) * 1.05, H - 1 + Math.cos(a) * 1.05, 0, 0, 0.62, 2, 0.35, 0, -a), 0xffd75e, 2.2);
      glow.add(UNIT.cone, mat(0, H - 1 + Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0, 0.35, 2, 0.62, a), 0xffd75e, 2.2);
    }
    b.add(0, H - 1, 0, 0xffc24a, 7, 0);
    this.col.circle(0, 0, 8.1, 30);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * 6.283, x = Math.cos(a) * 6.9, z = Math.sin(a) * 6.9, s = 0.9 + (i % 3) * 0.35;
      solid.add(giftGeo([0xc4212f, 0x2357a8, 0x1f7a45, 0x7a3a9e][i % 4], i % 2 ? 0xffd15c : 0xffffff), mat(x, 1.1, z, a, s), 0xffffff);
    }
    const pole = [];
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * 6.283, x = Math.cos(a) * 29, z = Math.sin(a) * 29;
      const px = clamp(x, -23.5, 23.5), pz = clamp(z, -23.5, 23.5);
      solid.add(UNIT.cyl, mat(px, 3.5, pz, 0, 0.14, 7, 0.14), 0x14263a); this.col.circle(px, pz, 0.2);
      pole.push(new THREE.Vector3(px, 7, pz));
    }
    pole.forEach((p) => { this.bulbs.line(new THREE.Vector3(p.x * 0.17, 17, p.z * 0.17), p, 1.6, 0.9, 0.55, [0xffc46b]); });
  }

  church(X, Z, solid, glow) {
    const stone = 0x8d93a8, roof = 0x33415c, snow = 0xeaf1ff;
    solid.box(mat(X, 5, Z - 2), 14, 10, 26, stone).add(UNIT.prism, mat(X, 10, Z - 2, 0, 15.6, 8, 27), roof).add(UNIT.prism, mat(X, 10.5, Z - 2, 0, 15.2, 8.2, 27.3), snow);
    solid.box(mat(X, 11, Z + 14), 8, 22, 8, stone).box(mat(X, 22, Z + 14), 9, 0.8, 9, snow).add(new THREE.ConeGeometry(1, 1, 4), mat(X, 30, Z + 14, Math.PI / 4, 6, 16, 6), roof);
    solid.add(new THREE.ConeGeometry(1, 1, 4), mat(X, 34.2, Z + 14, Math.PI / 4, 3.4, 9, 3.4), snow);
    solid.box(mat(X, 2, Z + 18.1), 3.4, 4, 0.4, 0x4a2e1f);
    glow.add(new THREE.CylinderGeometry(1, 1, 1, 24), mat(X, 17, Z + 18.1, 0, 2, 0.3, 2, Math.PI / 2), 0xffe2a6, 1.3);
    solid.box(mat(X, 17.6, Z + 18.35), 0.2, 1.4, 0.1, 0x111522).box(mat(X + 0.4, 17, Z + 18.35), 1, 0.2, 0.1, 0x111522);
    glow.add(new THREE.CylinderGeometry(1, 1, 1, 24), mat(X, 8.5, Z + 18.1, 0, 1.5, 0.3, 1.5, Math.PI / 2), 0xff5c7a, 1.2);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
      glow.box(mat(X + s * 7.05, 5, Z - 11 + k * 6), 0.2, 5, 1.6, [0xff7a5c, 0x5caeff, 0xffc65c, 0x7dff9b][k], 1.1);
      solid.box(mat(X + s * 7.5, 4, Z - 8 + k * 6), 1, 8, 0.9, stone);
    }
    this.bulbs.add(X, 38.6, Z + 14, 0xffe0a0, 4);
    this.col.box(X, Z - 2, 7.9, 13.2, 20); this.col.box(X, Z + 14, 4.2, 4.2, 30);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const z = Z - 14 + k * 13; solid.add(pineGeo(3), mat(X + s * 15, 0, z, k, 1.2), 0xffffff); this.col.circle(X + s * 15, z, 0.75); }
  }

  fair(X, Z, solid, glow) {
    const w = this.wheel = new THREE.Group(), s = new Batch(), g = new Batch(), R = 13;
    s.add(new THREE.TorusGeometry(R, 0.22, 6, 48), mat(0, 0, 1.2), 0xe9eefc).add(new THREE.TorusGeometry(R, 0.22, 6, 48), mat(0, 0, -1.2), 0xe9eefc);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * 6.283, c = Math.cos(a), n = Math.sin(a);
      for (const z of [-1.2, 1.2]) s.box(mat(c * R / 2, n * R / 2, z, 0, 1, 1, 1, 0, a), R, 0.14, 0.14, 0xc7d2ee);
      s.add(UNIT.ico, mat(c * R, n * R, 0, 0, 1.25), [0xc4212f, 0x1f7a45, 0xe0a52e][i % 3]);
      for (let k = 1; k < 8; k++) g.add(UNIT.ico, mat(c * R * k / 8, n * R * k / 8, 1.35, 0, 0.13), XMAS[(i + k) % 5], 3);
    }
    for (let i = 0; i < 48; i++) { const a = i / 48 * 6.283; for (const z of [-1.45, 1.45]) g.add(UNIT.ico, mat(Math.cos(a) * R, Math.sin(a) * R, z, 0, 0.17), XMAS[i % 5], 3); }
    w.add(s.mesh(MAT.solid, { cast: true }), g.mesh(MAT.glow)); w.position.set(X, 15.5, Z); this.group.add(w);
    for (const z of [-2.6, 2.6]) for (const e of [-1, 1]) solid.box(mat(X + e * 3.4, 7.6, Z + z, 0, 1, 1, 1, 0, e * 0.42), 0.6, 16.8, 0.6, 0xb52531);
    solid.box(mat(X, 0.4, Z), 17, 0.8, 8, 0x6b7285); this.col.box(X, Z, 8.6, 4.2, 26);
    for (let k = 0; k < 6; k++) {
      const x = X - 16 + (k % 3) * 16, z = Z + (k < 3 ? -17 : 17), c = [0xc4212f, 0x1f7a45, 0x2d5fae][k % 3];
      solid.box(mat(x, 1.1, z), 6, 2.2, 3.6, 0x6b4630).add(UNIT.prism, mat(x, 3.4, z, Math.PI / 2, 5, 1.5, 7), c).add(UNIT.prism, mat(x, 3.62, z, Math.PI / 2, 4.6, 1.5, 7.2), 0xeaf1ff);
      for (const e of [-1, 1]) solid.box(mat(x + e * 2.8, 2.4, z), 0.2, 2.4, 0.2, 0x4a2e1f);
      glow.box(mat(x, 2.7, z), 5.2, 0.9, 1.4, 0xffa845, 1.1);
      this.bulbs.line(new THREE.Vector3(x - 3.4, 3.4, z + Math.sign(z - Z) * 2.6), new THREE.Vector3(x + 3.4, 3.4, z + Math.sign(z - Z) * 2.6), 0.2, 0.7, 0.45);
      this.col.box(x, z, 3.2, 2, 4);
    }
  }

  streets(rng) {
    const K = this.knock, solid = new Batch(), glow = new Batch(), clear = (x, z) => this.ramps.every((r) => Math.hypot(r.x - x, r.z - z) > 13);
    const lakeRow = (x, z) => this.onLake(x, z);
    for (let k = 0; k <= N; k++) for (let j = 0; j < N; j++) for (const d of [0, 1]) {
      const L = line(k), c = bc(j);
      const put = (name, a, o, r = 0) => { const x = d ? a : L + o, z = d ? L + o : a; if (!lakeRow(x, z)) K.add(name, x, 0, z, d ? r - Math.PI / 2 : r); };
      put('lamp', c - 17, 9.4, Math.PI / 2); put('lamp', c + 17, -9.4, -Math.PI / 2);
      if (rng() < 0.5) for (const o of [-9.2, 9.2]) put('candy', c + (o > 0 ? 7 : -7), o, o > 0 ? Math.PI : 0);
      // garlands of lights over the street
      if (rng() < 0.62 && !(d ? lakeRow(c, L) : lakeRow(L, c))) {
        const a = d ? new THREE.Vector3(c, 7.4, L - 9.6) : new THREE.Vector3(L - 9.6, 7.4, c), b = d ? new THREE.Vector3(c, 7.4, L + 9.6) : new THREE.Vector3(L + 9.6, 7.4, c);
        for (const p of [a, b]) { solid.add(UNIT.cyl, mat(p.x, 3.7, p.z, 0, 0.11, 7.4, 0.11), 0x14263a); this.col.circle(p.x, p.z, 0.16); }
        this.bulbs.line(a, b, 1.5, 0.62, 0.62, rng.pick([XMAS, XMAS, [0xffc46b], [0xff2a2a, 0xffffff]]));
      }
      // snow-covered parked cars
      if (rng() < 0.42) {
        const a = c + rng.range(-12, 12), o = rng.pick([-6.9, 6.9]), x = d ? a : L + o, z = d ? L + o : a, ry = d ? Math.PI / 2 : 0;
        if (clear(x, z) && !lakeRow(x, z)) {
          const m = mat(x, 0, z, ry), C = rng.pick([0x7b2f38, 0x2e4a72, 0x3d5c4a, 0x8a7a55, 0x545a6b]), part = (px, py, pz, w, h, l, col) => solid.box(m.clone().multiply(mat(px, py, pz)), w, h, l, col);
          part(0, 0.68, 0, 1.75, 0.62, 4, C); part(0, 1.2, -0.2, 1.5, 0.5, 2.1, 0x1b2538); part(0, 1.52, -0.2, 1.56, 0.2, 2.2, 0xeaf1ff); part(0, 1.03, 1.35, 1.6, 0.12, 1.15, 0xeaf1ff);
          for (const sx of [-1, 1]) for (const sz of [-1.25, 1.25]) solid.add(UNIT.cyl, m.clone().multiply(mat(sx * 0.82, 0.36, sz, 0, 0.36, 0.24, 0.36, 0, Math.PI / 2)), 0x101218);
          this.col.box(x, z, d ? 2 : 0.9, d ? 0.9 : 2, 1.5);
        }
      }
    }
    this.flush(solid, glow);
  }

  outskirts(rng) {
    const list = [];
    for (let i = 0; i < (MOBILE ? 480 : 1000); i++) {
      const s = Math.floor(rng() * 4), o = rng.range(-330, 330), r = EDGE + 5 + rng() ** 1.6 * 110;
      const [x, z] = s === 0 ? [o, r] : s === 1 ? [o, -r] : s === 2 ? [r, o] : [-r, o];
      list.push({ x, z, m: mat(x, this.hills(x, z) - 0.3, z, rng() * 6, rng.range(1.3, 2.9)) });
    }
    scatter(this.group, pineGeo(4), MAT.solid, list, (t) => `${Math.round(t.x / 120)},${Math.round(t.z / 120)}`);
  }

  pickups(rng) {
    this.depots = [[0, 17], [line(1), line(1)], [line(6), line(6)], [line(1), line(6)], [line(6), line(1)]].map(([x, z]) => ({ x, z }));
    this.depotG = [];
    const ring = new THREE.RingGeometry(4.4, 5, 40); ring.rotateX(-Math.PI / 2);
    const ringM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 2.4, 0.9), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const poolM = poolMaterial(0x35ff88, 0.55), pg = poolGeo(8);
    for (const d of this.depots) {
      const G = new THREE.Group(); G.position.set(d.x, 0, d.z);
      const r = new THREE.Mesh(ring, ringM); r.position.y = 0.09; G.add(r, new THREE.Mesh(pg, poolM));
      const top = new THREE.Group(), cols = [[0xd3202f, 0xffd15c], [0x1f8a4c, 0xffffff], [0x2a62c4, 0xffd15c]];
      cols.forEach((c, i) => { const m = new THREE.Mesh(giftGeo(...c), MAT.solid); m.position.set(Math.cos(i * 2.1) * 1.1, i === 2 ? 1.2 : 0, Math.sin(i * 2.1) * 1.1); m.scale.setScalar(1.35); m.rotation.y = i; m.castShadow = true; top.add(m); });
      top.position.y = 4; G.add(top); this.group.add(G); this.depotG.push(top);
    }
    this.cookies = [];
    for (let k = 1; k < N; k++) for (let j = 0; j < N; j++) for (const d of [0, 1]) {
      if (rng() > 0.45) continue;
      const o = rng.pick([-3.8, 0, 3.8]);
      for (let c = 0; c < 4; c++) { const a = bc(j) - 9 + c * 6, x = d ? a : line(k) + o, z = d ? line(k) + o : a; this.cookies.push({ x, z, y: this.bump(x, z) + 1.1, off: 0 }); }
    }
    this.cookieM = new THREE.InstancedMesh(cookieGeo(), MAT.solid, this.cookies.length);
    this.cookieM.frustumCulled = false; this.group.add(this.cookieM);
  }
  reset() { this.knock.reset(); this.cookies.forEach((c) => { c.off = 0; }); }

  update(dt, px) {
    this.t += dt;
    this.bulbs.u.time.value = this.t; this.bulbs.u.px.value = px; this.smoke.material.uniforms.px.value = px;
    this.wheel.rotation.z = this.t * 0.12;
    this.depotG.forEach((g, i) => { g.rotation.y = this.t * 0.9 + i; g.position.y = 4 + Math.sin(this.t * 2 + i) * 0.3; });
    this.knock.update(dt);
    spinCookies(this.cookies, this.cookieM, this.t, dt);
  }
}
const ICE = { grip: 0.13, drag: 0, name: 'ice' }, ROAD = { grip: 1, drag: 0, name: 'road' }, SNOW = { grip: 0.72, drag: 0.22, name: 'snow' };

const _o = new THREE.Object3D();
export function spinCookies(list, im, t, dt) {
  list.forEach((c, i) => {
    if (c.off > 0) c.off -= dt;
    _o.position.set(c.x, c.y + Math.sin(t * 3 + i) * 0.12, c.z); _o.rotation.y = t * 2.4 + i * 0.4; _o.scale.setScalar(c.off > 0 ? 0 : smooth(4, 7.5, _o.position.distanceTo(SH.cam))); // never block the view _o.updateMatrix(); im.setMatrixAt(i, _o.matrix);
  });
  im.instanceMatrix.needsUpdate = true;
}
