// boot.js: setup, the game loop and the state machine. Wires every module
// together and owns the one shared state object, G.

import { createControls } from './controls.js';
import { createWeather, updateWeather } from './weather.js';
import { createCrowd, updateCrowd } from './crowd.js';
import * as commentaryMod from './commentary.js';
import * as crowdMod from './crowd.js';
import { createSound, initAudio, attachSoundMethods } from './sound.js';
import { createBall, updateBall } from './ball.js';
import { seedPuddles } from './pitch.js';
import {
  createTeams, updatePlayers, activePlayer, switchActive,
  playerPass, playerShoot, playerSlide, setFormation,
} from './players.js';
import {
  createMatch, startMatch, tickClock, checkGoalLine, checkTouchline,
  updateModeTimers, endMatch, phaseLabel, startPenalties,
} from './match.js';
import * as setpiecesMod from './setpieces.js';
import { render } from './render.js';

// A small seeded RNG so screenshots and tests are repeatable.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);

function fitCanvas() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(800 * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const G = {
  ctx,
  canvas,
  time: 0,
  rng: mulberry32(seed),
  mode: 'kickoff',
  modeT: 0,
  titleMode: true,
  demo: true,
  paused: false,
  showHelp: false,
  shake: 0,
  pitch: { x: 150, y: 185, w: 980, h: 470 },
  attackDir: [1, -1],
  teams: [],
  ball: null,
  match: createMatch(),
  weather: createWeather(),
  crowd: null,
  commentary: null,
  sfx: createSound(),
  controls: null,
  setpiece: null,
  setpieces: null,
  goals: { netShake: 0 },
  offside: null,
  banner: {
    text: '', sub: '', t: 0, dur: 0,
    show(g, text, sub, dur) {
      g.banner.text = text; g.banner.sub = sub || ''; g.banner.t = 0; g.banner.dur = dur || 2;
    },
  },
  activePlayerRef: null,
};

// Commentary and crowd are plain state plus the module's verbs.
G.commentary = {
  lines: [], current: 'Welcome to Stormharbour.', currentT: 0,
  say: (g, text) => commentaryMod.say(g, text),
  goal: (g, team, name, min) => commentaryMod.goal(g, team, name, min),
  shot: (g, shooter) => commentaryMod.shot(g, shooter),
};
G.crowd = {
  ...createCrowd(),
  roar: (g, amount) => crowdMod.roar(g, amount),
  startWave: (g) => crowdMod.startWave(g),
  groan: (g) => crowdMod.groan(g),
};
G.setpieces = {
  start: (g, type, team, spot) => setpiecesMod.start(g, type, team, spot),
  setupPenalty: (g) => setpiecesMod.setupPenalty(g),
};
attachSoundMethods(G);
G.controls = createControls(canvas);
G.ball = createBall(G);
createTeams(G);
seedPuddles(G);
startMatch(G); // attract-mode match runs behind the title screen

// Wake audio on the first gesture; browsers block it before that.
function wakeAudio() {
  initAudio(G);
  if (G.sfx.ctx && G.sfx.ctx.state === 'suspended') G.sfx.ctx.resume();
}
window.addEventListener('keydown', wakeAudio, { once: false });
window.addEventListener('mousedown', wakeAudio, { once: false });

function setActiveToNearest() {
  const cur = activePlayer(G);
  if (cur) cur.active = false;
  const b = G.ball;
  let best = null, bd = 1e9;
  for (const pl of G.teams[0].players) {
    if (!pl.onPitch || pl.sentOff) continue;
    const d = (pl.x - b.x) ** 2 + (pl.y - b.y) ** 2;
    if (d < bd) { bd = d; best = pl; }
  }
  if (best) best.active = true;
  G.activePlayerRef = best;
}

function handleInput(dt) {
  const c = G.controls;
  const ap = activePlayer(G);
  G.activePlayerRef = ap;
  // Global keys.
  if (c.wasPressed('KeyM')) {
    const muted = G.sfx.toggleMute();
    G.commentary.say(G, muted ? 'Sound muted.' : 'Sound on.');
  }
  if (c.wasPressed('KeyH')) G.showHelp = !G.showHelp;
  if (c.wasPressed('KeyT')) {
    G.demo = !G.demo;
    if (G.demo) {
      if (ap) ap.active = false;
      G.activePlayerRef = null;
      G.commentary.say(G, 'Demo match: the AI plays both sides. Press T to take control.');
    } else {
      setActiveToNearest();
      G.commentary.say(G, 'You are in control of Harbour Lights.');
    }
  }
  if (c.wasPressed('KeyP') && (G.mode === 'play' || G.mode === 'setpiece' || G.mode === 'penalties')) {
    G.paused = !G.paused;
  }
  if (c.wasPressed('Enter') && G.titleMode) {
    G.titleMode = false;
    G.demo = false;
    startMatch(G);
    setActiveToNearest();
    return;
  }
  if ((c.wasPressed('KeyR') || c.wasPressed('Enter')) && G.mode === 'result') {
    G.titleMode = false;
    G.demo = false;
    startMatch(G);
    setActiveToNearest();
    return;
  }
  if (G.paused || G.titleMode) return;
  // Formations, at half time or a dead ball.
  if (c.wasPressed('Digit1')) setFormation(G, 0, '4-4-2');
  if (c.wasPressed('Digit2')) setFormation(G, 0, '4-3-3');
  if (c.wasPressed('Digit3')) setFormation(G, 0, '3-5-2');
  if (G.mode !== 'play' || G.demo || !ap) return;
  // Switch the controlled player.
  if (c.wasPressed('Tab') || c.wasPressed('KeyQ') || c.wasPressed('KeyE')) switchActive(G, 1);
  const hasBall = G.ball.owner === ap;
  // Pass: Space or X. A fresh mouse click turns it into a through ball.
  if (c.wasPressed('Space') || c.wasPressed('KeyX')) {
    if (hasBall) {
      const click = c.mouse.clicked;
      if (click && G.time - (c.lastClickT || 0) < 1.5) {
        playerPass(G, ap, click.x, click.y, true);
        c.mouse.clicked = null;
      } else {
        const mv = c.moveVector(G);
        const tx = ap.x + (mv ? mv.x : Math.cos(ap.facing)) * 120;
        const ty = ap.y + (mv ? mv.y : Math.sin(ap.facing)) * 120;
        playerPass(G, ap, tx, ty, false);
      }
    }
  }
  // Slide tackle: D or V, only while defending.
  if ((c.wasPressed('KeyD') && !hasBall) || c.wasPressed('KeyV')) {
    if (!hasBall && G.ball.ownerTeam !== 0) playerSlide(G, ap);
  }
  // Shoot: release of S or C after charging.
  const shot = c.updateShoot(dt, hasBall);
  if (shot.released && hasBall) {
    playerShoot(G, ap, Math.max(0.25, shot.power), shot.curl, c.mouse.x, c.mouse.y);
  }
  // A click without the ball sets the run target (controls handles it).
  if (c.mouse.clicked) c.lastClickT = G.time;
}

function playUpdate(G, dt) {
  tickClock(G, dt);
  updatePlayers(G, dt);
  updateBall(G, dt);
  if (G.mode === 'play') {
    checkGoalLine(G);
    if (G.mode === 'play') checkTouchline(G);
  }
}

// One fixed step of the simulation: weather, crowd, commentary, the mode
// machine and the ball. Rendering and input live outside this function.
function stepGame(G, dt) {
  G.time += dt;
  updateWeather(G, dt);
  updateCrowd(G, dt);
  commentaryMod.updateCommentary(G, dt);
  G.sfx.update();
  G.goals.netShake = Math.max(0, G.goals.netShake - dt * 0.8);
  G.shake = Math.max(0, G.shake - dt * 2);
  if (G.banner.text) {
    G.banner.t += dt;
    if (G.banner.t >= G.banner.dur) { G.banner.text = ''; G.banner.sub = ''; }
  }
  switch (G.mode) {
    case 'kickoff':
      updateModeTimers(G, dt);
      updatePlayers(G, dt);
      updateBall(G, dt);
      break;
    case 'play':
      playUpdate(G, dt);
      break;
    case 'goal':
      updateModeTimers(G, dt);
      updatePlayers(G, dt);
      updateBall(G, dt);
      break;
    case 'goldenGoal':
      updateModeTimers(G, dt);
      updateBall(G, dt);
      break;
    case 'halftime':
      updateModeTimers(G, dt);
      break;
    case 'setpiece':
      setpiecesMod.updateSetpiece(G, dt);
      updateBall(G, dt);
      break;
    case 'penalties':
      setpiecesMod.updatePenalties(G, dt);
      updateBall(G, dt);
      break;
    case 'result':
      break;
    default:
      break;
  }
  // The attract match behind the title restarts itself when it ends.
  if (G.titleMode && G.mode === 'result') {
    startMatch(G);
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (SIM) {
    // Simulation: no input, no rendering, thirty fixed 1/60s steps per
    // frame, so a whole match runs in seconds whatever the frame rate.
    for (let i = 0; i < 30; i++) stepGame(G, 1 / 60);
    if (G.mode === 'result') {
      const m = G.match;
      document.title = 'SIMRESULT ' + JSON.stringify({
        score: m.score, shots: m.shots, fouls: m.fouls,
        scorers: m.scorers, pens: m.pens,
        possession: m.possessionSec.map((s) => Math.round(s)),
      });
    }
  } else {
    handleInput(dt);
    if (!G.paused) stepGame(G, dt);
    G.controls.consumePressed();
    render(G);
  }
  requestAnimationFrame(loop);
}

// ---- screenshot staging ----------------------------------------------------
// ?shot=kickoff|goal|penalty|tackle|result stages a scene for screenshots.
function applyShot(shot) {
  if (!shot) return;
  G.titleMode = false;
  G.demo = false;
  startMatch(G);
  const p = G.pitch;
  const cy = p.y + p.h / 2;
  if (shot === 'kickoff') {
    G.match.timeMin = 0;
    return;
  }
  if (shot === 'goal') {
    G.match.timeMin = 34;
    G.match.score = [1, 0];
    G.teams[0].goals = 1;
    G.match.scorers.push({ team: 0, name: 'Milo Strand', minute: 34 });
    G.ball.owner = null; G.ball.ownerTeam = -1;
    G.ball.x = p.x + p.w + 12; G.ball.y = cy - 20; G.ball.z = 10;
    G.ball.vx = 0; G.ball.vy = 0;
    G.goals.netShake = 1;
    G.crowd.roar(G, 1);
    G.crowd.startWave(G);
    G.mode = 'goal';
    G.modeT = 0.4;
    G.banner.show(G, 'GOAL!', 'Harbour Lights - Milo Strand 34\'', 3);
    return;
  }
  if (shot === 'penalty') {
    G.match.timeMin = 105;
    G.match.phase = 'et';
    G.match.score = [2, 2];
    G.teams[0].goals = 2; G.teams[1].goals = 2;
    G.weather.phase = 'clearing';
    G.weather.puddleScale = 0.8;
    G.match.pens = {
      round: 1, turn: 0, taken: [4, 4], scored: [3, 3],
      order: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
      shooters: [
        G.teams[0].players.filter((pl) => pl.role !== 'GK' && pl.onPitch).slice(0, 5),
        G.teams[1].players.filter((pl) => pl.role !== 'GK' && pl.onPitch).slice(0, 5),
      ],
      state: 'aim', t: 0, result: null, winner: -1,
    };
    G.mode = 'penalties';
    G.modeT = 0;
    setpiecesMod.setupPenalty(G);
    G.banner.show(G, 'PENALTIES', 'Shootout 3 - 3, the deciding kick', 3);
    return;
  }
  if (shot === 'tackle') {
    G.match.timeMin = 67;
    G.match.phase = 'second';
    G.match.score = [1, 1];
    G.match.subsDone = true; // the 60th-minute subs already happened
    G.weather.phase = 'heavy';
    G.weather.puddleScale = 1;
    // A defender mid-slide through a puddle, the ball loose ahead of him.
    const def = G.teams[0].players[2];
    def.x = p.x + p.w * 0.45; def.y = cy + 30;
    def.facing = 0.3;
    def.slideT = 0.5;
    def.vx = 300; def.vy = 60;
    def.active = true;
    G.activePlayerRef = def;
    const car = G.teams[1].players[9];
    car.x = def.x + 40; car.y = def.y + 18;
    G.ball.owner = null; G.ball.ownerTeam = -1;
    G.ball.x = def.x + 70; G.ball.y = def.y + 24;
    G.ball.vx = 120; G.ball.vy = 30;
    for (let i = 0; i < 26; i++) {
      G.weather.splashes.push({ x: def.x + (G.rng() - 0.5) * 90, y: def.y + (G.rng() - 0.5) * 40, t: G.rng() * 0.2 });
    }
    // Freeze the frame: an unlisted mode updates nothing, so the tackle
    // stays exactly as staged for the screenshot.
    G.mode = 'tackle';
    G.modeT = 0;
    G.banner.show(G, 'SLIDE TACKLE', 'Through the standing water', 2.4);
    return;
  }
  if (shot === 'result') {
    G.match.timeMin = 90;
    G.match.phase = 'second';
    G.match.score = [3, 2];
    G.teams[0].goals = 3; G.teams[1].goals = 2;
    G.match.shots = [14, 9];
    G.match.fouls = [8, 11];
    G.match.possessionSec = [162, 108];
    G.match.scorers = [
      { team: 0, name: 'Milo Strand', minute: 34 },
      { team: 1, name: 'Tommy Vale', minute: 51 },
      { team: 0, name: 'Kai Drayton', minute: 63 },
      { team: 1, name: 'Rex Hollis', minute: 78 },
      { team: 0, name: 'Owen Gull', minute: 89 },
    ];
    endMatch(G, 'Harbour Lights take the Stormharbour Cup.');
    return;
  }
}

applyShot(params.get('shot'));

// Headless simulation mode (?sim=1): an AI-v-AI match with no rendering, so
// a full game can be fast-forwarded under virtual time for balance testing.
const SIM = params.get('sim') === '1';
if (SIM) {
  G.titleMode = false;
  startMatch(G);
  G.demo = true;
}

// Debug and testing handle: the playtest harness drives the game through this.
window.__stormharbour = {
  G,
  startMatch: () => { G.titleMode = false; G.demo = false; startMatch(G); setActiveToNearest(); },
  setDemo: (on) => { G.demo = on; if (!on) setActiveToNearest(); },
  setMinute: (m) => { G.match.timeMin = m; },
  score: () => [...G.match.score],
  mode: () => G.mode,
  minute: () => G.match.timeMin,
  forceGoal: (team) => {
    const b = G.ball;
    b.owner = null; b.ownerTeam = -1;
    b.x = team === 0 ? G.pitch.x + G.pitch.w + 6 : G.pitch.x - 6;
    b.y = G.pitch.y + G.pitch.h / 2;
    b.z = 0; b.vx = team === 0 ? 400 : -400; b.vy = 0;
    b.lastTouch = team; b.lastTouchPlayer = G.teams[team].players[9];
    checkGoalLine(G);
  },
  startPenalties: () => {
    G.match.score = [2, 2];
    startPenalties(G);
  },
  phase: () => phaseLabel(G),
};

requestAnimationFrame(loop);
