import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { REFL } from './town.js';
import { smooth, damp } from './util.js';

// Mirrors the town in wet streets and lake ice: the scene seen from below the ground plane.
export class Reflection {
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cam = new THREE.PerspectiveCamera(); this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); this.f = new THREE.Vector3(); REFL.tex.value = this.rt.texture;
  }
  size(w, h) { this.rt.setSize(Math.max(4, w >> 1), Math.max(4, h >> 1)); }
  render(renderer, scene, cam, hide, points) {
    const c = this.cam; cam.updateMatrixWorld(); cam.getWorldDirection(this.f);
    c.position.set(cam.position.x, -cam.position.y, cam.position.z); c.up.set(0, 1, 0); c.lookAt(c.position.x + this.f.x, c.position.y - this.f.y, c.position.z + this.f.z);
    c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); c.updateMatrixWorld();
    REFL.mat.value.copy(this.bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const was = hide.map((o) => o.visible), px = points.map((u) => u.value); hide.forEach((o) => { o.visible = false; }); points.forEach((u) => { u.value *= 0.5; });
    const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = sh;
    hide.forEach((o, i) => { o.visible = was[i]; }); points.forEach((u, i) => { u.value = px[i]; });
  }
}

// A few real lights that hop to the nearest street lamps, so the car and walls catch their glow.
export class LampLights {
  constructor(scene, n = 5) {
    this.l = Array.from({ length: n }, () => { const p = new THREE.PointLight(0xff9d4a, 0, 24, 1.7); scene.add(p); return { p, it: null }; }); this.c = 0;
  }
  update(dt, world, x, z, on) {
    if (this.world !== world) { this.world = world; this.l.forEach((q) => { q.it = null; q.p.intensity = 0; }); this.c = 0; }
    const n = on ? this.l.length : 0;
    if (this.c-- <= 0) {
      this.c = 5; const near = [];
      for (const it of world.knock.types.lamp.list) { if (it.state) continue; const d = (it.x - x) ** 2 + (it.z - z) ** 2; if (d < 2500) near.push({ it, d }); }
      near.sort((a, b) => a.d - b.d); near.length = Math.min(near.length, n); const want = new Set(near.map((q) => q.it));
      for (const q of this.l) if (q.it && (!want.has(q.it) || q.it.state)) { q.out = true; } else if (q.it) { q.out = false; want.delete(q.it); }
      for (const it of want) { const q = this.l.find((e) => !e.it || (e.out && e.p.intensity < 1)); if (q) { q.it = it; q.out = false; q.p.intensity = 0; q.p.position.set(it.x, it.y + 4.6, it.z); } }
    }
    for (const q of this.l) { const d = q.it ? Math.hypot(q.it.x - x, q.it.z - z) : 99; q.p.intensity = damp(q.p.intensity, q.it && !q.out && !q.it.state ? 46 * (1 - smooth(30, 48, d)) : 0, 7, dt); }
  }
}

