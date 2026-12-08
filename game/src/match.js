// match.js: the clock, the halves, the score, extra time, golden goal,
// the penalty shootout and the substitutions. A match that can end.

import { resetBallToCentre } from './ball.js';
import { placeForKickoff, substitute } from './players.js';

const MIN_PER_SEC = 1 / 3; // one match minute every 3 real seconds: 90 min in 4.5 min
const HALF_MIN = 45;
const ET_MIN = 15;

export function createMatch() {
  return {
    timeMin: 0, half: 1, phase: 'first', // first | second | et | pens
    score: [0, 0],
    shots: [0, 0], fouls: [0, 0],
    possessionSec: [0, 0],
    scorers: [],
    subsDone: false,
    kickoffTeam: 0,
    shotPending: false,
    pens: null,
    motm: null,
  };
}

export function matchMinute(G) {
  return Math.floor(G.match.timeMin);
}

export function clockText(G) {
  const t = G.match.timeMin;
  const m = Math.floor(t);
  const s = Math.floor((t - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function phaseLabel(G) {
  const m = G.match;
  if (m.phase === 'first') return '1ST HALF';
  if (m.phase === 'second') return '2ND HALF';
  if (m.phase === 'et') return 'EXTRA TIME';
  return 'PENALTIES';
}

function goalScored(G, teamIdx, scorer, minute) {
  const m = G.match;
  m.score[teamIdx]++;
  G.teams[teamIdx].goals++;
  const name = scorer ? scorer.name : 'Unknown';
  m.scorers.push({ team: teamIdx, name, minute });
  G.goals.netShake = 1;
  G.crowd.roar(G, 1);
  G.crowd.startWave(G);
  G.sfx.goalRoar();
  G.sfx.whistle(1);
  G.banner.show(G, 'GOAL!', `${G.teams[teamIdx].name} - ${name} ${minute}'`, 3);
  G.commentary.goal(G, teamIdx, name, minute);
  G.mode = 'goal';
  G.modeT = 0;
  // Golden goal ends it at once.
  if (m.phase === 'et') {
    G.mode = 'goldenGoal';
    G.modeT = 0;
    G.banner.show(G, 'GOLDEN GOAL!', `${G.teams[teamIdx].name} win it in extra time`, 3.5);
  }
}

// The ball crossed a goal line. Work out goal, corner, goal kick or a post.
// Which team defends which end flips at half time, so everything here is
// worked out from the current attack directions, never hard-coded.
export function checkGoalLine(G) {
  const b = G.ball;
  const p = G.pitch;
  const cy = p.y + p.h / 2;
  const mouth = 58;
  const barZ = 42;
  if (b.owner) return;
  // The team attacking left scores at the left line; the team attacking
  // right scores at the right line.
  const leftAttacker = G.attackDir[0] === -1 ? 0 : 1;
  const rightAttacker = G.attackDir[0] === 1 ? 0 : 1;
  const leftDefender = 1 - leftAttacker;
  const rightDefender = 1 - rightAttacker;
  // Left line.
  if (b.x < p.x - 4) {
    if (Math.abs(b.y - cy) < mouth && b.z < barZ) {
      // Did it clip the post on the way in?
      if (Math.abs(Math.abs(b.y - cy) - mouth) < 7 && b.z > barZ - 14) {
        postClang(G, -1);
        return;
      }
      goalScored(G, leftAttacker, b.lastTouchPlayer, matchMinute(G));
    } else if (b.lastTouch === leftDefender) {
      // The defender put it behind their own goal: a corner for the attackers.
      G.setpieces.start(G, 'corner', leftAttacker, { x: p.x, y: b.y < cy ? p.y : p.y + p.h });
    } else {
      // The attackers put it out: a goal kick for the defenders.
      G.setpieces.start(G, 'goalkick', leftDefender, { x: p.x + 60, y: cy });
    }
    return;
  }
  if (b.x > p.x + p.w + 4) {
    if (Math.abs(b.y - cy) < mouth && b.z < barZ) {
      if (Math.abs(Math.abs(b.y - cy) - mouth) < 7 && b.z > barZ - 14) {
        postClang(G, 1);
        return;
      }
      goalScored(G, rightAttacker, b.lastTouchPlayer, matchMinute(G));
    } else if (b.lastTouch === rightDefender) {
      G.setpieces.start(G, 'corner', rightAttacker, { x: p.x + p.w, y: b.y < cy ? p.y : p.y + p.h });
    } else {
      G.setpieces.start(G, 'goalkick', rightDefender, { x: p.x + p.w - 60, y: cy });
    }
  }
}

function postClang(G, side) {
  const b = G.ball;
  b.vx = -b.vx * 0.55;
  b.vy = (G.rng() - 0.5) * 260;
  b.vz = Math.abs(b.vz) * 0.3 + 60;
  b.x += side < 0 ? 10 : -10;
  G.sfx.post();
  G.commentary.say(G, 'Off the woodwork! The post saves them.');
  G.crowd.groan(G);
}

// Over a touchline: a throw-in for the other side.
export function checkTouchline(G) {
  const b = G.ball;
  const p = G.pitch;
  if (b.owner) return;
  if (b.y < p.y - 4 || b.y > p.y + p.h + 4) {
    const team = b.lastTouch === 0 ? 1 : 0;
    const x = Math.max(p.x + 20, Math.min(p.x + p.w - 20, b.x));
    const y = b.y < p.y ? p.y : p.y + p.h;
    G.setpieces.start(G, 'throwin', team, { x, y });
  }
}

function startKickoff(G, team) {
  G.match.kickoffTeam = team;
  resetBallToCentre(G);
  placeForKickoff(G, team);
  G.mode = 'kickoff';
  G.modeT = 0;
  G.banner.show(G, 'KICK-OFF', team === 0 ? 'Harbour Lights to start' : 'Cliffside Rovers to start', 1.6);
  G.sfx.whistle(1);
}

function startHalf(G, phase, kickoffTeam) {
  const m = G.match;
  m.phase = phase;
  m.half = phase === 'first' ? 1 : phase === 'second' ? 2 : 3;
  m.timeMin = phase === 'first' ? 0 : phase === 'second' ? 45 : 90;
  // Swap ends after half time.
  if (phase === 'second') {
    G.attackDir = [G.attackDir[0] * -1, G.attackDir[1] * -1];
    for (const team of G.teams) {
      // Formation spots flip with the ends.
      for (const pl of team.players) pl.baseX = G.pitch.x + G.pitch.w - (pl.baseX - G.pitch.x);
    }
  }
  startKickoff(G, kickoffTeam);
}

export function startMatch(G) {
  G.match = createMatch();
  G.attackDir = [1, -1];
  G.weather.phase = 'drizzle';
  G.weather.puddleScale = 0.45;
  G.weather.wind = { dir: G.rng() * Math.PI * 2, strength: 0.3 + G.rng() * 0.3 };
  startHalf(G, 'first', 0);
  G.commentary.say(G, 'Welcome to Stormharbour. Drizzle over the harbour, lights on, a full house under umbrellas.');
}

function halfTime(G) {
  G.mode = 'halftime';
  G.modeT = 0;
  G.sfx.whistle(2);
  G.commentary.say(G, `Half time: ${G.teams[0].name} ${G.match.score[0]} - ${G.match.score[1]} ${G.teams[1].name}. Change formation with 1, 2 or 3.`);
}

function fullTime(G) {
  const m = G.match;
  G.sfx.whistle(3);
  if (m.score[0] === m.score[1] && m.phase === 'second') {
    G.commentary.say(G, 'Level after ninety minutes. Extra time, golden goal, here at Stormharbour.');
    G.weather.phase = 'clearing';
    G.weather.puddleScale = 0.8;
    startHalf(G, 'et', 0);
    return;
  }
  if (m.score[0] === m.score[1] && m.phase === 'et') {
    startPenalties(G);
    return;
  }
  endMatch(G, m.score[0] === m.score[1] ? 'It ends level.' : `${m.score[0] > m.score[1] ? G.teams[0].name : G.teams[1].name} take the Stormharbour Cup.`);
}

export function endMatch(G, line) {
  const m = G.match;
  // Man of the match: most goals, then most shots on the night.
  let best = null, bestScore = -1;
  for (const team of G.teams) {
    for (const pl of team.players) {
      if (!pl.onPitch && !m.scorers.some((s) => s.name === pl.name)) continue;
      const goals = m.scorers.filter((s) => s.name === pl.name).length;
      const score = goals * 10 + (pl.team === 0 ? 0 : 0);
      if (score > bestScore) { bestScore = score; best = pl; }
    }
  }
  m.motm = best ? best.name : G.teams[0].players[9].name;
  G.mode = 'result';
  G.modeT = 0;
  G.commentary.say(G, line);
  G.sfx.whistle(3);
}

export function startPenalties(G) {
  const m = G.match;
  m.phase = 'pens';
  m.pens = {
    round: 1, turn: 0, // 0 home kicks, 1 away kicks
    taken: [0, 0], scored: [0, 0],
    order: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
    shooters: [
      G.teams[0].players.filter((p) => p.role !== 'GK' && p.onPitch).slice(0, 5),
      G.teams[1].players.filter((p) => p.role !== 'GK' && p.onPitch).slice(0, 5),
    ],
    state: 'setup', t: 0, result: null, winner: -1,
  };
  G.mode = 'penalties';
  G.modeT = 0;
  G.commentary.say(G, 'Penalties. Best of five, here under the clearing sky.');
  G.banner.show(G, 'PENALTIES', 'Best of five - sudden death after that', 3);
  G.setpieces.setupPenalty(G);
}

export function tickClock(G, dt) {
  const m = G.match;
  if (G.mode !== 'play' && G.mode !== 'goal') return;
  // Possession accrues to whoever last touched it.
  if (G.ball.ownerTeam >= 0) m.possessionSec[G.ball.ownerTeam] += dt;
  m.timeMin += dt * MIN_PER_SEC;
  // Minute 60: fresh legs.
  if (!m.subsDone && m.timeMin >= 60 && m.phase === 'second') {
    m.subsDone = true;
    substitute(G, 0);
    substitute(G, 1);
  }
  // Weather turns with the match.
  if (m.phase === 'first' && m.timeMin >= 45) {
    halfTime(G);
    return;
  }
  if (m.phase === 'second' && m.timeMin >= 90) {
    fullTime(G);
    return;
  }
  if (m.phase === 'et' && m.timeMin >= 105) {
    fullTime(G);
    return;
  }
  if (m.phase === 'first' && m.timeMin >= 20) {
    G.weather.phase = 'drizzle';
  }
  if (m.phase === 'second' && m.timeMin >= 46) {
    if (G.weather.phase !== 'heavy') {
      G.weather.phase = 'heavy';
      G.weather.puddleScale = 1;
      G.commentary.say(G, 'The rain is hammering down now. Puddles everywhere, umbrellas up all around the ground.');
    }
  }
}

// After a goal celebration, back to the centre spot.
export function afterGoal(G, dt) {
  G.modeT += dt;
  if (G.modeT > 2.6) {
    // The team that conceded kicks off.
    const lastScorer = G.match.scorers[G.match.scorers.length - 1];
    startKickoff(G, lastScorer ? 1 - lastScorer.team : 0);
  }
}

export function afterGoldenGoal(G, dt) {
  G.modeT += dt;
  if (G.modeT > 3.2) endMatch(G, 'Golden goal. The Cup is decided under the lights.');
}

export function updateModeTimers(G, dt) {
  if (G.mode === 'kickoff') {
    G.modeT += dt;
    if (G.modeT > 1.4) { G.mode = 'play'; G.modeT = 0; }
  } else if (G.mode === 'goal') {
    afterGoal(G, dt);
  } else if (G.mode === 'goldenGoal') {
    afterGoldenGoal(G, dt);
  } else if (G.mode === 'halftime') {
    G.modeT += dt;
    if (G.modeT > 7) startHalf(G, 'second', 1);
  }
}
