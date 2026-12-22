// main.js — boot, input (keyboard + mouse), screen flow, profile/medals
// persistence, and the deterministic ?shot= scenes used for screenshots:
// start (title over the grid), play (mid-race), map (select wall), end
// (podium). Everything else is simulation in race.js, drawing in
// render.js/ui.js, tables in data.js.

import { TRACKS, RACERS, ITEMS, MEDALS } from "./data.js";
import { createRace, updateRace, standings, awardPoints, useItem } from "./race.js";
import { drawRace } from "./render.js";
import { drawTitle, drawSelect, drawMedals, drawResults, drawPause, MENU_ITEMS, menuRect } from "./ui.js";
import { SEG_LEN } from "./track.js";
import { initAudio, setEngine, stopEngine, sfx, toggleMute } from "./audio.js";

const W = 1280;
const H = 720;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = W;
canvas.height = H;

const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") || 20261222);

function loadProfile() {
  try {
    const raw = localStorage.getItem("tidewheel-profile");
    if (raw) return JSON.parse(raw);
  } catch (e) { /* storage blocked: play session-only */ }
  return { medals: [], counts: {}, wins: 0, races: 0, podiums: 0 };
}
function saveProfile() {
  try { localStorage.setItem("tidewheel-profile", JSON.stringify(state.profile)); } catch (e) { /* ignore */ }
}

const state = {
  screen: "title",
  menuIndex: 0,
  sel: { mode: "cup", track: 0, racer: 0, difficulty: 1 },
  race: null,
  cup: null,
  resultsOrder: [],
  newMedals: [],
  profile: loadProfile(),
  paused: false,
  finishTimer: 0,
  awarded: false,
  shot: params.get("shot") || "",
  t: 0,
};

const keys = {};
const input = { steer: 0, throttle: false, brake: false, drift: false, item: false };
let itemQueued = false;

function newRace(trackIndex, mode) {
  state.race = createRace({
    trackDef: TRACKS[trackIndex],
    trackIndex,
    mode,
    difficulty: state.sel.difficulty,
    playerRacer: state.sel.racer,
    seed: seed + trackIndex * 977 + state.profile.races * 31,
    cupPoints: state.cup ? state.cup.points : null,
  });
  state.awarded = false;
  state.finishTimer = 0;
  state.paused = false;
  state.screen = "race";
}

function startFromMenu() {
  const item = MENU_ITEMS[state.menuIndex];
  sfx("select");
  if (item.id === "medals") { state.screen = "medals"; return; }
  state.sel.mode = item.id;
  state.screen = "select";
}

function startSelected() {
  sfx("select");
  if (state.sel.mode === "cup") {
    const cupIndex = Math.floor(state.sel.track / 4);
    state.cup = { index: cupIndex, raceIdx: state.sel.track % 4, points: {} };
    newRace(state.sel.track, "cup");
  } else {
    state.cup = null;
    newRace(state.sel.track, state.sel.mode);
  }
}

const MEDAL_THRESHOLDS = [1, 2, 3, 5, 8, 12, 18, 25, 35, 50, 75, 100];
function awardMedals(race) {
  const p = race.player;
  const hits = [
    true,                                   // First Splash
    p.place <= 3,                           // Podium Lantern
    p.place === 1,                          // Golden Buoy
    p.z > race.floodZ + SEG_LEN * 20,       // Flood Dodger
    p.driftBoosts > 0,                      // Drift Lantern
    !!p.slipOvertake,                       // Slipstream Saint
    !!p.itemGain,                           // Item Alchemist
    p.usedShortcut,                         // Shortcut Cartographer
    !p.spun,                                // Clean Hull
    p.bestPlaceGain >= 6,                   // Comeback Current
  ];
  state.newMedals = [];
  hits.forEach((hit, family) => {
    if (!hit) return;
    state.profile.counts[family] = (state.profile.counts[family] || 0) + 1;
    MEDAL_THRESHOLDS.forEach((need, tier) => {
      const idx = family * 12 + tier;
      if (state.profile.counts[family] >= need && !state.profile.medals.includes(idx)) {
        state.profile.medals.push(idx);
        state.newMedals.push(idx);
      }
    });
  });
  state.profile.races++;
  if (p.place === 1) state.profile.wins++;
  if (p.place <= 3) state.profile.podiums++;
  saveProfile();
}

