// track.js — builds a circuit as a loop of road segments from a track table
// row: straights, curves and hills, a start/finish straight with the grid,
// item-box rows, roadside props, flooded low sections and a floating
// shortcut that only opens once the water is high enough to float it.

import { makeRng, rngRange, clamp } from "./rng.js";

export const SEG_LEN = 200;      // world units per segment
export const ROAD_W = 2100;      // half-width of the road in world units
export const RUMBLE = 3;         // segments per rumble-strip colour band

// Prop kinds the renderer knows how to draw beside the road.
export const PROPS = [
  "lantern", "buoy", "palm", "house", "crane", "container", "sign",
  "rock", "coral", "mast", "tower", "arch", "barrel", "gullpost",
];

function addSegment(segs, curve, y) {
  const n = segs.length;
  segs.push({
    index: n,
    curve,
    y1: n === 0 ? 0 : segs[n - 1].y2,
    y2: y,
    props: [],
    boxes: [],        // lateral offsets of item boxes on this segment
    slicks: [],       // dropped kelp / decoys: {x, kind}
    flooded: false,   // below flood level once the water reaches it
    shortcut: false,  // floating pontoon shortcut lane (right side)
    finish: false,
    // projected screen values, filled by the renderer each frame
    sx1: 0, sy1: 0, sw1: 0, sx2: 0, sy2: 0, sw2: 0, scale: 0, clip: 0, fog: 0,
  });
}

function addRoad(segs, enter, hold, leave, curve, dy) {
  const startY = segs.length ? segs[segs.length - 1].y2 : 0;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) {
    addSegment(segs, curve * (n / enter), startY + dy * easeInOut(n / total));
  }
  for (let n = 0; n < hold; n++) {
    addSegment(segs, curve, startY + dy * easeInOut((enter + n) / total));
  }
  for (let n = 0; n < leave; n++) {
    addSegment(segs, curve * (1 - n / leave), startY + dy * easeInOut((enter + hold + n) / total));
  }
}

function easeInOut(t) {
  return t * t * (3 - 2 * t);
}

// Build the full segment loop for a track. The layout is a seeded chain of
// curve/hill sections that returns to y=0 at the finish straight, so the
// loop joins seamlessly. Low sections (y below the flood line) are marked
// flooded; one flooded stretch carries the floating shortcut.
export function buildTrack(track, seed) {
  const rng = makeRng(seed * 7919 + track.name.length * 131);
  const segs = [];

  // Start/finish straight: grid, gantry, chequered line at segment 6.
  addRoad(segs, 4, 10, 4, 0, 0);

  const sections = 13 + Math.floor(rng() * 4);
  let height = 0;
  for (let i = 0; i < sections; i++) {
    const last = i === sections - 1;
    const curve = (rng() < 0.5 ? -1 : 1) * rngRange(rng, 0.8, track.curve);
    const targetH = last ? 0 : rngRange(rng, -track.hill * 22, track.hill * 30);
    const dy = clamp(targetH - height, -track.hill * 34, track.hill * 34);
    height += dy;
    const len = 10 + Math.floor(rng() * 12);
    if (rng() < 0.22) {
      addRoad(segs, 6, len, 6, 0, dy * 0.4);           // breathing straight
    } else {
      addRoad(segs, 8, len, 8, curve, dy);
    }
  }
  // Settle back to start height and close the loop.
  const tailY = segs[segs.length - 1].y2;
  addRoad(segs, 8, 8, 8, rngRange(rng, -1.2, 1.2), -tailY);

  const total = segs.length;
  // Flood line from the actual height distribution: the lowest
  // (8% + low*35%) of the lap sits below water once the flood climbs.
  const sortedY = segs.map((s) => s.y2).sort((a, b) => a - b);
  const floodLine = sortedY[Math.floor(total * (0.08 + track.low * 0.35))];
  let shortcutStart = -1;
  for (let i = 0; i < total; i++) {
    const seg = segs[i];
    seg.flooded = seg.y2 < floodLine && i > 24 && i < total - 16;
    if (seg.flooded && shortcutStart < 0 && i > total * 0.35) shortcutStart = i;
  }
  // The floating shortcut: a pontoon lane on the right through one flooded
  // stretch. It is only rideable once the water floats it (lap 2+), which
  // turns the flood from pure hazard into a route choice.
  if (shortcutStart > 0) {
    for (let i = shortcutStart; i < Math.min(total - 12, shortcutStart + 26); i++) {
      segs[i].shortcut = true;
    }
  }

  decorate(segs, track, rng);
  segs[6].finish = true;
  return {
    segments: segs,
    length: total * SEG_LEN,
    floodLine,
    shortcutStart,
  };
}

// Roadside props and item-box rows, denser near the start so the grid shot
// reads as a place, not a void.
function decorate(segs, track, rng) {
  const total = segs.length;
  const themed = {
    0: ["lantern", "house", "sign", "barrel", "arch"],
    1: ["crane", "container", "mast", "barrel", "sign"],
    2: ["coral", "rock", "palm", "buoy", "tower"],
    3: ["rock", "gullpost", "sign", "tower", "barrel"],
    4: ["rock", "sign", "barrel", "tower", "gullpost"],
    5: ["buoy", "lantern", "mast", "tower", "rock"],
  }[track.cup] || PROPS;
  for (let i = 0; i < total; i++) {
    const seg = segs[i];
    const density = i < 40 ? 0.55 : 0.34;
    if (rng() < density) {
      seg.props.push({ kind: themed[Math.floor(rng() * themed.length)], side: -1, off: rngRange(rng, 1.5, 3.4), s: rngRange(rng, 0.8, 1.5) });
    }
    if (rng() < density) {
      seg.props.push({ kind: themed[Math.floor(rng() * themed.length)], side: 1, off: rngRange(rng, 1.5, 3.4), s: rngRange(rng, 0.8, 1.5) });
    }
    if (i % 9 === 0) seg.props.push({ kind: "lantern", side: -1, off: 1.28, s: 1 });
    if (i % 9 === 4) seg.props.push({ kind: "buoy", side: 1, off: 1.3, s: 1 });
    // Item-box rows: three across, every ~34 segments, never on the grid.
    if (i > 30 && i % 34 === 0) seg.boxes = [-0.55, 0, 0.55];
    if (i > 30 && i % 34 === 17 && rng() < 0.7) seg.boxes = [-0.3, 0.3];
  }
}

export function segmentAt(track, z) {
  const n = track.segments.length;
  const idx = Math.floor(z / SEG_LEN) % n;
  return track.segments[(idx + n) % n];
}

// Is this stretch under water at the current flood level (0..1 of the lap's
// rise)? Water reaches the lowest segments first, then climbs.
export function isUnderwater(seg, floodLevel) {
  return seg.flooded && floodLevel > 0.15;
}
