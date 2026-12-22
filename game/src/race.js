// race.js — the simulation: kart physics, drift boost, slipstream, the
// chasing flood wall and rising water, 12 items with comeback-weighted
// draws, rubber-banded AI rivals, laps, places and championship points.
// Rendering lives in render.js; this file never touches the canvas.

import { RACERS, ITEMS, SURFACES, WEATHERS, DIFFICULTIES, POINTS } from "./data.js";
import { buildTrack, segmentAt, isUnderwater, SEG_LEN } from "./track.js";
import { makeRng, clamp, lerp } from "./rng.js";
import { sfx } from "./audio.js";

export const BASE_TOP_SPEED = 8400;   // world units per second at stat 7
const ACCEL = 3000;
const BRAKE = 6200;
const DECEL = 1400;
const OFFROAD_LIMIT = 0.42;
const FLOOD_LIMIT = 0.6;

export function createRace(opts) {
  const { trackDef, trackIndex, mode, difficulty, playerRacer, seed, cupPoints } = opts;
  const rng = makeRng(seed);
  const built = buildTrack(trackDef, seed + trackIndex * 101);
  const surface = SURFACES[trackDef.surface];
  const weather = WEATHERS[trackDef.weather];
  const diff = DIFFICULTIES[difficulty];

  // Grid: 16 karts, two abreast, player starts 8th so there is a pack to
  // hunt and a flood wall at everyone's back. Time trial runs solo + ghost.
  const order = RACERS.map((_, i) => i).filter((i) => i !== playerRacer);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.splice(7, 0, playerRacer);
  const gridOrder = mode === "trial" ? [playerRacer] : order;

  const karts = gridOrder.map((racerIdx, gridPos) => {
    const r = RACERS[racerIdx];
    const row = Math.floor(gridPos / 2);
    return {
      racerIdx,
      isPlayer: racerIdx === playerRacer,
      gridPos,
      x: gridPos % 2 === 0 ? -0.42 : 0.42,
      z: -row * SEG_LEN * 1.6,
      speed: 0,
      steerVis: 0,
      item: null,
      itemTimer: 0,
      boostT: 0, shieldT: 0, ghostT: 0, starT: 0, magnetT: 0,
      spinT: 0, slowT: 0, anchorT: 0,
      drifting: 0, driftCharge: 0, driftSide: 0,
      slipT: 0, inSlipstream: false,
      lap: 1, lapStart: 0, lastLap: 0, bestLap: Infinity,
      finished: false, finishTime: 0, place: gridPos + 1,
      startPlace: gridPos + 1, bestPlaceGain: 0,
      usedShortcut: false, spun: false, itemGain: false, driftBoosts: 0,
      aiOffset: (rng() - 0.5) * 1.1,
      aiSkill: 0.92 + rng() * 0.13,
      aiItemAt: 0,
      spray: 0,
      topSpeed: BASE_TOP_SPEED * (0.9 + r.stat[0] * 0.022) * (racerIdx === playerRacer ? 1 : diff.ai),
    };
  });

  return {
    trackDef, trackIndex, mode, difficulty, diff, surface, weather,
    built, karts, rng,
    player: karts.find((k) => k.isPlayer),
    time: 0,
    countdown: 3.2,
    floodLevel: 0.12,                 // water height, 0..1, rises every lap
    floodZ: -SEG_LEN * 46,            // the wall of water chasing the pack
    projectiles: [],
    events: [],                       // {text, color, t} for the HUD ticker
    particles: [],
    cupPoints: cupPoints || null,
    over: false,
    message: "",
    messageT: 0,
  };
}

export function standings(race) {
  return [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.z - a.z;
  });
}

function pushEvent(race, text, color) {
  race.events.unshift({ text, color: color || "#fff", t: race.time });
  race.events = race.events.slice(0, 5);
}

function say(race, text) {
  race.message = text;
  race.messageT = 2.2;
}

