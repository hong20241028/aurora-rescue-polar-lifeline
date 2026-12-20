// hud.js — dense but readable flight HUD: compass tape, mission card with
// crew checklist, circular radar/minimap with sweep, altitude/speed/heading
// readouts, fuel + hull bars, combo and warning banners, title / pause /
// results screens. Drawn over the world every frame.
import { airspeedKnots, headingDeg, objective } from './flight.js';
import { MISSIONS, STATIONS, clamp, terrainHeight } from './world.js';

const INK = '#eaf6ff';
const DIM = '#9fc4e0';
const ACCENT = '#ffb454';
const GOOD = '#39e08a';
const BAD = '#ff6a5a';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = 'rgba(6,20,38,.66)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(148,210,255,.35)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function text(ctx, str, x, y, size = 14, color = INK, weight = 600, align = 'left') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function drawHud(ctx, W, H, s, time, muted) {
  drawCompass(ctx, W, s);
  drawMissionCard(ctx, s);
  drawRadar(ctx, W, s, time);
  drawFlightData(ctx, W, H, s);
  drawBanners(ctx, W, H, s, time);
  if (muted) text(ctx, 'MUTED (M)', W - 24, H - 18, 12, DIM, 700, 'right');
}

function drawCompass(ctx, W, s) {
  const w = 460, x = W / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 40, 20);
  const hdg = headingDeg(s);
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 6, y + 4, w - 12, 32, 16); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round((hdg + d) / 5) * 5) % 360 + 360) % 360;
    const px = W / 2 + (deg - hdg > 180 ? deg - hdg - 360 : deg - hdg < -180 ? deg - hdg + 360 : deg - hdg) * 3.1;
    if (px < x + 12 || px > x + w - 12) continue;
    if (deg % 45 === 0) text(ctx, points[deg / 45], px, y + 27, 15, deg === 0 ? ACCENT : INK, 800, 'center');
    else if (deg % 15 === 0) {
      ctx.strokeStyle = DIM; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(px, y + 12); ctx.lineTo(px, y + 24); ctx.stroke();
    }
  }
  ctx.restore();
  // Objective bug on the tape.
  const obj = objective(s);
  const bearing = ((Math.atan2(obj.x - s.x, obj.z - s.z) * 180 / Math.PI) + 360) % 360;
  let rel = bearing - hdg;
  if (rel > 180) rel -= 360; if (rel < -180) rel += 360;
  const bx = W / 2 + clamp(rel, -68, 68) * 3.1;
  ctx.fillStyle = obj.kind === 'crew' ? '#ff8a5a' : GOOD;
  ctx.beginPath();
  ctx.moveTo(bx, y + 40); ctx.lineTo(bx - 7, y + 52); ctx.lineTo(bx + 7, y + 52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = ACCENT;
  ctx.beginPath();
  ctx.moveTo(W / 2, y + 2); ctx.lineTo(W / 2 - 7, y - 8); ctx.lineTo(W / 2 + 7, y - 8);
  ctx.closePath(); ctx.fill();
  text(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, W / 2, y + 72, 15, INK, 800, 'center');
}

function drawMissionCard(ctx, s) {
  const x = 18, y = 16, w = 300;
  const rows = s.crews.length;
  panel(ctx, x, y, w, 92 + rows * 24);
  text(ctx, s.mission.title, x + 16, y + 28, 16, INK, 800);
  const obj = objective(s);
  const dist = Math.round(Math.hypot(obj.x - s.x, obj.z - s.z));
  text(ctx, obj.label, x + 16, y + 52, 13.5, ACCENT, 700);
  text(ctx, `${dist} m`, x + w - 16, y + 52, 13.5, DIM, 700, 'right');
  s.crews.forEach((c, i) => {
    const cy = y + 80 + i * 24;
    const mark = c.state === 'waiting' ? '○' : c.state === 'aboard' ? '◐' : '●';
    const col = c.state === 'waiting' ? DIM : c.state === 'aboard' ? ACCENT : GOOD;
    text(ctx, mark, x + 18, cy, 15, col, 800);
    text(ctx, c.name, x + 42, cy, 13, c.state === 'waiting' ? INK : DIM, 600);
    if (c.hoist > 0 && c.state === 'waiting') {
      ctx.fillStyle = 'rgba(255,180,84,.25)';
      ctx.beginPath(); ctx.roundRect(x + 42, cy + 5, w - 70, 5, 3); ctx.fill();
      ctx.fillStyle = ACCENT;
      ctx.beginPath(); ctx.roundRect(x + 42, cy + 5, (w - 70) * c.hoist, 5, 3); ctx.fill();
    }
  });
  const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60);
  text(ctx, `⏱ ${mins}:${String(secs).padStart(2, '0')}   Score ${s.score.toLocaleString()}`,
    x + 16, y + 84 + rows * 24, 13, DIM, 700);
}

