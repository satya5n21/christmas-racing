import * as THREE from 'three';

// Snowflakes wrap in a box around the camera, so a few thousand cover the world.
export class Snowfall {
  constructor(scene, count = 5000) {
    const p = new Float32Array(count * 3), r = new Float32Array(count);
    for (let i = 0; i < count; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); r[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('rnd', new THREE.BufferAttribute(r, 1));
    this.u = { time: { value: 0 }, cam: { value: new THREE.Vector3() }, px: { value: 800 }, tint: { value: new THREE.Color(1, 1, 1) } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`attribute float rnd; uniform float time,px; uniform vec3 cam; varying float a;
        void main(){ vec3 B=vec3(90.,45.,90.); vec3 p=position*B;
          p.y-=time*(3.+rnd*3.5); p.x+=sin(time*.7+rnd*40.)*1.6+time*1.6; p.z+=cos(time*.5+rnd*70.)*1.6;
          p=mod(p-cam+B*.5,B)-B*.5+cam;
          vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
          gl_PointSize=min((.05+rnd*.07)*px/max(-mv.z,.5),px*.018);
          a=smoothstep(45.,25.,-mv.z)*smoothstep(.8,3.,-mv.z)*(.45+.5*rnd); }`,
      fragmentShader: /* glsl */`varying float a; uniform vec3 tint; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(tint,a*smoothstep(.5,.15,d)); }`,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);
  }
  update(time, camera, h) { this.u.time.value = time; this.u.cam.value.copy(camera.position); this.u.px.value = h; }
}

export class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.i = 0;
    this.pos = new Float32Array(max * 3).fill(-999); this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.life = new Float32Array(max); this.ttl = new Float32Array(max).fill(1);
    this.base = new Float32Array(max); this.grow = new Float32Array(max); this.grav = new Float32Array(max); this.alpha = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.u = { px: { value: 800 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */`attribute float size; attribute vec4 color; varying vec4 c; uniform float px;
        void main(){ c=color; vec4 mv=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=min(size*px/max(-mv.z,.4),px*.5); }`,
      fragmentShader: /* glsl */`varying vec4 c; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(c.rgb,c.a*smoothstep(.5,.0,d)); }`,
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 4;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, { size = 0.5, grow = 0, ttl = 1, grav = 0, r = 1, g = 1, b = 1, a = 1 } = {}) {
    const i = this.i; this.i = (i + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b;
    this.alpha[i] = a; this.base[i] = size; this.grow[i] = grow; this.grav[i] = grav; this.life[i] = this.ttl[i] = ttl;
  }
  burst(p, n, speed, opt, up = 1) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, s = speed * (0.3 + Math.random() * 0.7), e = Math.random();
      this.emit(p.x, p.y, p.z, Math.cos(a) * s * (1 - e * 0.6), (e * 0.9 + 0.1) * s * up, Math.sin(a) * s * (1 - e * 0.6),
        { ...opt, ttl: (opt.ttl || 1) * (0.6 + Math.random() * 0.6) });
    }
  }
  update(dt, h) {
    this.u.px.value = h;
    const drag = Math.exp(-1.2 * dt);
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(this.life[i] / this.ttl[i], 0), j = i * 3;
      this.vel[j] *= drag; this.vel[j + 2] *= drag; this.vel[j + 1] += this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      this.size[i] = this.base[i] + this.grow[i] * (1 - k);
      this.col[i * 4 + 3] = this.alpha[i] * Math.min(k * 1.6, 1);
    }
    const at = this.points.geometry.attributes;
    at.position.needsUpdate = at.color.needsUpdate = at.size.needsUpdate = true;
  }
}

// Ribbon of quads used for tyre marks and for the glowing tail-light trails.
export class Ribbon {
  constructor(scene, max, { color, opacity, additive = false, fade = 6, vertical = false }) {
    this.max = max; this.fade = fade; this.vertical = vertical; this.i = 0; this.last = null;
    this.pos = new Float32Array(max * 12); this.al = new Float32Array(max * 4); this.age = new Float32Array(max).fill(999);
    this.str = new Float32Array(max);
    const idx = [];
    for (let k = 0; k < max; k++) { const o = k * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('al', new THREE.BufferAttribute(this.al, 1).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(color) }, o: { value: opacity } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: 'attribute float al; varying float a; void main(){ a=al; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying float a; uniform vec3 c; uniform float o; void main(){ gl_FragColor=vec4(c,a*o); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }
  // Extend to point (x,y,z) with half width vector (wx,wz).
  push(x, y, z, wx, wz, strength) {
    const w = this.vertical ? 0.07 : 0;
    const cur = [x - wx, y - w, z - wz, x + wx, y + w, z + wz];
    const l = this.last;
    if (l && strength > 0) {
      const d = Math.hypot(x - l.x, z - l.z, y - l.y);
      if (d < 0.35) return;
      if (d < 8) {
        const o = this.i * 12; this.pos.set(l.cur, o); this.pos.set(cur, o + 6);
        this.age[this.i] = 0; this.str[this.i] = strength; this.i = (this.i + 1) % this.max;
      }
    }
    this.last = strength > 0 ? { x, y, z, cur } : null;
  }
  update(dt) {
    for (let k = 0; k < this.max; k++) {
      this.age[k] += dt;
      const a = Math.max(0, 1 - this.age[k] / this.fade) * this.str[k];
      this.al[k * 4] = this.al[k * 4 + 1] = this.al[k * 4 + 2] = this.al[k * 4 + 3] = a;
    }
    const at = this.mesh.geometry.attributes; at.position.needsUpdate = at.al.needsUpdate = true;
  }
  clear() { this.age.fill(999); this.last = null; }
}
