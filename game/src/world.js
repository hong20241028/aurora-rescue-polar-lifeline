// world.js — the polar archipelago: analytic terrain, ice fjord, research
// stations with lit helipads, stranded crews to winch up, and three missions
// (dawn calm, blizzard relay, aurora night). Everything is deterministic so
// screenshots and the autopilot self-test always see the same world.

// World units are metres. x east, z north, y up. Heading 0 = north (+z).
export const WORLD = {
  bound: 2600,          // soft edge of the charted area
  seaLevel: 0,
  padRadius: 26,
};

// Smooth pseudo-noise from layered sines: cheap, endless, no tables.
function ridge(x, z) {
  return Math.sin(x * 0.0011 + Math.sin(z * 0.0007) * 2.1) *
         Math.cos(z * 0.0013 - Math.sin(x * 0.0009) * 1.7);
}

// Height of the ground at (x, z). A winding fjord channel runs north-south
// through the middle; snowfields rise to rock ridges east and west, and the
// station benches are flattened so a careful pilot can set down.
export function terrainHeight(x, z) {
  const channel = Math.abs(x - Math.sin(z * 0.00055) * 420); // fjord centreline
  const shore = smoothstep(240, 980, channel);               // 0 in water, 1 inland
  let h = -14 + shore * 46;
  h += Math.max(0, ridge(x, z)) * 150 * shore;
  h += Math.max(0, ridge(x * 2.7 + 900, z * 2.7 - 400)) * 42 * shore;
  h += Math.sin(x * 0.012) * Math.cos(z * 0.010) * 3.2 * shore; // sastrugi ripples
  // Flatten benches under every station pad.
  for (const s of STATIONS) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < 150) h = lerp(s.bench, h, smoothstep(46, 150, d));
  }
  return h;
}

export function isWater(x, z) { return terrainHeight(x, z) < 1.5; }

export function smoothstep(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export function lerp(a, b, t) { return a + (b - a) * t; }
export function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Three research stations, each with a helipad, hangar, mast and approach
// lights. The home pad is where every mission starts and ends.
export const STATIONS = [
  { id: 'home',   name: 'Kittiwake Station', x: -640, z: -980, bench: 34, hue: '#ffb454' },
  { id: 'north',  name: 'Vardø Relay',       x:  760, z:  420, bench: 58, hue: '#6ee7c8' },
  { id: 'fjord',  name: 'Isblink Camp',      x: -880, z: 1080, bench: 44, hue: '#8fc7ff' },
];

// Stranded crews: a flare, a tent, a name on the mission card. Positions sit
// on shore benches and ice so a low hover (not a landing) is the way in.
export const CREWS = [
  { name: 'Sled team · Ana & Bo',   x: -180, z: -420 },
  { name: 'Ice drill crew',         x:  330, z:   60 },
  { name: 'Weather hut pair',       x: -520, z:  560 },
  { name: 'Glacier surveyors',      x:  980, z:  980 },
  { name: 'Fishing boat crew',      x:   90, z: 1240 },
  { name: 'Aurora film unit',       x: -1180, z: -180 },
  { name: 'Fuel cache party',       x:  1240, z: -640 },
];

// Missions differ in light, weather, wind, fuel and how many souls are out.
export const MISSIONS = [
  {
    id: 'dawn', title: 'Mission 1 · Fjord Dawn Rescue',
    brief: 'First light, calm air. Winch 3 crews off the shore and bring them home.',
    crews: [0, 1, 2], wind: { x: 1.5, z: 0.5 }, gust: 0.6,
    fuel: 100, timeLimit: 480, sky: 'dawn', snow: 0.15, visibility: 1,
  },
  {
    id: 'blizzard', title: 'Mission 2 · Blizzard Relay',
    brief: 'A whiteout front is crossing the fjord. 4 crews, crosswind, lean fuel.',
    crews: [1, 3, 4, 5], wind: { x: -7, z: 3 }, gust: 3.4,
    fuel: 86, timeLimit: 600, sky: 'storm', snow: 1, visibility: 0.55,
  },
  {
    id: 'aurora', title: 'Mission 3 · Aurora Night Lift',
    brief: 'Full dark under the aurora. 5 crews, spotlight work, approach lights only.',
    crews: [0, 2, 3, 4, 6], wind: { x: 3, z: -2 }, gust: 1.6,
    fuel: 94, timeLimit: 720, sky: 'night', snow: 0.35, visibility: 0.8,
  },
];

// Deterministic scatter: pine clusters on low snow, icebergs in the fjord,
// pressure ridges on the sea ice. Seeded so every run matches.
export function scatter(seed, count, area) {
  let s = seed >>> 0;
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push({ x: (rnd() * 2 - 1) * area, z: (rnd() * 2 - 1) * area, r: rnd(), a: rnd() * Math.PI * 2 });
  }
  return out;
}
export const PINES = scatter(1234567, 420, 2400).filter(p => {
  const h = terrainHeight(p.x, p.z);
  return h > 6 && h < 95;
});
export const BERGS = scatter(7654321, 90, 2300).filter(p => terrainHeight(p.x, p.z) < 0);
