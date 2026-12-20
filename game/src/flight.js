// flight.js — helicopter flight model and mission rules. Collective, cyclic
// pitch/roll, yaw pedals, wind and gusts, ground effect, winch rescues,
// pad landings scored on gentleness, fuel and hull that make each sortie a
// set of decisions. Pure logic: no canvas, so Node can fly it headlessly.
import { CREWS, MISSIONS, STATIONS, WORLD, clamp, terrainHeight, wrapAngle } from './world.js';

export function newSortie(missionIndex) {
  const m = MISSIONS[missionIndex];
  const home = STATIONS[0];
  return {
    mission: m, missionIndex,
    // Aircraft state.
    x: home.x, z: home.z, y: home.bench + 2.2,
    heading: 0.5, pitch: 0, roll: 0,
    vx: 0, vz: 0, vy: 0, collective: 0,
    onGround: true, rotor: 0, spotlight: m.sky === 'night',
    // Mission state.
    fuel: m.fuel, hull: 100, time: 0, score: 0,
    crews: m.crews.map(i => ({ ...CREWS[i], state: 'waiting', hoist: 0 })),
    aboard: 0, delivered: 0, combo: 0, comboTimer: 0, bestCombo: 0,
    nearMissArmed: true, message: '', messageTimer: 0,
    phase: 'flying', // flying | landed-home | crashed | ditched | out-of-fuel
    landingGrade: '', events: [],
  };
}

function say(s, text) { s.message = text; s.messageTimer = 3.2; s.events.push(text); }

