// players.js: the two clubs, their kits, movement, stamina and the AI that
// positions them, presses, passes and shoots. One file, one job: people.

import { kickBall } from './ball.js';
import { inPuddle } from './pitch.js';

// Formations as [x, y] spots, x 0 = own goal, 1 = opponents' goal.
const FORMATIONS = {
  '4-4-2': [
    [0.04, 0.50], [0.20, 0.10], [0.20, 0.37], [0.20, 0.63], [0.20, 0.90],
    [0.48, 0.10], [0.48, 0.37], [0.48, 0.63], [0.48, 0.90],
    [0.74, 0.34], [0.74, 0.66],
  ],
  '4-3-3': [
    [0.04, 0.50], [0.20, 0.10], [0.20, 0.37], [0.20, 0.63], [0.20, 0.90],
    [0.46, 0.18], [0.50, 0.50], [0.46, 0.82],
    [0.72, 0.16], [0.78, 0.50], [0.72, 0.84],
  ],
  '3-5-2': [
    [0.04, 0.50], [0.20, 0.18], [0.18, 0.50], [0.20, 0.82],
    [0.44, 0.08], [0.44, 0.32], [0.50, 0.50], [0.44, 0.68], [0.44, 0.92],
    [0.74, 0.34], [0.74, 0.66],
  ],
};
const ROLES = ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'MF', 'FW', 'FW'];

const HOME_NAMES = [
  ['Finn Marsh', 1], ['Cole Brine', 2], ['Ash Tiller', 4], ['Noah Quay', 5], ['Rory Hale', 3],
  ['Jude Fenwick', 6], ['Theo Lumen', 8], ['Kai Drayton', 10], ['Ezra Pike', 7],
  ['Milo Strand', 9], ['Owen Gull', 11],
];
const HOME_BENCH = [['Sam Wexford', 14], ['Levi Cormorant', 15], ['Hugo Tarn', 17]];
const AWAY_NAMES = [
  ['Rowan Crag', 1], ['Dale Merrick', 2], ['Finn Okafor', 4], ['Bram Sutter', 5], ['Kit Lacey', 3],
  ['Alfie Crowe', 6], ['Nate Bracken', 8], ['Silas Fern', 10], ['Jesse Rook', 7],
  ['Tommy Vale', 9], ['Rex Hollis', 11],
];
const AWAY_BENCH = [['Oscar Flint', 13], ['Max Sorrel', 16], ['Jay Kestrel', 19]];

function makePlayer(G, teamIdx, i, name, number, isBench) {
  return {
    id: teamIdx * 100 + i, team: teamIdx, name, number,
    role: ROLES[i] || 'MF',
    x: 0, y: 0, vx: 0, vy: 0, facing: teamIdx === 0 ? 0 : Math.PI,
    baseX: 0, baseY: 0,
    speed: ROLES[i] === 'FW' ? 178 : ROLES[i] === 'MF' ? 170 : 164,
    stamina: 100, slideT: 0, slipT: 0, slideCd: 0, pressT: 0, runPhase: G.rng() * 6,
    card: '', sentOff: false, onPitch: !isBench,
    aiTimer: G.rng() * 0.4, aiHold: null,
    pressure: 0,
  };
}

export function createTeams(G) {
  const home = {
    idx: 0, name: 'Harbour Lights', short: 'HBL', town: 'Stormharbour',
    color: '#0f766e', dark: '#0b4f4a', trim: '#f59e0b', gkColor: '#eab308',
    formation: '4-4-2', players: [], bench: [],
    goals: 0, shots: 0, fouls: 0, cards: [],
  };
  const away = {
    idx: 1, name: 'Cliffside Rovers', short: 'CLR', town: 'Cliffside',
    color: '#dc4444', dark: '#8f2b2b', trim: '#f8fafc', gkColor: '#7c3aed',
    formation: '4-4-2', players: [], bench: [],
    goals: 0, shots: 0, fouls: 0, cards: [],
  };
  HOME_NAMES.forEach(([n, num], i) => home.players.push(makePlayer(G, 0, i, n, num, false)));
  HOME_BENCH.forEach(([n, num], i) => home.bench.push(makePlayer(G, 0, 20 + i, n, num, true)));
  AWAY_NAMES.forEach(([n, num], i) => away.players.push(makePlayer(G, 1, i, n, num, false)));
  AWAY_BENCH.forEach(([n, num], i) => away.bench.push(makePlayer(G, 1, 20 + i, n, num, true)));
  G.teams = [home, away];
  applyFormation(G, home);
  applyFormation(G, away);
  placeForKickoff(G, 0);
}

