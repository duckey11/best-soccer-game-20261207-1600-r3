// setpieces.js: corners, free kicks, penalties, throw-ins and goal kicks.
// Each one parks the ball, places the taker, waits for the kick, then
// hands the game back to open play.

import { kickBall } from './ball.js';
import { nearestPlayer } from './players.js';

export function createSetpieceState() {
  return null;
}

function takerFor(G, teamIdx, spot) {
  const team = G.teams[teamIdx];
  const cands = team.players.filter((p) => p.onPitch && !p.sentOff && p.role !== 'GK');
  cands.sort((a, b) => (Math.hypot(a.x - spot.x, a.y - spot.y) - Math.hypot(b.x - spot.x, b.y - spot.y)));
  return cands[0] || team.players[9];
}

function placeForCorner(G, teamIdx, spot) {
  // Attackers crowd the box, defenders pick them up.
  const p = G.pitch;
  const atk = G.attackDir[teamIdx];
  const goalX = atk > 0 ? p.x + p.w : p.x;
  const cy = p.y + p.h / 2;
  const atkTeam = G.teams[teamIdx], defTeam = G.teams[1 - teamIdx];
  atkTeam.players.forEach((pl, i) => {
    if (!pl.onPitch || pl.sentOff || pl.role === 'GK') return;
    pl.x = goalX - atk * (60 + (i % 4) * 46);
    pl.y = cy + ((i % 5) - 2) * 52;
  });
  defTeam.players.forEach((pl, i) => {
    if (!pl.onPitch || pl.sentOff || pl.role === 'GK') return;
    pl.x = goalX - atk * (50 + (i % 4) * 40);
    pl.y = cy + ((i % 5) - 2) * 48;
  });
  const gk = defTeam.players[0];
  gk.x = goalX - atk * 24; gk.y = cy;
}

export function start(G, type, teamIdx, spot) {
  const b = G.ball;
  G.offside = null; // a dead ball kills any offside flag
  b.owner = null; b.ownerTeam = -1; b.loose = true;
  b.x = spot.x; b.y = spot.y; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0;
  const taker = takerFor(G, teamIdx, spot);
  const atk = G.attackDir[teamIdx];
  if (type === 'goalkick') {
    const gk = G.teams[teamIdx].players[0];
    gk.x = spot.x; gk.y = spot.y;
    taker.x = spot.x; taker.y = spot.y;
    b.owner = gk; b.ownerTeam = teamIdx; b.loose = false;
  } else {
    taker.x = spot.x - atk * 16;
    taker.y = spot.y + (spot.y < G.pitch.y + G.pitch.h / 2 ? 14 : -14);
    taker.facing = atk > 0 ? 0 : Math.PI;
  }
  if (type === 'corner') placeForCorner(G, teamIdx, spot);
  G.setpiece = {
    type, team: teamIdx, spot: { ...spot }, taker,
    t: 0, phase: 'setup', power: 0,
    aimX: null, aimY: null,
  };
  G.mode = 'setpiece';
  const names = { corner: 'CORNER', freekick: 'FREE KICK', throwin: 'THROW-IN', goalkick: 'GOAL KICK' };
  G.banner.show(G, names[type] || type.toUpperCase(), G.teams[teamIdx].name, 1.6);
  if (type === 'freekick') G.commentary.say(G, `Free kick for ${G.teams[teamIdx].name}.`);
  if (type === 'corner') G.commentary.say(G, `Corner for ${G.teams[teamIdx].name}. The box is packed.`);
}

