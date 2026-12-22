// audio.js — tiny WebAudio synth: engine hum, item chimes, splash and spin
// sounds, and a simple harbour-bell melody. Everything is guarded so the
// game is silent-but-fine where audio is blocked, and nothing autoplays
// before the first key press or click.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume().catch(() => {}); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
  } catch (e) {
    ctx = null;
  }
}

export function setEngine(speedRatio, boosting) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165 + (boosting ? 40 : 0), t, 0.08);
  engineGain.gain.setTargetAtTime(muted ? 0 : 0.015 + speedRatio * 0.03, t, 0.1);
}

export function stopEngine() {
  if (!ctx || !engineGain) return;
  engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  } catch (e) { /* silent */ }
}

export function sfx(name) {
  if (!ctx) return;
  if (name === "pickup") { tone(880, 0.12, "sine", 0.09); tone(1320, 0.18, "sine", 0.07); }
  else if (name === "boost") tone(220, 0.45, "sawtooth", 0.06, 880);
  else if (name === "hit") tone(160, 0.3, "square", 0.09, 60);
  else if (name === "spin") tone(600, 0.5, "triangle", 0.08, 120);
  else if (name === "splash") tone(300, 0.25, "sine", 0.05, 90);
  else if (name === "count") tone(440, 0.15, "sine", 0.1);
  else if (name === "go") { tone(880, 0.4, "sine", 0.12); tone(1108, 0.4, "sine", 0.08); }
  else if (name === "lap") { tone(659, 0.15, "sine", 0.09); tone(988, 0.25, "sine", 0.09); }
  else if (name === "finish") { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.35, "triangle", 0.1), i * 140)); }
  else if (name === "select") tone(740, 0.07, "sine", 0.05);
}

export function toggleMute() {
  muted = !muted;
  if (muted) stopEngine();
  return muted;
}