export function applyFormation(G, team) {
  const spots = FORMATIONS[team.formation];
  const p = G.pitch;
  team.players.forEach((pl, i) => {
    const [rx, ry] = spots[i];
    const mx = team.idx === 0 ? rx : 1 - rx;
    pl.baseX = p.x + mx * p.w;
    pl.baseY = p.y + ry * p.h;
  });
}

export function setFormation(G, teamIdx, form) {
  const team = G.teams[teamIdx];
  if (!FORMATIONS[form]) return;
  team.formation = form;
  applyFormation(G, team);
  G.commentary.say(G, `${team.name} switch to ${form}.`);
}

export function placeForKickoff(G, kickingTeam) {
  const p = G.pitch;
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  for (const team of G.teams) {
    for (const pl of team.players) {
      if (pl.sentOff || !pl.onPitch) continue;
      // Start on the formation spot, pulled toward their own half.
      const dir = team.idx === kickingTeam ? 1 : -1;
      const atk = G.attackDir[team.idx];
      pl.x = pl.baseX + (team.idx === kickingTeam ? -atk * 30 : 0);
      pl.y = pl.baseY;
      pl.vx = 0; pl.vy = 0; pl.slideT = 0; pl.slipT = 0;
      pl.facing = atk > 0 ? 0 : Math.PI;
    }
  }
  // Kickoff takers beside the ball.
  const kickTeam = G.teams[kickingTeam];
  const fw = kickTeam.players.filter((pl) => pl.role === 'FW' && pl.onPitch && !pl.sentOff);
  if (fw[0]) { fw[0].x = cx - 22 * G.attackDir[kickingTeam]; fw[0].y = cy - 6; }
  if (fw[1]) { fw[1].x = cx - 22 * G.attackDir[kickingTeam]; fw[1].y = cy + 16; }
}

export function activePlayer(G) {
  return G.teams[0].players.find((pl) => pl.active && pl.onPitch && !pl.sentOff) || null;
}

export function nearestPlayer(G, teamIdx, x, y, skip) {
  let best = null, bd = 1e9;
  for (const pl of G.teams[teamIdx].players) {
    if (!pl.onPitch || pl.sentOff || pl === skip) continue;
    const d = (pl.x - x) ** 2 + (pl.y - y) ** 2;
    if (d < bd) { bd = d; best = pl; }
  }
  return best;
}

export function switchActive(G, dir) {
  const team = G.teams[0];
  const b = G.ball;
  const cands = team.players.filter((pl) => pl.onPitch && !pl.sentOff && !pl.active);
  if (!cands.length) return;
  cands.sort((a, c) => ((a.x - b.x) ** 2 + (a.y - b.y) ** 2) - ((c.x - b.x) ** 2 + (c.y - b.y) ** 2));
  const cur = activePlayer(G);
  if (cur) cur.active = false;
  const next = dir > 0 ? cands[0] : cands[Math.min(1, cands.length - 1)];
  next.active = true;
}

// ---- actions ---------------------------------------------------------------