function takeCorner(G, sp) {
  const b = G.ball;
  const atk = G.attackDir[sp.team];
  const p = G.pitch;
  const goalX = atk > 0 ? p.x + p.w : p.x;
  const cy = p.y + p.h / 2;
  // Inswinging cross to the penalty spot, with curl.
  const tx = goalX - atk * (70 + G.rng() * 50);
  const ty = cy + (G.rng() - 0.5) * 120;
  const ang = Math.atan2(ty - sp.spot.y, tx - sp.spot.x);
  const dist = Math.hypot(tx - sp.spot.x, ty - sp.spot.y);
  b.lastTouch = sp.team; b.lastTouchPlayer = sp.taker;
  kickBall(G, Math.min(640, dist * 1.9), ang, 0.85, atk * (sp.spot.y < cy ? 0.5 : -0.5) * 0.8);
  G.sfx.kick(0.7);
  G.mode = 'play';
  G.setpiece = null;
}

function takeThrowIn(G, sp) {
  const mate = nearestPlayer(G, sp.team, sp.spot.x + G.attackDir[sp.team] * 80, sp.spot.y, sp.taker);
  const b = G.ball;
  if (mate) {
    const ang = Math.atan2(mate.y - sp.spot.y, mate.x - sp.spot.x);
    b.lastTouch = sp.team; b.lastTouchPlayer = sp.taker;
    kickBall(G, 320, ang, 0.5, 0);
  }
  G.sfx.kick(0.4);
  G.mode = 'play';
  G.setpiece = null;
}

function takeGoalKick(G, sp) {
  const b = G.ball;
  const atk = G.attackDir[sp.team];
  const gk = G.teams[sp.team].players[0];
  b.owner = null; b.ownerTeam = -1; b.loose = true;
  b.x = gk.x; b.y = gk.y;
  const ang = (atk > 0 ? 0 : Math.PI) + (G.rng() - 0.5) * 0.7;
  b.lastTouch = sp.team; b.lastTouchPlayer = gk;
  kickBall(G, 620, ang, 0.6, 0);
  G.sfx.kick(0.7);
  G.mode = 'play';
  G.setpiece = null;
}

function takeFreeKick(G, sp, power, aimX, aimY) {
  const b = G.ball;
  const atk = G.attackDir[sp.team];
  const p = G.pitch;
  const goalX = atk > 0 ? p.x + p.w : p.x;
  const goalCy = p.y + p.h / 2;
  const dist = Math.hypot(goalX - sp.spot.x, goalCy - sp.spot.y);
  const shoot = power > 0 && dist < 340;
  if (shoot) {
    const tx = aimX !== null && aimX !== undefined ? aimX : goalX;
    const ty = aimY !== null && aimY !== undefined ? aimY : goalCy + (G.rng() < 0.5 ? -36 : 36);
    const ang = Math.atan2(ty - sp.spot.y, tx - sp.spot.x);
    b.lastTouch = sp.team; b.lastTouchPlayer = sp.taker;
    kickBall(G, 480 + power * 480, ang, 0.3 + power * 0.4, (G.rng() - 0.5) * 0.7);
    G.teams[sp.team].shots++;
    G.match.shots[sp.team]++;
  } else {
    // Lay it off to a teammate.
    const mate = nearestPlayer(G, sp.team, sp.spot.x + atk * 120, sp.spot.y, sp.taker);
    if (mate) {
      const ang = Math.atan2(mate.y - sp.spot.y, mate.x - sp.spot.x);
      b.lastTouch = sp.team; b.lastTouchPlayer = sp.taker;
      kickBall(G, 380, ang, 0.35, 0);
    }
  }
  G.sfx.kick(0.8);
  G.mode = 'play';
  G.setpiece = null;
}