// Item draw weighted by place: the leader gets defence, the tail gets the
// comeback tools. This is what keeps 16-kart races undecided to the line.
export function drawItem(race, kart) {
  const place = kart.place;
  const pool = [];
  for (const item of ITEMS) {
    let w = 10;
    if (place <= 2) w = ["shield", "slick", "decoy", "spring", "repair"].includes(item.id) ? 16 : 2;
    else if (place <= 6) w = ["boost", "homing", "bomb", "magnet", "ghost"].includes(item.id) ? 14 : 6;
    else if (place <= 11) w = ["boost", "star", "homing", "bomb", "ghost"].includes(item.id) ? 14 : 6;
    else w = ["star", "anchor", "boost", "bomb"].includes(item.id) ? 18 : 4;
    for (let i = 0; i < w; i++) pool.push(item);
  }
  return pool[Math.floor(race.rng() * pool.length)];
}

function spinKart(race, kart, byItem) {
  if (kart.starT > 0 || kart.ghostT > 0) return false;
  if (kart.shieldT > 0) {
    kart.shieldT = 0;
    if (kart.isPlayer) { say(race, "Lantern Shield ate the hit!"); sfx("pickup"); }
    return false;
  }
  kart.spinT = 1.15;               // exactly one spin, then you drive again
  kart.spun = true;
  kart.speed *= 0.25;
  if (kart.isPlayer) { say(race, byItem ? "Spun out! Recover and chase!" : "Spun out!"); sfx("spin"); }
  return true;
}

export function useItem(race, kart) {
  if (!kart.item || kart.finished) return;
  const item = kart.item;
  kart.item = null;
  const seg = segmentAt(race.built, kart.z);
  const placeBefore = kart.place;
  kart.pendingGainCheck = { placeBefore, at: race.time + 4 };
  if (kart.isPlayer) say(race, `${item.name}!`);
  switch (item.id) {
    case "boost": kart.boostT = Math.max(kart.boostT, 2.2); if (kart.isPlayer) sfx("boost"); break;
    case "shield": kart.shieldT = 12; break;
    case "ghost": kart.ghostT = 4; break;
    case "star": kart.starT = 6; kart.boostT = Math.max(kart.boostT, 6); if (kart.isPlayer) sfx("boost"); break;
    case "magnet": kart.magnetT = 5; break;
    case "repair":
      kart.spinT = 0; kart.slowT = 0; kart.anchorT = 0;
      kart.boostT = Math.max(kart.boostT, 0.9);
      break;
    case "slick": seg.slicks.push({ x: kart.x, kind: "kelp" }); break;
    case "decoy": seg.slicks.push({ x: kart.x, kind: "decoy" }); break;
    case "spring": seg.slicks.push({ x: kart.x, kind: "spring" }); break;
    case "homing": {
      const ahead = standings(race).filter((k) => k !== kart && k.z > kart.z && !k.finished);
      race.projectiles.push({ kind: "homing", x: kart.x, z: kart.z + SEG_LEN, speed: kart.speed + 5200, owner: kart, target: ahead[ahead.length - 1] || null, life: 6 });
      break;
    }
    case "bomb":
      race.projectiles.push({ kind: "bomb", x: kart.x, z: kart.z + SEG_LEN * 6, speed: kart.speed + 2600, owner: kart, life: 1.1 });
      break;
    case "anchor": {
      const leader = standings(race)[0];
      if (leader && leader !== kart) {
        leader.anchorT = 2.5;
        pushEvent(race, `${RACERS[kart.racerIdx].name} anchored the leader!`, "#a4b0be");
        if (leader.isPlayer) say(race, "Anchored! Fight the chain!");
      } else kart.boostT = Math.max(kart.boostT, 1.6);
      break;
    }
  }
}