export function playerPass(G, passer, tx, ty, through) {
  const b = G.ball;
  const team = G.teams[passer.team];
  // Pick the teammate best aligned with the intended direction.
  let best = null, bestScore = -1e9;
  const dx = tx - passer.x, dy = ty - passer.y;
  const dl = Math.hypot(dx, dy) || 1;
  for (const mate of team.players) {
    if (mate === passer || !mate.onPitch || mate.sentOff) continue;
    const mx = mate.x - passer.x, my = mate.y - passer.y;
    const ml = Math.hypot(mx, my) || 1;
    const align = (dx * mx + dy * my) / (dl * ml);
    const lead = 0.35; // pass ahead of the run
    const openness = 26 - nearestOpponentDist(G, mate);
    const score = align * 2 + (ml < 320 ? 0.4 : 0) + Math.min(1, openness / 20) * 0.6 - ml / 900;
    if (score > bestScore) { bestScore = score; best = { mate, mx: mx + mate.vx * lead, my: my + mate.vy * lead, ml }; }
  }
  const tired = passer.stamina < 30;
  const err = (tired ? 0.16 : 0.05) + (through ? 0.05 : 0);
  let ang, speed;
  if (through && best) {
    // Through ball: ahead of the runner, past the line. Flag it if the
    // runner is beyond the second-last defender when the pass is played.
    const atk = G.attackDir[passer.team];
    const opp = G.teams[1 - passer.team].players.filter((p) => p.onPitch && !p.sentOff);
    const sorted = [...opp].sort((a, b) => (atk > 0 ? b.x - a.x : a.x - b.x));
    const line = sorted[1] ? sorted[1].x : sorted[0].x;
    const cx = G.pitch.x + G.pitch.w / 2;
    const beyond = atk > 0 ? best.mate.x > line + 8 : best.mate.x < line - 8;
    const inHalf = atk > 0 ? best.mate.x > cx : best.mate.x < cx;
    if (beyond && inHalf) {
      G.offside = { player: best.mate, team: passer.team, line, spot: { x: best.mate.x, y: best.mate.y } };
    } else {
      G.offside = null;
    }
    ang = Math.atan2(best.my, best.mx) + (G.rng() - 0.5) * err * 2;
    speed = Math.min(620, best.ml * 2.4 + 120);
    b.lastTouch = passer.team; b.lastTouchPlayer = passer;
    kickBall(G, speed, ang, through ? 0.55 : 0.25, (G.rng() - 0.5) * 0.2);
    G.sfx.kick(0.5);
    return best.mate;
  }
  if (best) {
    ang = Math.atan2(best.my, best.mx) + (G.rng() - 0.5) * err * 2;
    speed = Math.min(560, best.ml * 2.1 + 90);
    b.lastTouch = passer.team; b.lastTouchPlayer = passer;
    kickBall(G, speed, ang, 0.18, (G.rng() - 0.5) * 0.15);
    G.sfx.kick(0.45);
    return best.mate;
  }
  // Nobody to pass to: knock it forward.
  ang = Math.atan2(dy, dx);
  b.lastTouch = passer.team; b.lastTouchPlayer = passer;
  kickBall(G, 300, ang, 0.2, 0);
  G.sfx.kick(0.4);
  return null;
}

export function playerShoot(G, shooter, power, curl, aimX, aimY) {
  const b = G.ball;
  const atk = G.attackDir[shooter.team];
  const p = G.pitch;
  const goalX = atk > 0 ? p.x + p.w : p.x;
  const goalCy = p.y + p.h / 2;
  // Aim: mouse point if given, else the far post the shooter is not facing.
  let tx = goalX, ty = goalCy + (shooter.y < goalCy ? 34 : -34);
  if (aimX !== undefined) { tx = aimX; ty = aimY; }
  const ang = Math.atan2(ty - shooter.y, tx - shooter.x);
  const speed = 420 + power * 560;
  const lift = 0.25 + power * 0.45;
  const tired = shooter.stamina < 30;
  const wobble = (tired ? 0.10 : 0.045) * (1 - power * 0.4);
  const finalAng = ang + (G.rng() - 0.5) * wobble * 2;
  b.lastTouch = shooter.team; b.lastTouchPlayer = shooter;
  kickBall(G, speed, finalAng, lift, curl * 0.85);
  G.teams[shooter.team].shots++;
  G.match.shots[shooter.team]++;
  G.sfx.kick(0.8 + power * 0.4);
  G.commentary.shot(G, shooter);
}

export function playerSlide(G, tackler) {
  if (tackler.slideT > 0 || tackler.slipT > 0) return;
  tackler.slideT = 0.5;
  tackler.stamina = Math.max(0, tackler.stamina - 6);
  const sp = 330;
  tackler.vx = Math.cos(tackler.facing) * sp;
  tackler.vy = Math.sin(tackler.facing) * sp;
  G.sfx.slide();
}

// ---- AI --------------------------------------------------------------------

function nearestOpponentDist(G, pl) {
  const opp = G.teams[1 - pl.team];
  let bd = 1e9;
  for (const o of opp.players) {
    if (!o.onPitch || o.sentOff) continue;
    const d = Math.hypot(o.x - pl.x, o.y - pl.y);
    if (d < bd) bd = d;
  }
  return bd;
}

function goalDist(G, pl) {
  const atk = G.attackDir[pl.team];
  const p = G.pitch;
  const gx = atk > 0 ? p.x + p.w : p.x;
  return Math.hypot(gx - pl.x, (p.y + p.h / 2) - pl.y);
}