export function updateSetpiece(G, dt) {
  const sp = G.setpiece;
  if (!sp) { G.mode = 'play'; return; }
  sp.t += dt;
  const human = sp.team === 0 && !G.demo;
  const b = G.ball;
  if (sp.phase === 'setup') {
    // The taker jogs to the ball.
    const dx = sp.spot.x - sp.taker.x, dy = sp.spot.y - sp.taker.y;
    const d = Math.hypot(dx, dy);
    if (d > 6) {
      sp.taker.x += (dx / d) * 130 * dt;
      sp.taker.y += (dy / d) * 130 * dt;
    }
    if (sp.type === 'goalkick') {
      if (human && (G.controls.wasPressed('Space') || G.controls.wasPressed('KeyX')) || (!human && sp.t > 1.4)) {
        takeGoalKick(G, sp);
      }
      return;
    }
    if (sp.t > 0.9) sp.phase = 'ready';
    return;
  }
  // Ready: wait for the kick.
  if (sp.type === 'corner') {
    if (human) {
      if (G.controls.wasPressed('Space') || G.controls.wasPressed('KeyX') || G.controls.mouse.clicked) {
        G.controls.mouse.clicked = null;
        takeCorner(G, sp);
      }
    } else if (sp.t > 2.0) {
      takeCorner(G, sp);
    }
  } else if (sp.type === 'throwin') {
    if (human) {
      if (G.controls.wasPressed('Space') || G.controls.wasPressed('KeyX')) takeThrowIn(G, sp);
    } else if (sp.t > 1.8) {
      takeThrowIn(G, sp);
    }
  } else if (sp.type === 'freekick') {
    if (human) {
      const shot = G.controls.updateShoot(dt, true);
      if (shot.released) {
        takeFreeKick(G, sp, shot.power, G.controls.mouse.x, G.controls.mouse.y);
      } else if (G.controls.wasPressed('Space') || G.controls.wasPressed('KeyX')) {
        takeFreeKick(G, sp, 0, null, null);
      }
    } else if (sp.t > 2.2) {
      const p = G.pitch;
      const atk = G.attackDir[sp.team];
      const goalX = atk > 0 ? p.x + p.w : p.x;
      const goalCy = p.y + p.h / 2;
      const dist = Math.hypot(goalX - sp.spot.x, goalCy - sp.spot.y);
      takeFreeKick(G, sp, dist < 340 ? 0.5 + G.rng() * 0.4 : 0, goalX, goalCy + (G.rng() < 0.5 ? -36 : 36));
    }
  }
}

// ---- penalties ---------------------------------------------------------------

export function setupPenalty(G) {
  const pens = G.match.pens;
  if (!pens) return;
  const teamIdx = pens.order[pens.taken[0] + pens.taken[1]] ?? 0;
  const shooter = pens.shooters[teamIdx][Math.min(pens.taken[teamIdx], 4)];
  const atk = G.attackDir[teamIdx];
  const p = G.pitch;
  const goalX = atk > 0 ? p.x + p.w : p.x;
  const cy = p.y + p.h / 2;
  const spotX = goalX - atk * 92;
  // Everyone else clears the box.
  for (const team of G.teams) {
    for (const pl of team.players) {
      if (!pl.onPitch || pl.sentOff) continue;
      if (pl.role === 'GK') {
        pl.x = goalX - atk * 16;
        pl.y = cy;
      } else if (pl === shooter) {
        pl.x = spotX - atk * 14;
        pl.y = cy + 10;
      } else {
        pl.x = Math.max(p.x + 30, Math.min(p.x + p.w - 30, spotX - atk * (160 + G.rng() * 120)));
        pl.y = p.y + 40 + G.rng() * (p.h - 80);
      }
    }
  }
  const b = G.ball;
  b.owner = null; b.ownerTeam = -1; b.loose = true;
  b.x = spotX; b.y = cy; b.z = 0; b.vx = 0; b.vy = 0; b.vz = 0;
  pens.state = 'aim';
  pens.t = 0;
  pens.shooter = shooter;
  pens.team = teamIdx;
  pens.result = null;
  G.commentary.say(G, `${shooter.name} steps up for ${G.teams[teamIdx].name}. Kick ${pens.taken[0] + pens.taken[1] + 1} of the shootout.`);
}