function drawRadar(ctx, W, s, time) {
  const r = 86, cx = W - r - 22, cy = r + 24;
  ctx.fillStyle = 'rgba(4,24,30,.72)';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(110,231,200,.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(110,231,200,.22)';
  for (const rr of [r * 0.36, r * 0.68]) {
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
  ctx.stroke();
  // Sweep.
  const sweep = time * 1.4;
  const grad = ctx.createConicGradient ? null : null;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, 7); ctx.clip();
  for (let i = 0; i < 26; i++) {
    const a = sweep - i * 0.035;
    ctx.strokeStyle = `rgba(110,231,200,${0.20 * (1 - i / 26)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r);
    ctx.stroke();
  }
  ctx.restore();
  void grad;
  // North-up blips, range 2.6 km.
  const range = 2600;
  const blip = (x, z, color, size, ring = false) => {
    const dx = (x - s.x) / range * r, dy = -(z - s.z) / range * r;
    if (Math.hypot(dx, dy) > r - 5) return;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(cx + dx, cy + dy, size, 0, 7); ctx.fill();
    if (ring) {
      ctx.strokeStyle = color; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx + dx, cy + dy, size + 4 + Math.sin(time * 4) * 1.6, 0, 7); ctx.stroke();
    }
  };
  for (const st of STATIONS) blip(st.x, st.z, st.hue, 4);
  for (const c of s.crews) if (c.state === 'waiting') blip(c.x, c.z, '#ff8a5a', 4.5, true);
  // Own ship triangle rotated to heading.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(s.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, 'N', cx, cy - r - 6, 12, GOOD, 800, 'center');
  text(ctx, 'RADAR 2.6 km', cx, cy + r + 18, 11, DIM, 700, 'center');
}

function drawFlightData(ctx, W, H, s) {
  const agl = Math.max(0, Math.round((s.y - terrainHeight(s.x, s.z)) * 3.28));
  const spd = Math.round(airspeedKnots(s));
  const hdg = String(Math.round(headingDeg(s))).padStart(3, '0');
  const items = [
    ['ALT', `${agl} ft`], ['SPD', `${spd} kt`], ['HDG', `${hdg}°`],
    ['V/S', `${s.vy >= 0 ? '+' : ''}${Math.round(s.vy * 3.28)} ft/s`],
    ['CABIN', `${s.aboard} aboard`],
  ];
  const w = 118, gap = 10;
  const total = items.length * w + (items.length - 1) * gap;
  let x = W / 2 - total / 2;
  const y = H - 76;
  for (const [label, value] of items) {
    panel(ctx, x, y, w, 56, 12);
    text(ctx, label, x + w / 2, y + 20, 11, DIM, 800, 'center');
    text(ctx, value, x + w / 2, y + 45, 19, INK, 800, 'center');
    x += w + gap;
  }
  // Fuel + hull bars, bottom-left.
  bar(ctx, 18, H - 76, 210, 'FUEL', s.fuel, s.fuel < 22 ? BAD : ACCENT);
  bar(ctx, 18, H - 44, 210, 'HULL', s.hull, s.hull < 55 ? BAD : GOOD);
  // Rotor / ground state, bottom-right.
  const state = s.onGround ? 'ON PAD — collective to lift' : s.rotor < 0.9 ? 'ROTOR SPOOLING…' : 'AIRBORNE';
  text(ctx, state, W - 24, H - 44, 13, s.onGround ? ACCENT : GOOD, 800, 'right');
}

function bar(ctx, x, y, w, label, value, color) {
  panel(ctx, x, y, w, 26, 8);
  text(ctx, label, x + 10, y + 17.5, 11, DIM, 800);
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  ctx.beginPath(); ctx.roundRect(x + 52, y + 8, w - 96, 10, 5); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x + 52, y + 8, (w - 96) * clamp(value / 100, 0, 1), 10, 5); ctx.fill();
  text(ctx, `${Math.round(value)}%`, x + w - 10, y + 17.5, 12, INK, 800, 'right');
}

function drawBanners(ctx, W, H, s, time) {
  if (s.combo >= 2 && s.comboTimer > 0) {
    const pulse = 1 + Math.sin(time * 8) * 0.05;
    ctx.save();
    ctx.translate(W - 150, 268);
    ctx.scale(pulse, pulse);
    panel(ctx, -86, -30, 172, 60, 14);
    text(ctx, `COMBO ×${s.combo}`, 0, 2, 24, ACCENT, 900, 'center');
    text(ctx, 'keep the streak alive', 0, 22, 11.5, DIM, 600, 'center');
    ctx.restore();
  }
  if (s.messageTimer > 0 && s.message) {
    ctx.font = '700 17px system-ui, sans-serif';
    const w = Math.min(W - 80, ctx.measureText(s.message).width + 44);
    panel(ctx, W / 2 - w / 2, 108, w, 44, 22);
    text(ctx, s.message, W / 2, 137, 17, INK, 700, 'center');
  }
  // Low-hover winch prompt.
  const nearCrew = s.crews.find(c => c.state === 'waiting' &&
    Math.hypot(s.x - c.x, s.z - c.z) < 90 && !s.onGround);
  if (nearCrew && nearCrew.hoist === 0) {
    text(ctx, 'Hold a low, slow hover and press H — winch down', W / 2, 176, 16, ACCENT, 800, 'center');
  }
  if (s.fuel < 22 && s.fuel > 0 && Math.sin(time * 5) > 0) {
    text(ctx, '⚠ LOW FUEL — pad refuel available', W / 2, 200, 15, BAD, 800, 'center');
  }
}

export function drawTitle(ctx, W, H, missionIndex, best, time) {
  ctx.fillStyle = 'rgba(3,12,26,.38)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'AURORA RESCUE', W / 2, H * 0.20, 76, '#ffffff', 900, 'center');
  text(ctx, 'P O L A R   L I F E L I N E', W / 2, H * 0.20 + 44, 24, '#6ee7c8', 800, 'center');
  text(ctx, 'Fly the rescue helicopter. Winch stranded crews off the ice, beat the weather home.',
    W / 2, H * 0.20 + 82, 17, INK, 600, 'center');

  MISSIONS.forEach((m, i) => {
    const w = 330, h = 118;
    const x = W / 2 - (w * 3 + 28) / 2 + i * (w + 14);
    const y = H * 0.40;
    const selected = i === missionIndex;
    ctx.fillStyle = selected ? 'rgba(20,58,92,.88)' : 'rgba(6,20,38,.72)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = selected ? ACCENT : 'rgba(148,210,255,.35)';
    ctx.lineWidth = selected ? 3 : 1.4; ctx.stroke();
    text(ctx, m.title, x + 18, y + 34, 16.5, INK, 800);
    wrapText(ctx, m.brief, x + 18, y + 60, w - 36, 13.5, DIM, 20);
    text(ctx, `${m.crews.length} crews · fuel ${m.fuel}%${best[i] ? ` · best ${best[i].toLocaleString()}` : ''}`,
      x + 18, y + h - 16, 12.5, selected ? ACCENT : DIM, 700);
  });

  const blink = Math.sin(time * 3.4) > -0.35;
  if (blink) text(ctx, 'Press ENTER to spool up', W / 2, H * 0.40 + 168, 24, ACCENT, 900, 'center');
  text(ctx, '← → choose mission', W / 2, H * 0.40 + 198, 14, DIM, 600, 'center');
  panel(ctx, W / 2 - 430, H - 118, 860, 92, 14);
  text(ctx, 'W/S collective · Arrows cyclic (pitch/roll) · A/D yaw pedals · SPACE hover brake · H winch',
    W / 2, H - 82, 15.5, INK, 700, 'center');
  text(ctx, 'C camera (chase/cockpit) · L searchlight · P pause · M mute · R restart · Mouse steers too',
    W / 2, H - 54, 15.5, DIM, 600, 'center');
}

function wrapText(ctx, str, x, y, maxW, size, color, lineH) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      text(ctx, line.trim(), x, cy, size, color, 600);
      line = ''; cy += lineH;
    }
    line += word + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, cy, size, color, 600);
}

export function drawResults(ctx, W, H, s) {
  ctx.fillStyle = 'rgba(3,12,26,.55)';
  ctx.fillRect(0, 0, W, H);
  const won = s.phase === 'landed-home';
  const title = won ? 'ALL SOULS HOME' :
    s.phase === 'ditched' ? 'DITCHED IN THE FJORD' :
    s.fuel <= 0 ? 'OUT OF FUEL' : 'MISSION LOST';
  text(ctx, title, W / 2, H * 0.30, 54, won ? GOOD : BAD, 900, 'center');
  if (won) text(ctx, `Grade ${s.landingGrade}`, W / 2, H * 0.30 + 48, 24, ACCENT, 800, 'center');
  const lines = [
    `Crews delivered   ${s.delivered} / ${s.crews.length}`,
    `Best combo        ×${Math.max(1, s.bestCombo)}`,
    `Hull remaining    ${Math.round(s.hull)}%`,
    `Fuel remaining    ${Math.round(s.fuel)}%`,
    `Time              ${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`,
    `SCORE             ${s.score.toLocaleString()}`,
  ];
  panel(ctx, W / 2 - 240, H * 0.30 + 76, 480, lines.length * 36 + 30, 16);
  lines.forEach((line, i) => {
    const last = i === lines.length - 1;
    text(ctx, line, W / 2, H * 0.30 + 122 + i * 36, last ? 24 : 18,
      last ? ACCENT : INK, last ? 900 : 600, 'center');
  });
  text(ctx, 'ENTER next mission · R fly again · ESC title', W / 2, H - 64, 17, DIM, 700, 'center');
}

export function drawPause(ctx, W, H) {
  ctx.fillStyle = 'rgba(3,12,26,.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, H * 0.42, 52, INK, 900, 'center');
  text(ctx, 'P resume · R restart · ESC title', W / 2, H * 0.42 + 46, 17, DIM, 600, 'center');
  panel(ctx, W / 2 - 430, H * 0.56, 860, 92, 14);
  text(ctx, 'W/S collective · Arrows cyclic · A/D yaw · SPACE hover brake · H winch · C camera · L light',
    W / 2, H * 0.56 + 40, 15.5, INK, 700, 'center');
  text(ctx, 'Hover low and slow over a flare, press H, carry crews to any lit pad, land home gentle.',
    W / 2, H * 0.56 + 68, 15, DIM, 600, 'center');
}
