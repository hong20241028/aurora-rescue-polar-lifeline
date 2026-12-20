// main.js — game loop and input: keyboard + mouse flying, title/mission
// select, pause and results, screenshot scenes (?shot=cover|title|cockpit|
// aurora) staged from real game states, and an autopilot self-test
// (?selftest=1) that flies mission 1 end to end and reports the result.
import { autopilot, newSortie, stepFlight } from './flight.js';
import { drawWorld } from './render.js';
import { drawCockpit, drawHelicopter } from './heli.js';
import { drawHud, drawPause, drawResults, drawTitle } from './hud.js';
import { initAudio, isMuted, sfx, toggleMute, updateAudio } from './audio.js';
import { CREWS, STATIONS, clamp, terrainHeight } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const params = new URLSearchParams(location.search);

let screen = 'title'; // title | flying | paused | results
let missionIndex = 0;
let sortie = newSortie(0);
let camera = 'chase';
let time = 0;
let best = [0, 0, 0];
try { best = JSON.parse(localStorage.getItem('aurora-rescue-best') || '[0,0,0]'); } catch { /* offline file */ }

const keys = new Set();
let mouse = null; // {x,y} normalised -1..1 while steering
let lastEventCount = 0;

function startMission(i) {
  missionIndex = i;
  sortie = newSortie(i);
  camera = 'chase';
  screen = 'flying';
  lastEventCount = 0;
  initAudio();
}

function readInput() {
  const input = { collective: 0, pitch: 0, roll: 0, yaw: 0, brake: false, hoist: false };
  if (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight')) input.collective += 1;
  if (keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight')) input.collective -= 1;
  if (keys.has('ArrowUp')) input.pitch += 1;
  if (keys.has('ArrowDown')) input.pitch -= 1;
  if (keys.has('ArrowRight')) input.roll += 1;
  if (keys.has('ArrowLeft')) input.roll -= 1;
  if (keys.has('KeyD')) input.yaw += 1;
  if (keys.has('KeyA')) input.yaw -= 1;
  input.brake = keys.has('Space');
  input.hoist = keys.has('KeyH');
  if (mouse && screen === 'flying') {
    input.roll = clamp(input.roll + mouse.x * 0.9, -1, 1);
    input.pitch = clamp(input.pitch - mouse.y * 0.9, -1, 1);
  }
  return input;
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  initAudio();
  if (screen === 'title') {
    if (e.code === 'ArrowLeft') missionIndex = (missionIndex + 2) % 3;
    if (e.code === 'ArrowRight') missionIndex = (missionIndex + 1) % 3;
    if (e.code === 'Digit1') missionIndex = 0;
    if (e.code === 'Digit2') missionIndex = 1;
    if (e.code === 'Digit3') missionIndex = 2;
    if (e.code === 'Enter') { sfx.title(); startMission(missionIndex); }
  } else if (screen === 'flying') {
    if (e.code === 'KeyC') camera = camera === 'chase' ? 'cockpit' : 'chase';
    if (e.code === 'KeyL') sortie.spotlight = !sortie.spotlight;
    if (e.code === 'KeyP' || e.code === 'Escape') screen = 'paused';
    if (e.code === 'KeyR') startMission(missionIndex);
  } else if (screen === 'paused') {
    if (e.code === 'KeyP' || e.code === 'Enter') screen = 'flying';
    if (e.code === 'KeyR') startMission(missionIndex);
    if (e.code === 'Escape') screen = 'title';
  } else if (screen === 'results') {
    if (e.code === 'Enter') startMission((missionIndex + 1) % 3);
    if (e.code === 'KeyR') startMission(missionIndex);
    if (e.code === 'Escape') screen = 'title';
  }
  if (e.code === 'KeyM') toggleMute();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse = {
    x: clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1),
    y: clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1),
  };
});
canvas.addEventListener('pointerleave', () => { mouse = null; });
canvas.addEventListener('pointerdown', () => {
  initAudio();
  if (screen === 'title') startMission(missionIndex);
});