function resolvePenaltyKick(G, outcome) {
  const pens = G.match.pens;
  const team = pens.team;
  pens.taken[team]++;
  if (outcome === 'goal') {
    pens.scored[team]++;
    G.match.score[team]++;
    G.teams[team].goals++;
    G.match.scorers.push({ team, name: pens.shooter.name, minute: 120 });
    G.goals.netShake = 1;
    G.crowd.roar(G, 1);
    G.crowd.startWave(G);
    G.sfx.goalRoar();
    G.banner.show(G, 'GOAL!', `${pens.shooter.name} scores - ${pens.scored[0]} : ${pens.scored[1]}`, 2.4);
    G.commentary.say(G, `${pens.shooter.name} scores! ${pens.scored[0]} - ${pens.scored[1]} in the shootout.`);
  } else if (outcome === 'saved') {
    const gk = G.teams[1 - team].players[0];
    G.banner.show(G, 'SAVED!', `${gk.name} keeps it out - ${pens.scored[0]} : ${pens.scored[1]}`, 2.4);
    G.commentary.say(G, `Saved by ${gk.name}! Still ${pens.scored[0]} - ${pens.scored[1]}.`);
    G.sfx.parry();
  } else {
    G.banner.show(G, 'MISSED!', `${pens.shooter.name} misses - ${pens.scored[0]} : ${pens.scored[1]}`, 2.4);
    G.commentary.say(G, `${pens.shooter.name} misses the target. ${pens.scored[0]} - ${pens.scored[1]}.`);
    G.crowd.groan(G);
  }
  pens.state = 'done';
  pens.t = 0;
  pens.result = outcome;
  // Is the shootout decided?
  const left = [5 - pens.taken[0], 5 - pens.taken[1]];
  const diff = pens.scored[0] - pens.scored[1];
  let decided = false;
  if (pens.taken[0] >= 5 && pens.taken[1] >= 5) decided = diff !== 0;
  else if (pens.taken[0] === pens.taken[1] && diff > left[1]) decided = true;
  else if (pens.taken[0] === pens.taken[1] && -diff > left[0]) decided = true;
  else if (pens.taken[0] === 5 && pens.taken[1] < 5 && diff > left[1]) decided = true;
  else if (pens.taken[1] === 5 && pens.taken[0] < 5 && -diff > left[0]) decided = true;
  if (decided) {
    pens.winner = diff > 0 ? 0 : 1;
    pens.state = 'finished';
  }
}

export function updatePenalties(G, dt) {
  const pens = G.match.pens;
  if (!pens) return;
  pens.t += dt;
  const b = G.ball;
  if (pens.state === 'aim') {
    const human = pens.team === 0 && !G.demo;
    if (human) {
      const shot = G.controls.updateShoot(dt, true);
      if (shot.released) {
        takePenaltyShot(G, shot.power, shot.curl, G.controls.mouse.x, G.controls.mouse.y);
      }
    } else if (pens.t > 1.6) {
      const atk = G.attackDir[pens.team];
      const p = G.pitch;
      const goalX = atk > 0 ? p.x + p.w : p.x;
      const cy = p.y + p.h / 2;
      takePenaltyShot(G, 0.55 + G.rng() * 0.35, (G.rng() - 0.5) * 0.6, goalX, cy + (G.rng() < 0.5 ? -44 : 44));
    }
    return;
  }
  if (pens.state === 'flight') {
    // The keeper dives as the ball travels.
    const gk = G.teams[1 - pens.team].players[0];
    if (gk.slideT <= 0 && pens.diveDone !== true) {
      // Keeper reads the shot late, commits to a side.
      const side = pens.aimSide || 0;
      gk.slideT = 0.5;
      gk.diveY = (G.pitch.y + G.pitch.h / 2) + side * 52;
      gk.vy = side * 320;
      pens.diveDone = true;
    }
    if (gk.slideT > 0) {
      gk.slideT -= dt;
      gk.y += gk.vy * dt;
      gk.vy *= (1 - 2.4 * dt);
      // A stretched keeper with hands out: the save.
      if (b.z < 60 && Math.hypot(b.x - gk.x, b.y - (gk.diveY ?? gk.y)) < 32) {
        b.owner = gk; b.ownerTeam = gk.team; b.loose = false;
        b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0;
        resolvePenaltyKick(G, 'saved');
        return;
      }
    }
    const p = G.pitch;
    const atk = G.attackDir[pens.team];
    const goalX = atk > 0 ? p.x + p.w : p.x;
    const cy = p.y + p.h / 2;
    const crossed = atk > 0 ? b.x > goalX - 2 : b.x < goalX + 2;
    if (b.owner === gk) {
      resolvePenaltyKick(G, 'saved');
      return;
    }
    if (crossed) {
      if (Math.abs(b.y - cy) < 56 && b.z < 42) resolvePenaltyKick(G, 'goal');
      else resolvePenaltyKick(G, 'miss');
      return;
    }
    if (Math.hypot(b.vx, b.vy) < 40 && b.z === 0) {
      resolvePenaltyKick(G, 'miss');
      return;
    }
    return;
  }
  if (pens.state === 'done' && pens.t > 2.2) {
    setupPenalty(G);
    return;
  }
  if (pens.state === 'finished' && pens.t > 2.6) {
    const winner = pens.winner;
    G.mode = 'result';
    G.modeT = 0;
    G.commentary.say(G, `${G.teams[winner].name} win the shootout ${pens.scored[0]} - ${pens.scored[1]} and lift the Stormharbour Cup.`);
    G.sfx.whistle(3);
    G.match.motm = pens.shooters[winner][0] ? pens.shooters[winner][0].name : G.teams[winner].players[9].name;
  }
}