function updateProjectiles(race, dt) {
  for (const p of race.projectiles) {
    p.life -= dt;
    if (p.kind === "homing" && p.target && !p.target.finished) {
      p.x = lerp(p.x, p.target.x, dt * 3.2);
      p.speed = Math.max(p.speed, p.target.speed + 3400);
      p.z += p.speed * dt;
      if (p.z >= p.target.z - SEG_LEN * 0.4) {
        if (spinKart(race, p.target, true)) {
          pushEvent(race, `${RACERS[p.owner.racerIdx].name}'s lantern found ${RACERS[p.target.racerIdx].name}!`, "#ff6b81");
        }
        p.life = 0;
      }
    } else if (p.kind === "bomb") {
      p.z += p.speed * dt;
      p.speed = Math.max(1200, p.speed - 5200 * dt);
      if (p.life <= 0) {
        for (const k of race.karts) {
          if (k !== p.owner && Math.abs(k.z - p.z) < SEG_LEN * 2.4 && Math.abs(k.x - p.x) < 0.95) {
            if (k.shieldT > 0 || k.starT > 0 || k.ghostT > 0) spinKart(race, k, true);
            else { k.slowT = Math.max(k.slowT, 1.6); k.speed *= 0.45; if (k.isPlayer) { say(race, "Tide Bomb splash!"); sfx("splash"); } }
          }
        }
        burst(race, p.x, p.z, "#54a0ff", 26);
      }
    }
  }
  race.projectiles = race.projectiles.filter((p) => p.life > 0);
}

export function burst(race, x, z, color, n) {
  for (let i = 0; i < n; i++) {
    race.particles.push({
      x, z, vx: (race.rng() - 0.5) * 2.4, vz: (race.rng() - 0.5) * 2600,
      vy: race.rng() * 2.2, y: 0.2, life: 0.5 + race.rng() * 0.6, color, size: 2 + race.rng() * 4,
    });
  }
}

// One fixed-ish step of the whole race. input: {steer -1..1, throttle, brake,
// drift, item} for the player; AI drives everyone else.
export function updateRace(race, input, dt) {
  const grip = race.surface.grip * race.weather.grip;
  if (race.countdown > 0) {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const after = Math.ceil(race.countdown);
    if (after !== before && after > 0) sfx("count");
    if (race.countdown <= 0) { say(race, "GO! Outrun the flood!"); sfx("go"); }
    for (const k of race.karts) k.steerVis = k.isPlayer ? input.steer : 0;
    return;
  }
  race.time += dt;
  race.messageT = Math.max(0, race.messageT - dt);

  // The flood: level rises with the leader's progress; the wall itself
  // advances at a pace that punishes dawdling but never eats a clean race.
  const leader = standings(race)[0];
  const raceDist = race.trackDef.laps * race.built.length;
  const progress = clamp(leader.z / raceDist, 0, 1);
  race.floodLevel = clamp(0.12 + progress * 0.95 * race.diff.flood * race.weather.flood, 0.12, 1);
  const wallPace = BASE_TOP_SPEED * 0.62 * race.diff.flood;
  race.floodZ += wallPace * dt;
  const wallCap = leader.z - SEG_LEN * 30;
  if (race.floodZ > wallCap) race.floodZ = wallCap;

  for (const kart of race.karts) {
    updateKart(race, kart, kart.isPlayer ? input : aiInput(race, kart, dt), dt, grip);
  }
  collideKarts(race);
  updateProjectiles(race, dt);

  // Places, laps, finish.
  const order = standings(race);
  order.forEach((k, i) => {
    k.place = i + 1;
    k.bestPlaceGain = Math.max(k.bestPlaceGain, k.startPlace - k.place);
    if (k.pendingGainCheck && race.time > k.pendingGainCheck.at) {
      if (k.place < k.pendingGainCheck.placeBefore) k.itemGain = true;
      k.pendingGainCheck = null;
    }
  });
  for (const k of race.karts) {
    const lapNow = Math.floor(k.z / race.built.length) + 1;
    if (lapNow > k.lap && !k.finished) {
      k.lastLap = race.time - k.lapStart;
      k.bestLap = Math.min(k.bestLap, k.lastLap);
      k.lapStart = race.time;
      k.lap = lapNow;
      if (k.isPlayer && lapNow <= race.trackDef.laps) {
        say(race, lapNow === race.trackDef.laps ? "Final lap — the water is at the rooftops!" : `Lap ${lapNow} — the flood rises!`);
        sfx("lap");
      }
    }
    if (!k.finished && k.z >= raceDist) {
      k.finished = true;
      k.finishTime = race.time;
      if (k.isPlayer) {
        say(race, `Finished ${ordinal(k.place)}!`);
        sfx("finish");
        race.over = true;
      } else {
        pushEvent(race, `${RACERS[k.racerIdx].name} finished ${ordinal(k.place)}`, RACERS[k.racerIdx].color);
      }
    }
  }
  // Particles drift and die.
  for (const p of race.particles) {
    p.life -= dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.vy -= 5.5 * dt;
    if (p.y < 0) p.y = 0;
  }
  race.particles = race.particles.filter((p) => p.life > 0).slice(-260);
}

