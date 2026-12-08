// pitch.js: draws the wet pitch, its markings, puddles and reflections.
// The pitch rectangle lives on G.pitch; all world coordinates are canvas pixels.

export function pitchRect(G) {
  return G.pitch;
}

export function pitchCenter(G) {
  const p = G.pitch;
  return { x: p.x + p.w / 2, y: p.y + p.h / 2 };
}

// Puddles grow with the rain phase. Each puddle: centre, radius, depth 0..1.
export function seedPuddles(G) {
  const p = G.pitch;
  const spots = [
    [0.18, 0.30, 46], [0.34, 0.68, 58], [0.52, 0.24, 40], [0.63, 0.55, 62],
    [0.78, 0.32, 50], [0.86, 0.72, 44], [0.27, 0.52, 36], [0.47, 0.78, 42],
    [0.70, 0.82, 38], [0.12, 0.72, 34], [0.58, 0.42, 30], [0.90, 0.48, 36],
  ];
  G.weather.puddles = spots.map(([rx, ry, r]) => ({
    x: p.x + rx * p.w, y: p.y + ry * p.h, r, depth: 0.25 + G.rng() * 0.3,
  }));
}

// Drag factor for a ball rolling through a point: 1 on dry grass, higher in water.
export function puddleDragAt(G, x, y) {
  let drag = 1;
  for (const pud of G.weather.puddles) {
    const dx = x - pud.x, dy = y - pud.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < pud.r) {
      const inside = 1 - d / pud.r;
      drag += pud.depth * G.weather.puddleScale * inside * 2.2;
    }
  }
  return drag;
}

export function inPuddle(G, x, y) {
  for (const pud of G.weather.puddles) {
    const dx = x - pud.x, dy = y - pud.y;
    if (dx * dx + dy * dy < pud.r * pud.r * 0.55) return true;
  }
  return false;
}

function stripeGrass(ctx, p, t) {
  const stripes = 12;
  const sw = p.w / stripes;
  for (let i = 0; i < stripes; i++) {
    const light = i % 2 === 0;
    ctx.fillStyle = light ? '#2f7a33' : '#2a6e2f';
    ctx.fillRect(p.x + i * sw, p.y, sw + 1, p.h);
  }
  // Mowing sheen: a soft diagonal highlight that drifts slowly.
  const grad = ctx.createLinearGradient(p.x, p.y, p.x + p.w, p.y + p.h);
  grad.addColorStop(0, 'rgba(255,255,255,0.05)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  grad.addColorStop(1, 'rgba(180,220,255,0.06)');
  ctx.fillStyle = grad;
  ctx.fillRect(p.x, p.y, p.w, p.h);
}

function drawMarkings(ctx, p) {
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  // Outer boundary.
  ctx.strokeRect(p.x, p.y, p.w, p.h);
  // Halfway line and centre circle + spot.
  ctx.beginPath(); ctx.moveTo(cx, p.y); ctx.lineTo(cx, p.y + p.h); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
  // Penalty boxes, six-yard boxes, penalty spots and arcs, both ends.
  for (const side of [-1, 1]) {
    const gx = side < 0 ? p.x : p.x + p.w;
    const dir = -side; // inward
    const boxW = 128, boxH = 300, sixW = 52, sixH = 168;
    ctx.strokeRect(side < 0 ? p.x : p.x + p.w - boxW, cy - boxH / 2, boxW, boxH);
    ctx.strokeRect(side < 0 ? p.x : p.x + p.w - sixW, cy - sixH / 2, sixW, sixH);
    const spotX = gx + dir * 92;
    ctx.beginPath(); ctx.arc(spotX, cy, 4, 0, Math.PI * 2); ctx.fill();
    // Penalty arc outside the box.
    ctx.beginPath();
    ctx.arc(spotX, cy, 72, side < 0 ? -0.93 : Math.PI - 0.93, side < 0 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
    // Corner arcs.
    for (const cy2 of [p.y, p.y + p.h]) {
      ctx.beginPath();
      ctx.arc(side < 0 ? p.x : p.x + p.w, cy2, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawPuddles(ctx, G) {
  const scale = G.weather.puddleScale;
  if (scale <= 0.05) return;
  for (const pud of G.weather.puddles) {
    const r = pud.r * (0.55 + 0.45 * scale);
    const g = ctx.createRadialGradient(pud.x, pud.y, r * 0.1, pud.x, pud.y, r);
    g.addColorStop(0, 'rgba(150,190,230,0.34)');
    g.addColorStop(0.7, 'rgba(140,180,225,0.20)');
    g.addColorStop(1, 'rgba(140,180,225,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(pud.x, pud.y, r, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    // Bright rim where the floodlight catches the water.
    ctx.strokeStyle = 'rgba(210,230,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(pud.x, pud.y, r * 0.92, r * 0.38, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  }
}

// A goal with a net that sags and shudders. netShake 0..1 decays after a goal.
export function drawGoal(ctx, G, side) {
  const p = G.pitch;
  const cy = p.y + p.h / 2;
  const mouth = 116;
  const gx = side < 0 ? p.x : p.x + p.w;
  const depth = 30;
  const ox = side < 0 ? -depth : depth;
  const shake = G.goals.netShake * 5;
  const wob = Math.sin(G.time * 34) * shake;
  // Net box.
  ctx.fillStyle = 'rgba(220,235,245,0.10)';
  ctx.beginPath();
  ctx.moveTo(gx, cy - mouth / 2); ctx.lineTo(gx + ox, cy - mouth / 2 - 8);
  ctx.lineTo(gx + ox, cy + mouth / 2 + 8); ctx.lineTo(gx, cy + mouth / 2);
  ctx.closePath(); ctx.fill();
  // Net mesh.
  ctx.strokeStyle = 'rgba(235,245,255,0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const y0 = cy - mouth / 2 + t * mouth;
    const y1 = cy - mouth / 2 - 8 + t * (mouth + 16);
    ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx + ox + wob * (0.4 + t * 0.6), y1); ctx.stroke();
  }
  for (let i = 0; i <= 3; i++) {
    const t = i / 3;
    const x0 = gx + ox * t + wob * t;
    ctx.beginPath(); ctx.moveTo(x0, cy - mouth / 2 - 8 * t); ctx.lineTo(x0, cy + mouth / 2 + 8 * t); ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#f4f6f8';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(gx, cy - mouth / 2 - 4); ctx.lineTo(gx, cy + mouth / 2 + 4); ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(gx - 4, cy - mouth / 2 - 4); ctx.lineTo(gx + ox * 0.25, cy - mouth / 2 - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(gx - 4, cy + mouth / 2 + 4); ctx.lineTo(gx + ox * 0.25, cy + mouth / 2 + 4); ctx.stroke();
  ctx.lineCap = 'butt';
}

export function drawPitch(ctx, G) {
  const p = G.pitch;
  // Apron around the pitch.
  ctx.fillStyle = '#1d5c26';
  ctx.fillRect(p.x - 26, p.y - 26, p.w + 52, p.h + 52);
  stripeGrass(ctx, p, G.time);
  drawMarkings(ctx, p);
  drawPuddles(ctx, G);
  // Wet sheen sweeping across the grass.
  const sheen = ctx.createLinearGradient(p.x, p.y, p.x + p.w * 0.3, p.y + p.h);
  sheen.addColorStop(0, 'rgba(200,225,255,0.07)');
  sheen.addColorStop(1, 'rgba(200,225,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(p.x, p.y, p.w, p.h);
  drawGoal(ctx, G, -1);
  drawGoal(ctx, G, 1);
}