function takePenaltyShot(G, power, curl, aimX, aimY) {
  const pens = G.match.pens;
  const b = G.ball;
  const atk = G.attackDir[pens.team];
  const p = G.pitch;
  const goalX = atk > 0 ? p.x + p.w : p.x;
  const cy = p.y + p.h / 2;
  const tx = aimX !== undefined && aimX !== null ? aimX : goalX;
  const ty = aimY !== undefined && aimY !== null ? aimY : cy + 40;
  const err = (1 - power) * 14 + 6;
  const finalY = ty + (G.rng() - 0.5) * err * 2;
  const ang = Math.atan2(finalY - b.y, tx - b.x);
  pens.aimSide = Math.sign(finalY - cy) || 1;
  // The keeper guesses the side: right half the time, wrong half the time.
  if (G.rng() < 0.5) pens.aimSide = -pens.aimSide;
  b.lastTouch = pens.team; b.lastTouchPlayer = pens.shooter;
  kickBall(G, 560 + power * 420, ang, 0.22 + power * 0.25, curl * 0.5);
  G.teams[pens.team].shots++;
  G.match.shots[pens.team]++;
  pens.state = 'flight';
  pens.t = 0;
  pens.diveDone = false;
  G.sfx.kick(0.9);
}

export function drawSetpieceHint(ctx, G) {
  const sp = G.setpiece;
  if (!sp || sp.phase !== 'ready') return;
  ctx.fillStyle = 'rgba(8,12,22,0.78)';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let hint = '';
  if (sp.type === 'corner') hint = 'SPACE: whip in the cross  |  click: aim the cross';
  else if (sp.type === 'throwin') hint = 'SPACE: throw to a teammate';
  else if (sp.type === 'freekick') hint = 'Hold S to charge the shot, aim with the mouse, release to strike  |  SPACE: lay it off';
  else if (sp.type === 'goalkick') hint = 'SPACE: launch it long';
  if (hint) {
    const w = ctx.measureText(hint).width + 28;
    ctx.beginPath(); ctx.roundRect(640 - w / 2, 700, w, 30, 6); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(hint, 640, 715);
  }
  // Aim marker for free kicks and penalties.
  if (sp.type === 'freekick' || G.mode === 'penalties') {
    const mx = G.controls.mouse.x, my = G.controls.mouse.y;
    ctx.strokeStyle = 'rgba(245,158,11,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx, my, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mx - 18, my); ctx.lineTo(mx + 18, my); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mx, my - 18); ctx.lineTo(mx, my + 18); ctx.stroke();
  }
}