export function ordinal(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function aiInput(race, kart, dt) {
  const ahead = segmentAt(race.built, kart.z + SEG_LEN * 9);
  const here = segmentAt(race.built, kart.z);
  // Racing line: lean into the coming curve; flooded low road pushes the
  // braver AI onto the floating shortcut once it floats.
  let targetX = clamp(-ahead.curve * 0.16 + kart.aiOffset * 0.55, -0.82, 0.82);
  if (here.shortcut && race.floodLevel > 0.4 && kart.aiSkill > 0.98) targetX = 1.35;
  else if (isUnderwater(here, race.floodLevel) && kart.boostT <= 0) targetX = clamp(targetX + 0.5, -0.85, 0.85);
  // Dodge dropped kelp when close.
  for (const s of here.slicks) {
    if (Math.abs(s.x - kart.x) < 0.45) targetX = clamp(s.x + (kart.x < s.x ? -0.8 : 0.8), -0.9, 0.9);
  }
  const steer = clamp((targetX - kart.x) * 2.4, -1, 1);
  const curveAhead = Math.abs(ahead.curve);
  const brake = curveAhead > 3.1 && kart.speed > kart.topSpeed * 0.82;
  const drift = curveAhead > 2.2 && Math.abs(steer) > 0.55;
  if (kart.item && race.time > kart.aiItemAt) {
    kart.aiItemAt = race.time + 2.5 + race.rng() * 4;
    useItem(race, kart);
  }
  return { steer, throttle: !brake, brake, drift, item: false };
}

function updateKart(race, kart, input, dt, grip) {
  const racer = RACERS[kart.racerIdx];
  const seg = segmentAt(race.built, kart.z);
  const speedRatio = clamp(kart.speed / kart.topSpeed, 0, 1.4);

  for (const key of ["boostT", "shieldT", "ghostT", "starT", "magnetT", "spinT", "slowT", "anchorT"]) {
    kart[key] = Math.max(0, kart[key] - dt);
  }

  // --- speed ---
  let limit = kart.topSpeed * (0.94 + racer.stat[1] * 0.012);
  const onShortcut = seg.shortcut && kart.x > 1.02 && kart.x < 1.78 && race.floodLevel > 0.35;
  const offroad = Math.abs(kart.x) > 1 && !onShortcut;
  const underwater = isUnderwater(seg, race.floodLevel) && Math.abs(kart.x) <= 1;
  if (onShortcut) {
    limit *= 1.12;
    if (!kart.usedShortcut) {
      kart.usedShortcut = true;
      if (kart.isPlayer) say(race, "Floating shortcut! The flood floats you faster!");
    }
  }
  if (offroad && kart.ghostT <= 0) limit *= OFFROAD_LIMIT;
  if (underwater && kart.boostT <= 0 && kart.starT <= 0 && kart.ghostT <= 0) {
    limit *= FLOOD_LIMIT;
    kart.spray = Math.min(1, kart.spray + dt * 3);
    if (kart.isPlayer && race.rng() < dt * 2) sfx("splash");
  } else {
    kart.spray = Math.max(0, kart.spray - dt * 2);
  }
  if (kart.boostT > 0) limit *= 1.45;
  if (kart.slowT > 0) limit *= 0.55;
  if (kart.anchorT > 0) limit *= 0.38;
  if (kart.spinT > 0) limit *= 0.22;
  if (kart.inSlipstream) limit *= 1.14;

  if (kart.finished) {
    kart.speed = Math.max(0, kart.speed - DECEL * dt);
  } else if (input.throttle && kart.spinT <= 0) {
    const accel = ACCEL * (0.75 + racer.stat[1] * 0.05) * (kart.boostT > 0 ? 1.7 : 1);
    kart.speed += accel * dt * (kart.speed < limit ? 1 : -0.6);
  } else if (input.brake) {
    kart.speed -= BRAKE * dt;
  } else {
    kart.speed -= DECEL * dt;
  }
  if (kart.speed > limit) kart.speed = Math.max(limit, kart.speed - 2600 * dt);
  kart.speed = clamp(kart.speed, 0, kart.topSpeed * 1.55);

  // --- steering, drift, centrifugal push ---
  const steerAuthority = (0.55 + racer.stat[2] * 0.07) * grip;
  kart.steerVis = lerp(kart.steerVis, input.steer, dt * 9);
  const wantDrift = input.drift && Math.abs(input.steer) > 0.35 && speedRatio > 0.45 && kart.spinT <= 0;
  if (wantDrift) {
    if (kart.drifting === 0) kart.driftSide = Math.sign(input.steer);
    kart.drifting = Math.min(1, kart.drifting + dt * 4);
    kart.driftCharge = Math.min(1.6, kart.driftCharge + dt * (0.55 + Math.abs(seg.curve) * 0.12));
    kart.x += input.steer * dt * 1.55 * steerAuthority * (0.4 + speedRatio);
    if (kart.isPlayer && race.rng() < dt * 22) {
      burst(race, kart.x - kart.driftSide * 0.18, kart.z - SEG_LEN * 0.3, kart.driftCharge > 1 ? "#57ffd2" : kart.driftCharge > 0.5 ? "#ffb84d" : "#dfe4ea", 2);
    }
  } else {
    if (kart.drifting > 0.4 && kart.driftCharge > 0.45 && kart.spinT <= 0) {
      // Release: the stored drift becomes a boost. Longer drift, bigger kick.
      kart.boostT = Math.max(kart.boostT, 0.7 + kart.driftCharge * 1.1);
      kart.driftBoosts++;
      if (kart.isPlayer) { say(race, kart.driftCharge > 1.1 ? "Tidewheel drift boost — huge!" : "Drift boost!"); sfx("boost"); }
    }
    kart.drifting = Math.max(0, kart.drifting - dt * 5);
    kart.driftCharge = 0;
    kart.x += input.steer * dt * 1.9 * steerAuthority * (0.35 + speedRatio * 0.85);
  }
  // Curves throw you outward; holding the inside line is the skill.
  kart.x -= seg.curve * speedRatio * dt * 0.34 * (kart.drifting > 0 ? 0.45 : 1);
  kart.x = clamp(kart.x, -2.3, 2.3);
  if (Math.abs(kart.x) > 2.05) kart.speed *= (1 - dt * 1.4);   // harbour wall scrape

  // --- slipstream: sit in a rival's wake, then slingshot past ---
  kart.inSlipstream = false;
  if (!kart.finished && speedRatio > 0.5) {
    for (const other of race.karts) {
      if (other === kart) continue;
      const dz = other.z - kart.z;
      if (dz > SEG_LEN * 1.2 && dz < SEG_LEN * 5.5 && Math.abs(other.x - kart.x) < 0.34) {
        kart.inSlipstream = true;
        kart.slipT += dt;
        if (kart.slipT > 1.1 && kart.boostT <= 0) {
          kart.boostT = 1.15;
          kart.slipT = 0;
          kart.slipOvertake = true;
          if (kart.isPlayer) { say(race, "Slipstream slingshot!"); sfx("boost"); }
        }
        break;
      }
    }
  }
  if (!kart.inSlipstream) kart.slipT = Math.max(0, kart.slipT - dt * 2);

  // --- magnet pulls boxes and rivals toward your line ---
  if (kart.magnetT > 0) {
    for (const other of race.karts) {
      if (other !== kart && Math.abs(other.z - kart.z) < SEG_LEN * 7) {
        other.x = lerp(other.x, kart.x, dt * 0.55);
      }
    }
  }

  // --- advance ---
  const prevZ = kart.z;
  kart.z += kart.speed * dt;

  // Flood wall catches the dawdler: deep water drag until you escape it.
  if (kart.z < race.floodZ + SEG_LEN * 4 && !kart.finished) {
    kart.slowT = Math.max(kart.slowT, 0.4);
    kart.spray = 1;
    if (kart.isPlayer && race.rng() < dt * 1.5) { say(race, "The flood wall has you — boost out!"); sfx("splash"); }
  }

  // --- item boxes & dropped hazards on the segment just crossed ---
  const crossed = segmentAt(race.built, kart.z);
  if (crossed !== seg || Math.floor(prevZ / SEG_LEN) !== Math.floor(kart.z / SEG_LEN)) {
    if (!kart.item && !kart.finished) {
      for (const bx of crossed.boxes) {
        if (Math.abs(bx - kart.x) < 0.42 || (kart.magnetT > 0 && Math.abs(bx - kart.x) < 1.1)) {
          kart.item = drawItem(race, kart);
          if (kart.isPlayer) { say(race, `Got ${kart.item.name} — press SPACE / E`); sfx("pickup"); }
          if (!kart.isPlayer) kart.aiItemAt = race.time + 1.5 + race.rng() * 4;
          break;
        }
      }
    }
    for (const s of crossed.slicks) {
      if (Math.abs(s.x - kart.x) < 0.4 && kart.ghostT <= 0) {
        if (s.kind === "spring") {
          kart.x = clamp(kart.x + (kart.x < s.x ? -1.15 : 1.15), -2.2, 2.2);
          kart.speed *= 0.55;
          if (kart.isPlayer) say(race, "Springboard buoy! Into the shallows!");
        } else if (spinKart(race, kart, true)) {
          pushEvent(race, `${RACERS[kart.racerIdx].name} hit ${s.kind === "decoy" ? "a decoy lantern" : "kelp"}!`, "#2ed573");
        }
        s.spent = true;
      }
    }
    crossed.slicks = crossed.slicks.filter((s) => !s.spent);
  }

  if (input.item && kart.isPlayer) useItem(race, kart);
}

// Kart-to-kart bumps: weight wins, a star kart bowls through, ghosts pass.
function collideKarts(race) {
  const ks = race.karts;
  for (let i = 0; i < ks.length; i++) {
    for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      const dz = Math.abs(a.z - b.z);
      if (dz > SEG_LEN * 0.85 || Math.abs(a.x - b.x) > 0.42) continue;
      if (a.ghostT > 0 || b.ghostT > 0) continue;
      if (a.starT > 0 && b.starT <= 0) { spinKart(race, b, true); continue; }
      if (b.starT > 0 && a.starT <= 0) { spinKart(race, a, true); continue; }
      const wa = RACERS[a.racerIdx].stat[3], wb = RACERS[b.racerIdx].stat[3];
      const push = (a.x < b.x ? -1 : 1) * 0.16;
      a.x = clamp(a.x + push * (wb / (wa + wb)) * 2, -2.3, 2.3);
      b.x = clamp(b.x - push * (wa / (wa + wb)) * 2, -2.3, 2.3);
      const slower = a.speed < b.speed ? a : b;
      const faster = slower === a ? b : a;
      faster.speed = Math.max(slower.speed * 0.96, faster.speed * 0.9);
    }
  }
}

// Championship points after a race, for the cup table.
export function awardPoints(race) {
  const order = standings(race);
  const table = race.cupPoints || {};
  order.forEach((k, i) => {
    table[k.racerIdx] = (table[k.racerIdx] || 0) + (POINTS[i] || 0);
  });
  return table;
}
