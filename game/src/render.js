// render.js — manual-perspective canvas renderer: aurora/dawn/storm skies,
// a heightfield of snow ridges and ice fjord, research stations with lit
// helipads and approach-light rows, rescue flares with target rings, pine
// clusters, icebergs and driving snow. No images, no libraries, offline.
import { BERGS, PINES, STATIONS, clamp, lerp, terrainHeight } from './world.js';
import { objective } from './flight.js';

const SKIES = {
  dawn:  { top: '#274b7a', mid: '#7fa8c9', low: '#f6c98b', sun: '#ffd9a0', fog: 'rgba(246,201,139,', snowLit: [238, 242, 248], rock: [92, 96, 110], ice: [168, 205, 226] },
  storm: { top: '#3c4a5c', mid: '#71808f', low: '#aebac2', sun: '#e8eef2', fog: 'rgba(190,200,208,', snowLit: [226, 232, 238], rock: [80, 86, 98], ice: [150, 178, 198] },
  night: { top: '#02081c', mid: '#0a2140', low: '#173a5e', sun: '#eaf4ff', fog: 'rgba(16,42,72,', snowLit: [176, 198, 226], rock: [52, 62, 84], ice: [96, 138, 178] },
};

// Camera basis + projector for one frame. Chase sits behind/above the heli;
// cockpit sits at the pilot's eyes. Both look along the heading.
export function makeCamera(s, W, H, mode) {
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const back = mode === 'cockpit' ? -2 : 40;
  const up = mode === 'cockpit' ? 1.6 : 14;
  const cam = { x: s.x - fx * back, y: s.y + up, z: s.z - fz * back };
  const lookPitch = mode === 'cockpit' ? -0.06 - s.pitch * 0.35 : -0.16;
  const fwd = norm({ x: fx * Math.cos(lookPitch), y: Math.sin(lookPitch), z: fz * Math.cos(lookPitch) });
  const right = norm(cross(fwd, { x: 0, y: 1, z: 0 }));
  const upv = cross(right, fwd);
  const focal = H * 0.92;
  const rollShift = mode === 'cockpit' ? s.roll * 26 : s.roll * 12;
  function project(x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cz = dx * fwd.x + dy * fwd.y + dz * fwd.z;
    if (cz < 3) return null;
    const cx = dx * right.x + dy * right.y + dz * right.z;
    const cy = dx * upv.x + dy * upv.y + dz * upv.z;
    return { x: W / 2 + (cx / cz) * focal, y: H * 0.54 - (cy / cz) * focal + rollShift * (cx / cz), z: cz, scale: focal / cz };
  }
  return { cam, project, fwd };
}
function cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; }
function norm(v) { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; }

export function drawWorld(ctx, W, H, s, time, mode) {
  const sky = SKIES[s.mission.sky];
  const cam = makeCamera(s, W, H, mode);
  drawSky(ctx, W, H, s, sky, time);
  drawTerrain(ctx, W, H, s, sky, cam);
  drawObjects(ctx, W, H, s, sky, cam, time);
  drawWeather(ctx, W, H, s, time);
  return cam;
}

