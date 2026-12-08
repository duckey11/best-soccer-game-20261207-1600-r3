// commentary.js: the text commentator. One ticker line at the bottom of
// the screen, a short history, and the lines the match itself triggers.

export function createCommentary() {
  return {
    lines: [],
    current: 'Welcome to Stormharbour.',
    currentT: 0,
  };
}

export function say(G, text) {
  const c = G.commentary;
  c.lines.push(text);
  if (c.lines.length > 40) c.lines.shift();
  c.current = text;
  c.currentT = 0;
  const el = document.getElementById('status');
  if (el) el.textContent = text;
}

export function updateCommentary(G, dt) {
  G.commentary.currentT += dt;
}

export function goal(G, teamIdx, scorer, minute) {
  const team = G.teams[teamIdx].name;
  const lines = [
    `GOAL! ${scorer} smashes it in for ${team} on ${minute} minutes!`,
    `GOAL at Stormharbour! ${scorer} finds the net, ${team} lead the dance.`,
    `It's in! ${scorer} wheels away, the Harbour end erupts on ${minute} minutes.`,
  ];
  say(G, lines[Math.floor(G.rng() * lines.length)]);
}

export function shot(G, shooter) {
  const lines = [
    `${shooter.name} lets fly!`,
    `${shooter.name} has a go from distance.`,
    `A strike from ${shooter.name}, through the rain.`,
  ];
  if (G.rng() < 0.5) say(G, lines[Math.floor(G.rng() * lines.length)]);
}

export function drawTicker(ctx, G) {
  const c = G.commentary;
  ctx.fillStyle = 'rgba(8,12,22,0.82)';
  ctx.fillRect(0, 770, 1280, 30);
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('COMMENTARY', 16, 785);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '13px sans-serif';
  const maxW = 1080;
  let text = c.current;
  while (ctx.measureText(text).width > maxW && text.length > 4) text = text.slice(0, -4);
  ctx.fillText(text, 130, 785);
}
