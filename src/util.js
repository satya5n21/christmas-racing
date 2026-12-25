import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// mobile.html marks its body, which switches on touch controls and lighter scenery.
export const MOBILE = document.body.classList.contains('m');
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function makeRng(seed) {
  let s = seed >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + r() * (b - a);
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  return r;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export function mat(x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')).clone(),
    new THREE.Vector3(sx, sy, sz),
  );
}

// Every colour implies a surface, so one material can draw boards, bricks, shingles, snow and chrome.
export const SURF = { PLAIN: 0, SNOW: 1, BOARDS: 2, BRICK: 3, SHINGLE: 4, METAL: 5, LEAF: 6, WOOD: 7, SMOOTH: 8, ICE: 9, STONE: 10 };
const BY_COLOR = new Map();
const reg = (id, ...c) => c.forEach((x) => BY_COLOR.set(x, id));
reg(SURF.SNOW, 0xeaf1ff, 0xe4eeff, 0xf4f8ff, 0xdfe8fa);
reg(SURF.BOARDS, 0xb5473c, 0xd8b98a, 0x4f7f86, 0xe9dcc3, 0x7d8f5b, 0x8a4a5e, 0x3f5f8c, 0xc98a4b, 0x6b4630);
reg(SURF.BRICK, 0x8d4537, 0x8c2a30); reg(SURF.STONE, 0x8d93a8, 0x6b7285, 0x4c5268);
reg(SURF.SHINGLE, 0x5c2f2c, 0x33415c, 0x40543f, 0x4a3a4f);
reg(SURF.METAL, 0xb9c2d4, 0xd9b25a, 0xc7d2ee, 0x454c5e); reg(SURF.LEAF, 0x1c5a41, 0x174c39, 0x1f6b3f, 0x1a6244, 0x14523a, 0x1e7a45, 0x1f7a45);
reg(SURF.WOOD, 0x4a2e1f, 0x5a3a26, 0x8a5a34); reg(SURF.SMOOTH, 0x0c0d12, 0x9c2430, 0xf3ead9, 0x14263a, 0x3a4152, 0xff7a1c, 0x15161d); reg(SURF.ICE, 0xcfe8ff);

// Values shared by every custom shader in the scene.
export const SH = { time: { value: 0 }, dawn: { value: 0 }, cam: new THREE.Vector3() };
export const NOISE_GLSL = /* glsl */`
float gh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float gn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y); }
float gf(vec2 p){ return gn(p)*.55+gn(p*2.1+3.)*.3+gn(p*4.3+9.)*.15; }
float gs(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float sparkle(vec2 w,float d){ vec2 g=floor(w*16.); float s=step(.996,gs(g+floor(cameraPosition.xz*.6)*7.)); return s*smoothstep(26.,5.,d)*smoothstep(.5,.1,length(fract(w*16.)-.5)); }`;

// Collects coloured geometry and merges it into a single draw call.
export class Batch {
  constructor() { this.list = []; }
  add(geo, matrix, color, boost = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(geo.attributes.mid && (k === 'color' || k === 'mid'))) g.deleteAttribute(k);
    g.morphAttributes = {};
    if (matrix) g.applyMatrix4(matrix);
    g.clearGroups();
    if (g.attributes.mid) { this.list.push(g); return this; } // already coloured by another batch
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r * boost; a[i * 3 + 1] = c.g * boost; a[i * 3 + 2] = c.b * boost; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.setAttribute('mid', new THREE.BufferAttribute(new Float32Array(n).fill(BY_COLOR.get(color) ?? 0), 1));
    this.list.push(g);
    return this;
  }
  box(m, w, h, d, color, boost) {
    _m.makeScale(w, h, d);
    return this.add(UNIT.box, m.clone().multiply(_m), color, boost);
  }
  geometry() { return this.list.length ? mergeGeometries(this.list) : null; }
  mesh(material, { cast = false, receive = false } = {}) {
    const g = this.geometry();
    if (!g) return new THREE.Object3D();
    const m = new THREE.Mesh(g, material);
    m.castShadow = cast; m.receiveShadow = receive;
    this.list.length = 0;
    return m;
  }
}