const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
// Contact shadows from the depth buffer, plus sun shafts at dawn.
export class Atmos extends Pass {
  constructor(camera) {
    super(); this.camera = camera; this.ao = true; this.shafts = 0; this.sun = new THREE.Vector3();
    this.rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    const base = () => ({ tD: { value: null }, iP: { value: new THREE.Matrix4() }, P: { value: new THREE.Matrix4() }, res: { value: new THREE.Vector2() } });
    const POS = /* glsl */`varying vec2 u; uniform sampler2D tD; uniform mat4 iP,P; uniform vec2 res; vec3 vp(vec2 q){ vec2 ts=vec2(textureSize(tD,0)); q=(floor(q*ts+.25)+.5)/ts; float d=texture2D(tD,q).r; vec4 p=iP*vec4(vec3(q,d)*2.-1.,1.); return p.xyz/p.w; }`;
    this.aoM = new THREE.ShaderMaterial({ uniforms: base(), vertexShader: VS, depthTest: false, depthWrite: false, fragmentShader: POS + /* glsl */`
      void main(){ vec3 p=vp(u); if(-p.z>140.){ gl_FragColor=vec4(1.); return; } vec2 e=1./res;
        vec3 r=vp(u+vec2(e.x,0.)),l=vp(u-vec2(e.x,0.)),t=vp(u+vec2(0.,e.y)),b=vp(u-vec2(0.,e.y));
        vec3 dx=abs(r.z-p.z)<abs(p.z-l.z)?r-p:p-l, dy=abs(t.z-p.z)<abs(p.z-b.z)?t-p:p-b; vec3 n=normalize(cross(dx,dy));
        float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283, R=1.7, sr=clamp(R*P[1][1]*.5/-p.z,.004,.16), oc=0.;
        for(int i=0;i<12;i++){ float f=(float(i)+.5)/12., a=a0+float(i)*2.399; vec2 q=u+vec2(cos(a)*res.y/res.x,sin(a))*sr*f; vec3 v=vp(q)-p; float d=length(v); oc+=max(dot(v/(d+1e-4),n)-.12-.0025*-p.z,0.)*smoothstep(R*1.6,R*.2,d); }
        gl_FragColor=vec4(vec3(clamp(1.-oc/12.*2.7,0.,1.)),1.); }` });
    this.mix = new THREE.ShaderMaterial({ uniforms: { ...base(), tC: { value: null }, tA: { value: null }, useAO: { value: 1 }, sun: { value: new THREE.Vector3() }, sh: { value: 0 } }, vertexShader: VS, depthTest: false, depthWrite: false, fragmentShader: POS + /* glsl */`
      uniform sampler2D tC,tA; uniform float useAO,sh; uniform vec3 sun;
      void main(){ vec3 c=texture2D(tC,u).rgb; if(any(isnan(c))||any(isinf(c))) c=vec3(.02,.03,.08); c=clamp(c,0.,40.); float d0=texture2D(tD,u).r;
        if(useAO>.5&&d0<1.){ float z0=vp(u).z,s=0.,w=0.; for(int x=-1;x<=2;x++) for(int y=-1;y<=2;y++){ vec2 q=u+(vec2(x,y)-.5)*2./res; float k=exp(-abs(vp(q).z-z0)*1.6/(1.+.04*-z0))+1e-4; s+=texture2D(tA,q).r*k; w+=k; }
          float ao=mix(s/w,1.,max(smoothstep(60.,135.,-z0),smoothstep(1.2,2.6,max(c.r,max(c.g,c.b))))); c*=mix(vec3(.10,.13,.26),vec3(1.),ao); }
        if(sh>.01){ vec2 dir=(sun.xy-u)/22.; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), acc=0., dec=1.; vec2 q=u+dir*j;
          for(int i=0;i<22;i++){ vec2 qq=clamp(q,0.,1.); float sky=step(.99999,texture2D(tD,qq).r); acc+=sky*dec*smoothstep(.55,.0,length((qq-sun.xy)*vec2(res.x/res.y,1.))); dec*=.95; q+=dir; }
          c+=vec3(1.3,.60,.30)*acc/22.*sh*smoothstep(1.3,.1,length((u-sun.xy)*vec2(res.x/res.y,1.))); }
        gl_FragColor=vec4(c,1.); }` });
    this.q = new FullScreenQuad();
  }
  setSize(w, h) { this.rt.setSize(Math.max(4, w >> 1), Math.max(4, h >> 1)); this.aoM.uniforms.res.value.set(w >> 1, h >> 1); this.mix.uniforms.res.value.set(w, h); }
  render(renderer, write, read) {
    const cam = this.camera, s = this.sun; let vis = 0;
    if (this.shafts > 0.01) { cam.getWorldDirection(s); const facing = s.dot(this.sunDir); s.copy(cam.position).addScaledVector(this.sunDir, 500).project(cam); vis = this.shafts * smooth(0.15, 0.6, facing); this.mix.uniforms.sun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, 0); }
    for (const m of [this.aoM, this.mix]) { m.uniforms.tD.value = read.depthTexture; m.uniforms.iP.value.copy(cam.projectionMatrixInverse); m.uniforms.P.value.copy(cam.projectionMatrix); }
    if (this.ao) { this.q.material = this.aoM; renderer.setRenderTarget(this.rt); this.q.render(renderer); }
    const u = this.mix.uniforms; u.tC.value = read.texture; u.tA.value = this.rt.texture; u.useAO.value = this.ao ? 1 : 0; u.sh.value = vis;
    this.q.material = this.mix; renderer.setRenderTarget(this.renderToScreen ? null : write); this.q.render(renderer);
  }
}