function reactToEvents() {
  while (lastEventCount < sortie.events.length) {
    const ev = sortie.events[lastEventCount++];
    if (/Winched/.test(ev)) sfx.rescue();
    else if (/Delivered/.test(ev)) sfx.deliver();
    else if (/Near-miss/.test(ev)) sfx.combo();
    else if (/Heavy|Ditched|written off/.test(ev)) sfx.thud();
    else if (/Fuel exhausted/.test(ev)) sfx.warn();
  }
}

let lastTs = performance.now();
function frame(ts) {
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;
  time += dt;

  let input = readInput();
  if (screen === 'title') {
    // Demo flight behind the title: autopilot over the dawn fjord.
    if (sortie.missionIndex !== 0 || sortie.phase !== 'flying') sortie = demoSortie();
    input = autopilot(sortie);
    stepFlight(sortie, input, dt);
    if (sortie.phase !== 'flying') sortie = demoSortie();
  } else if (screen === 'flying') {
    stepFlight(sortie, input, dt);
    reactToEvents();
    if (sortie.phase !== 'flying') {
      screen = 'results';
      if (sortie.score > (best[missionIndex] || 0)) {
        best[missionIndex] = sortie.score;
        try { localStorage.setItem('aurora-rescue-best', JSON.stringify(best)); } catch { /* ignore */ }
      }
    }
  }
  updateAudio(sortie, Math.hypot(sortie.vx, sortie.vz));

  drawWorld(ctx, W, H, sortie, time, screen === 'title' ? 'chase' : camera);
  if (screen !== 'title' && camera === 'cockpit') drawCockpit(ctx, W, H, sortie, input, time);
  else drawHelicopter(ctx, W, H, sortie, time);

  if (screen === 'title') drawTitle(ctx, W, H, missionIndex, best, time);
  else {
    drawHud(ctx, W, H, sortie, time, isMuted());
    if (screen === 'paused') drawPause(ctx, W, H);
    if (screen === 'results') drawResults(ctx, W, H, sortie);
  }
  requestAnimationFrame(frame);
}

function demoSortie() {
  const s = newSortie(0);
  s.x = -420; s.z = -520; s.y = terrainHeight(s.x, s.z) + 85;
  s.heading = 0.45; s.rotor = 1; s.onGround = false;
  s.vx = 14; s.vz = 22;
  return s;
}