function drawSky(ctx, W, H, s, sky, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  g.addColorStop(0, sky.top); g.addColorStop(0.55, sky.mid); g.addColorStop(1, sky.low);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  if (s.mission.sky === 'night') {
    // Stars.
    ctx.fillStyle = 'rgba(230,242,255,.85)';
    for (let i = 0; i < 150; i++) {
      const x = ((i * 173.3) % W), y = ((i * 97.7) % (H * 0.5));
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.7 + i));
      ctx.globalAlpha = tw * 0.8;
      ctx.fillRect(x, y, i % 7 === 0 ? 2 : 1.3, i % 7 === 0 ? 2 : 1.3);
    }
    ctx.globalAlpha = 1;
    // Aurora ribbons: layered translucent sine curtains.
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = -40; x <= W + 40; x += 24) {
        const y = H * (0.10 + band * 0.055) + Math.sin(x * 0.004 + time * 0.35 + band * 1.7) * 34
          + Math.sin(x * 0.011 - time * 0.22) * 13;
        x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      for (let x = W + 40; x >= -40; x -= 24) {
        const y = H * (0.10 + band * 0.055) + Math.sin(x * 0.004 + time * 0.35 + band * 1.7) * 34 + 66 + band * 22;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      const ag = ctx.createLinearGradient(0, H * 0.05, 0, H * 0.42);
      ag.addColorStop(0, 'rgba(64,255,190,.34)');
      ag.addColorStop(0.6, 'rgba(64,200,255,.16)');
      ag.addColorStop(1, 'rgba(150,90,255,0)');
      ctx.fillStyle = ag; ctx.fill();
    }
    // Vertical rays inside the curtains, shimmering slowly.
    for (let i = 0; i < 46; i++) {
      const x = (i / 46) * W + Math.sin(i * 7.3) * 14;
      const topY = H * 0.09 + Math.sin(x * 0.004 + time * 0.35) * 30;
      const len = 70 + (i % 5) * 22;
      const ray = ctx.createLinearGradient(0, topY, 0, topY + len);
      ray.addColorStop(0, `rgba(110,255,205,${0.10 + 0.08 * Math.sin(time * 0.8 + i)})`);
      ray.addColorStop(1, 'rgba(110,255,205,0)');
      ctx.fillStyle = ray;
      ctx.fillRect(x, topY, 5 + (i % 3) * 3, len);
    }
    // Moon.
    ctx.fillStyle = '#eef6ff';
    ctx.beginPath(); ctx.arc(W * 0.68, H * 0.13, 22, 0, 7); ctx.fill();
    ctx.fillStyle = sky.top;
    ctx.beginPath(); ctx.arc(W * 0.68 + 10, H * 0.13 - 5, 18, 0, 7); ctx.fill();
  } else {
    // Low polar sun with halo (pale disc in the storm).
    const sx = W * 0.74, sy = H * (s.mission.sky === 'dawn' ? 0.30 : 0.22);
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
    halo.addColorStop(0, sky.sun); halo.addColorStop(0.18, 'rgba(255,220,170,.55)'); halo.addColorStop(1, 'rgba(255,220,170,0)');
    ctx.fillStyle = halo; ctx.fillRect(sx - 200, sy - 200, 400, 400);
    ctx.fillStyle = sky.sun;
    ctx.beginPath(); ctx.arc(sx, sy, s.mission.sky === 'dawn' ? 27 : 20, 0, 7); ctx.fill();
  }
  // Far ridge silhouette for depth.
  ctx.fillStyle = s.mission.sky === 'night' ? 'rgba(10,30,58,.85)' : 'rgba(90,115,145,.55)';
  ctx.beginPath(); ctx.moveTo(0, H * 0.52);
  for (let x = 0; x <= W; x += 32) {
    const y = H * 0.52 - (Math.sin(x * 0.006 + s.heading * 2.2) * 0.5 + 0.5) * H * 0.13
      - Math.sin(x * 0.017 - s.heading * 4) * 12;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H * 0.56); ctx.lineTo(0, H * 0.56); ctx.closePath(); ctx.fill();
}

function shade(base, f) {
  return `rgb(${Math.round(clamp(base[0] * f, 0, 255))},${Math.round(clamp(base[1] * f, 0, 255))},${Math.round(clamp(base[2] * f, 0, 255))})`;
}