function finishRace() {
  const race = state.race;
  // Remaining rivals get projected finish times so the table is complete.
  for (const k of race.karts) {
    if (!k.finished) {
      k.finished = true;
      k.finishTime = race.time + Math.max(0.4, (race.trackDef.laps * race.built.length - k.z) / Math.max(2600, k.speed));
    }
  }
  state.resultsOrder = standings(race);
  state.resultsOrder.forEach((k, i) => { k.place = i + 1; });
  if (state.cup) state.cup.points = awardPoints(race);
  awardMedals(race);
  state.screen = "results";
  stopEngine();
}

function nextAfterResults() {
  sfx("select");
  if (state.cup && state.cup.raceIdx < 3) {
    state.cup.raceIdx++;
    newRace(state.cup.index * 4 + state.cup.raceIdx, "cup");
  } else {
    state.cup = null;
    state.screen = "title";
    setupTitleScene();
  }
}

// ---------- deterministic screenshot scenes ----------
function spreadGrid(race, gaps) {
  const rivals = race.karts.filter((k) => !k.isPlayer);
  rivals.forEach((k, i) => {
    k.z = (gaps[i] ?? (8 + i * 7)) * SEG_LEN;
    k.x = [-0.55, 0.5, -0.2, 0.72, -0.75, 0.15, -0.4, 0.6, -0.62, 0.3, -0.12, 0.8, -0.85, 0.42, -0.3][i % 15];
    k.speed = 5200;
  });
  race.player.z = 0;
  race.player.x = 0;
  race.player.speed = 0;
}

function setupTitleScene() {
  state.race = createRace({
    trackDef: TRACKS[10], trackIndex: 10, mode: "cup", difficulty: 1,
    playerRacer: state.sel.racer, seed, cupPoints: null,
  });
  spreadGrid(state.race, [9, 14, 20, 27, 35, 44, 54, 65, 77, 90, 104, 119, 135, 152, 170]);
  state.race.countdown = 0;
  state.race.floodLevel = 0.34;
  state.race.player.item = ITEMS[0];
}

function setupShot(name) {
  if (name === "start") {
    state.screen = "title";
    setupTitleScene();
  } else if (name === "play") {
    state.sel = { mode: "cup", track: 10, racer: 0, difficulty: 1 };
    state.race = createRace({
      trackDef: TRACKS[10], trackIndex: 10, mode: "cup", difficulty: 1,
      playerRacer: 0, seed, cupPoints: null,
    });
    const race = state.race;
    // Park the player just before an item-box row on lap 2, third place,
    // mid drift-boost, flood over half, rivals and crates in frame.
    const lapLen = race.built.length;
    let boxSeg = 34 * 6;
    race.player.z = lapLen + boxSeg * SEG_LEN - SEG_LEN * 9;
    race.player.x = -0.18;
    race.player.speed = 7600;
    race.player.lap = 2;
    race.player.item = ITEMS[3]; // Homing Lantern
    race.player.boostT = 1.4;
    race.player.drifting = 1;
    race.player.driftSide = 1;
    race.player.driftCharge = 1.15;
    race.player.steerVis = 0.7;
    race.player.bestLap = 38.412;
    race.time = 47.3;
    race.countdown = 0;
    race.floodLevel = 0.58;
    race.floodZ = race.player.z - SEG_LEN * 64;
    race.message = "Drift boost! Final-lap water rising…";
    race.messageT = 2;
    race.events = [
      { text: "Sable Inouye took the floating shortcut!", color: "#57ffd2", t: 46.8 },
      { text: "Captain Brine hit kelp!", color: "#2ed573", t: 45.9 },
    ];
    const ahead = [12, 21];
    const behind = [-6, -11, -17, -24, -32, -41, -51, -62, -74, -87, -101, -116];
    let ai = 0, bi = 0;
    for (const k of race.karts) {
      if (k.isPlayer) continue;
      if (ai < ahead.length) { k.z = race.player.z + ahead[ai] * SEG_LEN; k.x = ai ? -0.5 : 0.45; ai++; }
      else { k.z = race.player.z + behind[bi] * SEG_LEN; k.x = [-0.6, 0.55, -0.25, 0.7, -0.8, 0.2][bi % 6]; bi++; }
      k.speed = 7000;
      k.lap = 2;
      k.spray = 0.7;
    }
    race.player.spray = 0.85;
    standings(race).forEach((k, i) => { k.place = i + 1; });
    state.screen = "race";
  } else if (name === "map") {
    state.sel = { mode: "cup", track: 10, racer: 0, difficulty: 1 };
    state.screen = "select";
    setupTitleScene();
  } else if (name === "end") {
    state.sel = { mode: "cup", track: 10, racer: 0, difficulty: 1 };
    state.cup = { index: 2, raceIdx: 2, points: {} };
    state.race = createRace({
      trackDef: TRACKS[10], trackIndex: 10, mode: "cup", difficulty: 1,
      playerRacer: 0, seed, cupPoints: state.cup.points,
    });
    const race = state.race;
    const dist = race.trackDef.laps * race.built.length;
    race.karts.forEach((k, i) => {
      k.finished = true;
      k.finishTime = 112.483 + (k.isPlayer ? 0 : 1.7 + i * 1.93);
      k.z = dist + (16 - i) * SEG_LEN;
    });
    race.player.finishTime = 112.483;
    race.player.bestLap = 36.208;
    race.time = 112.483;
    race.countdown = 0;
    race.floodLevel = 0.92;
    state.resultsOrder = standings(race);
    state.resultsOrder.forEach((k, i) => {
      k.place = i + 1;
      state.cup.points[k.racerIdx] = [50, 43, 39, 34, 30, 26, 22, 18, 15, 12, 10, 8, 6, 4, 2, 1][i];
    });
    state.newMedals = [24, 48]; // Gold Golden Buoy, Gold Drift Lantern
    state.profile.medals = [0, 12, 24, 36, 48, 60, 72, 84, 96, 108];
    state.screen = "results";
  }
}

