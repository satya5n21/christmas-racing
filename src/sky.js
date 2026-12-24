import * as THREE from 'three';
import { SH, lerp, smooth } from './util.js';

const vert = /* glsl */`
varying vec3 vDir;
void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }`;

const frag = /* glsl */`
varying vec3 vDir; uniform float dawn, time; uniform vec3 sunDir, moonDir, fogCol;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*n2(p); p=p*2.03+7.1; a*=.5; } return s; }
void main(){
  vec3 d=normalize(vDir); float y=d.y;
  float sun=max(dot(d,sunDir),0.), toward=pow(max(dot(normalize(d.xz+1e-5),normalize(sunDir.xz)),0.)*.5+.5,2.);
  vec3 nTop=vec3(.008,.016,.055), nMid=vec3(.025,.06,.17), nHor=vec3(.075,.13,.30);
  vec3 dTop=vec3(.12,.17,.42), dMid=vec3(.62,.30,.48), dHor=mix(vec3(.62,.38,.50),vec3(1.25,.55,.24),toward);
  float t1=smoothstep(.0,.22,y), t2=smoothstep(.12,.75,y);
  vec3 night=mix(mix(nHor,nMid,t1),nTop,t2), day=mix(mix(dHor,dMid,t1),dTop,t2);
  vec3 c=mix(night,day,dawn);
  // stars
  vec3 a=abs(d); vec2 uv = a.y>max(a.x,a.z)? d.xz/a.y : (a.x>a.z? d.zy/a.x+9. : d.xy/a.z+19.);
  vec2 g=uv*70.; vec2 id=floor(g); float r=h21(id);
  vec2 o=vec2(h21(id+3.),h21(id+7.))*.7+.15;
  float st=smoothstep(.11,.0,length(fract(g)-o))*step(.9,r)*(.55+.45*sin(time*2.5+r*400.));
  c+=st*vec3(.9,.95,1.2)*1.5*(1.-dawn*1.3>0.?1.-min(dawn*1.3,1.):0.)*smoothstep(.02,.2,y);
  // aurora curtains
  if(y>.03){
    vec2 p=d.xz/(y+.28); float w=fbm(p*1.1+vec2(time*.02,0.));
    float band=0.;
    for(int i=0;i<3;i++){ float fi=float(i);
      float cx=p.y*.9+(w-.5)*2.6+sin(p.x*1.3+time*.07+fi*2.)*.35-fi*.75+.9;
      band+=exp(-cx*cx*22.)*(.6+.4*n2(vec2(p.x*16.+fi*9.,time*.35)))*(1.-fi*.22);
    }
    vec3 ac=mix(vec3(.08,1.,.52),vec3(.5,.22,1.),smoothstep(.16,.62,y+w*.15));
    c+=ac*band*.55*smoothstep(.04,.22,y)*(1.-smoothstep(.6,.95,y))*(1.-smoothstep(.15,.85,dawn));
  }
  // moon
  float m=dot(d,moonDir); vec2 mp=d.xy*60.;
  float disc=smoothstep(.99905,.9992,m);
  c=mix(c,vec3(1.5,1.55,1.7)*(.75+.35*fbm(mp)),disc*(1.-dawn*.75));
  c+=vec3(.35,.45,.8)*(pow(max(m,0.),220.)*.5+pow(max(m,0.),18.)*.12)*(1.-dawn);
  // sun
  c+=vec3(1.6,.75,.3)*(pow(sun,9.)*.35+pow(sun,90.)*.6)*smoothstep(.1,1.,dawn);
  c+=vec3(9.,5.6,2.4)*smoothstep(.9982,.9988,sun)*smoothstep(.72,.95,dawn);
  // far mountains
  float az=atan(d.x,d.z);
  for(int i=0;i<2;i++){ float fi=float(i);
    vec2 q=vec2(cos(az),sin(az))*(3.2+fi*2.6)+fi*31.;
    float ridge=.17-fi*.075+.17*(fbm(q)-.42)+.03*abs(n2(q*5.)-.5);
    float inside=smoothstep(ridge+.003,ridge-.003,y);
    float rk=n2(vec2(az*60.+y*50.,y*26.+fi*9.))*.6+n2(vec2(az*150.-y*90.,y*60.))*.4; float snow=smoothstep(.40,.60,rk*.55+(y/ridge)*.42);
    vec3 mc=mix(vec3(.025,.045,.12),vec3(.12,.19,.38),snow);
    mc=mix(mc,mix(vec3(.23,.17,.33),vec3(.95,.55,.52),snow),dawn);
    mc=mix(mc,fogCol,clamp(1.-y/(ridge+.001),0.,1.)*.75+.12*(1.-fi));
    c=mix(c,mc,inside);
  }
  c=mix(fogCol,c,smoothstep(-.01,.035,y));
  gl_FragColor=vec4(c,1.);
}`;

