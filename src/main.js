import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, damp, lerp, smooth, wrapAngle, MAT, SH } from './util.js';
import { Sky } from './sky.js';
import { Snowfall, Particles, Ribbon } from './fx.js';
import { Town, REFL, line } from './town.js';
import { Mountain, LEN } from './mountain.js';
import { Car } from './car.js';
import { Traffic, Elves } from './actors.js';
import { giftGeo, XMAS } from './props.js';
import { Reflection, LampLights, Atmos } from './render.js';
import { Audio } from './audio.js';
import { Hud, $ } from './hud.js';

// ---------- save data ----------
const UPS = {
  engine: { name: 'Engine', desc: 'Higher top speed and quicker launches' },
  rocket: { name: 'Rockets', desc: 'Bigger, stronger boost' },
  tyres: { name: 'Studded tyres', desc: 'More grip, especially on ice' },
  sack: { name: 'Bigger sack', desc: 'Carry one more present' },
  arm: { name: 'Throwing arm', desc: 'Longer range and faster lock' },
};
const COST = [40, 90, 160], PAINT = [0xc4141f, 0x0f6b3c, 0x1746a8, 0x1b1d26, 0xd98a12, 0xe9edf5];
const KEY = 'last-sleigh-standing';
const save = { cookies: 0, night: 1, best: 0, paint: 0, gfx: 'auto', ups: { engine: 0, rocket: 0, tyres: 0, sack: 0, arm: 0 } };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) Object.assign(save, s, { ups: { ...save.ups, ...s.ups } }); } catch { /* first visit or storage blocked */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage blocked */ } };