// ---------- input ----------
function readInput() {
  const left = keys.ArrowLeft || keys.KeyA;
  const right = keys.ArrowRight || keys.KeyD;
  input.steer = (right ? 1 : 0) - (left ? 1 : 0);
  if (mouse.steer !== 0) input.steer = mouse.steer;
  input.throttle = !!(keys.ArrowUp || keys.KeyW || mouse.throttle);
  input.brake = !!(keys.ArrowDown || keys.KeyS);
  input.drift = !!(keys.ShiftLeft || keys.ShiftRight || keys.KeyK || mouse.drift);
  input.item = itemQueued;
  itemQueued = false;
}

const mouse = { steer: 0, throttle: false, drift: false, x: 0, y: 0, down: false };

function canvasPos(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * (W / r.width), y: (ev.clientY - r.top) * (H / r.height) };
}

canvas.addEventListener("pointermove", (ev) => {
  const p = canvasPos(ev);
  mouse.x = p.x; mouse.y = p.y;
  if (state.screen === "race" && mouse.down) {
    mouse.steer = p.x < W * 0.42 ? -1 : p.x > W * 0.58 ? 1 : 0;
  }
});
canvas.addEventListener("pointerdown", (ev) => {
  initAudio();
  const p = canvasPos(ev);
  mouse.down = true; mouse.x = p.x; mouse.y = p.y;
  if (state.screen === "title") {
    MENU_ITEMS.forEach((_, i) => {
      const r = menuRect(i, W);
      if (p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) {
        state.menuIndex = i;
        startFromMenu();
      }
    });
  } else if (state.screen === "select") {
    TRACKS.forEach((_, i) => {
      const col = i % 4, row = Math.floor(i / 4);
      const x = 236 + col * 172, y = 122 + row * 86;
      if (p.x > x && p.x < x + 160 && p.y > y && p.y < y + 76) {
        if (state.sel.track === i) startSelected();
        else { state.sel.track = i; sfx("select"); }
      }
    });
    if (p.x > 936 && p.y > 350 && p.y < 545) {
      state.sel.racer = (state.sel.racer + 1) % RACERS.length;
      sfx("select");
    }
  } else if (state.screen === "race") {
    mouse.throttle = true;
    mouse.steer = p.x < W * 0.42 ? -1 : p.x > W * 0.58 ? 1 : 0;
    if (p.y < H * 0.3) itemQueued = true;
    if (p.y > H * 0.78) mouse.drift = true;
  } else if (state.screen === "results") {
    nextAfterResults();
  } else if (state.screen === "medals") {
    state.screen = "title";
  }
});
window.addEventListener("pointerup", () => {
  mouse.down = false; mouse.throttle = false; mouse.drift = false; mouse.steer = 0;
});