function aiCarrier(G, p, dt) {
  p.aiTimer -= dt;
  if (p.aiTimer > 0) return;
  p.aiTimer = 0.3 + G.rng() * 0.25;
  const b = G.ball;
  const dist = goalDist(G, p);
  const pressure = nearestOpponentDist(G, p);
  const atk = G.attackDir[p.team];
  const goalX = atk > 0 ? G.pitch.x + G.pitch.w : G.pitch.x;
  const goalCy = G.pitch.y + G.pitch.h / 2;
  // Shoot when close and the angle is there. Round 2 still saw 36 shots a
  // match: carriers reached the box almost every attack and shot at once.
  // The gate is tighter and the trigger rarer, so a carrier in range more
  // often passes or dribbles on instead of shooting on sight.
  if (dist < 250 && Math.abs(p.y - goalCy) < 130 && G.rng() < 0.45) {
    const corner = G.rng() < 0.5 ? -1 : 1;
    playerShoot(G, p, 0.45 + G.rng() * 0.4, (G.rng() - 0.5) * 0.5, goalX, goalCy + corner * 38);
    return;
  }
  // Pass when pressed, or to switch the play.
  if (pressure < 42 || G.rng() < 0.3) {
    const mates = G.teams[p.team].players.filter((m) => m !== p && m.onPitch && !m.sentOff);
    const target = mates[Math.floor(G.rng() * mates.length)];
    if (target) {
      const through = G.rng() < 0.3 && dist < 520;
      playerPass(G, p, target.x + (through ? atk * 70 : 0), target.y, through);
      return;
    }
  }
  // Dribble into space, toward goal.
  p.aiHold = { x: p.x + atk * 120 + (G.rng() - 0.5) * 160, y: p.y + (goalCy - p.y) * 0.25 + (G.rng() - 0.5) * 120 };
}

function aiKeeper(G, gk, dt) {
  const b = G.ball;
  const atk = G.attackDir[gk.team];
  const p = G.pitch;
  // The keeper guards their OWN goal: the end opposite the way they attack.
  const lineX = atk > 0 ? p.x : p.x + p.w;
  const cy = p.y + p.h / 2;
  // Holding the ball after a save: roll it out to a defender, quickly.
  if (b.owner === gk) {
    gk.holdT = (gk.holdT || 0) + dt;
    if (gk.holdT > 0.7) {
      gk.holdT = 0;
      const mates = G.teams[gk.team].players.filter((m) => m.onPitch && !m.sentOff && (m.role === 'DF' || m.role === 'MF'));
      const mate = mates[Math.floor(G.rng() * mates.length)];
      if (mate) {
        const ang = Math.atan2(mate.y - gk.y, mate.x - gk.x);
        b.lastTouch = gk.team; b.lastTouchPlayer = gk;
        kickBall(G, 430, ang, 0.4, 0);
        G.sfx.kick(0.5);
      }
    }
    return;
  }
  gk.holdT = 0;
  // Stand on the line between the ball and the middle of the goal.
  const t = 0.12;
  const wantX = lineX + atk * 26;
  const wantY = cy + (b.y - cy) * t;
  moveToward(G, gk, wantX, wantY, 150, dt);
  // Dive at a shot heading for the goal they guard.
  const ballToGoal = atk > 0 ? b.vx < -240 : b.vx > 240;
  const distToLine = Math.abs(b.x - lineX);
  if (ballToGoal && distToLine < 340 && b.z < 70 && gk.slideT <= 0) {
    const reachY = b.y + (b.vy / (b.vx || 1)) * (lineX - b.x);
    if (Math.abs(reachY - cy) < 95) {
      gk.slideT = 0.55; // the dive
      // Three dives in ten, the keeper reads it wrong and goes the other way.
      const misread = G.rng() < 0.25;
      gk.diveY = misread ? cy + (cy - reachY) : reachY;
      gk.vx = 0; gk.vy = Math.sign(gk.diveY - gk.y || 1) * 360;
    }
  }
  // The dive itself is resolved in updateOnePlayer's slide branch, which
  // runs while slideT is up: aiKeeper only starts the dive.
  if (gk.slideT <= 0) gk.diveY = undefined;
}