await Promise.all([document.fonts.load('40px "Lilita One"'), document.fonts.load('600 16px "Nunito Variable"')]).catch(() => {});

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.3, 900);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) }));
const atmos = new Atmos(camera), reflection = new Reflection();
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.55, 0.95);
const lens = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, blur: { value: 0 }, asp: { value: 1 }, t: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float blur,asp,t;
    void main(){ vec2 d=u-vec2(.5,.52); float r=length(d*vec2(asp,1.)); vec3 c=vec3(0.);
      if(blur>.01){ float k=blur*smoothstep(.22,.95,r)*.13; for(int i=0;i<9;i++){ c+=texture2D(tDiffuse,u-d*k*float(i)/8.).rgb; } c/=9.; } else c=texture2D(tDiffuse,u).rgb;
      float ca=.0004+.0016*blur; vec2 co=d*r*ca*6.; c.r=mix(c.r,texture2D(tDiffuse,u+co).r,.6); c.b=mix(c.b,texture2D(tDiffuse,u-co).b,.6);
      float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,1.07),0.); c*=mix(vec3(.90,.97,1.10),vec3(1.05,1.,.95),smoothstep(.02,.55,l)); // cool shadows, warm lights
      c=mix(c*c*2.6,c,smoothstep(0.,.32,l)*.55+.45);
      c*=1.-.46*smoothstep(.45,1.15,r); c*=1.+(fract(sin(dot(u+fract(t),vec2(12.9898,78.233)))*43758.5453)-.5)*.045; gl_FragColor=vec4(c,1.); }`,
});
composer.addPass(new RenderPass(scene, camera)); composer.addPass(atmos); composer.addPass(bloom); composer.addPass(lens); composer.addPass(new OutputPass());
// Graphics levels: [detail tier, resolution]. Auto walks down this list when frames run slow.
const STEPS = [[3, 1], [3, 0.85], [2, 0.9], [2, 0.75], [1, 0.8], [1, 0.6]], FIXED = { high: 0, medium: 2, low: 4 };
let gfxStep = FIXED[save.gfx] ?? 0, tier = 3, quality = 1;
function resize() {
  const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio, 1.5) * quality;
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setPixelRatio(pr); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); lens.uniforms.asp.value = w / h; reflection.size(w * pr, h * pr);
}
addEventListener('resize', resize);

// ---------- world ----------
const sky = new Sky(scene);

const town = new Town(), mountain = new Mountain(); scene.add(town.group, mountain.group);
mountain.group.visible = false; sky.update(0, 0, new THREE.Vector3()); sky.buildEnv(renderer, new THREE.Vector3(-32, 1.5, 8));
const lamps = new LampLights(scene); atmos.sunDir = sky.u.sunDir.value;
function setGfx(i) { gfxStep = i; [tier, quality] = STEPS[i]; atmos.ao = tier > 1; lamps.l.forEach((q) => { q.p.visible = tier > 1; }); const s = tier > 1 ? 2048 : 1024, sh = sky.key.shadow; if (sh.mapSize.x !== s) { sh.mapSize.set(s, s); sh.map?.dispose(); sh.map = null; } for (const rt of [composer.renderTarget1, composer.renderTarget2]) if (rt.samples !== (tier > 1 ? 4 : 0)) { rt.samples = tier > 1 ? 4 : 0; rt.dispose(); } resize(); }
setGfx(gfxStep);
const snow = new Snowfall(scene), puffs = new Particles(scene, 1400, false), sparks = new Particles(scene, 1200, true);
const skids = [0, 1].map(() => new Ribbon(scene, 420, { color: 0x0a1226, opacity: 0.5, fade: 9 }));
const trails = [0, 1].map(() => new Ribbon(scene, 60, { color: new THREE.Color(1, 0.05, 0.08).multiplyScalar(1.6), opacity: 0.75, additive: true, fade: 0.55, vertical: true }));
const car = new Car(scene, scene.environment), traffic = new Traffic(town.group), elves = new Elves(town.group), audio = new Audio(), hud = new Hud();

// Light shafts over the houses that are waiting for a present.
const beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec2 u; uniform float t; void main(){ float a=pow(1.-u.y,1.7)*(.75+.25*sin(u.y*40.-t*5.)); gl_FragColor=vec4(vec3(1.7,1.05,.28)*a*.3,1.); }' });
const beamGeo = new THREE.CylinderGeometry(1.5, 0.9, 70, 16, 1, true).translate(0, 35, 0);
const beams = Array.from({ length: 3 }, () => { const m = new THREE.Mesh(beamGeo, beamMat); m.visible = false; m.renderOrder = 3; town.group.add(m); return m; });
const shots = Array.from({ length: 8 }, (_, i) => { const m = new THREE.Mesh(giftGeo([0xd3202f, 0x1f8a4c, 0x2a62c4][i % 3], 0xffd15c), MAT.solid); m.visible = false; m.castShadow = true; scene.add(m); return { m, on: false }; });

// ---------- input ----------
const keys = {}, touch = {}, MAPK = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'drift', ShiftLeft: 'boost', ShiftRight: 'boost' };
const input = { steer: 0, gas: 0, drift: false, boost: false };
const isTouch = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touching', isTouch);
addEventListener('keydown', (e) => {
  if (MAPK[e.code]) { if (g.live) e.preventDefault(); keys[MAPK[e.code]] = true; }
  if (e.repeat) return;
  if (e.code === 'KeyE' || e.code === 'KeyF') throwGift();
  if (e.code === 'KeyH') horn();
  if (e.code === 'KeyM') { const m = audio.mute(); if (g.live) hud.pop(m ? 'Muted' : 'Sound on'); }
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
});
addEventListener('keyup', (e) => { if (MAPK[e.code]) keys[MAPK[e.code]] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (g.live && !g.paused && !g.bot) togglePause(); });
$('view').addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) throwGift(); });
document.querySelectorAll('#touch button').forEach((b) => {
  const k = b.dataset.k; b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (k === 'throw') throwGift(); else touch[k] = true; });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { touch[k] = false; });
});
function readInput() {
  const on = (k) => keys[k] || touch[k];
  input.steer = (on('left') ? 1 : 0) - (on('right') ? 1 : 0); input.gas = keys.down ? -1 : keys.up || isTouch ? 1 : 0; input.drift = !!on('drift'); input.boost = !!on('boost');
  if (g.bot) g.bot(input);
}

// ---------- game state ----------
const g = { phase: 'title', live: false, paused: false, car, score: 0, combo: 0, runCookies: 0, targets: [], time: 0, t: 0, shake: 0, dawn: 0, freeze: 0 };
let world = town;
const maxTime = () => Math.max(58, 84 - save.night * 4), quota = () => Math.min(16, 7 + save.night * 2), sackMax = () => 4 + save.ups.sack, range = () => 46 + save.ups.arm * 9;

function applyStats() {
  const u = save.ups; Object.assign(car.stats, { top: 33 + u.engine * 2.4, acc: 20 + u.engine * 2.5, boostMax: 100 + u.rocket * 25, boostPow: 17 + u.rocket * 2.5, grip: 1 + u.tyres * 0.28 });
  for (const m of [car.model.paint, car.model.cabin]) { m.color.setHex(PAINT[save.paint]); m.userData.stripe.value.setHex(save.paint === 5 ? 0xc4141f : 0xf4f4f8); }
}
function setWorld(w) { world = w; town.group.visible = w === town; mountain.group.visible = w === mountain; [...skids, ...trails].forEach((r) => r.clear()); shots.forEach((s) => { s.on = false; s.m.visible = false; }); }
const flash = (ms = 60) => { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = 1; setTimeout(() => { f.style.transition = ''; f.style.opacity = 0; }, ms); };
// Game-clock timers, so pausing holds them too.
let timers = []; const after = (s, fn) => timers.push({ s, fn });

function show(id) { for (const s of ['title', 'garage', 'pause', 'result']) $(s).hidden = s !== id; $('hud').hidden = !(g.live || g.phase === 'ending'); $('touch').hidden = !(isTouch && g.live && !id); }
function toTitle() {
  g.phase = 'title'; g.live = false; g.paused = false; timers = []; hud.banner(''); setWorld(town); town.reset(); traffic.reset(); elves.reset(); g.targets = []; beams.forEach((b) => { b.visible = false; });
  car.reset(-1, 0, 25.6, 1.0); g.dawn = 0; g.shake = 0; $('danger').style.opacity = 0; applyStats(); audio.setSong('town', 104);
  $('nightN').textContent = save.night; $('best').textContent = save.best ? `Best score ${save.best.toLocaleString('en-US')}` : ''; show('title');
}
function startRun() {
  audio.start(); applyStats(); setWorld(town); town.reset(); traffic.reset(); elves.reset(); timers = [];
  Object.assign(g, { phase: 'town', live: true, paused: false, score: 0, combo: 0, comboT: 0, best: 0, runCookies: 0, time: maxTime(), done: 0, sack: sackMax(), targets: [], recent: [], elfT: 6, freeze: 3.2, shake: 0, longest: 0, thrown: 0, rams: 0, hornCd: 0, dawn: 0, warned: 0, nearDepot: false });
  car.reset(line(3) - 3.8, 0, -4, 0); hud.shown = 0; $('quota').textContent = `/${quota()}`; $('countLab').textContent = 'delivered'; $('bar').classList.remove('chase'); $('map').hidden = false; $('sack').hidden = false; $('danger').style.opacity = 0;
  for (let i = 0; i < 3; i++) newTarget(i); snapCam(); show(null); audio.setSong('town', 112); countdown(`Deliver ${quota()} gifts before sunrise`);
}
function countdown(sub) { ['3', '2', '1'].forEach((n, i) => after(i * 0.9 + 0.3, () => { hud.banner(n, sub); audio.play('tick'); })); after(3.1, () => { hud.banner('Go!'); audio.play('go'); }); after(3.9, () => hud.banner('')); }

function newTarget(slot) {
  const near = g.done < 2 ? 35 : 60, far = 95 + g.done * 13;
  const free = town.houses.filter((h) => !g.recent.includes(h) && g.targets.every((t, i) => i === slot || !t || Math.hypot(t.h.x - h.x, t.h.z - h.z) > 60));
  const inR = free.filter((h) => { const d = Math.hypot(h.x - car.pos.x, h.z - car.pos.z); return d > near && d < far; }), pool = inR.length ? inR : free, h = pool[Math.floor(Math.random() * pool.length)];
  g.targets[slot] = { h, x: h.x, z: h.z, pos: h.chimney.clone().add(new THREE.Vector3(0, 1.5, 0)), lock: 0, pending: 0 };
  beams[slot].position.copy(h.chimney); beams[slot].visible = true;
}
function aim() { // best target in range
  let b = null; const R = range();
  for (const t of g.targets) if (!t.pending && t.dist < R && (!b || t.lock - t.dist * 0.004 > b.lock - b.dist * 0.004)) b = t;
  return b;
}
function throwGift() {
  if (!g.live || g.paused || g.phase !== 'town' || g.freeze > 0) return;
  if (!g.sack) { hud.pop('Sack empty', 'Drive through a green gift ring', '#ffcb52'); audio.play('miss'); return; }
  const t = aim(); if (!t) { hud.pop('Too far', 'Get closer to a glowing chimney', '#ffcb52'); audio.play('miss'); return; }
  const s = shots.find((q) => !q.on); if (!s) return;
  g.sack--; g.thrown++; audio.play('throw');
  const perfect = t.lock >= 0.98, hit = t.lock >= 0.6, from = car.pos.clone(); from.y += 2;
  const to = t.h.chimney.clone(); if (!hit) { const a = Math.random() * 6.28, e = 4 + (1 - t.lock) * 6; to.x += Math.cos(a) * e; to.z += Math.sin(a) * e; to.y = 0.4; }
  if (hit) t.pending = 3;
  Object.assign(s, { on: true, t: 0, dur: 0.55 + t.dist / 75, from, to, hit, target: t, info: { perfect, dist: t.dist, drift: car.drifting && Math.abs(car.slip) > 0.2, air: !car.grounded, boost: car.boosting } }); s.m.visible = true;
}
function deliver(s) {
  const i = g.targets.indexOf(s.target); if (i < 0) return; const n = s.info, tags = []; let pts = 500;
  if (n.perfect) { pts += 150; tags.push('Perfect'); } if (n.dist > 36) { pts += 300; tags.push('Long shot'); } if (n.drift) { pts += 250; tags.push('Drift throw'); } if (n.air) { pts += 500; tags.push('Airborne'); } if (n.boost) { pts += 150; tags.push('Full throttle'); }
  g.combo = Math.min(g.combo + 1, 5); g.comboT = 13; pts *= g.combo; g.score += pts; g.done++; g.runCookies += 4 + g.combo; g.longest = Math.max(g.longest, n.dist);
  const add = Math.max(5, 10.5 - g.done * 0.35 - save.night * 0.5); g.time = Math.min(maxTime(), g.time + add);
  hud.pop(`+${pts.toLocaleString('en-US')}`, [...tags, `${Math.round(add)}s more night`].join(', '), n.perfect ? '#37e08a' : '#ffcb52'); audio.play('deliver');
  const p = s.target.h.chimney; for (let k = 0; k < 3; k++) { const c = new THREE.Color(XMAS[(g.done + k) % 5]); sparks.burst(p, 45, 17, { size: 1, ttl: 1.6, grav: -9, r: c.r * 2.4, g: c.g * 2.4, b: c.b * 2.4 }, 1.5); }
  puffs.burst(p, 24, 8, { size: 1.4, grow: 2, ttl: 1.2, a: 0.6 });
  g.recent.push(s.target.h); if (g.recent.length > 24) g.recent.shift();
  if (g.done >= quota()) { townDone(); return; } newTarget(i);
}
function townDone() {
  g.live = true; g.phase = 'cut'; g.targets = []; beams.forEach((b) => { b.visible = false; }); hud.hint(''); hud.markers([], camera); g.score += Math.round(g.time) * 50;
  hud.banner('Every gift delivered!', `${Math.round(g.time)} seconds of night to spare`); audio.play('win');
  after(2.6, () => { hud.banner('But the fireworks woke the mountain', 'Outrun the avalanche and get home'); g.shake = 1.2; }); after(5, () => { flash(250); startMountain(); });
}
function startMountain() {
  setWorld(mountain); mountain.reset(); elves.reset(); hud.markers([], camera); hud.hint(''); const z = 14; car.reset(mountain.cx(z), mountain.height(mountain.cx(z), z), z, 0); car.boost = car.stats.boostMax;
  Object.assign(g, { phase: 'mountain', freeze: 2.6, sack: 0, shake: 0 }); snapCam(); $('bar').classList.add('chase'); $('map').hidden = true; $('sack').hidden = true; $('countLab').textContent = 'all delivered'; hud.banner('Run!', 'Candy-cane gates refill your boost'); audio.setSong('avalanche', 158); after(2.4, () => { hud.banner(''); audio.play('go'); });
}
function finish(kind) {
  if (g.phase === 'ending') return; g.phase = 'ending'; g.endKind = kind; hud.hint(''); hud.markers([], camera); timers = [];
  const win = kind === 'win'; if (win) { g.score += 5000; g.runCookies += 30; flash(); audio.play('win'); hud.banner('Home!'); } else { audio.play('lose'); hud.banner(kind === 'buried' ? 'Buried!' : 'Sunrise!'); }
  const old = save.best; save.cookies += g.runCookies; save.best = Math.max(save.best, g.score); const night = save.night; if (win) save.night++; persist();
  after(win ? 4.2 : 2.4, () => {
    g.live = false; hud.banner(''); audio.setSong('town', 104); $('rTitle').textContent = win ? `Night ${night} saved` : kind === 'buried' ? 'Buried in the avalanche' : 'The sun came up';
    $('rText').textContent = win ? 'Every present landed and you made it home for Christmas.' : kind === 'buried' ? 'The presents all made it. You nearly did. Use the candy-cane gates to keep your boost up.' : `${quota() - g.done} ${quota() - g.done === 1 ? 'house' : 'houses'} still waiting. Each delivery buys more darkness, so chain the close ones first.`;
    const rows = [['Score', g.score.toLocaleString('en-US') + (g.score > old ? ' (best)' : '')], ['Deliveries', `${g.done} of ${win || kind === 'buried' ? g.done : quota()}`], ['Longest throw', `${Math.round(g.longest)} m`], ['Elves rammed', g.rams], ['Cookies earned', g.runCookies]];
    $('rStats').replaceChildren(...rows.flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
    $('again').textContent = win ? `Start night ${save.night}` : 'Try again'; g.phase = 'result'; show('result'); $('again').focus();
  });
}
function togglePause() { if (!g.live || g.phase === 'ending') return; g.paused = !g.paused; show(g.paused ? 'pause' : null); if (g.paused) { audio.engine(0, 0, 0, 0, false); $('resume').focus(); audio.ctx?.suspend(); } else audio.ctx?.resume(); }
function horn() {
  if (!g.live || g.paused || g.hornCd > 0) return; g.hornCd = 5; audio.play('horn'); if (g.phase !== 'town') return; const n = elves.scareAll(car.pos.x, car.pos.z, 32); if (n) hud.pop('Elf scared off', '', '#c6ff5c');
}

// ---------- menus ----------
function garage() {
  $('purse').textContent = save.cookies;
  $('ups').replaceChildren(...Object.entries(UPS).map(([k, u]) => {
    const lv = save.ups[k], d = document.createElement('div'), max = lv >= 3, cost = COST[lv]; d.className = 'up';
    d.innerHTML = `<strong>${u.name}<span class="pips">${'●'.repeat(lv)}${'○'.repeat(3 - lv)}</span></strong><span>${u.desc}</span>`;
    const b = document.createElement('button'); b.innerHTML = max ? 'Maxed' : `${document.querySelector('.tr svg').outerHTML}${cost}`; b.setAttribute('aria-label', max ? `${u.name} maxed` : `Upgrade ${u.name} for ${cost} cookies`); b.disabled = max || save.cookies < cost;
    b.onclick = () => { save.cookies -= cost; save.ups[k]++; persist(); applyStats(); audio.play('buy'); garage(); }; d.append(b); return d;
  }));
  $('paints').replaceChildren(...PAINT.map((c, i) => { const b = document.createElement('button'); b.style.background = `#${c.toString(16).padStart(6, '0')}`; b.className = i === save.paint ? 'sel' : ''; b.setAttribute('aria-label', ['Red', 'Green', 'Blue', 'Black', 'Amber', 'White'][i]); b.onclick = () => { save.paint = i; persist(); applyStats(); garage(); }; return b; }));
}
const openGarage = () => { audio.start(); if (g.phase !== 'title') toTitle(); garage(); show('garage'); };
const GFX = ['auto', 'high', 'medium', 'low'], gfxLabel = () => document.querySelectorAll('.gfx').forEach((b) => { b.textContent = `Graphics: ${save.gfx[0].toUpperCase()}${save.gfx.slice(1)}`; });
document.querySelectorAll('.gfx').forEach((b) => { b.onclick = () => { save.gfx = GFX[(GFX.indexOf(save.gfx) + 1) % 4]; climbs = 2; slowF = fastF = 0; persist(); setGfx(FIXED[save.gfx] ?? 0); gfxLabel(); }; }); gfxLabel();
$('play').onclick = startRun; $('again').onclick = startRun; $('openGarage').onclick = openGarage; $('toGarage').onclick = openGarage; $('closeGarage').onclick = toTitle; $('resume').onclick = togglePause; $('quit').onclick = () => { audio.ctx?.resume(); toTitle(); };