function drawTerrain(ctx, W, H, s, sky, cam) {
  const step = 95, range = 1900;
  const x0 = Math.round((s.x - range) / step) * step;
  const z0 = Math.round((s.z - range) / step) * step;
  const quads = [];
  for (let gx = x0; gx < s.x + range; gx += step) {
    for (let gz = z0; gz < s.z + range; gz += step) {
      const corners = [
        [gx, gz], [gx + step, gz], [gx + step, gz + step], [gx, gz + step],
      ].map(([x, z]) => ({ x, z, y: terrainHeight(x, z) }));
      const pts = corners.map(c => cam.project(c.x, c.y, c.z));
      if (pts.some(p => !p)) continue;
      const zAvg = (pts[0].z + pts[2].z) / 2;
      if (zAvg > range * 1.25) continue;
      quads.push({ corners, pts, zAvg });
    }
  }
  quads.sort((a, b) => b.zAvg - a.zAvg);
  const vis = s.mission.visibility;
  for (const q of quads) {
    const hAvg = q.corners.reduce((a, c) => a + c.y, 0) / 4;
    const slope = Math.abs(q.corners[0].y - q.corners[2].y) + Math.abs(q.corners[1].y - q.corners[3].y);
    let base;
    if (hAvg < 1.5) base = sky.ice;                       // frozen fjord
    else if (slope > 46 || hAvg > 150) base = sky.rock;  // bare ridge rock
    else base = sky.snowLit;                              // snowfield
    const checker = ((Math.round(q.corners[0].x / step) + Math.round(q.corners[0].z / step)) & 1) ? 0.988 : 1.012;
    // Slope shading: faces tilted toward the low sun read brighter.
    const tilt = clamp((q.corners[3].y - q.corners[1].y) / 90, -0.16, 0.16);
    const heightLight = 0.86 + clamp(hAvg / 260, 0, 0.26) + tilt;
    ctx.fillStyle = shade(base, checker * heightLight);
    ctx.beginPath();
    ctx.moveTo(q.pts[0].x, q.pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(q.pts[i].x, q.pts[i].y);
    ctx.closePath(); ctx.fill();
    // Fog / whiteout by distance.
    const fogA = clamp((q.zAvg - 650 * vis) / (1700 * vis), 0, 0.78);
    if (fogA > 0.02) {
      ctx.fillStyle = sky.fog + fogA.toFixed(3) + ')';
      ctx.fill();
    }
  }
}

function drawObjects(ctx, W, H, s, sky, cam, time) {
  const items = [];
  for (const p of PINES) {
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (d < 1500) items.push({ kind: 'pine', x: p.x, z: p.z, d, r: p.r });
  }
  for (const b of BERGS) {
    const d = Math.hypot(b.x - s.x, b.z - s.z);
    if (d < 1700) items.push({ kind: 'berg', x: b.x, z: b.z, d, r: b.r, a: b.a });
  }
  for (const st of STATIONS) items.push({ kind: 'station', x: st.x, z: st.z, d: Math.hypot(st.x - s.x, st.z - s.z), st });
  for (const c of s.crews) {
    if (c.state === 'waiting') items.push({ kind: 'crew', x: c.x, z: c.z, d: Math.hypot(c.x - s.x, c.z - s.z), crew: c });
  }
  items.sort((a, b) => b.d - a.d);
  for (const it of items) {
    if (it.kind === 'pine') drawPine(ctx, cam, it, s);
    else if (it.kind === 'berg') drawBerg(ctx, cam, it, s);
    else if (it.kind === 'station') drawStation(ctx, cam, it.st, s, time);
    else drawCrew(ctx, cam, it.crew, s, time);
  }
  // Objective beacon: a tall light pillar so the goal reads at a glance.
  const obj = objective(s);
  const gy = terrainHeight(obj.x, obj.z);
  const base = cam.project(obj.x, gy + 2, obj.z);
  const top = cam.project(obj.x, gy + 190, obj.z);
  if (base && top) {
    const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
    const col = obj.kind === 'crew' ? '255,120,80' : '110,231,200';
    grad.addColorStop(0, `rgba(${col},0)`);
    grad.addColorStop(1, `rgba(${col},.5)`);
    ctx.fillStyle = grad;
    const w = Math.max(3, base.scale * 7);
    ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
  }
}

function drawPine(ctx, cam, p, s) {
  const gy = terrainHeight(p.x, p.z);
  const base = cam.project(p.x, gy, p.z);
  const top = cam.project(p.x, gy + 13 + p.r * 9, p.z);
  if (!base || !top || base.scale < 0.14) return;
  const w = Math.max(1.5, base.scale * 4.4);
  ctx.fillStyle = s.mission.sky === 'night' ? '#0d2b33' : '#1d4638';
  for (let tier = 0; tier < 3; tier++) {
    const ty = lerp(base.y, top.y, tier / 3);
    const tw = w * (1 - tier * 0.26);
    ctx.beginPath();
    ctx.moveTo(base.x - tw, ty);
    ctx.lineTo(base.x + tw, ty);
    ctx.lineTo(base.x, lerp(ty, top.y, 0.62));
    ctx.closePath(); ctx.fill();
  }
  // Snow cap.
  ctx.fillStyle = 'rgba(240,248,255,.85)';
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.34, lerp(base.y, top.y, 0.72));
  ctx.lineTo(base.x + w * 0.34, lerp(base.y, top.y, 0.72));
  ctx.lineTo(base.x, top.y);
  ctx.closePath(); ctx.fill();
}

