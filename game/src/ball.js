// ball.js: ball physics. Height (z) is in screen pixels above the grass; spin bends
// the ball sideways while it flies, and standing water grabs a rolling ball.

import { puddleDragAt } from './pitch.js';

export const BALL_R = 9;
const GRAVITY = 980;
const AIR_DRAG = 0.12;

export function createBall(G) {
  const c = { x: G.pitch.x + G.pitch.w / 2, y: G.pitch.y + G.pitch.h / 2 };
  return {
    x: c.x, y: c.y, z: 0,
    vx: 0, vy: 0, vz: 0,
    spin: 0, rot: 0,
    owner: null, ownerTeam: -1,
    lastTouch: -1, lastTouchPlayer: null,
    trail: [],
    loose: true,
  };
}

export function resetBallToCentre(G) {
  const b = G.ball;
  const c = { x: G.pitch.x + G.pitch.w / 2, y: G.pitch.y + G.pitch.h / 2 };
  b.x = c.x; b.y = c.y; b.z = 0;
  b.vx = 0; b.vy = 0; b.vz = 0; b.spin = 0;
  b.owner = null; b.ownerTeam = -1; b.loose = true;
  b.trail.length = 0;
}

// A kick: speed in px/s, angle in radians, lift 0..1 sets the launch height,
// spin -1..1 bends the flight left or right.
export function kickBall(G, speed, angle, lift, spin) {
  const b = G.ball;
  b.vx = Math.cos(angle) * speed;
  b.vy = Math.sin(angle) * speed;
  b.vz = lift * 340 + 40;
  if (b.z > 0) b.vz = Math.max(b.vz, 60);
  b.spin = spin;
  b.owner = null; b.ownerTeam = -1; b.loose = true;
}

export function shootBall(G, speed, angle, lift, spin) {
  kickBall(G, speed, angle, lift, spin);
  G.match.shotPending = true;
}

export function updateBall(G, dt) {
  const b = G.ball;
  // Trail for the motion blur, newest first.
  b.trail.unshift({ x: b.x, y: b.y, z: b.z });
  if (b.trail.length > 14) b.trail.pop();

  if (b.owner) {
    // Glued to the carrier's boot, a step ahead of them.
    const p = b.owner;
    const fx = Math.cos(p.facing), fy = Math.sin(p.facing);
    b.x = p.x + fx * 15;
    b.y = p.y + fy * 15;
    b.z = 0;
    b.vx = p.vx; b.vy = p.vy; b.vz = 0;
    b.rot += Math.hypot(p.vx, p.vy) * dt * 0.02;
    return;
  }

  const speed = Math.hypot(b.vx, b.vy);
  // Wind pushes a ball that is in the air.
  if (b.z > 4) {
    const w = G.weather.wind;
    b.vx += Math.cos(w.dir) * w.strength * 46 * dt * (b.z / 60 + 0.3);
    b.vy += Math.sin(w.dir) * w.strength * 46 * dt * (b.z / 60 + 0.3);
    // Curl: spin bends the flight sideways, stronger while the ball is up.
    const px = -Math.sin(Math.atan2(b.vy, b.vx));
    const py = Math.cos(Math.atan2(b.vy, b.vx));
    b.vx += px * b.spin * 260 * dt;
    b.vy += py * b.spin * 260 * dt;
    b.vx *= (1 - AIR_DRAG * dt);
    b.vy *= (1 - AIR_DRAG * dt);
    b.spin *= (1 - 0.6 * dt);
  } else if (speed > 1) {
    // Rolling friction, much heavier in standing water.
    const drag = puddleDragAt(G, b.x, b.y);
    const fr = 0.55 * drag;
    const ns = Math.max(0, speed - fr * speed * dt * 2.4 - 26 * dt);
    b.vx = (b.vx / speed) * ns;
    b.vy = (b.vy / speed) * ns;
    b.spin *= (1 - 1.4 * dt);
  }

  b.x += b.vx * dt;
  b.y += b.vy * dt;
  // Height: gravity pulls it back down, it bounces softly on wet grass.
  if (b.z > 0 || b.vz > 0) {
    b.vz -= GRAVITY * dt;
    b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      if (Math.abs(b.vz) > 130) {
        b.vz = -b.vz * 0.32;
        G.sfx.thud(Math.min(1, Math.abs(b.vz) / 500));
      } else {
        b.vz = 0;
      }
    }
  }
  b.rot += speed * dt * 0.03;
}

export function drawBall(ctx, G) {
  const b = G.ball;
  // Motion trail, fading.
  for (let i = b.trail.length - 1; i >= 1; i--) {
    const t = b.trail[i];
    const a = 0.10 * (1 - i / b.trail.length);
    if (a <= 0.01) continue;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    ctx.beginPath(); ctx.arc(t.x, t.y - t.z, 7, 0, Math.PI * 2); ctx.fill();
  }
  // Shadow on the grass, shrinking and fading as the ball climbs.
  const shScale = Math.max(0.35, 1 - b.z / 260);
  ctx.fillStyle = `rgba(0,0,0,${(0.34 * shScale).toFixed(3)})`;
  ctx.beginPath(); ctx.ellipse(b.x, b.y + 3, 10 * shScale, 4.5 * shScale, 0, 0, Math.PI * 2); ctx.fill();
  // The ball itself, lifted by z.
  const bx = b.x, by = b.y - b.z;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath(); ctx.arc(bx, by, BALL_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Spinning pentagon patches.
  ctx.fillStyle = '#1e293b';
  for (let i = 0; i < 3; i++) {
    const a = b.rot + (i * Math.PI * 2) / 3;
    const px = bx + Math.cos(a) * 4.5, py = by + Math.sin(a) * 4.5;
    ctx.beginPath(); ctx.arc(px, py, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#334155';
  ctx.beginPath(); ctx.arc(bx, by, 1.8, 0, Math.PI * 2); ctx.fill();
}