// Triangular prism: width along x, ridge along z, base at y=0.
function prism() {
  const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g;
}
export const UNIT = {
  box: new THREE.BoxGeometry(1, 1, 1),
  prism: prism(),
  cyl: new THREE.CylinderGeometry(1, 1, 1, MOBILE ? 8 : 12),
  ball: MOBILE ? new THREE.SphereGeometry(1, 11, 7) : new THREE.SphereGeometry(1, 22, 16),
  cone: new THREE.ConeGeometry(1, 1, 8),
  ico: new THREE.IcosahedronGeometry(1, 1),
  sphere: new THREE.SphereGeometry(1, 14, 10),
};

function detailMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: SH.time });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float mid; varying float vM; varying vec3 vWP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vM=mid; vec4 wp4=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        wp4=instanceMatrix*wp4;
        #endif
        vWP=(modelMatrix*wp4).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vM; varying vec3 vWP; uniform float uTime;\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        int id=int(vM+.5); vec3 wn=normalize(cross(dFdx(vWP),dFdy(vWP))+1e-9); vec3 vfn=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))+1e-9);
        vec3 tg=normalize(vec3(wn.z,0.,-wn.x)+vec3(1e-4,0.,0.)); float U=dot(vWP,tg), V=vWP.y, sR=.82, sM=0., sSp=0., px=fwidth(V)+fwidth(U), wall=step(abs(wn.y),.6); vec3 C=diffuseColor.rgb;
        if(id==1){ C*=.92+.12*gf(vWP.xz*.9+V); sR=.7; sSp=1.; }
        else if(id==2){ float k=1.-smoothstep(.12,.4,px), r=V/.3, f=fract(r); C*=mix(1.,(.66+.34*smoothstep(.0,.2,f))*(.93+.14*gh(vec2(floor(r),floor(U/2.7+gh(vec2(floor(r),1.))*3.)))),k*wall); C*=.9+.18*gn(vec2(U*.6,V*2.)); }
        else if(id==3){ float k=1.-smoothstep(.1,.35,px), r=V/.2, row=floor(r), u=U/.46+.5*mod(row,2.), g=min(smoothstep(.0,.12,fract(r)),smoothstep(.0,.06,fract(u))); vec3 b=C*(.72+.55*gh(vec2(floor(u),row))); C=mix(C,mix(vec3(.42,.38,.37),b,g),k*wall); }
        else if(id==4){ float sl=max(length(wn.xz),.2), r=V/sl/.42, row=floor(r), u=U/.5+.5*mod(row,2.); float k=1.-smoothstep(.12,.4,px); C*=mix(1.,(.6+.5*fract(r))*(.8+.4*gh(vec2(floor(u),row))),k); }
        else if(id==5){ sM=.95; sR=.24; }
        else if(id==6){ C*=.62+.75*gf(vWP.xz*2.3+V*1.7); C=mix(C,vec3(.72,.8,.95),smoothstep(.55,.8,gn(vWP.xz*1.7+V))*max(wn.y,0.)*.55); sR=.95; }
        else if(id==7){ C*=.72+.5*gn(vec2(U*9.,V*1.3)); sR=.75; }
        else if(id==8){ sR=.55; }
        else if(id==9){ sR=.08; C*=1.1; }
        else if(id==10){ vec2 q=vec2(U/.9+.5*mod(floor(V/.5),2.),V/.5); float g=min(smoothstep(0.,.07,fract(q.x)),smoothstep(0.,.1,fract(q.y))); C*=mix(1.,(.8+.35*gh(floor(q)))*mix(.7,1.,g),(1.-smoothstep(.12,.4,px))*wall); }
        diffuseColor.rgb=C;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sM;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(id!=1&&id!=5&&id!=8&&id!=9) normal=vfn;')
      .replace('#include <emissivemap_fragment>', `if(sSp>.5){ float rim=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.); totalEmissiveRadiance+=vec3(.10,.16,.32)*rim*.5+vec3(.75,.88,1.2)*sparkle(vWP.xz+V,length(vViewPosition))*.8; }`);
  };
  m.customProgramCacheKey = () => 'detail';
  return m;
}
function glowMaterial() { // windows get uneven, lived-in light
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat warm=step(diffuseColor.b,diffuseColor.g*.75)*step(.35,diffuseColor.g)*step(diffuseColor.r,1.6); float gl=gn(vec2((vWP.x+vWP.z)*1.5,vWP.y*1.2)); diffuseColor.rgb*=mix(1.,.5+1.15*gl,warm);');
  };
  m.customProgramCacheKey = () => 'glow';
  return m;
}

