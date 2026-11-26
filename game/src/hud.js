// The instrument HUD, drawn as 2D canvas overlays on top of the 3D view. Every
// instrument is fed from the flight state: airspeed, altitude, heading, vertical
// speed, throttle, fuel, an artificial horizon driven by pitch and roll, a
// compass tape, a target cue to the next gate or the runway, and a mini-map.
// Values are placed so they read clearly when the frame is scaled down.
import * as THREE from './vendor/three.min.js';
import { HUD, PLANE, PHASE, RUNWAY, RINGS, WORLD } from './config.js';

const DEG = 180 / Math.PI;

/** Draws a rounded translucent panel behind an instrument. */
function panel(ctx, x, y, w, h, r = 8) {
  ctx.fillStyle = `rgba(10,18,26,${HUD.panelAlpha})`;
  ctx.strokeStyle = 'rgba(127,227,176,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
}

/** A ring gauge: background arc, filled arc, tick marks and a value label. */
function ringGauge(ctx, cx, cy, r, from, to, frac, color, label, value) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, r, from, to);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, from, from + (to - from) * Math.max(0, Math.min(1, frac)));
  ctx.stroke();
  ctx.fillStyle = '#eef6f1';
  ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(value, cx, cy + 2);
  ctx.fillStyle = 'rgba(200,220,210,0.75)';
  ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(label, cx, cy + 18);
  ctx.restore();
}

/** The artificial horizon: a banked, pitched disc behind a fixed aircraft symbol. */
function artificialHorizon(ctx, cx, cy, r, pitch, roll) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-roll);
  const off = pitch * r * 1.6;
  // Sky.
  ctx.fillStyle = '#3f7fb2';
  ctx.fillRect(-r * 2, -r * 2 + off, r * 4, r * 2);
  // Ground.
  ctx.fillStyle = '#8a5d34';
  ctx.fillRect(-r * 2, off, r * 4, r * 2);
  // Horizon line.
  ctx.strokeStyle = '#f4f7f4';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-r, off);
  ctx.lineTo(r, off);
  ctx.stroke();
  // Pitch ladder.
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.5;
  for (const p of [-20, -10, 10, 20]) {
    const yy = off + p * r * 0.045;
    const w = p % 20 === 0 ? r * 0.4 : r * 0.25;
    ctx.beginPath();
    ctx.moveTo(-w, yy);
    ctx.lineTo(w, yy);
    ctx.stroke();
  }
  ctx.restore();
  // Bezel and fixed aircraft symbol.
  ctx.strokeStyle = 'rgba(127,227,176,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffd24d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.42, cy);
  ctx.lineTo(cx - r * 0.14, cy);
  ctx.lineTo(cx - r * 0.07, cy + r * 0.1);
  ctx.moveTo(cx + r * 0.42, cy);
  ctx.lineTo(cx + r * 0.14, cy);
  ctx.lineTo(cx + r * 0.07, cy + r * 0.1);
  ctx.stroke();
  ctx.fillStyle = '#ffd24d';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
}

/** A vertical tape with a moving pointer and a highlighted value box. */
function verticalTape(ctx, x, y, w, h, value, step, minorStep, format, side = 'left') {
  panel(ctx, x, y, w, h);
  const cx = x + w / 2;
  const pxPerUnit = h / (step * 4);
  const centre = y + h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = 'rgba(210,230,220,0.5)';
  ctx.fillStyle = 'rgba(210,230,220,0.75)';
  ctx.lineWidth = 1.2;
  ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = side === 'left' ? 'right' : 'left';
  const base = Math.round(value / minorStep) * minorStep;
  for (let i = -6; i <= 6; i += 1) {
    const v = base + i * minorStep;
    const yy = centre - (v - value) * pxPerUnit;
    if (yy < y + 4 || yy > y + h - 4) continue;
    const major = Math.abs(v % (minorStep * 5)) < 0.001;
    const len = major ? 12 : 7;
    const tx = side === 'left' ? x + w - 4 : x + 4;
    ctx.beginPath();
    ctx.moveTo(tx, yy);
    ctx.lineTo(tx + (side === 'left' ? -len : len), yy);
    ctx.stroke();
    if (major) {
      ctx.fillText(String(Math.round(v)), side === 'left' ? x + w - 18 : x + 18, yy + 4);
    }
  }
  ctx.restore();
  // Value box.
  ctx.fillStyle = 'rgba(127,227,176,0.95)';
  ctx.fillRect(x + 2, centre - 12, w - 4, 24);
  ctx.fillStyle = '#06131a';
  ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(format(value), cx, centre + 6);
}