const col = (r, g, b) => new THREE.Color(r, g, b);
const N = { fog: col(0.026, 0.055, 0.15), sky: col(0.27, 0.42, 0.95), ground: col(0.10, 0.13, 0.28), key: col(0.62, 0.75, 1) };
const D = { fog: col(0.72, 0.42, 0.45), sky: col(0.8, 0.62, 0.85), ground: col(0.5, 0.35, 0.4), key: col(1, 0.62, 0.36) };

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.u = {
      dawn: SH.dawn, time: SH.time, fogCol: { value: N.fog.clone() },
      sunDir: { value: new THREE.Vector3(0.35, 0.09, 1).normalize() },
      moonDir: { value: new THREE.Vector3(-0.55, 0.5, 0.75).normalize() },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(10, 48, 32),
      new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, fog: false }),
    );
    this.dome.frustumCulled = false; this.dome.renderOrder = -10;
    scene.add(this.dome);
    scene.fog = new THREE.FogExp2(N.fog.clone(), 0.0040);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.2);
    this.key = new THREE.DirectionalLight(0xffffff, 1.7);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    const c = this.key.shadow.camera; c.left = c.bottom = -75; c.right = c.top = 75; c.near = 10; c.far = 320;
    this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.25;
    scene.add(this.hemi, this.key, this.key.target);
    this.dir = new THREE.Vector3();
  }
  // Reflections on the car come from the real town: windows, fairy lights, aurora.
  buildEnv(renderer, position) {
    const p = new THREE.PMREMGenerator(renderer);
    this.scene.environment = p.fromScene(this.scene, 0, 0.1, 900, { size: 256, position }).texture;
    this.scene.environmentIntensity = 0.55;
    p.dispose();
  }
  update(time, dawn, focus) {
    this.u.time.value = time; this.u.dawn.value = dawn;
    this.u.sunDir.value.set(0.35, 0.03 + 0.24 * smooth(0.3, 1, dawn), 1).normalize(); // the sun climbs over the ridge
    const k = smooth(0, 1, dawn);
    this.u.fogCol.value.lerpColors(N.fog, D.fog, k);
    this.scene.fog.color.copy(this.u.fogCol.value);
    this.hemi.color.lerpColors(N.sky, D.sky, k);
    this.hemi.groundColor.lerpColors(N.ground, D.ground, k);
    this.hemi.intensity = lerp(0.95, 1.25, k);
    this.key.color.lerpColors(N.key, D.key, k);
    this.key.intensity = lerp(1.5, 2.0, k);
    // The light swings from the moon to the low sun as dawn breaks.
    this.dir.copy(this.u.moonDir.value).lerp(this.u.sunDir.value, smooth(0.45, 1, dawn) * 0.8).normalize();
    this.dir.y = Math.max(this.dir.y, 0.3);
    const sx = Math.round(focus.x / 2) * 2, sz = Math.round(focus.z / 2) * 2;
    this.key.target.position.set(sx, focus.y, sz);
    this.key.position.copy(this.key.target.position).addScaledVector(this.dir, 160);
  }
}