function drawBerg(ctx, cam, b, s) {
  const h = 12 + b.r * 26, w = 26 + b.r * 40;
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = b.a + i / 6 * Math.PI * 2;
    const px = b.x + Math.cos(a) * w, pz = b.z + Math.sin(a) * w * 0.7;
    pts.push(cam.project(px, i % 2 ? h * 0.55 : h, pz));
  }
  const base = cam.project(b.x, 0, b.z);
  if (!base || pts.some(p => !p)) return;
  ctx.fillStyle = s.mission.sky === 'night' ? '#7fa8cc' : '#dceef8';
  ctx.beginPath();
  ctx.moveTo(base.x - w * base.scale, base.y);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.lineTo(base.x + w * base.scale, base.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(120,180,220,.35)';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y - h * base.scale);
  ctx.lineTo(base.x + w * base.scale, base.y);
  ctx.lineTo(base.x, base.y);
  ctx.closePath(); ctx.fill();
}

function box(ctx, cam, x, y, z, w, h, d, face, topFace) {
  const c = [
    [x - w, y, z - d], [x + w, y, z - d], [x + w, y, z + d], [x - w, y, z + d],
    [x - w, y + h, z - d], [x + w, y + h, z - d], [x + w, y + h, z + d], [x - w, y + h, z + d],
  ].map(([px, py, pz]) => cam.project(px, py, pz));
  if (c.some(p => !p)) return null;
  const quad = (idx, fill) => {
    ctx.fillStyle = fill; ctx.beginPath();
    ctx.moveTo(c[idx[0]].x, c[idx[0]].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(c[idx[i]].x, c[idx[i]].y);
    ctx.closePath(); ctx.fill();
  };
  quad([0, 1, 5, 4], face);
  quad([1, 2, 6, 5], shadeHex(face, 0.78));
  quad([4, 5, 6, 7], topFace);
  return c;
}
function shadeHex(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
  return `rgb(${r},${g},${b})`;
}

function drawStation(ctx, cam, st, s, time) {
  const gy = st.bench;
  // Helipad disc with painted ring, H, and edge lights.
  const ringPts = [];
  for (let i = 0; i <= 28; i++) {
    const a = i / 28 * Math.PI * 2;
    ringPts.push(cam.project(st.x + Math.cos(a) * 26, gy + 0.4, st.z + Math.sin(a) * 26));
  }
  if (ringPts.every(Boolean)) {
    ctx.fillStyle = s.mission.sky === 'night' ? '#22344c' : '#3c4a5a';
    ctx.beginPath();
    ringPts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = st.hue; ctx.lineWidth = Math.max(1.5, ringPts[0].scale * 1.6);
    ctx.stroke();
    const centre = cam.project(st.x, gy + 0.5, st.z);
    if (centre && centre.scale > 0.5) {
      ctx.fillStyle = '#f4f9ff';
      ctx.font = `700 ${Math.round(centre.scale * 17)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('H', centre.x, centre.y);
    }
    // Edge lights blink in sequence — approach guidance you can read.
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2;
      const p = cam.project(st.x + Math.cos(a) * 27.5, gy + 1, st.z + Math.sin(a) * 27.5);
      if (!p) continue;
      const on = Math.sin(time * 4 - i * 0.9) > 0;
      ctx.fillStyle = on ? '#ffe9a8' : 'rgba(255,233,168,.35)';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, p.scale * 1.1), 0, 7); ctx.fill();
    }
  }
  // Approach light row running south from the pad.
  for (let i = 1; i <= 6; i++) {
    const p = cam.project(st.x, terrainHeight(st.x, st.z - 30 - i * 22) + 1.2, st.z - 30 - i * 22);
    if (!p) continue;
    const chase = Math.floor(time * 3) % 6 === i - 1;
    ctx.fillStyle = chase ? '#ffffff' : 'rgba(140,220,255,.75)';
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.3, p.scale * (chase ? 1.7 : 1)), 0, 7); ctx.fill();
  }
  // Hangar, cabins with lit windows, fuel drums, mast with beacon.
  const night = s.mission.sky === 'night';
  box(ctx, cam, st.x + 52, gy, st.z + 18, 20, 13, 15, night ? '#5a3b2e' : '#a5502f', '#e8f1f8');
  box(ctx, cam, st.x - 48, gy, st.z + 30, 13, 8, 10, night ? '#33506e' : '#4a7196', '#eef5fb');
  box(ctx, cam, st.x - 40, gy, st.z - 34, 10, 7, 8, night ? '#6e5633' : '#b08a4a', '#eef5fb');
  for (let i = 0; i < 5; i++) {
    const p = cam.project(st.x + 40 + i * 6, gy + 6, st.z + 2.5);
    if (!p || p.scale < 0.3) continue;
    ctx.fillStyle = night || s.mission.sky === 'storm' ? '#ffd98a' : '#cfe6f5';
    ctx.fillRect(p.x - p.scale * 1.6, p.y - p.scale * 1.8, p.scale * 3.2, p.scale * 3.6);
  }
  const mastBase = cam.project(st.x + 66, gy, st.z - 26);
  const mastTop = cam.project(st.x + 66, gy + 34, st.z - 26);
  if (mastBase && mastTop) {
    ctx.strokeStyle = 'rgba(220,235,250,.8)'; ctx.lineWidth = Math.max(1, mastBase.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(mastBase.x, mastBase.y); ctx.lineTo(mastTop.x, mastTop.y); ctx.stroke();
    const blink = Math.sin(time * 2.6) > 0.2;
    ctx.fillStyle = blink ? '#ff5a4e' : 'rgba(255,90,78,.3)';
    ctx.beginPath(); ctx.arc(mastTop.x, mastTop.y, Math.max(2, mastTop.scale * 1.6), 0, 7); ctx.fill();
  }
  const label = cam.project(st.x, gy + 30, st.z);
  if (label && label.z < 1400) {
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(6,20,38,.55)';
    const w = ctx.measureText(st.name).width + 16;
    ctx.beginPath(); ctx.roundRect(label.x - w / 2, label.y - 11, w, 22, 11); ctx.fill();
    ctx.fillStyle = '#eaf6ff';
    ctx.fillText(st.name, label.x, label.y + 4);
  }
}

function drawCrew(ctx, cam, crew, s, time) {
  const gy = terrainHeight(crew.x, crew.z);
  // Pulsing target ring on the snow.
  const pulse = 30 + Math.sin(time * 3.2) * 4;
  const ring = [];
  for (let i = 0; i <= 26; i++) {
    const a = i / 26 * Math.PI * 2;
    ring.push(cam.project(crew.x + Math.cos(a) * pulse, gy + 0.6, crew.z + Math.sin(a) * pulse));
  }
  if (ring.every(Boolean)) {
    ctx.strokeStyle = 'rgba(255,140,80,.95)';
    ctx.lineWidth = Math.max(2, ring[0].scale * 1.8);
    ctx.setLineDash([10, 7]); ctx.lineDashOffset = -time * 26;
    ctx.beginPath();
    ring.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Tent, two figures waving, and a red flare with smoke.
  const base = cam.project(crew.x, gy, crew.z);
  if (!base) return;
  const u = Math.max(0.4, base.scale);
  ctx.fillStyle = '#e8641e';
  ctx.beginPath();
  ctx.moveTo(base.x - 7 * u, base.y);
  ctx.lineTo(base.x + 7 * u, base.y);
  ctx.lineTo(base.x, base.y - 6.5 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3e0';
  ctx.beginPath();
  ctx.moveTo(base.x - 2.4 * u, base.y);
  ctx.lineTo(base.x + 2.4 * u, base.y);
  ctx.lineTo(base.x, base.y - 4.4 * u);
  ctx.closePath(); ctx.fill();
  for (const off of [-11, 11]) {
    const fx = base.x + off * u, fy = base.y;
    ctx.strokeStyle = '#17324e'; ctx.lineWidth = Math.max(1.4, u * 1.1); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 4.6 * u);
    ctx.moveTo(fx, fy - 3.6 * u);
    ctx.lineTo(fx + Math.sin(time * 6 + off) * 2.6 * u, fy - 6.4 * u);
    ctx.moveTo(fx, fy - 3.6 * u); ctx.lineTo(fx - 2 * u, fy - 5.2 * u);
    ctx.stroke();
    ctx.fillStyle = '#ffd9b0';
    ctx.beginPath(); ctx.arc(fx, fy - 5.6 * u, Math.max(1.2, u * 1.05), 0, 7); ctx.fill();
  }
  const flare = cam.project(crew.x + 14, gy + 1, crew.z + 8);
  if (flare) {
    const glow = ctx.createRadialGradient(flare.x, flare.y, 1, flare.x, flare.y, 26 * u);
    glow.addColorStop(0, 'rgba(255,90,60,.9)');
    glow.addColorStop(1, 'rgba(255,90,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(flare.x - 28 * u, flare.y - 28 * u, 56 * u, 56 * u);
    ctx.strokeStyle = 'rgba(255,180,150,.5)';
    ctx.lineWidth = Math.max(1, u);
    ctx.beginPath();
    ctx.moveTo(flare.x, flare.y);
    ctx.quadraticCurveTo(flare.x + Math.sin(time * 2) * 8 * u, flare.y - 16 * u, flare.x + 14 * u, flare.y - 30 * u);
    ctx.stroke();
  }
  if (crew.hoist > 0) {
    // Winch cable + rising survivor.
    const heliP = cam.project(s.x, s.y - 2, s.z);
    const liftY = gy + 3 + crew.hoist * Math.max(6, (s.y - gy - 8));
    const person = cam.project(crew.x, liftY, crew.z);
    if (heliP && person) {
      ctx.strokeStyle = 'rgba(240,248,255,.9)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(heliP.x, heliP.y); ctx.lineTo(person.x, person.y); ctx.stroke();
      ctx.fillStyle = '#ffb454';
      ctx.beginPath(); ctx.arc(person.x, person.y, Math.max(3, person.scale * 2.2), 0, 7); ctx.fill();
    }
  }
}

function drawWeather(ctx, W, H, s, time) {
  const amount = s.mission.snow;
  if (amount <= 0.02) return;
  const count = Math.round(260 * amount);
  const windX = s.mission.wind.x * 6;
  ctx.fillStyle = 'rgba(245,250,255,.85)';
  for (let i = 0; i < count; i++) {
    const speed = 60 + (i % 5) * 26;
    const x = ((i * 211.7 + time * (speed + windX * 4)) % (W + 80)) - 40;
    const y = ((i * 131.3 + time * speed * 1.7) % (H + 40)) - 20;
    const r = 1 + (i % 3) * 0.8;
    ctx.globalAlpha = 0.25 + (i % 4) * 0.16;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (s.mission.sky === 'storm') {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.85);
    g.addColorStop(0, 'rgba(220,230,238,0)');
    g.addColorStop(1, 'rgba(220,230,238,.38)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
}
