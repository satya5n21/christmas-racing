// Stars, nightly challenges, missions and unlocks. Data and rules only, no drawing.
export const PAINTS = [
  { name: 'Red', c: 0xc4141f }, { name: 'Green', c: 0x0f6b3c }, { name: 'Blue', c: 0x1746a8 }, { name: 'Black', c: 0x1b1d26 }, { name: 'Amber', c: 0xd98a12 }, { name: 'White', c: 0xe9edf5 },
  { name: 'Candy cane', c: 0xf2f2f6, pattern: 1, stars: 4 }, { name: 'Gold', c: 0xe0a018, metal: 1, stars: 10 },
];
export const CARS = [
  { id: 'rudolph', name: 'Rudolph', desc: 'The all-rounder', stars: 0, scale: [1, 1, 1], lift: 0, wheel: 1, wide: 1, stat: {} },
  { id: 'blitzen', name: 'Blitzen', desc: 'Low racer. Faster, but slides more', stars: 6, scale: [1.07, 0.84, 1.06], lift: -0.01, wheel: 0.98, wide: 1.09, stat: { top: 3.5, acc: 3, grip: -0.12 } },
  { id: 'yeti', name: 'Yeti', desc: 'Monster truck. Carries 2 more gifts and shrugs off hits', stars: 13, scale: [1.06, 1.05, 1], lift: 0.42, wheel: 1.5, wide: 1.2, stat: { top: -1.5, grip: 0.15 }, sack: 2, tough: true },
];
export const HORNS = [{ id: 'jingle', name: 'Jingle bells', cost: 0 }, { id: 'train', name: 'Polar train', cost: 60 }, { id: 'fanfare', name: 'Fanfare', cost: 90 }];
export const TRAILS = [{ id: 'red', name: 'Tail red', cost: 0, c: [1.6, 0.08, 0.13] }, { id: 'ice', name: 'Ice blue', cost: 50, c: [0.15, 0.8, 1.9] }, { id: 'gold', name: 'Stardust', cost: 80, c: [1.9, 1.1, 0.2] }, { id: 'rainbow', name: 'Rainbow', cost: 150, c: null }];

const CH = [
  { k: 'drift', n: 2, t: (n) => `Land ${n} throws while drifting` }, { k: 'trick', n: 3, t: (n) => `Land ${n} air tricks` }, { k: 'elf', n: 3, t: (n) => `Take out ${n} elves` },
  { k: 'near', n: 6, t: (n) => `Get ${n} near misses` }, { k: 'snowman', n: 8, t: (n) => `Smash ${n} snowmen` }, { k: 'perfect', n: 8, t: (n) => `Make ${n} perfect throws` }, { k: 'turbo', n: 10, t: (n) => `Fire ${n} drift turbos` },
];
export const challenge = (night) => { const c = CH[(night - 1) % CH.length], n = c.n + Math.floor((night - 1) / CH.length) * Math.ceil(c.n / 2); return { k: c.k, n, text: c.t(n) }; };
export const scoreGoal = (night) => Math.min(60000, 20000 + (night - 1) * 5000);
// Bit 1: made it home. Bit 2: score goal. Bit 4: challenge. Stars only count on a night you survive.
export const earned = (night, win, score, st) => (win ? 1 | (score >= scoreGoal(night) ? 2 : 0) | (st[challenge(night).k] >= challenge(night).n ? 4 : 0) : 0);
export const bits = (m = 0) => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1);
export const totalStars = (save) => Object.values(save.stars).reduce((a, m) => a + bits(m), 0);

const POOL = {
  deliver: { n: 15, r: 30, t: (n) => `Deliver ${n} gifts` }, drift: { n: 5, r: 35, t: (n) => `Land ${n} drift throws` }, trick: { n: 8, r: 35, t: (n) => `Land ${n} air tricks` },
  near: { n: 12, r: 30, t: (n) => `Get ${n} near misses` }, elf: { n: 6, r: 35, t: (n) => `Take out ${n} elves` }, snowman: { n: 15, r: 25, t: (n) => `Smash ${n} snowmen` },
  cookie: { n: 80, r: 25, t: (n) => `Collect ${n} cookies` }, turbo: { n: 20, r: 30, t: (n) => `Fire ${n} drift turbos` }, item: { n: 8, r: 25, t: (n) => `Use ${n} pickups` },
};
const ORDER = ['deliver', 'turbo', 'snowman', 'trick', 'elf', 'near', 'drift', 'cookie', 'item'];
export const mission = (m) => { const p = POOL[m.k], n = Math.round(p.n * (1 + m.lv * 0.6)); return { text: p.t(n), n, reward: p.r + m.lv * 15, have: Math.min(m.have, n) }; };
export function initMissions(save) {
  if (!Array.isArray(save.missions)) save.missions = []; save.missions = save.missions.filter((m) => m && POOL[m.k]);
  while (save.missions.length < 3) { const i = save.next++; const k = ORDER[i % ORDER.length]; if (!save.missions.some((m) => m.k === k)) save.missions.push({ k, lv: Math.floor(i / ORDER.length), have: 0 }); }
}
// Adds progress; returns the missions finished by it, already paid and replaced.
export function advance(save, k, n = 1) {
  const out = []; for (const m of save.missions) if (m.k === k) { m.have += n; const v = mission(m); if (m.have >= v.n) out.push([m, v]); }
  for (const [m, v] of out) { save.cookies += v.reward; save.missions.splice(save.missions.indexOf(m), 1); initMissions(save); }
  return out.map(([, v]) => v);
}
