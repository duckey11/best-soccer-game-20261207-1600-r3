// weather.js: the three rain phases, the wind, the floodlights, the far
// lightning and the steam that rises when the rain finally eases.

export function createWeather() {
  return {
    phase: 'drizzle', // drizzle | heavy | clearing
    puddleScale: 0.45,
    wind: { dir: 0.4, strength: 0.4 },
    windTimer: 0,
    drops: [],
    splashes: [],
    steam: [],
    flash: 0,
    flashTimer: 14,
  };
}

export function updateWeather(G, dt) {
  const w = G.weather;
  // The wind veers every so often.
  w.windTimer -= dt;
  if (w.windTimer <= 0) {
    w.windTimer = 16 + G.rng() * 14;
    w.wind.dir += (G.rng() - 0.5) * 1.6;
    w.wind.strength = Math.max(0.08, Math.min(1, w.wind.strength + (G.rng() - 0.5) * 0.5));
  }
  // Rain density follows the phase.
  const density = w.phase === 'heavy' ? 1 : w.phase === 'drizzle' ? 0.35 : 0.12;
  const target = Math.floor(340 * density);
  while (w.drops.length < target) {
    w.drops.push({
      x: G.rng() * 1280, y: -20 - G.rng() * 120,
      len: 12 + G.rng() * 14, sp: 620 + G.rng() * 260,
    });
  }
  if (w.drops.length > target) w.drops.length = target;
  for (const d of w.drops) {
    d.y += d.sp * dt;
    d.x += Math.cos(w.wind.dir) * w.wind.strength * 90 * dt + 26 * dt;
    if (d.y > 800) {
      d.y = -20 - G.rng() * 60;
      d.x = G.rng() * 1280;
      // A splash where a drop lands in a puddle.
      if (w.splashes.length < 60 && G.rng() < 0.5) {
        w.splashes.push({ x: d.x, y: 780 - G.rng() * 120, t: 0 });
      }
    }
  }
  for (const s of w.splashes) s.t += dt;
  w.splashes = w.splashes.filter((s) => s.t < 0.35);
  // Steam curls up off the wet grass when the rain eases.
  if (w.phase === 'clearing') {
    if (w.steam.length < 26 && G.rng() < 0.3) {
      w.steam.push({ x: 180 + G.rng() * 920, y: 620, t: 0, r: 12 + G.rng() * 18 });
    }
  }
  for (const s of w.steam) { s.t += dt; s.y -= 14 * dt; }
  w.steam = w.steam.filter((s) => s.t < 4);
  // Distant lightning, rare, only while it rains.
  w.flashTimer -= dt;
  if (w.flashTimer <= 0) {
    w.flashTimer = 18 + G.rng() * 22;
    if (w.phase !== 'clearing') w.flash = 0.35;
  }
  if (w.flash > 0) w.flash = Math.max(0, w.flash - dt * 1.4);
}

export function windArrow(G) {
  const w = G.weather.wind;
  const deg = (w.dir * 180) / Math.PI;
  if (deg > -45 && deg <= 45) return '->';
  if (deg > 45 && deg <= 135) return 'v';
  if (deg > 135 || deg <= -135) return '<-';
  return '^';
}

export function drawSkyAndStands(ctx, G) {
  // Storm sky with the harbour behind the far stand.
  const sky = ctx.createLinearGradient(0, 0, 0, 170);
  if (G.weather.phase === 'clearing') {
    sky.addColorStop(0, '#3a4a6b');
    sky.addColorStop(1, '#7a6a72');
  } else {
    sky.addColorStop(0, '#0d1526');
    sky.addColorStop(1, '#1d2c46');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 170);
  // Lightning wash.
  if (G.weather.flash > 0) {
    ctx.fillStyle = `rgba(220,230,255,${(G.weather.flash * 0.5).toFixed(3)})`;
    ctx.fillRect(0, 0, 1280, 170);
  }
  // Lighthouse, far left, its beam sweeping.
  ctx.fillStyle = '#e8e4d8';
  ctx.fillRect(58, 58, 16, 74);
  ctx.fillStyle = '#b3402f';
  ctx.fillRect(58, 78, 16, 12);
  ctx.fillRect(58, 104, 16, 12);
  ctx.fillStyle = '#ffd97a';
  ctx.fillRect(54, 48, 24, 10);
  const beam = (G.time * 0.5) % (Math.PI * 2);
  ctx.save();
  ctx.translate(66, 53);
  ctx.rotate(Math.sin(beam) * 0.5 - 0.4);
  const bg = ctx.createLinearGradient(0, 0, 190, 0);
  bg.addColorStop(0, 'rgba(255,220,120,0.28)');
  bg.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(190, -26); ctx.lineTo(190, 26); ctx.lineTo(0, 4); ctx.closePath(); ctx.fill();
  ctx.restore();
  // A ship at anchor, far right.
  ctx.fillStyle = '#0a0f1c';
  ctx.fillRect(1090, 108, 130, 16);
  ctx.fillRect(1130, 78, 8, 32);
  ctx.fillRect(1160, 88, 6, 22);
  ctx.fillStyle = 'rgba(255,200,110,0.85)';
  ctx.fillRect(1104, 112, 4, 4); ctx.fillRect(1126, 112, 4, 4); ctx.fillRect(1152, 112, 4, 4);
  // Floodlight towers at the corners.
  drawFloodlight(ctx, 150, 30);
  drawFloodlight(ctx, 1130, 30);
}

function drawFloodlight(ctx, x, y) {
  ctx.strokeStyle = '#3a4763';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x, y + 120); ctx.lineTo(x, y); ctx.stroke();
  ctx.fillStyle = '#ffd97a';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.arc(x + i * 16, y + 6, 5, 0, Math.PI * 2); ctx.fill();
  }
  // Cone of light spilling onto the pitch.
  const g = ctx.createLinearGradient(x, y, x, y + 190);
  g.addColorStop(0, 'rgba(255,240,190,0.16)');
  g.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x - 18, y + 8); ctx.lineTo(x + 18, y + 8); ctx.lineTo(x + 130, y + 195); ctx.lineTo(x - 130, y + 195); ctx.closePath(); ctx.fill();
}

export function drawRain(ctx, G) {
  const w = G.weather;
  const slant = Math.cos(w.wind.dir) * w.wind.strength * 0.12 + 0.05;
  ctx.strokeStyle = 'rgba(190,210,235,0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const d of w.drops) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - slant * d.len, d.y + d.len);
  }
  ctx.stroke();
  // Splash rings on the wet grass.
  ctx.strokeStyle = 'rgba(200,220,245,0.5)';
  for (const s of w.splashes) {
    const r = 2 + s.t * 26;
    ctx.globalAlpha = Math.max(0, 0.5 - s.t * 1.4);
    ctx.beginPath(); ctx.ellipse(s.x, s.y, r, r * 0.35, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Steam wisps.
  for (const s of w.steam) {
    ctx.fillStyle = `rgba(220,225,235,${Math.max(0, 0.10 - s.t * 0.02).toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  }
}
