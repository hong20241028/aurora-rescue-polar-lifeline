// heli.js — the rescue helicopter itself: a detailed chase-view airframe
// (fuselage, glasshouse, tail boom, spinning main + tail rotors, skids,
// winch arm, searchlight cone, nav lights) and a lit cockpit with working
// gauges for the pilot's-eye camera.
import { airspeedKnots, headingDeg } from './flight.js';
import { clamp, terrainHeight } from './world.js';

// Chase view: the aircraft sits low-centre, banked and pitched with the
// flight model, rotor disc blurred, downwash ring on the snow when low.
export function drawHelicopter(ctx, W, H, s, time) {
  const cx = W / 2, cy = H * 0.62;
  const agl = s.y - terrainHeight(s.x, s.z);
  // Downwash: expanding rings + blown snow when close to the surface.
  if (!s.onGround && agl < 34 && s.rotor > 0.5) {
    const strength = 1 - agl / 34;
    for (let i = 0; i < 3; i++) {
      const r = ((time * 130 + i * 70) % 210) + 40;
      ctx.strokeStyle = `rgba(245,250,255,${(0.30 * strength * (1 - r / 260)).toFixed(3)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 92 + agl * 1.1, r * 1.5, r * 0.34, 0, 0, 7);
      ctx.stroke();
    }
  }
  // Searchlight cone at night / in the storm.
  if (s.spotlight) {
    const grad = ctx.createLinearGradient(cx, cy, cx, cy + 330);
    grad.addColorStop(0, 'rgba(255,244,200,.34)');
    grad.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 26);
    ctx.lineTo(cx + 12, cy + 26);
    ctx.lineTo(cx + 150, cy + 340);
    ctx.lineTo(cx - 150, cy + 340);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,214,.30)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 338, 150, 34, 0, 0, 7);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(s.roll * 0.55);
  const bob = Math.sin(time * 9) * 1.6 * s.rotor;
  ctx.translate(0, bob + s.pitch * 26);

  // Tail boom + fin + tail rotor (behind the cabin from chase view).
  ctx.fillStyle = '#c73e2e';
  ctx.beginPath();
  ctx.moveTo(-13, -6); ctx.lineTo(13, -6); ctx.lineTo(7, 58); ctx.lineTo(-7, 58);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(-7, 34, 14, 9);
  ctx.fillStyle = '#a93224';
  ctx.beginPath();
  ctx.moveTo(-4, 52); ctx.lineTo(4, 52); ctx.lineTo(15, 86); ctx.lineTo(-15, 86);
  ctx.closePath(); ctx.fill();
  // Horizontal stabiliser spanning the boom, tips in rescue yellow.
  ctx.fillStyle = '#c73e2e';
  ctx.beginPath();
  ctx.moveTo(-46, 62); ctx.lineTo(46, 62); ctx.lineTo(38, 72); ctx.lineTo(-38, 72);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffb454';
  ctx.fillRect(-46, 62, 10, 8); ctx.fillRect(36, 62, 10, 8);
  // Tail rotor blur.
  ctx.save();
  ctx.translate(16, 66);
  ctx.fillStyle = 'rgba(30,40,55,.28)';
  ctx.beginPath(); ctx.ellipse(0, 0, 5, 24, 0, 0, 7); ctx.fill();
  ctx.rotate(time * 42 * s.rotor);
  ctx.fillStyle = 'rgba(25,34,48,.85)';
  ctx.fillRect(-2, -23, 4, 46);
  ctx.restore();

  // Fuselage: rounded cabin, rescue-red over white, cheatline stripe.
  const body = ctx.createLinearGradient(-58, 0, 58, 0);
  body.addColorStop(0, '#8f2a1e');
  body.addColorStop(0.32, '#d94a34');
  body.addColorStop(0.52, '#f06a4e');
  body.addColorStop(0.72, '#d94a34');
  body.addColorStop(1, '#8f2a1e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-52, 30);
  ctx.quadraticCurveTo(-60, -26, -34, -44);
  ctx.quadraticCurveTo(0, -56, 34, -44);
  ctx.quadraticCurveTo(60, -26, 52, 30);
  ctx.quadraticCurveTo(30, 48, 0, 48);
  ctx.quadraticCurveTo(-30, 48, -52, 30);
  ctx.closePath(); ctx.fill();
  // White belly + stripe.
  ctx.fillStyle = '#eef3f8';
  ctx.beginPath();
  ctx.moveTo(-52, 24);
  ctx.quadraticCurveTo(0, 40, 52, 24);
  ctx.quadraticCurveTo(44, 44, 0, 48);
  ctx.quadraticCurveTo(-44, 44, -52, 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffb454';
  ctx.fillRect(-54, 14, 108, 6);
  // Rear cabin (chase camera sits behind the aircraft): clamshell doors with
  // small windows, hinges, handles and a rescue hoist fairing on the right.
  const rear = ctx.createLinearGradient(-42, -46, 42, 14);
  rear.addColorStop(0, '#e85a41');
  rear.addColorStop(0.5, '#f2765c');
  rear.addColorStop(1, '#d94a34');
  ctx.fillStyle = rear;
  ctx.beginPath();
  ctx.moveTo(-38, 10);
  ctx.quadraticCurveTo(-42, -34, -18, -43);
  ctx.lineTo(18, -43);
  ctx.quadraticCurveTo(42, -34, 38, 10);
  ctx.quadraticCurveTo(0, 18, -38, 10);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,24,16,.65)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, -43); ctx.lineTo(0, 14); ctx.stroke();
  for (const wx of [-20, 20]) {
    const win = ctx.createLinearGradient(wx - 11, -34, wx + 11, -8);
    win.addColorStop(0, '#a8d8f2'); win.addColorStop(1, '#2c5a7e');
    ctx.fillStyle = win;
    ctx.beginPath(); ctx.roundRect(wx - 11, -34, 22, 24, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(20,34,50,.8)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(wx - 7, -30); ctx.lineTo(wx + 3, -14); ctx.stroke();
  }
  ctx.fillStyle = '#31465e';
  ctx.beginPath(); ctx.roundRect(-9, 2, 6, 3.4, 1.7); ctx.fill();
  ctx.beginPath(); ctx.roundRect(3, 2, 6, 3.4, 1.7); ctx.fill();
  // Side windows, door outline, RESCUE lettering, winch arm.
  ctx.fillStyle = 'rgba(24,52,78,.9)';
  ctx.beginPath(); ctx.roundRect(-52, -16, 11, 20, 4); ctx.fill();
  ctx.beginPath(); ctx.roundRect(41, -16, 11, 20, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(90,24,16,.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-34, -2, 26, 34, 5); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(8, -2, 26, 34, 5); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RESCUE', 0, 40);
  ctx.strokeStyle = '#31465e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(48, -20); ctx.lineTo(72, -30); ctx.stroke();
  ctx.fillStyle = '#ffb454';
  ctx.beginPath(); ctx.arc(72, -30, 5, 0, 7); ctx.fill();
  // Engine deck, exhausts, mast.
  ctx.fillStyle = '#31465e';
  ctx.beginPath(); ctx.roundRect(-26, -58, 52, 16, 7); ctx.fill();
  ctx.fillStyle = '#1c2c40';
  ctx.beginPath(); ctx.roundRect(-30, -54, 12, 9, 4); ctx.fill();
  ctx.beginPath(); ctx.roundRect(18, -54, 12, 9, 4); ctx.fill();
  ctx.fillRect(-4, -72, 8, 16);
  // Skids.
  ctx.strokeStyle = '#22364e'; ctx.lineWidth = 5;
  for (const sx of [-40, 40]) {
    ctx.beginPath();
    ctx.moveTo(sx, 44); ctx.lineTo(sx * 1.12, 72);
    ctx.moveTo(sx * 1.28, 76); ctx.lineTo(sx * 0.72, 76);
    ctx.quadraticCurveTo(sx * 0.6, 76, sx * 0.62, 68);
    ctx.stroke();
  }
  // Nav lights: red left, green right, white strobe.
  const strobe = (time % 1.1) < 0.07;
  ctx.fillStyle = '#ff4a3d';
  ctx.beginPath(); ctx.arc(-56, 6, 4.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#39e08a';
  ctx.beginPath(); ctx.arc(56, 6, 4.5, 0, 7); ctx.fill();
  if (strobe) {
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.beginPath(); ctx.arc(0, 88, 5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.arc(0, 88, 16, 0, 7); ctx.fill();
  }
  ctx.restore();

  // Main rotor disc: translucent ellipse + two blurred blades, tilted with cyclic.
  ctx.save();
  ctx.translate(cx, cy - 74 + bob);
  ctx.rotate(s.roll * 0.4);
  ctx.fillStyle = `rgba(210,228,245,${0.10 + s.rotor * 0.13})`;
  ctx.beginPath(); ctx.ellipse(0, 0, 238, 30 + Math.abs(s.pitch) * 26, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = `rgba(230,242,252,${0.25 + s.rotor * 0.3})`;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, 238, 30 + Math.abs(s.pitch) * 26, 0, 0, 7); ctx.stroke();
  const bladeA = time * 26 * Math.max(0.15, s.rotor);
  for (let i = 0; i < 2; i++) {
    const a = bladeA + i * Math.PI;
    ctx.strokeStyle = 'rgba(22,32,46,.88)';
    ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 232, Math.sin(a) * (28 + Math.abs(s.pitch) * 24));
    ctx.stroke();
    ctx.fillStyle = '#ffb454';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 232, Math.sin(a) * (28 + Math.abs(s.pitch) * 24), 4.5, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = '#31465e';
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill();
  ctx.restore();
}

// Cockpit view: glareshield, six lit gauges, collective quadrant, cyclic
// stick that moves with input, and the nose below the windscreen.
export function drawCockpit(ctx, W, H, s, input, time) {
  // Nose + wipers.
  ctx.fillStyle = '#c73e2e';
  ctx.beginPath();
  ctx.moveTo(W * 0.30, H);
  ctx.quadraticCurveTo(W * 0.5, H * 0.80, W * 0.70, H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,45,.7)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (const fx of [0.40, 0.60]) {
    ctx.beginPath();
    ctx.moveTo(W * fx, H * 0.86);
    ctx.lineTo(W * fx + Math.sin(time * 0.6) * 6, H * 0.70);
    ctx.stroke();
  }
  // Windscreen pillars.
  ctx.fillStyle = '#16263c';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W * 0.10, 0); ctx.lineTo(W * 0.20, H * 0.78); ctx.lineTo(0, H * 0.78);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W * 0.90, 0); ctx.lineTo(W * 0.80, H * 0.78); ctx.lineTo(W, H * 0.78);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(W * 0.492, 0, W * 0.016, H * 0.30);

  // Instrument panel.
  const py = H * 0.70;
  const panel = ctx.createLinearGradient(0, py, 0, H);
  panel.addColorStop(0, '#1d3049'); panel.addColorStop(1, '#0d1a2c');
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(W * 0.13, H);
  ctx.lineTo(W * 0.17, py + 26);
  ctx.quadraticCurveTo(W * 0.5, py - 22, W * 0.83, py + 26);
  ctx.lineTo(W * 0.87, H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,240,.35)'; ctx.lineWidth = 2; ctx.stroke();

  const agl = Math.max(0, s.y - terrainHeight(s.x, s.z));
  const gauges = [
    { label: 'AIRSPEED kt', value: airspeedKnots(s), max: 140, x: 0.30 },
    { label: 'ALTITUDE ft', value: agl * 3.28, max: 2000, x: 0.415 },
    { label: 'HEADING °', value: headingDeg(s), max: 360, x: 0.53 },
    { label: 'VERT SPEED', value: s.vy * 3.28, max: 30, x: 0.645, bipolar: true },
    { label: 'FUEL %', value: s.fuel, max: 100, x: 0.74, warn: s.fuel < 22 },
  ];
  for (const g of gauges) drawGauge(ctx, W * g.x, py + 92, 47, g);

  // Attitude ball.
  const ax = W * 0.5, ay = py + 34;
  ctx.save();
  ctx.beginPath(); ctx.arc(ax, ay, 34, 0, 7); ctx.clip();
  ctx.translate(ax, ay);
  ctx.rotate(-s.roll * 0.8);
  ctx.fillStyle = '#3d7ca8'; ctx.fillRect(-40, -40 + s.pitch * 46, 80, 40);
  ctx.fillStyle = '#7a5a38'; ctx.fillRect(-40, s.pitch * 46, 80, 40);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-40, s.pitch * 46); ctx.lineTo(40, s.pitch * 46); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#0a1626'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(ax, ay, 34, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(ax - 24, ay); ctx.lineTo(ax - 8, ay); ctx.lineTo(ax, ay + 6);
  ctx.lineTo(ax + 8, ay); ctx.lineTo(ax + 24, ay);
  ctx.stroke();

  // Collective lever (left) + cyclic stick (centre) following input.
  ctx.strokeStyle = '#0a1626'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  const leverLift = (input.collective * 0.5 + 0.5) * 46;
  ctx.beginPath();
  ctx.moveTo(W * 0.205, H - 26);
  ctx.lineTo(W * 0.205 + 30, H - 66 - leverLift);
  ctx.stroke();
  ctx.fillStyle = '#ffb454';
  ctx.beginPath(); ctx.arc(W * 0.205 + 30, H - 66 - leverLift, 9, 0, 7); ctx.fill();
  ctx.strokeStyle = '#0a1626'; ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(W * 0.5, H - 8);
  ctx.lineTo(W * 0.5 + input.roll * 34, H - 88 - input.pitch * 22);
  ctx.stroke();
  ctx.fillStyle = '#22364e';
  ctx.beginPath(); ctx.arc(W * 0.5 + input.roll * 34, H - 88 - input.pitch * 22, 11, 0, 7); ctx.fill();

  // Warning lamps.
  const lamps = [
    ['LOW FUEL', s.fuel < 22], ['HULL', s.hull < 60],
    ['WINCH', s.crews.some(c => c.hoist > 0)], ['LIGHT', s.spotlight],
  ];
  lamps.forEach(([label, on], i) => {
    const lx = W * 0.335 + i * 74, ly = py + 150;
    ctx.fillStyle = on ? (label === 'LOW FUEL' || label === 'HULL' ? '#ff5a4e' : '#39e08a') : '#24384f';
    ctx.beginPath(); ctx.roundRect(lx - 32, ly - 11, 64, 22, 5); ctx.fill();
    ctx.fillStyle = on ? '#101c2c' : '#7d97b0';
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, lx, ly + 3.5);
  });
}

function drawGauge(ctx, x, y, r, g) {
  ctx.fillStyle = '#0a1626';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = g.warn ? '#ff5a4e' : '#5f84a8'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = '#cfe6f5'; ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
    ctx.lineTo(x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3));
    ctx.stroke();
  }
  const frac = g.bipolar ? clamp(0.5 + g.value / (g.max * 2), 0, 1) : clamp(g.value / g.max, 0, 1);
  const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * (r - 12), y + Math.sin(a) * (r - 12));
  ctx.stroke();
  ctx.fillStyle = '#eaf6ff';
  ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fill();
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fc4e0';
  ctx.fillText(g.label, x, y + r - 13);
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = g.warn ? '#ff8a7d' : '#ffffff';
  ctx.fillText(String(Math.round(g.value)), x, y + 24);
}