// ---------- camera ----------
const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), yaw: 0, fov: 62, roll: 0 }, _a = new THREE.Vector3(), _b = new THREE.Vector3();
function snapCam() { cam.yaw = car.yaw; cam.pos.set(car.pos.x - Math.sin(car.yaw) * 8, car.pos.y + 3.4, car.pos.z - Math.cos(car.yaw) * 8); cam.y = car.pos.y; }
function updateCamera(dt) {
  const posed = g.phase === 'title' || g.phase === 'result'; car.model.cones.visible = town.cookieM.visible = !posed; for (const p of traffic.list) p.m.visible = !posed || Math.hypot(p.x - car.pos.x, p.z - car.pos.z) > 26; car.model.spot.intensity = posed ? 25 : 190;
  const portrait = camera.aspect < 0.9;
  if (posed) {
    const a = 0.35 + Math.sin(g.t * 0.11) * 0.2, r = 8.4; camera.position.set(car.pos.x + Math.sin(a) * r, 1.7 + Math.sin(g.t * 0.17) * 0.35, car.pos.z + Math.cos(a) * r); if (g.phase === 'result' && world === mountain) camera.position.y += car.pos.y + 2;
    _a.set(car.pos.x, car.pos.y + 1.7, car.pos.z); camera.lookAt(_a); if (!portrait) { const w = innerWidth; camera.setViewOffset(w, innerHeight, -w * 0.2, 0, w, innerHeight); } camera.fov = portrait ? 75 : 55; camera.updateProjectionMatrix(); camera.wasOff = true; return;
  }
  if (g.phase === 'mountain' && g.freeze > 0.5) { // look back up the slope before the start
    const k = g.freeze - 0.5, z = car.pos.z + 9; camera.position.set(car.pos.x + 3.4 + k, car.pos.y + 1.5 + k * 0.4, z); camera.lookAt(car.pos.x - 2, car.pos.y + 6, car.pos.z - 40); camera.fov = 58 - k * 4; camera.updateProjectionMatrix(); snapCam(); return;
  }
  if (camera.wasOff) { camera.clearViewOffset(); camera.wasOff = false; }
  const sp = car.speed, vy = sp > 6 && car.vf > 0 ? Math.atan2(car.vel.x, car.vel.z) : car.yaw, tgt = car.yaw + wrapAngle(vy - car.yaw) * 0.45;
  cam.yaw += wrapAngle(tgt - cam.yaw) * (1 - Math.exp(-6.5 * dt)); cam.y = damp(cam.y, car.pos.y, car.grounded ? 12 : 5, dt);
  let dist = 6.9 + sp * 0.035 + (car.boosting ? 0.8 : 0); const h = 2.75 + sp * 0.006, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
  // Pull in rather than clip through houses.
  for (let d = 2.5; d < dist; d += 0.7) if (world.col.hit(car.pos.x - s * d, car.pos.z - c * d, 0.35, cam.y + h - (world.base ? world.base(car.pos.z) : 0))) { dist = Math.max(3.2, d - 0.5); break; }
  cam.dist = damp(cam.dist ?? dist, dist, dist < (cam.dist ?? 0) ? 16 : 4, dt);
  _a.set(car.pos.x - s * cam.dist, cam.y + h, car.pos.z - c * cam.dist); _a.y = Math.max(_a.y, world.height(_a.x, _a.z) + 1.1); camera.position.copy(_a);
  _b.set(car.pos.x + s * 7, cam.y + 1.35, car.pos.z + c * 7);
  const k = g.shake * g.shake * 0.5; camera.position.x += Math.sin(g.t * 61) * k; camera.position.y += Math.sin(g.t * 73 + 1) * k; g.shake = Math.max(0, g.shake - dt * 1.8);
  camera.lookAt(_b); cam.roll = damp(cam.roll, clamp(car.yawRate * sp * 0.0009, -0.05, 0.05), 4, dt); camera.rotateZ(cam.roll);
  cam.fov = damp(cam.fov, (portrait ? 78 : 60) + sp * 0.26 + (car.boosting ? 9 : 0), 4, dt); camera.fov = cam.fov; camera.updateProjectionMatrix();
}