function moveToward(G, pl, tx, ty, speed, dt) {
  const dx = tx - pl.x, dy = ty - pl.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { pl.vx *= 0.8; pl.vy *= 0.8; return; }
  const sp = Math.min(speed, d * 4);
  pl.vx = (dx / d) * sp;
  pl.vy = (dy / d) * sp;
  pl.facing = Math.atan2(dy, dx);
}

function updateOnePlayer(G, pl, dt) {
  const b = G.ball;
  const team = G.teams[pl.team];
  const isActive = pl.active && pl.team === 0 && !G.demo;
  const hasBall = b.owner === pl;

  // Stamina: sprint drains, jogging restores.
  const sprinting = pl.sprinting === true;
  if (sprinting && (Math.abs(pl.vx) > 20 || Math.abs(pl.vy) > 20)) {
    pl.stamina = Math.max(0, pl.stamina - 13 * dt);
  } else if (Math.hypot(pl.vx, pl.vy) < 60) {
    pl.stamina = Math.min(100, pl.stamina + 11 * dt);
  } else {
    pl.stamina = Math.min(100, pl.stamina + 6 * dt);
  }
  if (pl.slideCd > 0) pl.slideCd -= dt;
  const tired = pl.stamina < 25;
  let speedMul = tired ? 0.76 : 1;
  if (sprinting) speedMul *= 1.42;
  if (hasBall) speedMul *= 0.86;

  if (pl.slipT > 0) {
    pl.slipT -= dt;
    pl.vx *= (1 - 3 * dt); pl.vy *= (1 - 3 * dt);
  } else if (pl.slideT > 0) {
    pl.slideT -= dt;
    // Sliding keeps its burst, then friction bites.
    pl.vx *= (1 - 1.6 * dt); pl.vy *= (1 - 1.6 * dt);
    // A diving keeper meets the shot with outstretched hands. One chance:
    // if they got a hand to it they usually hold it or parry it, and if
    // they misread the flight the ball goes past them.
    if (pl.role === 'GK' && pl.diveY !== undefined) {
      const b = G.ball;
      if (!b.owner && b.z < 60 && Math.abs(b.x - pl.x) < 40 && Math.abs(b.y - pl.diveY) < 45) {
        if (G.rng() < 0.82) {
          if (G.rng() < 0.6) {
            b.owner = pl; b.ownerTeam = pl.team; b.loose = false;
            b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0;
            pl.holdT = 0;
            G.commentary.say(G, `${pl.name} gathers it safely.`);
            G.sfx.catchBall();
          } else {
            const away = pl.team === 0 ? 1 : -1;
            // A parry clears it properly: hard and upfield, so the rebound
            // does not drop straight back to the shooter's feet.
            kickBall(G, 480, (G.rng() - 0.5) * 0.9 + (away > 0 ? 0 : Math.PI), 0.5, 0);
            G.commentary.say(G, `${pl.name} parries it away!`);
            G.sfx.parry();
          }
        } else {
          G.commentary.say(G, `${pl.name} gets a hand to it but cannot hold on!`);
        }
        pl.slideT = 0;
        pl.diveY = undefined;
      }
    }
    // Win the ball if the slide meets the carrier.
    if (b.owner && b.owner.team !== pl.team) {
      const carrier = b.owner;
      if (Math.hypot(carrier.x - pl.x, carrier.y - pl.y) < 26 && b.z < 30) {
        const behind = (pl.x - carrier.x) * Math.cos(carrier.facing) + (pl.y - carrier.y) * Math.sin(carrier.facing) < 0;
        if (behind && G.rng() < 0.32) {
          foulCommitted(G, pl, carrier);
        } else if (G.rng() < 0.65) {
          b.owner = null; b.ownerTeam = -1; b.loose = true;
          kickBall(G, 200 + G.rng() * 120, Math.atan2(pl.vy, pl.vx) + (G.rng() - 0.5), 0.15, 0);
          G.sfx.tackle();
          G.commentary.say(G, `${pl.name} slides in and wins it cleanly.`);
        }
        // Otherwise the slide goes past and the carrier rides the challenge.
      }
    }
  } else if (isActive) {
    // Human control: keys or a clicked point.
    const mv = G.controls.moveVector(G);
    if (mv) {
      const sp = pl.speed * speedMul;
      pl.vx = mv.x * sp; pl.vy = mv.y * sp;
      if (Math.hypot(mv.x, mv.y) > 0.1) pl.facing = Math.atan2(mv.y, mv.x);
      pl.sprinting = G.controls.sprinting();
    } else {
      pl.vx *= (1 - 8 * dt); pl.vy *= (1 - 8 * dt);
      pl.sprinting = false;
    }
  } else if (pl.role === 'GK') {
    aiKeeper(G, pl, dt);
  } else {
    // Off-ball AI: hold the shape, shifted toward the ball; press when close.
    const atk = G.attackDir[pl.team];
    const ballSide = (b.x - (G.pitch.x + G.pitch.w / 2)) / (G.pitch.w / 2); // -1..1
    const shiftX = ballSide * (pl.role === 'FW' ? 150 : pl.role === 'MF' ? 110 : 60);
    const shiftY = (b.y - (G.pitch.y + G.pitch.h / 2)) * (pl.role === 'DF' ? 0.18 : 0.3);
    let tx = pl.baseX + shiftX * (team.idx === 0 ? 1 : 1);
    let ty = pl.baseY + shiftY;
    // Mirror the shift for the away side's shape.
    if (team.idx === 1) tx = pl.baseX + shiftX;
    const weHaveIt = b.ownerTeam === pl.team;
    const oppHasIt = b.ownerTeam === 1 - pl.team;
    const distBall = Math.hypot(b.x - pl.x, b.y - pl.y);
    if (b.ownerTeam === -1) {
      // Loose ball: only the nearest teammate chases it, the rest hold
      // shape. Without this nobody ever goes to a loose ball and attacks
      // die on every bobble, throw-in and kickoff (baseline sim: ~4 open
      // shots a match, ~8s of possession per team).
      let nearest = null, nd = 1e9;
      for (const mate of team.players) {
        if (!mate.onPitch || mate.sentOff) continue;
        const d = Math.hypot(mate.x - b.x, mate.y - b.y);
        if (d < nd) { nd = d; nearest = mate; }
      }
      if (nearest === pl && distBall < 220) {
        moveToward(G, pl, b.x, b.y, pl.speed * speedMul * 0.95, dt);
        pl.sprinting = distBall > 70;
      } else {
        moveToward(G, pl, tx, ty, pl.speed * speedMul * 0.85, dt);
      }
    } else if (oppHasIt && distBall < (pl.role === 'DF' ? 200 : 300)) {
      // Press the carrier. Defenders join the press only when the ball is
      // close to them, so the shape does not empty out.
      tx = b.x; ty = b.y;
      moveToward(G, pl, tx, ty, pl.speed * speedMul * 1.05, dt);
      // Close enough to go to ground: a slide tackle, sometimes a foul.
      // Gated by pressT (a decision every few seconds), not a per-step
      // dice roll: at 60 steps a second even a 0.08 chance fires almost
      // every time a presser gets close, which is how round 1 reached
      // 50-90 fouls a match.
      if (pl.pressT > 0) pl.pressT -= dt;
      if (distBall < 30 && pl.slideT <= 0 && pl.slideCd <= 0 && pl.pressT <= 0) {
        pl.pressT = 2.5 + G.rng() * 2;
        if (G.rng() < 0.5) {
          playerSlide(G, pl);
          pl.slideCd = 5 + G.rng() * 3;
        }
      }
    } else if (weHaveIt && hasBall === false) {
      // Make a run: push up and offer a lane.
      const ahead = pl.role === 'FW' ? 90 : 30;
      tx += atk * ahead;
      moveToward(G, pl, tx, ty, pl.speed * speedMul * 0.9, dt);
    } else if (hasBall) {
      aiCarrier(G, pl, dt);
      if (pl.aiHold) {
        moveToward(G, pl, pl.aiHold.x, pl.aiHold.y, pl.speed * speedMul, dt);
        if (Math.hypot(pl.aiHold.x - pl.x, pl.aiHold.y - pl.y) < 24) pl.aiHold = null;
      }
    } else {
      moveToward(G, pl, tx, ty, pl.speed * speedMul * 0.85, dt);
    }
    pl.sprinting = oppHasIt && distBall < 200;
  }

  // Heavy rain + sprint in a puddle: sometimes a player goes over.
  if (G.weather.phase === 'heavy' && sprinting && inPuddle(G, pl.x, pl.y) && G.rng() < 0.0016) {
    pl.slipT = 0.9;
    if (hasBall) {
      b.owner = null; b.ownerTeam = -1; b.loose = true;
      kickBall(G, 120, G.rng() * Math.PI * 2, 0.2, 0);
    }
    G.commentary.say(G, `${pl.name} slips in the standing water!`);
    G.sfx.slip();
  }

  pl.x += pl.vx * dt;
  pl.y += pl.vy * dt;
  // Stay inside the pitch apron.
  const p = G.pitch;
  pl.x = Math.max(p.x - 14, Math.min(p.x + p.w + 14, pl.x));
  pl.y = Math.max(p.y - 14, Math.min(p.y + p.h + 14, pl.y));
  if (Math.hypot(pl.vx, pl.vy) > 30) pl.runPhase += dt * Math.hypot(pl.vx, pl.vy) * 0.055;
}