window.addEventListener("keydown", (ev) => {
  initAudio();
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab"].includes(ev.code)) ev.preventDefault();
  if (ev.repeat) { keys[ev.code] = true; return; }
  keys[ev.code] = true;
  if (ev.code === "Space" || ev.code === "KeyE") itemQueued = true;
  if (ev.code === "KeyM") toggleMute();

  if (state.screen === "title") {
    if (ev.code === "ArrowUp" || ev.code === "KeyW") { state.menuIndex = (state.menuIndex + MENU_ITEMS.length - 1) % MENU_ITEMS.length; sfx("select"); }
    if (ev.code === "ArrowDown" || ev.code === "KeyS") { state.menuIndex = (state.menuIndex + 1) % MENU_ITEMS.length; sfx("select"); }
    if (ev.code === "Enter" || ev.code === "Space") startFromMenu();
  } else if (state.screen === "select") {
    if (ev.code === "Escape") state.screen = "title";
    if (ev.code === "ArrowLeft" || ev.code === "KeyA") state.sel.track = (state.sel.track + 23) % 24;
    if (ev.code === "ArrowRight" || ev.code === "KeyD") state.sel.track = (state.sel.track + 1) % 24;
    if (ev.code === "ArrowUp" || ev.code === "KeyW") state.sel.track = (state.sel.track + 20) % 24;
    if (ev.code === "ArrowDown" || ev.code === "KeyS") state.sel.track = (state.sel.track + 4) % 24;
    if (ev.code === "Tab") { state.sel.racer = (state.sel.racer + 1) % RACERS.length; sfx("select"); }
    if (ev.code === "Digit1") state.sel.difficulty = 0;
    if (ev.code === "Digit2") state.sel.difficulty = 1;
    if (ev.code === "Digit3") state.sel.difficulty = 2;
    if (ev.code === "Enter" || ev.code === "Space") startSelected();
  } else if (state.screen === "race") {
    if (ev.code === "KeyP") state.paused = !state.paused;
    if (ev.code === "Escape") { state.screen = "title"; state.cup = null; setupTitleScene(); stopEngine(); }
  } else if (state.screen === "results") {
    if (ev.code === "Enter" || ev.code === "Space") nextAfterResults();
    if (ev.code === "Escape") { state.screen = "title"; state.cup = null; setupTitleScene(); }
  } else if (state.screen === "medals") {
    if (ev.code === "Escape" || ev.code === "Enter") state.screen = "title";
  }
});
window.addEventListener("keyup", (ev) => { keys[ev.code] = false; });

// ---------- frame loop ----------
let lastMs = performance.now();
function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
  lastMs = nowMs;
  if (!state.shot) state.t += dt;
  else state.t = 12.34; // frozen, deterministic screenshot scenes
  const t = state.t;

  if (state.screen === "race" && state.race && !state.paused && !state.shot) {
    readInput();
    const steps = 2;
    for (let i = 0; i < steps; i++) updateRace(state.race, input, dt / steps);
    setEngine(Math.min(1.3, state.race.player.speed / 8400), state.race.player.boostT > 0);
    if (state.race.over && !state.awarded) {
      state.finishTimer += dt;
      if (state.finishTimer > 1.4) { state.awarded = true; finishRace(); }
    }
  } else if (state.screen !== "race") {
    stopEngine();
  }

  // Draw.
  if (state.screen === "title") {
    if (state.race) drawRace(ctx, state.race, W, H, t, { hud: false, playerOffsetX: -368 });
    drawTitle(ctx, state, W, H, t);
  } else if (state.screen === "select") {
    drawSelect(ctx, state, W, H, t);
  } else if (state.screen === "medals") {
    drawMedals(ctx, state, W, H, t);
  } else if (state.screen === "race") {
    drawRace(ctx, state.race, W, H, t, {});
    if (state.paused) drawPause(ctx, W, H);
  } else if (state.screen === "results") {
    if (state.race) drawRace(ctx, state.race, W, H, t, { hud: false, hidePlayer: true, hideRivals: true });
    drawResults(ctx, state, W, H, t);
  }
}

if (state.shot) setupShot(state.shot);
else setupTitleScene();
requestAnimationFrame(frame);