// ---------- simulation ----------
const wheelPos = (f, r) => _a.set(car.pos.x + Math.sin(car.yaw) * f - Math.cos(car.yaw) * r, car.pos.y, car.pos.z + Math.cos(car.yaw) * f + Math.sin(car.yaw) * r);
function carFx(dt) {
  const sp = car.speed, sliding = car.grounded && sp > 6 && (Math.abs(car.slip) > 0.16 || (input.gas < 0 && car.vf > 4)), rx = -Math.cos(car.yaw) * 0.15, rz = Math.sin(car.yaw) * 0.15;
  [-0.86, 0.86].forEach((r, i) => {
    wheelPos(-1.4, r); const { x, y, z } = _a, onSnow = car.surf?.name === 'snow';
    skids[i].push(x, y + 0.05, z, rx, rz, car.grounded && car.surf?.name !== 'ice' && (sliding || onSnow) ? (sliding ? 1 : 0.5) : 0);
    if (car.grounded && sp > 5 && Math.random() < dt * 60 * (sliding ? 0.95 : onSnow ? 0.6 : 0.18)) puffs.emit(x, y + 0.25, z, car.vel.x * 0.25 + (Math.random() - 0.5) * 4, 1 + Math.random() * (sliding ? 3.4 : 1.8), car.vel.z * 0.25 + (Math.random() - 0.5) * 4, { size: 0.5, grow: sliding ? 3 : 1.6, ttl: sliding ? 1 : 0.6, a: sliding ? 0.42 : 0.25, grav: -1.5, r: 0.8, g: 0.86, b: 1 });
    wheelPos(-2.5, r * 0.75); trails[i].push(_a.x, _a.y + 0.88, _a.z, 0, 0, sp > 16 ? clamp((sp - 16) / 20, 0, 1) : 0);
    if (car.boosting) { wheelPos(-3.2, r * 0.48); for (let k = 0; k < 2; k++) sparks.emit(_a.x, _a.y + 0.55, _a.z, car.vel.x * 0.4 + (Math.random() - 0.5) * 5, Math.random() * 2.5, car.vel.z * 0.4 + (Math.random() - 0.5) * 5, { size: 0.4, ttl: 0.45, grav: -4, r: 2.4, g: 1, b: 0.25 }); }
  });
  if (world === town && car.grounded && sp > 7) { // bursting through the ploughed banks
    const q = (v) => Math.abs((((v / 64 + 4) % 1) + 1) % 1 - 0.5) * 64, rd = Math.min(q(car.pos.x), q(car.pos.z)), other = Math.max(q(car.pos.x), q(car.pos.z));
    if (rd > 7.6 && rd < 9.8 && other > 11) for (let k = 0; k < 3; k++) puffs.emit(car.pos.x + (Math.random() - 0.5) * 2.4, 0.4, car.pos.z + (Math.random() - 0.5) * 2.4, car.vel.x * 0.5 + (Math.random() - 0.5) * 7, 2 + Math.random() * 5, car.vel.z * 0.5 + (Math.random() - 0.5) * 7, { size: 0.35, grow: 1.6, ttl: 0.9, a: 0.6, grav: -12, r: 0.82, g: 0.88, b: 1 });
  }
  if (car.landed > 0.35) { audio.play('smash'); g.shake = Math.max(g.shake, 0.35); puffs.burst(car.pos, 26, 8, { size: 0.8, grow: 2.5, ttl: 0.8, a: 0.5 }, 0.4); if (car.landed > 0.75) { const p = Math.round(car.landed * 200); g.score += p; car.boost = Math.min(car.stats.boostMax, car.boost + 15); hud.pop(`+${p}`, 'Big air', '#9ecbff'); } }
  if (car.impact > 9) { audio.play('crash'); g.shake = Math.min(1.1, 0.25 + car.impact * 0.03); sparks.burst(_a.copy(car.pos).setY(car.pos.y + 0.8), 22, 9, { size: 0.35, ttl: 0.5, grav: -14, r: 3, g: 1.6, b: 0.5 }); } car.impact = 0;
}
function common(dt) {
  if (g.freeze > 0) { g.freeze -= dt; Object.assign(input, { steer: 0, gas: 0, boost: false, drift: false }); }
  if (g.phase === 'cut' || g.phase === 'ending') Object.assign(input, { steer: g.phase === 'ending' && world === mountain ? clamp(wrapAngle(Math.atan2(mountain.cx(car.pos.z + 20) - car.pos.x, 20) - car.yaw) * 2, -1, 1) : 0, gas: car.vf > (g.endKind === 'win' ? 1 : 3) ? -0.6 : 0, boost: false, drift: false });
  if (g.phase === 'ending' && car.vf < 1 && car.grounded) car.vel.multiplyScalar(Math.exp(-4 * dt));
  const n = 2; for (let i = 0; i < n; i++) car.update(dt / n, input, world);
  for (const it of world.knock.hit(car.pos.x + Math.sin(car.yaw) * 0.9, car.pos.z + Math.cos(car.yaw) * 0.9, 1.25, car.pos.y)) {
    if (car.speed < 3) continue; world.knock.knock(it, car.vel.x, car.vel.z); audio.play('smash');
    if (it.name === 'snowman') { g.score += 50; car.boost = Math.min(car.stats.boostMax, car.boost + 18); puffs.burst({ x: it.x, y: it.y + 1.2, z: it.z }, 46, 11, { size: 0.7, grow: 1.8, ttl: 1, a: 0.85, grav: -9 }); g.shake = Math.max(g.shake, 0.3); } else { car.vel.multiplyScalar(0.94); sparks.burst({ x: it.x, y: it.y + 1, z: it.z }, 14, 8, { size: 0.35, ttl: 0.5, grav: -12, r: 2.5, g: 1.6, b: 0.6 }); }
  }
  for (const c of world.cookies) if (c.off <= 0 && Math.abs(c.x - car.pos.x) < 2.6 && Math.abs(c.z - car.pos.z) < 2.6 && Math.hypot(c.x - car.pos.x, c.z - car.pos.z) < 2.3 && Math.abs(c.y - car.pos.y - 1) < 2.4) { c.off = 45; g.runCookies++; g.score += 20; audio.play('cookie'); sparks.burst(c, 8, 5, { size: 0.3, ttl: 0.4, r: 2, g: 1.4, b: 0.5 }); }
  carFx(dt); g.hornCd -= dt;
}
const elfEv = {
  steal: () => { if (!g.sack) return false; g.sack--; hud.pop('Gift stolen!', 'Ram the elf to get it back', '#ff8d6b'); audio.play('steal'); g.shake = 0.4; return true; },
  rammed: (e) => { g.rams++; const back = e.loot; if (back) g.sack = Math.min(sackMax(), g.sack + 1); g.score += 400; g.runCookies += 5; hud.pop('+400', back ? 'Gift recovered' : 'Elf rammed', '#c6ff5c'); audio.play('crash'); g.shake = 0.5; puffs.burst({ x: e.x, y: 1, z: e.z }, 30, 9, { size: 0.7, grow: 2, ttl: 0.9, a: 0.6 }); },
  poof: (e) => puffs.burst({ x: e.x, y: 1, z: e.z }, 30, 6, { size: 1, grow: 2.5, ttl: 0.8, a: 0.7 }), escaped: (e) => puffs.burst({ x: e.x, y: 1, z: e.z }, 20, 6, { size: 1, grow: 2, ttl: 0.8, a: 0.6 }),
};
function stepTown(dt) {
  if (g.phase === 'town' && g.freeze <= 0) {
    g.time -= dt; g.comboT -= dt; if (g.comboT <= 0) g.combo = 0;
    if (g.time < 15 && Math.floor(g.time) !== g.warned) { g.warned = Math.floor(g.time); audio.play('warn'); }
    if (g.time <= 0) { g.time = 0; finish('sunrise'); return; }
    const R = range();
    for (const t of g.targets) { t.dist = Math.hypot(t.x - car.pos.x, t.z - car.pos.z); if (t.pending > 0) t.pending -= dt; t.lock = clamp(t.lock + (t.dist < R ? dt / ((0.3 + 0.75 * t.dist / R) * (1 - save.ups.arm * 0.12)) : -dt * 2.5), 0, 1); }
    for (const d of town.depots) if (g.sack < sackMax() && Math.hypot(d.x - car.pos.x, d.z - car.pos.z) < 6.5) { g.sack = sackMax(); hud.pop('Sack full', '', '#37e08a'); audio.play('restock'); sparks.burst(car.pos, 30, 9, { size: 0.5, ttl: 0.7, r: 0.5, g: 2.4, b: 1 }); }
    if (g.done >= 2 || save.night > 1) { g.elfT -= dt; const max = Math.min(4, 1 + Math.floor(g.done / 5) + Math.floor(save.night / 2)); if (g.elfT <= 0 && elves.active.length < max) { elves.spawn(car); g.elfT = 13; if (!g.elfSeen) { g.elfSeen = true; hud.pop('Elf thieves!', 'Ram them, or honk with H', '#c6ff5c'); } } }
    elves.update(dt, car, town, save.night, elfEv);
  }
  traffic.update(dt, g.phase === 'ending' ? null : car, () => { g.combo = 0; car.slow = 0.5; hud.pop('Ploughed!', 'Combo lost', '#ff8d6b'); });
  g.dawn = damp(g.dawn, g.phase === 'cut' ? 0.35 : (1 - g.time / maxTime()) ** 1.25 * 0.97, 2, dt);
  car.model.gifts.forEach((m, i) => { m.visible = i < Math.max(g.sack, 0); });
}
function stepMountain(dt) {
  car.model.gifts.forEach((m) => { m.visible = false; });
  const prog = clamp(car.pos.z / LEN, 0, 1);
  if (g.phase === 'mountain') {
    const gap = g.gap = g.freeze > 0 ? car.pos.z - mountain.front : mountain.advance(dt, car, save.night), near = 1 - smooth(8, 60, gap);
    g.shake = Math.max(g.shake, near * 0.6); $('danger').style.opacity = near * 0.6;
    for (const q of mountain.gates) if (!q.hit && car.pos.z > q.z) { q.hit = true; if (Math.abs(car.pos.x - mountain.cx(q.z)) < q.w) { car.boost = Math.min(car.stats.boostMax, car.boost + 45); g.score += 200; hud.pop('Boost!', '', '#ffcb52'); audio.play('restock'); sparks.burst(car.pos, 40, 13, { size: 0.6, ttl: 0.8, r: 2.4, g: 0.7, b: 0.7 }); } }
    if (gap < 5) { car.vel.multiplyScalar(0.2); puffs.burst(car.pos, 120, 16, { size: 3, grow: 6, ttl: 2.2, a: 0.8 }); g.shake = 1.2; finish('buried'); } else if (car.pos.z > LEN) finish('win');
  } else if (g.endKind === 'win' && Math.random() < dt * 3.5) { const c = new THREE.Color(XMAS[Math.floor(Math.random() * 5)]); sparks.burst({ x: car.pos.x + (Math.random() - 0.5) * 60, y: car.pos.y + 22 + Math.random() * 16, z: car.pos.z + 45 + Math.random() * 25 }, 70, 17, { size: 1.3, ttl: 1.8, grav: -6, r: c.r * 2.6, g: c.g * 2.6, b: c.b * 2.6 }); }
  if (g.phase === 'ending' && g.endKind === 'buried') { mountain.front += 14 * dt; $('danger').style.opacity = 1; }
  g.dawn = damp(g.dawn, 0.35 + 0.6 * prog ** 1.3, 3, dt);
}
function stepShots(dt) {
  for (const s of shots) { if (!s.on) continue; s.t += dt / s.dur; const k = Math.min(s.t, 1), arc = 5 + s.from.distanceTo(s.to) * 0.22; s.m.position.lerpVectors(s.from, s.to, k); s.m.position.y += Math.sin(k * Math.PI) * arc; s.m.rotation.set(s.t * 9, s.t * 7, 0); s.m.scale.setScalar(1.1);
    sparks.emit(s.m.position.x, s.m.position.y + 0.5, s.m.position.z, 0, 0, 0, { size: 0.9, ttl: 0.5, r: 1.6, g: 1, b: 0.3 });
    if (s.t >= 1) { s.on = false; s.m.visible = false; if (g.phase !== 'town') continue; if (s.hit) deliver(s); else { audio.play('smash'); g.combo = 0; hud.pop('Missed', 'Wait for the ring to turn green', '#ff8d6b'); puffs.burst(s.to, 20, 6, { size: 0.6, grow: 1.5, ttl: 0.8, a: 0.7 }); } } }
}
function updateHud(dt) {
  hud.frame(g, dt); $('count').textContent = g.done;
  if (world === town) {
    const f = 1 - g.time / maxTime(); $('fill').style.width = $('pin').style.left = `${f * 100}%`; const c = $('clock'); c.textContent = `Sunrise in ${Math.floor(Math.ceil(g.time) / 60)}:${String(Math.ceil(g.time) % 60).padStart(2, '0')}`; c.classList.toggle('low', g.time < 15); hud.sack(g.sack, sackMax());
    if (g.phase !== 'town') return; const list = g.targets.map((t) => ({ pos: t.pos, lock: t.lock, type: '', dist: t.dist ?? 0 }));
    if (g.sack < 1) { const d = town.depots.reduce((a, b) => (Math.hypot(a.x - car.pos.x, a.z - car.pos.z) < Math.hypot(b.x - car.pos.x, b.z - car.pos.z) ? a : b)); list.push({ pos: _b.set(d.x, 4, d.z).clone(), lock: 1, type: 'depot', dist: Math.hypot(d.x - car.pos.x, d.z - car.pos.z) }); }
    hud.markers(list, camera); hud.minimap(car, g.targets, town.depots, traffic.list, elves.active);
    const t = aim(); hud.hint(g.sack < 1 ? 'Out of presents. Follow the green marker to restock.' : save.night === 1 && g.done < 3 ? (t ? (t.lock >= 0.98 ? (isTouch ? 'Locked. Tap Throw!' : 'Locked. Press E or click to throw!') : 'Hold steady while the ring fills') : 'Drive towards a glowing chimney') : '');
  } else { const L = (z) => `${clamp(z / LEN, 0, 1) * 100}%`; $('fill').style.width = $('pin').style.left = L(car.pos.z); $('chaser').style.left = L(mountain.front); $('clock').textContent = `${Math.max(0, Math.round(LEN - car.pos.z))} m to home`; $('clock').classList.toggle('low', g.gap < 35 && g.phase === 'mountain'); }
}
function step(dt) {
  g.t += dt; const active = g.live || g.phase === 'ending';
  for (const t of timers) t.s -= dt; const due = timers.filter((t) => t.s <= 0); timers = timers.filter((t) => t.s > 0); due.forEach((t) => t.fn());
  if (active) { readInput(); common(dt); if (world === town) stepTown(dt); else stepMountain(dt); stepShots(dt); } else { car.animate(dt, world, { gas: 0 }); if (world === town) traffic.update(dt, null); car.model.gifts.forEach((m) => { m.visible = true; }); }
  const px = innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360)) * renderer.getPixelRatio();
  if (world === town) town.update(dt, px); else mountain.update(dt, px, g.phase !== 'result' ? puffs : null);
  beamMat.uniforms.t.value = g.t; puffs.update(dt, px); sparks.update(dt, px); [...skids, ...trails].forEach((r) => r.update(dt));
  SH.cam.copy(camera.position); lamps.update(dt, world, car.pos.x + Math.sin(car.yaw) * 6, car.pos.z + Math.cos(car.yaw) * 6, tier > 1);
  updateCamera(dt); snow.update(g.t, camera, px); sky.update(g.t, g.dawn, car.pos);
  snow.u.tint.value.setRGB(lerp(0.75, 1, g.dawn), lerp(0.83, 0.86, g.dawn), lerp(1, 0.86, g.dawn));
  if (active && !$('hud').hidden) updateHud(dt);
  lens.uniforms.blur.value = damp(lens.uniforms.blur.value, active ? clamp((car.speed - 24) / 40, 0, 0.5) + (car.boosting ? 0.5 : 0) : 0, 5, dt);
  audio.engine(car.speed, input.gas > 0, car.boosting, car.grounded && car.drifting ? clamp(Math.abs(car.slip) * 1.6, 0, 1) : 0, active && g.phase !== 'result', world === mountain && active ? clamp(1.1 - (g.gap ?? 90) / 130, 0.1, 1) : 0);
  if (g.phase === 'town') audio.setSong('town', g.time < 15 ? 146 : 116 + g.done);
}
// Rear-view mirror for the avalanche run, drawn as a small second view.
const mirrorCam = new THREE.PerspectiveCamera(48, 3, 1.5, 500);
const HIDE = [town.groundMesh, snow.points, puffs.points, ...skids.map((r) => r.mesh)], PX = [town.bulbs.u.px, town.smoke.material.uniforms.px, sparks.u.px];
function render() {
  const mirror = tier > 2 && world === town; REFL.on.value = 0; if (mirror) { reflection.render(renderer, scene, camera, HIDE, PX); REFL.on.value = 1; }
  atmos.shafts = tier > 1 ? smooth(0.42, 0.95, g.dawn) * 0.42 : 0; lens.uniforms.t.value = g.t % 10;
  composer.render(); const on = g.phase === 'mountain' && g.freeze <= 0.5; $('mirror').hidden = !on; if (!on) return;
  const r = $('mirror').getBoundingClientRect(), b = 4, x = r.left + b, w = r.width - b * 2, h = r.height - b * 2, y = innerHeight - r.bottom + b;
  mirrorCam.aspect = w / h; mirrorCam.updateProjectionMatrix(); mirrorCam.position.set(car.pos.x, car.pos.y + 3.2, car.pos.z); mirrorCam.lookAt(car.pos.x - Math.sin(car.yaw) * 10, car.pos.y + 4.2, car.pos.z - Math.cos(car.yaw) * 10);
  renderer.setRenderTarget(null); renderer.setScissorTest(true); renderer.setScissor(x, y, w, h); renderer.setViewport(x, y, w, h); renderer.shadowMap.autoUpdate = false; car.group.visible = snow.points.visible = puffs.points.visible = false;
  renderer.render(scene, mirrorCam);
  car.group.visible = snow.points.visible = puffs.points.visible = true; renderer.shadowMap.autoUpdate = true; renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
}