function foulCommitted(G, tackler, victim) {
  const b = G.ball;
  b.owner = null; b.ownerTeam = -1; b.loose = true;
  b.vx = 0; b.vy = 0; b.z = 0;
  b.x = victim.x; b.y = victim.y;
  const team = G.teams[tackler.team];
  team.fouls++;
  G.match.fouls[tackler.team]++;
  const hard = tackler.sprinting || G.rng() < 0.3;
  if (hard && !tackler.card) {
    tackler.card = 'yellow';
    G.commentary.say(G, `Yellow card for ${tackler.name}, a late slide from behind.`);
    G.banner.show(G, 'YELLOW CARD', `${tackler.name} - ${team.name}`, 2.2);
  } else {
    G.commentary.say(G, `Foul by ${tackler.name}. Free kick for ${G.teams[victim.team].name}.`);
  }
  G.sfx.whistle(1);
  G.setpieces.start(G, 'freekick', victim.team, { x: victim.x, y: victim.y });
}

export function tryTrap(G) {
  const b = G.ball;
  if (b.owner || b.z > 30) return;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 480) return; // too hot to control first time
  // The single nearest player to the ball traps it. The old version walked
  // team 0 first, so on any contested loose ball the home side always won
  // it: baseline sim possession ran ~2:1 for Harbour Lights.
  let best = null, bd = 1e9;
  for (const team of G.teams) {
    for (const pl of team.players) {
      if (!pl.onPitch || pl.sentOff || pl.slideT > 0 || pl.slipT > 0) continue;
      const d = Math.hypot(pl.x - b.x, pl.y - b.y);
      if (d < 17 && d < bd) { bd = d; best = pl; }
    }
  }
  if (best) {
    const pl = best;
    // The flagged runner takes it: offside, the flag goes up.
    if (G.offside && pl === G.offside.player) {
      G.offside = null;
      G.sfx.whistle(1);
      G.banner.show(G, 'OFFSIDE', `${pl.name} had strayed beyond the last defender`, 2.2);
      G.commentary.say(G, `Offside! ${pl.name} was beyond the line when the ball was played.`);
      G.setpieces.start(G, 'freekick', 1 - pl.team, { x: pl.x, y: pl.y });
      return;
    }
    G.offside = null;
    const firstTouchBad = G.rng() < (pl.stamina < 30 ? 0.22 : 0.08) && speed > 200;
    if (firstTouchBad) {
      // Heavy first touch in the wet: the ball bobbles away.
      kickBall(G, 140, Math.atan2(b.vy, b.vx) + (G.rng() - 0.5) * 1.4, 0.25, 0);
      G.commentary.say(G, `A heavy first touch from ${pl.name} in the wet.`);
    } else {
      b.owner = pl; b.ownerTeam = pl.team; b.loose = false;
      b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0;
      b.lastTouch = pl.team; b.lastTouchPlayer = pl;
      if (pl.team === 0 && !G.demo) {
        const cur = activePlayer(G);
        if (cur && cur !== pl) { cur.active = false; pl.active = true; }
      }
    }
  }
}