export const MAT = {
  solid: detailMaterial(),
  glow: glowMaterial(),
};

// Colliders: axis-aligned boxes and circles in a spatial hash.
export class ColliderGrid {
  constructor(cell = 16) { this.cell = cell; this.map = new Map(); this.stamp = 0; }
  insert(c, x0, z0, x1, z1) {
    const s = this.cell;
    for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++)
      for (let j = Math.floor(z0 / s); j <= Math.floor(z1 / s); j++) {
        const k = i * 4096 + j;
        if (!this.map.has(k)) this.map.set(k, []);
        this.map.get(k).push(c);
      }
  }
  box(x, z, hw, hd, h = 8) {
    const p = 3;
    this.insert({ t: 0, x, z, hw, hd, h, stamp: 0 }, x - hw - p, z - hd - p, x + hw + p, z + hd + p);
  }
  circle(x, z, r, h = 8) {
    const p = r + 3;
    this.insert({ t: 1, x, z, r, h, stamp: 0 }, x - p, z - p, x + p, z + p);
  }
  // Push-out for a circle; returns {nx,nz,depth} or null.
  hit(x, z, r, y = 0) {
    const l = this.map.get(Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell));
    if (!l) return null;
    let best = null;
    for (const c of l) {
      if (y > c.h) continue;
      let nx, nz, depth;
      if (c.t === 1) {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz) || 1e-4;
        depth = r + c.r - d; nx = dx / d; nz = dz / d;
      } else {
        const px = clamp(x, c.x - c.hw, c.x + c.hw), pz = clamp(z, c.z - c.hd, c.z + c.hd);
        const dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
        if (d > 1e-5) { depth = r - d; nx = dx / d; nz = dz / d; } else {
          const ox = c.hw - Math.abs(x - c.x), oz = c.hd - Math.abs(z - c.z);
          if (ox < oz) { nx = Math.sign(x - c.x) || 1; nz = 0; depth = ox + r; } else { nx = 0; nz = Math.sign(z - c.z) || 1; depth = oz + r; }
        }
      }
      if (depth > 0 && (!best || depth > best.depth)) best = { nx, nz, depth };
    }
    return best;
  }
}

export function disposeGroup(g) {
  g.traverse((o) => { if (o.geometry && !Object.values(UNIT).includes(o.geometry)) o.geometry.dispose(); });
  g.removeFromParent();
}

// Instanced scenery split into chunks, so what is off screen is skipped in the view and the shadows.
export function scatter(group, geo, material, items, chunkOf, cast = true) {
  const by = new Map(); for (const it of items) { const k = chunkOf(it); if (!by.has(k)) by.set(k, []); by.get(k).push(it); }
  for (const l of by.values()) {
    const im = new THREE.InstancedMesh(geo, material, l.length); l.forEach((it, i) => im.setMatrixAt(i, it.m)); im.computeBoundingSphere(); im.castShadow = cast; im.receiveShadow = cast; group.add(im);
  }
}