// ---------- loop, with automatic resolution scaling ----------
let last = performance.now(), slowF = 0, fastF = 0, climbs = 2;
function loop(now) {
  requestAnimationFrame(loop); if (g.manual) return; const raw = (now - last) / 1000; last = now;
  if (raw < 1 / 12 && !document.hidden) { if (raw > 1 / 42) { slowF++; fastF = 0; } else if (raw < 1 / 56) { fastF++; slowF = Math.max(0, slowF - 0.5); } if (save.gfx === 'auto') { if (slowF > 50 && gfxStep < STEPS.length - 1) { setGfx(gfxStep + 1); slowF = 0; } if (fastF > 1500 && gfxStep > 0 && climbs > 0) { climbs--; setGfx(gfxStep - 1); fastF = 0; } } }
  if (!g.paused) step(Math.min(raw, 1 / 25)); render();
}
toTitle(); requestAnimationFrame(loop);
if (import.meta.env.DEV) window.__game = { g, car, town, mountain, elves, traffic, save, step, render, startRun, startMountain, throwGift, toTitle, aim, renderer, THREE, camera, setWorld, hud, sky, quality: () => [tier, quality], setGfx, atmos, lens, bloom, lamps };
if (import.meta.env.DEV) import('./dev-bot.js').then((m) => { Object.assign(window.__game, m); });