export function updatePlayers(G, dt) {
  // Auto-switch the human's player while defending.
  if (!G.demo && (G.mode === 'play')) {
    const b = G.ball;
    const defending = b.ownerTeam === 1 || (b.ownerTeam === -1 && b.lastTouch === 1);
    if (defending) {
      const cur = activePlayer(G);
      const near = nearestPlayer(G, 0, b.x, b.y);
      if (near && cur !== near && Math.hypot(near.x - b.x, near.y - b.y) < 190) {
        if (cur) cur.active = false;
        near.active = true;
      }
    }
  }
  for (const team of G.teams) {
    for (const pl of team.players) {
      if (!pl.onPitch || pl.sentOff) continue;
      updateOnePlayer(G, pl, dt);
    }
  }
  tryTrap(G);
}

export function substitute(G, teamIdx) {
  const team = G.teams[teamIdx];
  if (!team.bench.length) return;
  // The two most tired outfield players make way.
  const tired = team.players
    .filter((pl) => pl.onPitch && !pl.sentOff && pl.role !== 'GK')
    .sort((a, b) => a.stamina - b.stamina)
    .slice(0, 2);
  for (const out of tired) {
    const sub = team.bench.shift();
    if (!sub) break;
    sub.onPitch = true;
    sub.x = out.x; sub.y = out.y;
    sub.baseX = out.baseX; sub.baseY = out.baseY;
    sub.stamina = 100; sub.facing = out.facing;
    sub.role = out.role;
    out.onPitch = false;
    team.players[team.players.indexOf(out)] = sub;
    G.commentary.say(G, `Substitution for ${team.name}: ${sub.name} replaces ${out.name}.`);
  }
  G.banner.show(G, 'SUBSTITUTION', 'Fresh legs for ' + team.name, 2.4);
}

