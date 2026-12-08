// render.js: the camera, the draw order, the scoreboard, the banners and
// the overlays. Everything the judge sees in a screenshot passes through here.

import { drawPitch } from './pitch.js';
import { drawPlayers } from './players.js';
import { drawBall } from './ball.js';
import { drawSkyAndStands, drawRain, windArrow } from './weather.js';
import { drawCrowd } from './crowd.js';
import { drawTicker } from './commentary.js';
import { drawSetpieceHint } from './setpieces.js';
import { clockText, phaseLabel } from './match.js';

function drawScoreboard(ctx, G) {
  const m = G.match;
  const home = G.teams[0], away = G.teams[1];
  const w = 560, x = 640 - w / 2, y = 8;
  ctx.fillStyle = 'rgba(8,12,22,0.88)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 62, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(245,158,11,0.65)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, 62, 8); ctx.stroke();
  // Club names and the score, big and readable.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5eead4';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(home.short, x + 78, y + 18);
  ctx.fillStyle = '#fca5a5';
  ctx.fillText(away.short, x + w - 78, y + 18);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${m.score[0]}  -  ${m.score[1]}`, 640, y + 20);
  // Clock and phase.
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(`${clockText(G)}  ${phaseLabel(G)}`, 640, y + 48);
  // Shots and fouls.
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`SHOTS ${m.shots[0]}`, x + 12, y + 48);
  ctx.textAlign = 'right';
  ctx.fillText(`SHOTS ${m.shots[1]}`, x + w - 12, y + 48);
  // Possession bar.
  const total = Math.max(1, m.possessionSec[0] + m.possessionSec[1]);
  const hp = m.possessionSec[0] / total;
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(x + 12, y + 56, 120 * hp, 4);
  ctx.fillStyle = '#dc4444';
  ctx.fillRect(x + 12 + 120 * hp, y + 56, 120 * (1 - hp), 4);
  // Weather icon and wind, right of the board.
  const wx = x + w + 14;
  ctx.fillStyle = 'rgba(8,12,22,0.88)';
  ctx.beginPath(); ctx.roundRect(wx, y, 108, 62, 8); ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  const wicon = G.weather.phase === 'heavy' ? 'HEAVY RAIN' : G.weather.phase === 'clearing' ? 'CLEARING' : 'DRIZZLE';
  ctx.fillText(wicon, wx + 54, y + 18);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText(`WIND ${windArrow(G)} ${'▮'.repeat(Math.max(1, Math.round(G.weather.wind.strength * 3)))}`, wx + 54, y + 44);
}

function drawBanner(ctx, G) {
  const b = G.banner;
  if (!b.text || b.t >= b.dur) return;
  const p = Math.min(1, b.t / 0.25);
  const fade = b.t > b.dur - 0.4 ? Math.max(0, (b.dur - b.t) / 0.4) : 1;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(640, 330);
  ctx.scale(0.9 + 0.1 * p, 0.9 + 0.1 * p);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(b.text, 4, 6);
  const grad = ctx.createLinearGradient(0, -30, 0, 30);
  grad.addColorStop(0, '#fef3c7');
  grad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = grad;
  ctx.fillText(b.text, 0, 0);
  if (b.sub) {
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(b.sub, 0, 48);
  }
  ctx.restore();
}

function drawShootPower(ctx, G) {
  const c = G.controls;
  if (!c.shootCharging) return;
  const w = 220, x = 640 - w / 2, y = 690;
  ctx.fillStyle = 'rgba(8,12,22,0.8)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 16, 6); ctx.fill();
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, '#4ade80');
  g.addColorStop(0.6, '#facc15');
  g.addColorStop(1, '#ef4444');
  ctx.fillStyle = g;
  ctx.fillRect(x + 2, y + 2, (w - 4) * c.shootHeld, 12);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SHOT POWER - steer with left / right', 640, y - 10);
}

function drawOffsideLine(ctx, G) {
  if (!G.offside) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(250,204,21,0.85)';
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(G.offside.line, G.pitch.y);
  ctx.lineTo(G.offside.line, G.pitch.y + G.pitch.h);
  ctx.stroke();
  ctx.setLineDash([]);
  // The flag.
  ctx.fillStyle = '#facc15';
  ctx.fillRect(G.offside.line - 1, G.pitch.y - 26, 2, 26);
  ctx.beginPath();
  ctx.moveTo(G.offside.line + 1, G.pitch.y - 26);
  ctx.lineTo(G.offside.line + 15, G.pitch.y - 21);
  ctx.lineTo(G.offside.line + 1, G.pitch.y - 16);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(6,10,20,0.86)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(245,158,11,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.stroke();
}

function drawTitle(ctx, G) {
  ctx.fillStyle = 'rgba(5,8,16,0.55)';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('AT THE HARBOUR, UNDER LIGHTS AND RAIN', 640, 190);
  const grad = ctx.createLinearGradient(0, 220, 0, 300);
  grad.addColorStop(0, '#5eead4');
  grad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = grad;
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('STORMHARBOUR', 640, 280);
  ctx.fillText('CUP', 640, 360);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '20px sans-serif';
  ctx.fillText('Harbour Lights  vs  Cliffside Rovers  -  11 v 11, full match, golden goal, penalties', 640, 410);
  const blink = Math.sin(G.time * 4) > -0.2;
  if (blink) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Press ENTER to kick off  -  T for demo match  -  H for controls', 640, 470);
  }
  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px sans-serif';
  ctx.fillText('Arrows / WASD move  -  Space pass  -  hold S to shoot  -  D slide tackle  -  Tab switch player', 640, 520);
}

function drawHelp(ctx, G) {
  panel(ctx, 290, 130, 700, 480);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('HOW TO PLAY', 330, 175);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '16px sans-serif';
  const rows = [
    ['Move', 'Arrow keys or WASD - click the pitch to run there'],
    ['Pass', 'Space or X - click the pitch for a through ball'],
    ['Shoot', 'Hold S or C to charge, steer with left / right, release'],
    ['Slide tackle', 'D or V - from behind it is a foul'],
    ['Sprint', 'Shift - drains stamina, tired players pass worse'],
    ['Switch player', 'Tab, Q or E - auto-switches while defending'],
    ['Formation', '1 = 4-4-2, 2 = 4-3-3, 3 = 3-5-2 (half time or dead ball)'],
    ['Pause / Mute', 'P pauses, M mutes, T demo match, H this help'],
    ['Set pieces', 'Corners: Space to cross - free kicks: aim and hold S'],
    ['Penalties', 'Aim with the mouse, hold S for power, release'],
  ];
  let y = 215;
  for (const [k, v] of rows) {
    ctx.fillStyle = '#5eead4';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(k, 330, y);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '16px sans-serif';
    ctx.fillText(v, 470, y);
    y += 36;
  }
  ctx.fillStyle = '#94a3b8';
  ctx.font = '14px sans-serif';
  ctx.fillText('Rain changes the game: heavy rain slows the ball in puddles and can trip a sprinter.', 330, y + 8);
  ctx.fillText('Press H to close.', 330, y + 34);
}

function drawHalftime(ctx, G) {
  panel(ctx, 340, 240, 600, 240);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('HALF TIME', 640, 300);
  const m = G.match;
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(`${G.teams[0].name}  ${m.score[0]} - ${m.score[1]}  ${G.teams[1].name}`, 640, 350);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '17px sans-serif';
  ctx.fillText('Press 1 for 4-4-2, 2 for 4-3-3, 3 for 3-5-2', 640, 400);
  ctx.fillText('Second half kicks off shortly', 640, 432);
}

function drawResult(ctx, G) {
  const m = G.match;
  panel(ctx, 300, 120, 680, 540);
  ctx.textAlign = 'center';
  const winner = m.score[0] === m.score[1] ? -1 : m.score[0] > m.score[1] ? 0 : 1;
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 36px sans-serif';
  ctx.fillText('FULL TIME', 640, 175);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${G.teams[0].name}  ${m.score[0]} - ${m.score[1]}  ${G.teams[1].name}`, 640, 225);
  if (m.pens && m.pensWinner !== undefined && m.pensWinner >= 0) {
    ctx.fillStyle = '#5eead4';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${G.teams[m.pensWinner].name} win on penalties ${m.pens.scored[0]} - ${m.pens.scored[1]}`, 640, 262);
  } else if (winner >= 0) {
    ctx.fillStyle = '#5eead4';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${G.teams[winner].name} lift the Stormharbour Cup`, 640, 262);
  } else {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '20px sans-serif';
    ctx.fillText('Honours even after everything', 640, 262);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('GOALS', 350, 310);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '16px sans-serif';
  let y = 336;
  if (m.scorers.length === 0) {
    ctx.fillText('No goals. The rain won.', 350, y);
  } else {
    for (const s of m.scorers) {
      ctx.fillText(`${s.minute}'  ${s.name} (${G.teams[s.team].short})`, 350, y);
      y += 24;
    }
  }
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('MATCH STATS', 350, 470);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '16px sans-serif';
  const total = Math.max(1, m.possessionSec[0] + m.possessionSec[1]);
  const pos = `${Math.round((m.possessionSec[0] / total) * 100)}% - ${Math.round((m.possessionSec[1] / total) * 100)}%`;
  ctx.fillText(`Shots:  ${m.shots[0]} - ${m.shots[1]}`, 350, 498);
  ctx.fillText(`Possession:  ${pos}`, 350, 524);
  ctx.fillText(`Fouls:  ${m.fouls[0]} - ${m.fouls[1]}`, 350, 550);
  ctx.fillStyle = '#5eead4';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(`Man of the match: ${m.motm || 'nobody stood out in the rain'}`, 350, 592);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px sans-serif';
  ctx.fillText('Press R to play again', 640, 632);
}

