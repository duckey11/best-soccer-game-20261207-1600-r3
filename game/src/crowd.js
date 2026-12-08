// crowd.js: the stands full of supporters, their umbrellas in the rain,
// the roar meter, the wave that rolls round the ground after a goal and
// the groan when a big chance goes begging.

export function createCrowd() {
  const fans = [];
  // Two stands: the far stand above the pitch and the near stand below it.
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 96; i++) {
      fans.push({
        x: 60 + i * 12.4 + (row % 2) * 6,
        y: 132 - row * 11,
        c: Math.random(),
        ph: Math.random() * 6.28,
        stand: 0,
      });
    }
  }
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 96; i++) {
      fans.push({
        x: 60 + i * 12.4 + (row % 2) * 6,
        y: 690 + row * 12,
        c: Math.random(),
        ph: Math.random() * 6.28,
        stand: 1,
      });
    }
  }
  return {
    fans,
    level: 0, // 0..1, the noise level
    wave: 0, // 0..1, the wave travelling round the stands
    waveX: 0,
    groanT: 0,
  };
}

export function roar(G, amount) {
  G.crowd.level = Math.min(1, G.crowd.level + amount);
}

export function startWave(G) {
  G.crowd.wave = 1;
  G.crowd.waveX = 0;
}

export function groan(G) {
  G.crowd.groanT = 1.2;
  G.crowd.level = Math.min(1, G.crowd.level + 0.35);
}

export function updateCrowd(G, dt) {
  const c = G.crowd;
  c.level = Math.max(0, c.level - dt * 0.25);
  if (c.wave > 0) {
    c.waveX += dt * 900;
    if (c.waveX > 1400) { c.wave = 0; c.waveX = 0; }
  }
  if (c.groanT > 0) c.groanT -= dt;
  // The crowd's noise follows the match: big in a goal, alive in a chance.
  const b = G.ball;
  const nearGoal = Math.min(Math.abs(b.x - G.pitch.x), Math.abs(b.x - (G.pitch.x + G.pitch.w)));
  if (G.mode === 'play' && nearGoal < 220 && b.z < 60) {
    c.level = Math.min(0.6, c.level + dt * 0.35);
  }
}

function fanColor(f, G) {
  // Home teal on the left half of each stand, away coral on the right.
  const home = f.x < 640;
  if (f.c < 0.55) return home ? '#0f766e' : '#dc4444';
  if (f.c < 0.7) return '#f59e0b';
  if (f.c < 0.85) return '#e2e8f0';
  return '#334155';
}

export function drawCrowd(ctx, G) {
  const c = G.crowd;
  const heavy = G.weather.phase === 'heavy';
  for (const f of c.fans) {
    let y = f.y;
    // The wave lifts a band of fans as it passes.
    if (c.wave > 0 && Math.abs(f.x - c.waveX) < 60) y -= 9 * Math.sin((Math.PI * (f.x - c.waveX + 60)) / 120);
    // Excitement bounce.
    const bounce = Math.sin(G.time * 6 + f.ph) * c.level * 2.5;
    ctx.fillStyle = fanColor(f, G);
    ctx.beginPath(); ctx.arc(f.x, y + bounce, 3.4, 0, Math.PI * 2); ctx.fill();
    // Umbrellas open when the rain hammers down.
    if (heavy && f.c < 0.45) {
      ctx.fillStyle = f.c < 0.2 ? '#dc2626' : f.c < 0.32 ? '#2563eb' : '#facc15';
      ctx.beginPath(); ctx.arc(f.x, y - 3 + bounce, 7, Math.PI, 0); ctx.fill();
      ctx.fillRect(f.x - 7, y - 3 + bounce, 14, 1.5);
    }
  }
  // Roar meter, in the gap between the far stand and the pitch.
  ctx.fillStyle = 'rgba(8,12,22,0.72)';
  ctx.beginPath(); ctx.roundRect(18, 138, 150, 20, 5); ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('ROAR', 26, 148);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(64, 143, 92, 10);
  const rw = 92 * c.level;
  const rg = ctx.createLinearGradient(64, 0, 156, 0);
  rg.addColorStop(0, '#38bdf8');
  rg.addColorStop(1, '#f59e0b');
  ctx.fillStyle = rg;
  ctx.fillRect(64, 143, rw, 10);
}