// ---- drawing ----------------------------------------------------------------

const SKIN = ['#e8b98a', '#c98d5f', '#8d5a3b', '#f0c8a0'];

function drawOnePlayer(ctx, G, pl) {
  const team = G.teams[pl.team];
  const isGK = pl.role === 'GK';
  const shirt = isGK ? team.gkColor : team.color;
  const trim = isGK ? '#f8fafc' : team.trim;
  const sliding = pl.slideT > 0;
  const slipped = pl.slipT > 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(pl.x, pl.y + 10, 13, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(pl.x, pl.y);
  if (slipped) ctx.rotate(1.35);
  else if (sliding) ctx.rotate(0.5 * Math.sign(pl.vy || 1));
  // Legs, pumping with the run.
  const run = Math.sin(pl.runPhase) * (Math.hypot(pl.vx, pl.vy) > 40 ? 5 : 1.5);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(-3 - run * 0.7, 11); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3, 2); ctx.lineTo(3 + run * 0.7, 11); ctx.stroke();
  // Torso.
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.roundRect(-8, -9, 16, 15, 6);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(-8, -2, 16, 2.5);
  // Arms.
  ctx.strokeStyle = shirt;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-8, -5); ctx.lineTo(-12, 3 + run * 0.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -5); ctx.lineTo(12, 3 - run * 0.4); ctx.stroke();
  // Head.
  ctx.fillStyle = SKIN[pl.id % SKIN.length];
  ctx.beginPath(); ctx.arc(0, -14, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath(); ctx.arc(0, -16, 5.6, Math.PI, Math.PI * 2); ctx.fill();
  // Number on the back.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(pl.number), 0, -1);
  ctx.restore();
  // Card marker.
  if (pl.card === 'yellow') {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(pl.x + 9, pl.y - 22, 5, 7);
  }
  // Active player ring, name and stamina.
  if (pl.active && pl.team === 0) {
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(pl.x, pl.y + 4, 17, 12, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(10,15,26,0.75)';
    const label = pl.name;
    ctx.font = 'bold 11px sans-serif';
    const w = ctx.measureText(label).width + 10;
    ctx.beginPath(); ctx.roundRect(pl.x - w / 2, pl.y - 38, w, 15, 4); ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, pl.x, pl.y - 30);
    // Stamina bar.
    ctx.fillStyle = 'rgba(10,15,26,0.7)';
    ctx.fillRect(pl.x - 16, pl.y - 22, 32, 4);
    ctx.fillStyle = pl.stamina < 25 ? '#ef4444' : '#4ade80';
    ctx.fillRect(pl.x - 16, pl.y - 22, 32 * (pl.stamina / 100), 4);
  }
}

export function drawPlayers(ctx, G) {
  const all = [];
  for (const team of G.teams) {
    for (const pl of team.players) {
      if (pl.onPitch && !pl.sentOff) all.push(pl);
    }
  }
  all.sort((a, b) => a.y - b.y);
  for (const pl of all) drawOnePlayer(ctx, G, pl);
}