// input: { collective:-1..1, pitch:-1..1, roll:-1..1, yaw:-1..1, brake, hoist }
export function stepFlight(s, input, dt) {
  if (s.phase !== 'flying') return;
  const m = s.mission;
  s.time += dt;
  s.messageTimer = Math.max(0, s.messageTimer - dt);
  s.comboTimer -= dt;
  if (s.comboTimer <= 0) s.combo = 0;

  // Rotor spool: the disc needs a moment before it will lift you.
  const wantRotor = s.fuel > 0 ? 1 : 0;
  s.rotor += clamp(wantRotor - s.rotor, -dt * 0.25, dt * 0.45);

  // Collective -> vertical thrust against gravity, softened by ground effect.
  const groundY = terrainHeight(s.x, s.z);
  const agl = s.y - groundY;
  const groundEffect = agl < 14 ? s.rotor * 0.014 * (1 - agl / 14) : 0;
  const lift = s.rotor * (0.52 + input.collective * 0.62) + groundEffect;
  s.vy += (lift - 0.52) * 19 * dt;
  s.vy *= Math.exp(-dt * 1.15); // vertical damping: a heli settles, not bounces

  // Cyclic tilts the disc; tilt becomes horizontal acceleration.
  const targetPitch = input.pitch * 0.42;
  const targetRoll = input.roll * 0.5;
  s.pitch += (targetPitch - s.pitch) * Math.min(1, dt * 3.2);
  s.roll += (targetRoll - s.roll) * Math.min(1, dt * 3.6);
  s.heading = wrapAngle(s.heading + input.yaw * dt * (s.onGround ? 0.25 : 0.85));

  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const rx = fz, rz = -fx;
  const thrust = s.rotor * 26;
  s.vx += (fx * Math.sin(s.pitch) + rx * Math.sin(s.roll)) * thrust * dt;
  s.vz += (fz * Math.sin(s.pitch) + rz * Math.sin(s.roll)) * thrust * dt;

  // Wind, gusts, and airframe drag. Hover brake dumps speed fast.
  const gust = Math.sin(s.time * 0.9 + s.x * 0.001) * m.gust;
  s.vx += (m.wind.x + gust) * dt * (s.onGround ? 0 : 0.35);
  s.vz += (m.wind.z + gust * 0.6) * dt * (s.onGround ? 0 : 0.35);
  const drag = input.brake ? 1.6 : 0.22;
  s.vx *= Math.exp(-dt * drag);
  s.vz *= Math.exp(-dt * drag);

  s.x += s.vx * dt;
  s.z += s.vz * dt;
  s.y += s.vy * dt;
  s.x = clamp(s.x, -WORLD.bound, WORLD.bound);
  s.z = clamp(s.z, -WORLD.bound, WORLD.bound);
  s.y = Math.min(s.y, 620);

  // Fuel burns with collective; a heavy cabin burns more.
  if (s.rotor > 0.4 && !s.onGround) {
    const hadFuel = s.fuel > 0;
    s.fuel = Math.max(0, s.fuel - dt * (0.125 + Math.max(0, input.collective) * 0.10 + s.aboard * 0.016));
    if (hadFuel && s.fuel <= 0) say(s, 'Fuel exhausted — autorotate to a flat spot!');
  }

  const speed = Math.hypot(s.vx, s.vz);
  const wasGround = s.onGround;
  s.onGround = false;

  // Ground contact: pad, snow bench, slope, or water.
  const floor = groundY + 2.2;
  if (s.y <= floor) {
    s.y = floor;
    const pad = nearestPad(s.x, s.z);
    if (groundY < 1.5) {
      s.phase = 'ditched'; s.hull = Math.min(s.hull, 25);
      say(s, 'Ditched in the fjord. The crew boat is coming.');
    } else if (!wasGround && (s.vy < -7.5 || speed > 16)) {
      s.hull -= s.vy < -11 || speed > 24 ? 100 : 38;
      s.vy = 0; s.vx *= 0.4; s.vz *= 0.4;
      if (s.hull <= 0) { s.phase = 'crashed'; say(s, 'Hard arrival — airframe written off.'); }
      else say(s, 'Heavy landing! Hull damaged.');
      s.onGround = true;
    } else {
      if (!wasGround && s.vy < -2.5) say(s, pad ? 'Firm touchdown on the pad.' : 'Touchdown on the snow.');
      s.vy = Math.max(0, s.vy);
      s.vx *= Math.exp(-dt * 4); s.vz *= Math.exp(-dt * 4);
      s.onGround = true;
      if (pad && s.aboard > 0 && speed < 3) deliver(s, pad);
      if (pad && pad.id === 'home' && s.delivered >= s.crews.length) finishHome(s);
    }
  }

  // Winch rescue: hold a low, slow hover over a waiting crew.
  for (const c of s.crews) {
    if (c.state !== 'waiting') continue;
    const d = Math.hypot(s.x - c.x, s.z - c.z);
    const hoverAgl = s.y - terrainHeight(c.x, c.z);
    const steady = d < 34 && hoverAgl > 9 && hoverAgl < 42 && speed < 7 && !s.onGround;
    if (steady && (input.hoist || c.hoist > 0)) {
      c.hoist += dt / 3.4;
      if (c.hoist >= 1) {
        c.state = 'aboard'; s.aboard++;
        bumpCombo(s, 300, `Winched up: ${c.name}`);
      }
    } else if (c.hoist > 0) {
      c.hoist = Math.max(0, c.hoist - dt * 0.5);
      if (steady) say(s, 'Hold the hover — winch running…');
    }
  }

  // Near-miss ridge flying feeds the combo: low, fast, close to rock.
  if (!s.onGround && agl > 4 && agl < 20 && speed > 26 && groundY > 70 && s.nearMissArmed) {
    s.nearMissArmed = false;
    bumpCombo(s, 120, 'Ridge skim! Near-miss bonus');
  }
  if (agl > 46) s.nearMissArmed = true;

  if (s.time > m.timeLimit && s.phase === 'flying') {
    say(s, 'Weather window closed — the light is gone.');
    s.phase = 'crashed';
  }
}

function bumpCombo(s, base, label) {
  s.combo++;
  s.bestCombo = Math.max(s.bestCombo, s.combo);
  s.comboTimer = 14;
  const gained = base + (s.combo - 1) * 60;
  s.score += gained;
  say(s, `${label}  +${gained}${s.combo > 1 ? `  (combo ×${s.combo})` : ''}`);
}

export function nearestPad(x, z) {
  for (const st of STATIONS) {
    if (Math.hypot(x - st.x, z - st.z) < WORLD.padRadius + 8) return st;
  }
  return null;
}

function deliver(s, pad) {
  const n = s.aboard;
  s.delivered += n;
  s.aboard = 0;
  s.fuel = Math.min(100, s.fuel + 16); // hot refuel on the pad
  bumpCombo(s, 400 * n, `Delivered ${n} crew${n > 1 ? 's' : ''} to ${pad.name}`);
}