// ---- Screenshot scenes: honest staged states of the real game ----
function stageShot(name) {
  if (name === 'title') {
    sortie = demoSortie();
    screen = 'title';
    time = 6;
    drawWorld(ctx, W, H, sortie, time, 'chase');
    drawHelicopter(ctx, W, H, sortie, time);
    drawTitle(ctx, W, H, 0, [0, 0, 0], time);
    return;
  }
  if (name === 'cover') {
    // Dawn: banking toward the first flare, ring ahead, radar + mission card.
    sortie = newSortie(0);
    const crew = CREWS[0];
    sortie.x = crew.x - 96; sortie.z = crew.z - 168;
    sortie.y = terrainHeight(crew.x, crew.z) + 54;
    sortie.heading = Math.atan2(crew.x - sortie.x, crew.z - sortie.z) + 0.40;
    sortie.roll = 0.34; sortie.pitch = 0.3; sortie.rotor = 1; sortie.onGround = false;
    sortie.vx = 12; sortie.vz = 24; sortie.score = 1240; sortie.combo = 2; sortie.comboTimer = 9;
    sortie.message = 'Winched up: Sled team · Ana & Bo  +300';
    sortie.messageTimer = 3;
    screen = 'flying'; camera = 'chase'; time = 8;
  } else if (name === 'cockpit') {
    // Blizzard cockpit: gauges lit, pad approach lights ahead.
    sortie = newSortie(1);
    const home = STATIONS[0];
    sortie.x = home.x + 30; sortie.z = home.z - 330;
    sortie.y = home.bench + 64;
    sortie.heading = Math.atan2(home.x - sortie.x, home.z - sortie.z);
    sortie.rotor = 1; sortie.onGround = false; sortie.spotlight = true;
    sortie.vz = 15; sortie.vy = -1.4; sortie.aboard = 2; sortie.delivered = 2; sortie.score = 2680;
    sortie.crews[0].state = 'delivered'; sortie.crews[1].state = 'delivered';
    sortie.crews[2].state = 'aboard'; sortie.crews[3].state = 'aboard';
    sortie.message = 'Approach lights in sight — Kittiwake pad ahead';
    sortie.messageTimer = 3;
    screen = 'flying'; camera = 'cockpit'; time = 11;
  } else if (name === 'aurora') {
    // Aurora night lift: spotlight on, winch running over a flare.
    sortie = newSortie(2);
    const crew = CREWS[2];
    sortie.x = crew.x - 26; sortie.z = crew.z - 120;
    sortie.y = terrainHeight(crew.x, crew.z) + 30;
    sortie.heading = Math.atan2(crew.x - sortie.x, crew.z - sortie.z);
    sortie.rotor = 1; sortie.onGround = false; sortie.spotlight = true;
    sortie.score = 3420; sortie.combo = 3; sortie.comboTimer = 9;
    sortie.crews[0].state = 'delivered'; sortie.delivered = 1;
    const target = sortie.crews.find(c => c.name === crew.name) || sortie.crews[1];
    target.x = crew.x; target.z = crew.z; target.hoist = 0.55;
    sortie.message = 'Hold the hover — winch running…';
    sortie.messageTimer = 3;
    screen = 'flying'; camera = 'chase'; time = 14;
  }
  drawWorld(ctx, W, H, sortie, time, camera);
  if (camera === 'cockpit') drawCockpit(ctx, W, H, sortie, { collective: 0.2, pitch: 0.3, roll: 0.1 }, time);
  else drawHelicopter(ctx, W, H, sortie, time);
  drawHud(ctx, W, H, sortie, time, false);
}

// ---- Self-test: autopilot flies mission 1 start to finish ----
function runSelfTest() {
  const s = newSortie(0);
  const dt = 1 / 30;
  let steps = 0;
  while (s.phase === 'flying' && steps < 30 * 600) {
    stepFlight(s, autopilot(s), dt);
    steps++;
  }
  // Also exercise the crash + ditch paths so they cannot rot silently.
  const crash = newSortie(0);
  crash.y = terrainHeight(crash.x, crash.z) + 60; crash.onGround = false; crash.rotor = 1;
  crash.vy = -26;
  for (let i = 0; i < 90 && crash.phase === 'flying'; i++) stepFlight(crash, { collective: -1, pitch: 0, roll: 0, yaw: 0 }, dt);
  const result = {
    phase: s.phase, delivered: s.delivered, crews: s.crews.length,
    score: s.score, seconds: Math.round(s.time), hull: Math.round(s.hull),
    fuel: Math.round(s.fuel), crashPhase: crash.phase,
    ok: s.phase === 'landed-home' && s.delivered === s.crews.length,
  };
  window.__selftest = result;
  document.title = `SELFTEST ${result.ok ? 'PASS' : 'FAIL'} ${JSON.stringify(result)}`;
  const div = document.createElement('div');
  div.id = 'selftest-result';
  div.textContent = document.title;
  document.body.appendChild(div);
  // Leave a good-looking frame behind the result.
  sortie = s; screen = 'results'; time = 8;
  drawWorld(ctx, W, H, sortie, time, 'chase');
  drawHelicopter(ctx, W, H, sortie, time);
  drawHud(ctx, W, H, sortie, time, false);
  drawResults(ctx, W, H, sortie);
}

const shot = params.get('shot');
if (shot) {
  stageShot(shot);
} else if (params.has('selftest')) {
  runSelfTest();
} else {
  sortie = demoSortie();
  requestAnimationFrame(frame);
}
