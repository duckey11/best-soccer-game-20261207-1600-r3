// sound.js: every sound is synthesised with WebAudio. No audio files.
// Whistle, boot on ball, post clang, crowd noise and the rain loop.

export function createSound() {
  const s = {
    ctx: null, master: null, rainGain: null, crowdGain: null,
    muted: false, started: false,
  };
  return s;
}

export function initAudio(G) {
  const s = G.sfx;
  if (s.ctx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    s.ctx = new AC();
    s.master = s.ctx.createGain();
    s.master.gain.value = 0.6;
    s.master.connect(s.ctx.destination);
    // Rain: looped filtered noise.
    const rainBuf = noiseBuffer(s.ctx, 2);
    const rainSrc = s.ctx.createBufferSource();
    rainSrc.buffer = rainBuf; rainSrc.loop = true;
    const rainFilter = s.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass'; rainFilter.frequency.value = 2400; rainFilter.Q.value = 0.4;
    s.rainGain = s.ctx.createGain(); s.rainGain.gain.value = 0.05;
    rainSrc.connect(rainFilter); rainFilter.connect(s.rainGain); s.rainGain.connect(s.master);
    rainSrc.start();
    // Crowd: looped low noise whose gain follows the roar meter.
    const crowdBuf = noiseBuffer(s.ctx, 2);
    const crowdSrc = s.ctx.createBufferSource();
    crowdSrc.buffer = crowdBuf; crowdSrc.loop = true; crowdSrc.playbackRate.value = 0.7;
    const crowdFilter = s.ctx.createBiquadFilter();
    crowdFilter.type = 'lowpass'; crowdFilter.frequency.value = 900;
    s.crowdGain = s.ctx.createGain(); s.crowdGain.gain.value = 0.02;
    crowdSrc.connect(crowdFilter); crowdFilter.connect(s.crowdGain); s.crowdGain.connect(s.master);
    crowdSrc.start();
    s.started = true;
  } catch (e) {
    s.ctx = null;
  }
}

function noiseBuffer(ctx, seconds) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function tone(s, freq, dur, type, vol, slideTo) {
  if (!s.ctx || s.muted) return;
  try {
    const t = s.ctx.currentTime;
    const o = s.ctx.createOscillator();
    const g = s.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(s.master);
    o.start(t); o.stop(t + dur + 0.02);
  } catch (e) { /* headless or suspended: stay silent */ }
}

function noiseBurst(s, dur, vol, freq) {
  if (!s.ctx || s.muted) return;
  try {
    const t = s.ctx.currentTime;
    const src = s.ctx.createBufferSource();
    src.buffer = noiseBuffer(s.ctx, Math.max(0.1, dur));
    const f = s.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = freq || 1200;
    const g = s.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(s.master);
    src.start(t); src.stop(t + dur);
  } catch (e) { /* silent */ }
}

export function attachSoundMethods(G) {
  const s = G.sfx;
  s.whistle = (blasts) => {
    if (!s.ctx) return;
    for (let i = 0; i < (blasts || 1); i++) {
      setTimeout(() => tone(s, 2350, 0.28, 'square', 0.12), i * 320);
    }
  };
  s.kick = (power) => { noiseBurst(s, 0.09, 0.25 + power * 0.3, 900); tone(s, 120, 0.08, 'sine', 0.25, 60); };
  s.thud = (v) => noiseBurst(s, 0.06, 0.1 + v * 0.15, 500);
  s.tackle = () => noiseBurst(s, 0.14, 0.3, 700);
  s.slide = () => noiseBurst(s, 0.2, 0.16, 1400);
  s.slip = () => { noiseBurst(s, 0.25, 0.2, 800); tone(s, 300, 0.25, 'sine', 0.1, 120); };
  s.post = () => { tone(s, 1240, 0.5, 'triangle', 0.22); tone(s, 1860, 0.35, 'triangle', 0.12); };
  s.parry = () => noiseBurst(s, 0.12, 0.3, 1000);
  s.catchBall = () => noiseBurst(s, 0.08, 0.2, 600);
  s.goalRoar = () => {
    if (!s.ctx || s.muted) return;
    try {
      const t = s.ctx.currentTime;
      s.crowdGain.gain.cancelScheduledValues(t);
      s.crowdGain.gain.setValueAtTime(0.5, t);
      s.crowdGain.gain.exponentialRampToValueAtTime(0.03, t + 2.6);
    } catch (e) { /* silent */ }
  };
  // Per-frame: rain and crowd beds follow the weather and the roar meter.
  s.update = () => {
    if (!s.ctx || !s.started) return;
    try {
      const t = s.ctx.currentTime;
      const rainTarget = s.muted ? 0 : (G.weather.phase === 'heavy' ? 0.085 : G.weather.phase === 'drizzle' ? 0.05 : 0.02);
      s.rainGain.gain.setTargetAtTime(rainTarget, t, 0.4);
      const crowdTarget = s.muted ? 0 : 0.015 + G.crowd.level * 0.12;
      s.crowdGain.gain.setTargetAtTime(crowdTarget, t, 0.3);
    } catch (e) { /* silent */ }
  };
  s.toggleMute = () => {
    s.muted = !s.muted;
    if (s.master) s.master.gain.value = s.muted ? 0 : 0.6;
    return s.muted;
  };
}