function finishHome(s) {
  s.phase = 'landed-home';
  const timeBonus = Math.max(0, Math.round((s.mission.timeLimit - s.time) * 2));
  const fuelBonus = Math.round(s.fuel * 6);
  const hullBonus = Math.round(s.hull * 4);
  s.score += timeBonus + fuelBonus + hullBonus;
  s.landingGrade =
    s.hull >= 95 && s.bestCombo >= 3 ? 'S — textbook polar flying' :
    s.hull >= 80 ? 'A — everyone home, shipshape' :
    s.hull >= 55 ? 'B — everyone home, some dents' : 'C — everyone home, barely';
  say(s, `All souls home. Grade ${s.landingGrade}`);
}

// Next objective for HUD/radar: nearest waiting crew, or home with a full cabin.
export function objective(s) {
  if (s.aboard >= 3 || (s.aboard > 0 && s.crews.every(c => c.state !== 'waiting'))) {
    const home = STATIONS[0];
    return { x: home.x, z: home.z, label: 'Return to Kittiwake pad', kind: 'pad' };
  }
  let best = null, bestD = 1e9;
  for (const c of s.crews) {
    if (c.state !== 'waiting') continue;
    const d = Math.hypot(s.x - c.x, s.z - c.z);
    if (d < bestD) { bestD = d; best = c; }
  }
  if (best) return { x: best.x, z: best.z, label: `Rescue: ${best.name}`, kind: 'crew' };
  const home = STATIONS[0];
  return { x: home.x, z: home.z, label: 'Return to Kittiwake pad', kind: 'pad' };
}

export function airspeedKnots(s) { return Math.hypot(s.vx, s.vz) * 1.94; }
export function headingDeg(s) {
  return ((Math.atan2(Math.sin(s.heading), Math.cos(s.heading)) * 180 / Math.PI) + 360) % 360;
}

// Autopilot used by the self-test (and the title-screen demo flight): steers
// to the objective, hovers to winch, returns and lands. Returns an input.
export function autopilot(s) {
  const obj = objective(s);
  const dx = obj.x - s.x, dz = obj.z - s.z;
  const dist = Math.hypot(dx, dz);
  const desired = Math.atan2(dx, dz);
  const err = wrapAngle(desired - s.heading);
  const groundY = terrainHeight(s.x, s.z);
  const targetGroundY = terrainHeight(obj.x, obj.z);
  const cruiseY = Math.max(groundY, targetGroundY) + (dist > 220 ? 95 : 30);
  let targetY = cruiseY;
  let hoist = false;
  if (obj.kind === 'crew' && dist < 60) { targetY = targetGroundY + 24; hoist = dist < 34; }
  if (obj.kind === 'pad' && dist < 90) targetY = targetGroundY + 2.2 + Math.max(0, dist - 30) * 0.32;
  const vyWant = clamp((targetY - s.y) * 0.13, -3.8, 5.5);
  // Final-descent bias so ground effect never leaves us hovering a metre up.
  const descentBias = obj.kind === 'pad' && dist < 42 && s.y < targetY + 9 ? -0.24 : 0;
  const collective = clamp((vyWant - s.vy) * 0.30 + descentBias, -1, 1);
  const speedWant = obj.kind === 'crew' && dist < 90 ? clamp(dist * 0.16, 0, 10)
    : obj.kind === 'pad' && dist < 140 ? clamp(dist * 0.14, 0, 11)
     : 44;
  // Velocity controller in body axes: this also cancels wind drift in the
  // hover, which a heading-only controller cannot do in the blizzard.
  const dirX = dist > 1 ? dx / dist : 0, dirZ = dist > 1 ? dz / dist : 0;
  const errVx = dirX * speedWant - s.vx;
  const errVz = dirZ * speedWant - s.vz;
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const rx = fz, rz = -fx;
  const accelF = errVx * fx + errVz * fz;
  const accelR = errVx * rx + errVz * rz;
  return {
    collective: s.onGround && s.rotor < 0.9 ? 0.4 : collective,
    pitch: clamp(accelF * 0.09, -0.85, 1),
    roll: clamp(accelR * 0.09, -0.9, 0.9),
    yaw: clamp(err * 1.2, -1, 1),
    brake: dist < 36 && Math.hypot(s.vx, s.vz) > 9,
    hoist,
  };
}