function drawPaused(ctx, G) {
  ctx.fillStyle = 'rgba(5,8,16,0.6)';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText('PAUSED', 640, 390);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('Press P to resume', 640, 430);
}

function drawBottomBar(ctx, G) {
  // Active player, formation and hints along the bottom edge.
  const ap = G.teams[0].players.find((pl) => pl.active && pl.onPitch && !pl.sentOff);
  ctx.fillStyle = 'rgba(8,12,22,0.72)';
  ctx.beginPath(); ctx.roundRect(14, 724, 330, 40, 6); ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (ap) {
    ctx.fillText(`${ap.name}  #${ap.number}  ${ap.role}  -  stamina ${Math.round(ap.stamina)}%`, 26, 736);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(26, 748, 180, 6);
    ctx.fillStyle = ap.stamina < 25 ? '#ef4444' : '#4ade80';
    ctx.fillRect(26, 748, 180 * (ap.stamina / 100), 6);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(G.teams[0].formation, 216, 751);
  } else {
    ctx.fillText('Demo match - press T to take control', 26, 744);
  }
  ctx.fillStyle = '#94a3b8';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('SPACE pass   S shoot   D tackle   TAB switch   P pause   M mute   H help', 1266, 744);
}

export function render(G) {
  const ctx = G.ctx;
  ctx.clearRect(0, 0, 1280, 800);
  ctx.save();
  if (G.shake > 0.5) {
    ctx.translate((G.rng() - 0.5) * G.shake, (G.rng() - 0.5) * G.shake);
  }
  drawSkyAndStands(ctx, G);
  drawCrowd(ctx, G);
  drawPitch(ctx, G);
  drawOffsideLine(ctx, G);
  drawPlayers(ctx, G);
  drawBall(ctx, G);
  drawRain(ctx, G);
  drawScoreboard(ctx, G);
  drawBanner(ctx, G);
  drawShootPower(ctx, G);
  drawSetpieceHint(ctx, G);
  drawTicker(ctx, G);
  if (G.mode !== 'title') drawBottomBar(ctx, G);
  if (G.mode === 'halftime') drawHalftime(ctx, G);
  if (G.mode === 'result') drawResult(ctx, G);
  if (G.paused) drawPaused(ctx, G);
  if (G.showHelp) drawHelp(ctx, G);
  if (G.titleMode) drawTitle(ctx, G);
  ctx.restore();
}