/** The compass ribbon across the top, with heading ticks and the current heading. */
function compassTape(ctx, cx, y, width, headingDeg) {
  const w = width;
  const x0 = cx - w / 2;
  panel(ctx, x0, y, w, 42, 6);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y, w, 42);
  ctx.clip();
  ctx.fillStyle = 'rgba(220,235,225,0.85)';
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const pxPerDeg = w / 120;
  for (let d = -60; d <= 60; d += 5) {
    let deg = Math.round((headingDeg + d) / 5) * 5;
    const xx = cx + (deg - headingDeg) * pxPerDeg;
    if (xx < x0 + 6 || xx > x0 + w - 6) continue;
    const norm = ((deg % 360) + 360) % 360;
    const major = norm % 30 === 0;
    const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm];
    ctx.beginPath();
    ctx.moveTo(xx, y + 30);
    ctx.lineTo(xx, y + (major ? 18 : 24));
    ctx.strokeStyle = 'rgba(220,235,225,0.7)';
    ctx.stroke();
    if (major) ctx.fillText(label || String(norm), xx, y + 16);
  }
  ctx.restore();
  // Centre pointer and readout.
  ctx.fillStyle = '#ffd24d';
  ctx.beginPath();
  ctx.moveTo(cx, y + 44);
  ctx.lineTo(cx - 6, y + 36);
  ctx.lineTo(cx + 6, y + 36);
  ctx.fill();
  ctx.fillStyle = 'rgba(10,18,26,0.9)';
  ctx.fillRect(cx - 26, y + 4, 52, 18);
  ctx.fillStyle = '#ffd24d';
  ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(headingDeg) % 360).padStart(3, '0')}°`, cx, y + 18);
}

/** The navigation cue: a caret toward the next gate or the runway plus range. */
function targetCue(ctx, state, nextRing, cx, cy) {
  let target;
  let label;
  if (state.ringIndex < RINGS.count) {
    target = nextRing;
    label = `GATE ${state.ringIndex + 1}/${RINGS.count}`;
  } else {
    target = new THREE.Vector3(RUNWAY.centre[0], RUNWAY.altitude, RUNWAY.centre[1]);
    label = 'RUNWAY';
  }
  const dx = target.x - state.position.x;
  const dz = target.z - state.position.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  // Bearing relative to the nose.
  const bearing = Math.atan2(dx, dz);
  let rel = bearing - state.yaw;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const ang = Math.max(-1, Math.min(1, rel / Math.PI));

  const boxX = cx - 92;
  const boxY = cy - 44;
  panel(ctx, boxX, boxY, 184, 88);
  ctx.fillStyle = HUD.accent;
  ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('NAV', boxX + 12, boxY + 20);
  ctx.fillStyle = '#eef6f1';
  ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(label, boxX + 12, boxY + 40);
  ctx.fillStyle = 'rgba(200,220,210,0.9)';
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`${(dist / 1000).toFixed(2)} km`, boxX + 12, boxY + 60);
  // Caret.
  ctx.fillStyle = dist < 300 ? '#ffd24d' : HUD.accent;
  const acx = boxX + 148;
  const acy = boxY + 44;
  ctx.save();
  ctx.translate(acx, acy);
  ctx.rotate(ang * 1.1);
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(11, 10);
  ctx.lineTo(0, 4);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** A north-up mini-map: world outline, runway, gates and the aircraft. */
function miniMap(ctx, state, rings, x, y, size) {
  panel(ctx, x, y, size, size, 10);
  const cx = x + size / 2;
  const cy = y + size / 2;
  const scale = (size / 2 - 10) / WORLD.extent;
  const px = (wx) => cx + wx * scale;
  const py = (wz) => cy + wz * scale;
  // Land mass hint: a soft disc.
  ctx.fillStyle = 'rgba(84,123,63,0.35)';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
  ctx.fill();
  // Runway.
  ctx.strokeStyle = '#ffd24d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(px(RUNWAY.centre[0]), py(RUNWAY.centre[1] - RUNWAY.length / 2));
  ctx.lineTo(px(RUNWAY.centre[0]), py(RUNWAY.centre[1] + RUNWAY.length / 2));
  ctx.stroke();
  // Gates, the remaining ones brighter.
  rings.forEach((r, i) => {
    ctx.fillStyle = i < state.ringIndex ? 'rgba(120,150,140,0.5)' : HUD.accent;
    ctx.beginPath();
    ctx.arc(px(r.x), py(r.z), i === state.ringIndex ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  });
  // Aircraft: a triangle pointing along heading.
  ctx.save();
  ctx.translate(px(state.position.x), py(state.position.z));
  ctx.rotate(-state.yaw + Math.PI);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** The whole HUD for one frame. */
export function drawHud(ctx, state, cam, rings, W, H) {
  ctx.clearRect(0, 0, W, H);
  const headingDeg = ((state.yaw * DEG) % 360 + 360) % 360;
  const speedKt = state.speed * 1.94384;
  const altFt = state.altitude * 3.28084;
  const nextRing = state.ringIndex < rings.length ? rings[state.ringIndex] : null;

  // Compass across the top centre.
  compassTape(ctx, W / 2, 16, 460, headingDeg);

  // Artificial horizon left-of-centre.
  artificialHorizon(ctx, 150, H - 168, 78, state.pitch, state.roll);
  ctx.fillStyle = 'rgba(200,220,210,0.7)';
  ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', 150, H - 76);

  // Speed and altitude tapes flanking the horizon.
  verticalTape(ctx, 246, H - 262, 66, 200, speedKt, 40, 10, (v) => Math.round(v), 'left');
  ctx.fillStyle = 'rgba(200,220,210,0.75)';
  ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KTS', 279, H - 246);
  verticalTape(ctx, 326, H - 262, 74, 200, altFt, 400, 100, (v) => Math.round(v), 'right');
  ctx.fillText('ALT FT', 363, H - 246);

  // Vertical speed small readout beside altitude tape.
  const vsFpm = state.verticalSpeed * 196.85;
  ctx.fillStyle = 'rgba(10,18,26,0.8)';
  ctx.beginPath();
  ctx.roundRect(410, H - 262, 70, 46, 6);
  ctx.fill();
  ctx.fillStyle = vsFpm >= 0 ? HUD.accent : HUD.warn;
  ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${vsFpm >= 0 ? '▲' : '▼'}${Math.abs(Math.round(vsFpm))}`, 445, H - 238);
  ctx.fillStyle = 'rgba(200,220,210,0.75)';
  ctx.font = '600 9px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('V/S FPM', 445, H - 224);

  // Navigation cue top-right.
  targetCue(ctx, state, nextRing, W - 190, 96);

  // Throttle and fuel gauges bottom-right.
  ringGauge(ctx, W - 168, H - 150, 44, Math.PI * 0.75, Math.PI * 2.25,
    state.throttle, state.boost ? '#ffd24d' : HUD.accent, 'THROTTLE', `${Math.round(state.throttle * 100)}%`);
  ringGauge(ctx, W - 64, H - 150, 44, Math.PI * 0.75, Math.PI * 2.25,
    state.fuel / PLANE.maxFuel, state.fuel < 20 ? HUD.danger : HUD.accent, 'FUEL', `${Math.round(state.fuel)}`);

  // Score + rings bottom-left, above the mini-map.
  panel(ctx, 24, H - 320, 210, 74);
  ctx.fillStyle = HUD.accent;
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SCORE', 38, H - 296);
  ctx.fillStyle = '#eef6f1';
  ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(String(state.score), 38, H - 268);
  ctx.fillStyle = 'rgba(200,220,210,0.9)';
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`GATES ${state.ringsHit}/${RINGS.count}`, 120, H - 268);

  // Mini-map bottom-left.
  miniMap(ctx, state, rings, 24, H - 232, 168);

  // Warnings / phase banner centre-bottom.
  let warn = null;
  let warnColor = HUD.accent;
  if (state.phase === PHASE.CRASHED) { warn = `CRASHED — ${state.crashReason}`; warnColor = HUD.danger; }
  else if (state.phase === PHASE.LANDED) { warn = 'LANDED — nice touchdown'; warnColor = HUD.accent; }
  else if (state.phase === PHASE.OUT_OF_FUEL) { warn = 'ENGINE OUT — glide to the runway'; warnColor = HUD.danger; }
  else if (state.speed < PLANE.stallSpeed) { warn = 'STALL — lower the nose'; warnColor = HUD.warn; }
  else if (state.fuel < 20) { warn = 'LOW FUEL'; warnColor = HUD.warn; }
  else if (nextRing && state.position.distanceTo(nextRing) < 260) { warn = 'GATE AHEAD'; warnColor = HUD.accent; }
  if (warn) {
    ctx.fillStyle = 'rgba(10,18,26,0.82)';
    const tw = ctx.measureText(warn).width + 40;
    ctx.beginPath();
    ctx.roundRect(W / 2 - tw / 2, H - 96, tw, 34, 17);
    ctx.fill();
    ctx.fillStyle = warnColor;
    ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(warn, W / 2, H - 73);
  }

  // Controls hint, first sortie only.
  if (state.elapsed < 14 && state.phase === PHASE.CRUISE) {
    ctx.fillStyle = 'rgba(200,220,210,0.75)';
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('W/S throttle · ↑/↓ pitch · ←/→ roll · A/D rudder · Shift boost', W / 2, H - 126);
  }
}
