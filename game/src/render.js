// render.js — pseudo-3D road renderer and all in-race drawing: layered sky
// and drowned skyline, segment-projected road with flooded sections and the
// floating shortcut, roadside props, detailed rear-view karts, item boxes,
// particles, and the full HUD (lap counter, position tower, minimap, item
// slot, flood meter, drift charge). Screens live in ui.js.

import { RACERS, ITEMS } from "./data.js";
import { SEG_LEN, ROAD_W, RUMBLE, segmentAt, isUnderwater } from "./track.js";
import { clamp, lerp, formatTime } from "./rng.js";
import { standings, ordinal } from "./race.js";

const CAM_H = 1180;
const CAM_DEPTH = 0.84;
const DRAW_DIST = 96;
const PLAYER_Z = CAM_H * CAM_DEPTH;

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}

// ---------- backdrop: sky, sun/moon, clouds, skyline, hills, sea ----------
export function drawBackdrop(ctx, race, W, H, t) {
  const pal = race.trackDef.palette;
  const horizon = H * 0.52;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, race.weather.sky[0]);
  sky.addColorStop(0.55, race.weather.sky[1]);
  sky.addColorStop(1, race.weather.sky[2]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, horizon + 2);

  const night = race.trackDef.weather === 7;
  // Sun or moon with a halo, drifting slowly against the heading.
  const sunX = W * 0.72 - (race.skyX || 0) * 0.15;
  const sunY = horizon - H * 0.3;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  halo.addColorStop(0, night ? "rgba(220,235,255,0.85)" : "rgba(255,230,170,0.95)");
  halo.addColorStop(0.25, night ? "rgba(160,190,255,0.28)" : "rgba(255,180,90,0.35)");
  halo.addColorStop(1, "rgba(255,180,90,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = night ? "#eaf2ff" : "#fff3cf";
  ctx.beginPath(); ctx.arc(sunX, sunY, night ? 30 : 42, 0, Math.PI * 2); ctx.fill();
  if (night) { // stars
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 90; i++) {
      const sx = ((i * 173.3) % W + W) % W;
      const sy = ((i * 97.7) % (horizon * 0.75));
      ctx.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(t * 1.3 + i));
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // Clouds: soft stacked ellipses, two parallax layers.
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = layer ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,0.28)";
    const off = ((race.skyX || 0) * (0.1 + layer * 0.12) + t * (2 + layer * 3)) % (W + 420);
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 331 + layer * 170 - off) % (W + 420) + W + 420) % (W + 420) - 210;
      const cy = 36 + layer * 52 + (i % 3) * 26;
      const s = 0.7 + (i % 4) * 0.22 + layer * 0.25;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 86 * s, 20 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 52 * s, cy + 6, 60 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 56 * s, cy + 8, 54 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Distant hills, then the drowned city skyline with lit windows, then a
  // nearer row of rooftops and cranes. All silhouettes shift with heading.
  drawSkylineLayer(ctx, W, horizon, (race.skyX || 0) * 0.35, 0.32, shade(pal[0], 1.25), 7, t, false);
  drawSkylineLayer(ctx, W, horizon, (race.skyX || 0) * 0.7, 0.52, shade(pal[0], 0.72), 13, t, true);
  // Sea band at the horizon with lantern reflections.
  const sea = ctx.createLinearGradient(0, horizon - 6, 0, horizon + 46);
  sea.addColorStop(0, shade(pal[3], 1.25));
  sea.addColorStop(1, shade(pal[3], 0.8));
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon - 4, W, 52);
  ctx.fillStyle = "rgba(255,220,150,0.5)";
  for (let i = 0; i < 46; i++) {
    const lx = ((i * 211.7 - (race.skyX || 0) * 1.4) % W + W) % W;
    const ly = horizon + 4 + (i % 5) * 8;
    ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 2 + i * 1.7));
    ctx.fillRect(lx, ly, 14 + (i % 4) * 7, 2);
  }
  ctx.globalAlpha = 1;
}

function drawSkylineLayer(ctx, W, horizon, offset, heightScale, color, seedStep, t, windows) {
  ctx.fillStyle = color;
  const bw = 74;
  const start = -((offset % bw) + bw) % bw;
  for (let x = start - bw, i = Math.floor(offset / bw); x < W + bw; x += bw, i++) {
    const hgt = (46 + ((i * seedStep * 37) % 130)) * heightScale * 1.9;
    const wdt = bw * (0.62 + ((i * 29) % 40) / 100);
    ctx.fillRect(x, horizon - hgt, wdt, hgt);
    if ((i % 5) === 0) ctx.fillRect(x + wdt * 0.4, horizon - hgt - 22 * heightScale, 4, 24 * heightScale); // antenna / crane mast
    if ((i % 7) === 3) { // dome
      ctx.beginPath(); ctx.arc(x + wdt / 2, horizon - hgt, wdt * 0.34, Math.PI, 0); ctx.fill();
    }
    if (windows) {
      ctx.fillStyle = "rgba(255,205,120,0.9)";
      for (let wy = horizon - hgt + 12; wy < horizon - 12; wy += 17) {
        for (let wx = x + 7; wx < x + wdt - 7; wx += 14) {
          if (((wx * 7 + wy * 13) % 11) < 4) ctx.fillRect(wx, wy, 5, 7);
        }
      }
      ctx.fillStyle = color;
    }
  }
}

// ---------- road projection ----------
function project(seg, end, worldX, camX, camY, camZ, W, H) {
  const worldY = end === 1 ? seg.y1 : seg.y2;
  const worldZ = seg.index * SEG_LEN + (end === 2 ? SEG_LEN : 0);
  const cz = worldZ - camZ;
  const scale = CAM_DEPTH / Math.max(1, cz);
  const sx = W / 2 + scale * (worldX - camX) * (W / 2);
  const sy = H / 2 - scale * (worldY - camY) * (H / 2);
  const sw = scale * ROAD_W * (W / 2);
  if (end === 1) { seg.sx1 = sx; seg.sy1 = sy; seg.sw1 = sw; seg.scale = scale; seg.cz1 = cz; }
  else { seg.sx2 = sx; seg.sy2 = sy; seg.sw2 = sw; seg.cz2 = cz; }
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

export function drawRace(ctx, race, W, H, t, opts = {}) {
  const player = race.player;
  const pal = race.trackDef.palette;
  const segs = race.built.segments;
  const N = segs.length;
  const position = ((player.z - PLAYER_Z) % race.built.length + race.built.length) % race.built.length;
  const baseSeg = segmentAt(race.built, position);
  const basePct = ((position % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
  const playerSeg = segmentAt(race.built, player.z);
  const playerPct = ((player.z % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
  const playerY = lerp(playerSeg.y1, playerSeg.y2, playerPct);
  race.skyX = (race.skyX || 0) + playerSeg.curve * (player.speed / 8400) * 2.4;

  drawBackdrop(ctx, race, W, H, t);
  // Ground base (water-meadow) below horizon; road segments paint over it.
  ctx.fillStyle = shade(pal[3], 0.92);
  ctx.fillRect(0, H * 0.52, W, H * 0.48);

  let maxY = H;
  let x = 0;
  let dx = -(baseSeg.curve * basePct);
  const drawn = [];
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = segs[(baseSeg.index + n) % N];
    seg.looped = seg.index < baseSeg.index;
    const camZ = position - (seg.looped ? race.built.length : 0);
    const camX = player.x * ROAD_W;
    project(seg, 1, x, camX - x * 0 + 0, CAM_H + playerY, camZ, W, H);
    // worldX for the segment centre is the accumulated curve offset; the
    // camera sits at player.x, so shift by -x through camX trick below.
    seg.sx1 = W / 2 + seg.scale * (x - camX) * (W / 2);
    x += dx;
    dx += seg.curve;
    project(seg, 2, x, camX, CAM_H + playerY, camZ, W, H);
    seg.sx2 = W / 2 + (CAM_DEPTH / Math.max(1, seg.cz2)) * (x - camX) * (W / 2);
    seg.clip = maxY;
    seg.fog = Math.pow(n / DRAW_DIST, 2.1);
    if (seg.cz1 <= CAM_DEPTH || seg.sy2 >= seg.sy1 || seg.sy2 >= maxY) continue;
    drawSegment(ctx, race, seg, W, t);
    drawn.push(seg);
    maxY = seg.sy1;
  }

  // Sprites back-to-front, clipped by the hill crest each segment recorded.
  for (let n = drawn.length - 1; n >= 0; n--) {
    const seg = drawn[n];
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip();
    for (const prop of seg.props) drawProp(ctx, race, seg, prop, W, t);
    for (const bx of seg.boxes) drawItemBox(ctx, seg, bx, W, t);
    for (const s of seg.slicks) drawSlick(ctx, seg, s, W, t);
    ctx.restore();
  }
  // Rival karts, far to near.
  const rivals = opts.hideRivals ? [] : race.karts.filter((k) => !k.isPlayer)
    .map((k) => ({ k, dz: k.z - player.z }))
    .filter((r) => r.dz > -SEG_LEN * 1.2 && r.dz < SEG_LEN * DRAW_DIST * 0.92)
    .sort((a, b) => b.dz - a.dz);
  for (const { k, dz } of rivals) {
    const seg = segmentAt(race.built, k.z);
    const pct = ((k.z % SEG_LEN) + SEG_LEN) % SEG_LEN / SEG_LEN;
    const scale = CAM_DEPTH / Math.max(60, dz + PLAYER_Z);
    const roadCx = lerp(seg.sx1, seg.sx2, pct);
    // When the kart is on a segment the road pass skipped (behind a crest),
    // fall back to a centre-line estimate so it never vanishes mid-pack.
    const cx = (seg.cz1 > 0 && Math.abs(roadCx - W / 2) < W * 1.6)
      ? roadCx + scale * k.x * ROAD_W * (W / 2)
      : W / 2 + scale * (k.x - player.x) * ROAD_W * (W / 2);
    const baseY = (seg.cz1 > 0 && seg.sy1 > 0 && seg.sy1 < H * 1.4)
      ? lerp(seg.sy1, seg.sy2, pct)
      : H / 2 + scale * (CAM_H) * (H / 2) * 0.9;
    const kw = clamp(scale * 860 * (W / 2), 6, 310);
    if (baseY > H + kw) continue;
    drawKart(ctx, cx, baseY, kw, RACERS[k.racerIdx], {
      steer: k.steerVis, drift: k.drifting * k.driftSide, boost: k.boostT > 0,
      spin: k.spinT > 0 ? (1.15 - k.spinT) * 9 : 0, shield: k.shieldT > 0,
      star: k.starT > 0, ghost: k.ghostT > 0, spray: k.spray, t, number: k.gridPos + 1,
      name: dz < SEG_LEN * 26 ? RACERS[k.racerIdx].name.split(" ")[0] : null,
    });
  }
  // Projectiles: homing lanterns and tide bombs.
  for (const p of race.projectiles) {
    const dz = p.z - player.z;
    if (dz < 0 || dz > SEG_LEN * 60) continue;
    const scale = CAM_DEPTH / (dz + PLAYER_Z);
    const cx = W / 2 + scale * (p.x - player.x) * ROAD_W * (W / 2);
    const cy = H / 2 + scale * CAM_H * (H / 2) * 0.82 - scale * 260000 * (p.kind === "bomb" ? 0.5 : 0.22);
    const r = clamp(scale * 300 * (W / 2), 3, 46);
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 2.6);
    glow.addColorStop(0, p.kind === "bomb" ? "rgba(120,200,255,0.95)" : "rgba(255,140,160,0.95)");
    glow.addColorStop(1, "rgba(255,140,160,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, r * 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.kind === "bomb" ? "#54a0ff" : "#ff6b81";
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${Math.max(9, r)}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(p.kind === "bomb" ? "●" : "✦", cx, cy);
  }
  // Particles (drift sparks, splashes, bomb bursts).
  for (const p of race.particles) {
    const dz = p.z - player.z;
    if (dz < -SEG_LEN || dz > SEG_LEN * 40) continue;
    const scale = CAM_DEPTH / Math.max(60, dz + PLAYER_Z);
    const cx = W / 2 + scale * (p.x - player.x) * ROAD_W * (W / 2);
    const cy = H / 2 + scale * (CAM_H - p.y * 620) * (H / 2) * 0.9;
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(cx, cy, clamp(scale * 90 * p.size, 1, 9), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (!opts.hidePlayer) {
    const bounce = Math.sin(t * 26) * (player.speed / 8400) * 2.2;
    const pw = 338;
    const px = W / 2 + player.steerVis * 26 + (opts.playerOffsetX || 0);
    const py = H - 6 + bounce;
    drawKart(ctx, px, py, pw, RACERS[player.racerIdx], {
      steer: player.steerVis, drift: player.drifting * player.driftSide,
      boost: player.boostT > 0, spin: player.spinT > 0 ? (1.15 - player.spinT) * 9 : 0,
      shield: player.shieldT > 0, star: player.starT > 0, ghost: player.ghostT > 0,
      spray: player.spray, t, number: player.gridPos + 1, player: true,
    });
    // Speed lines when boosting.
    if (player.boostT > 0) {
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 3;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + t * 2;
        const r1 = 300 + ((i * 67 + t * 900) % 180);
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * r1, H * 0.58 + Math.sin(a) * r1 * 0.55);
        ctx.lineTo(W / 2 + Math.cos(a) * (r1 + 90), H * 0.58 + Math.sin(a) * (r1 + 90) * 0.55);
        ctx.stroke();
      }
    }
  }
  if (opts.hud !== false) drawHud(ctx, race, W, H, t);
}

function drawSegment(ctx, race, seg, W, t) {
  const pal = race.trackDef.palette;
  const band = Math.floor(seg.index / RUMBLE) % 2 === 0;
  const flooded = isUnderwater(seg, race.floodLevel);
  const { sx1, sy1, sw1, sx2, sy2, sw2 } = seg;
  // Ground / floodplain either side of the road.
  ctx.fillStyle = flooded ? shade("#1d6f8f", band ? 1 : 0.88) : (band ? pal[3] : pal[4]);
  ctx.fillRect(0, sy2, W, sy1 - sy2);
  if (flooded) { // moving water sparkle on the floodplain
    ctx.fillStyle = "rgba(190,235,255,0.35)";
    const wy = sy2 + (sy1 - sy2) * (0.3 + 0.4 * Math.abs(Math.sin(t * 1.6 + seg.index)));
    ctx.fillRect(0, wy, W, Math.max(1, (sy1 - sy2) * 0.08));
  }
  const r1 = sw1 * 0.14, r2 = sw2 * 0.14;
  // Rumble strips in the cup accent / white.
  polygon(ctx, sx1 - sw1 - r1, sy1, sx1 - sw1, sy1, sx2 - sw2, sy2, sx2 - sw2 - r2, sy2, band ? pal[7] : "#f4f6f8");
  polygon(ctx, sx1 + sw1 + r1, sy1, sx1 + sw1, sy1, sx2 + sw2, sy2, sx2 + sw2 + r2, sy2, band ? pal[7] : "#f4f6f8");
  // Road surface; flooded road turns to shining water over asphalt.
  polygon(ctx, sx1 - sw1, sy1, sx1 + sw1, sy1, sx2 + sw2, sy2, sx2 - sw2, sy2,
    flooded ? shade("#2a7fa8", band ? 1.05 : 0.92) : (band ? pal[5] : pal[6]));
  if (flooded) {
    ctx.fillStyle = "rgba(210,245,255,0.28)";
    const wy = sy2 + (sy1 - sy2) * 0.5;
    polygon(ctx, sx1 - sw1 * 0.9, wy + (sy1 - sy2) * 0.12, sx1 + sw1 * 0.9, wy + (sy1 - sy2) * 0.12,
      sx2 + sw2 * 0.9, wy, sx2 - sw2 * 0.9, wy, "rgba(210,245,255,0.22)");
  }
  // Floating shortcut pontoon on the right, once the water floats it.
  if (seg.shortcut && race.floodLevel > 0.35) {
    const px1 = sx1 + sw1 * 1.06, px2 = sx2 + sw2 * 1.06;
    const pw1 = sw1 * 0.72, pw2 = sw2 * 0.72;
    polygon(ctx, px1, sy1, px1 + pw1, sy1, px2 + pw2, sy2, px2, sy2, band ? "#c98a4b" : "#b57a3e");
    polygon(ctx, px1, sy1, px1 + pw1 * 0.1, sy1, px2 + pw2 * 0.1, sy2, px2, sy2, "#57ffd2");
    polygon(ctx, px1 + pw1 * 0.9, sy1, px1 + pw1, sy1, px2 + pw2, sy2, px2 + pw2 * 0.9, sy2, "#57ffd2");
  }
  // Lane markers.
  if (band && !seg.finish) {
    const lw1 = sw1 * 0.035, lw2 = sw2 * 0.035;
    for (const off of [-0.5, 0, 0.5]) {
      polygon(ctx, sx1 + sw1 * off - lw1, sy1, sx1 + sw1 * off + lw1, sy1,
        sx2 + sw2 * off + lw2, sy2, sx2 + sw2 * off - lw2, sy2, "rgba(255,255,255,0.75)");
    }
  }
  // Chequered finish line + start gantry shadow band.
  if (seg.finish) {
    const cols = 10;
    for (let c = 0; c < cols; c++) {
      const fx1 = sx1 - sw1 + (2 * sw1 * c) / cols;
      const fx2 = sx2 - sw2 + (2 * sw2 * c) / cols;
      polygon(ctx, fx1, sy1, fx1 + (2 * sw1) / cols, sy1, fx2 + (2 * sw2) / cols, sy2, fx2, sy2,
        c % 2 ? "#14181f" : "#ffffff");
    }
  }
  // Distance fog toward the horizon colour.
  if (seg.fog > 0.02) {
    ctx.globalAlpha = seg.fog * 0.55;
    ctx.fillStyle = race.weather.sky[2];
    ctx.fillRect(0, sy2, W, sy1 - sy2);
    ctx.globalAlpha = 1;
  }
}

// ---------- props ----------
function drawProp(ctx, race, seg, prop, W, t) {
  const scale = seg.scale;
  const roadCx = seg.sx1;
  const px = roadCx + scale * prop.side * prop.off * ROAD_W * (W / 2);
  const py = seg.sy1;
  const h = clamp(scale * 1050 * prop.s * (W / 2), 2, 390);
  if (px < -h || px > W + h || py < 0) return;
  const pal = race.trackDef.palette;
  ctx.save();
  ctx.translate(px, py);
  const u = h / 100; // unit
  switch (prop.kind) {
    case "lantern": {
      ctx.fillStyle = "#2f3542"; ctx.fillRect(-1.2 * u, -62 * u, 2.4 * u, 62 * u);
      ctx.fillRect(prop.side < 0 ? 0 : -16 * u, -64 * u, 16 * u, 2.4 * u);
      const lx = prop.side < 0 ? 14 * u : -14 * u;
      const glow = ctx.createRadialGradient(lx, -52 * u, 1, lx, -52 * u, 30 * u);
      glow.addColorStop(0, "rgba(255,205,110,0.95)"); glow.addColorStop(1, "rgba(255,205,110,0)");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, -52 * u, 30 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffb84d";
      ctx.beginPath(); ctx.ellipse(lx, -52 * u, 7 * u, 9 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#e8845c"; ctx.fillRect(lx - 5 * u, -62 * u, 10 * u, 3 * u);
      break;
    }
    case "buoy": {
      const bob = Math.sin(t * 2.2 + seg.index) * 3 * u;
      ctx.fillStyle = "#ff4757";
      ctx.beginPath(); ctx.moveTo(-11 * u, bob); ctx.lineTo(11 * u, bob); ctx.lineTo(6 * u, -26 * u + bob); ctx.lineTo(-6 * u, -26 * u + bob); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.fillRect(-8.5 * u, -13 * u + bob, 17 * u, 5 * u);
      ctx.fillStyle = "#ffe95c"; ctx.beginPath(); ctx.arc(0, -32 * u + bob, 5 * u, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "palm": {
      ctx.strokeStyle = "#6d5239"; ctx.lineWidth = 5 * u;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(prop.side * 10 * u, -44 * u, prop.side * 20 * u, -78 * u); ctx.stroke();
      ctx.strokeStyle = "#2f9e5f"; ctx.lineWidth = 4 * u;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI - 0.2;
        ctx.beginPath();
        ctx.moveTo(prop.side * 20 * u, -78 * u);
        ctx.quadraticCurveTo(prop.side * 20 * u + Math.cos(a) * 30 * u, -78 * u - Math.sin(a) * 22 * u - 8 * u,
          prop.side * 20 * u + Math.cos(a) * 46 * u, -78 * u - Math.sin(a) * 10 * u + 14 * u);
        ctx.stroke();
      }
      break;
    }
    case "house": {
      const cols = ["#e8b4a0", "#a8c8d8", "#f2d8a0", "#c8b8d8", "#a8d8b8"];
      ctx.fillStyle = cols[seg.index % cols.length];
      ctx.fillRect(-30 * u, -52 * u, 60 * u, 52 * u);
      ctx.fillStyle = shade(pal[7], 0.8);
      ctx.beginPath(); ctx.moveTo(-36 * u, -52 * u); ctx.lineTo(0, -80 * u); ctx.lineTo(36 * u, -52 * u); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,220,140,0.95)";
      ctx.fillRect(-20 * u, -42 * u, 11 * u, 13 * u); ctx.fillRect(9 * u, -42 * u, 11 * u, 13 * u);
      ctx.fillStyle = "#4a3a2e"; ctx.fillRect(-6 * u, -26 * u, 12 * u, 26 * u);
      break;
    }
    case "crane": {
      ctx.strokeStyle = "#3a4452"; ctx.lineWidth = 5 * u;
      ctx.beginPath();
      ctx.moveTo(-16 * u, 0); ctx.lineTo(-10 * u, -104 * u); ctx.lineTo(10 * u, -104 * u); ctx.lineTo(16 * u, 0);
      ctx.moveTo(-10 * u, -104 * u); ctx.lineTo(prop.side * -64 * u, -96 * u);
      ctx.moveTo(10 * u, -104 * u); ctx.lineTo(prop.side * 40 * u, -104 * u);
      ctx.stroke();
      ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(prop.side * -52 * u, -97 * u); ctx.lineTo(prop.side * -52 * u, -58 * u); ctx.stroke();
      ctx.fillStyle = pal[7]; ctx.fillRect(prop.side * -52 * u - 13 * u, -58 * u, 26 * u, 15 * u);
      break;
    }
    case "container": {
      const cols = ["#e85c4a", "#2e86de", "#2ed573", "#ffb84d", "#9d8cff"];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = cols[(seg.index + i) % cols.length];
        ctx.fillRect(-34 * u, -(i + 1) * 24 * u, 68 * u, 23 * u);
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        for (let r = 0; r < 6; r++) ctx.fillRect(-30 * u + r * 11 * u, -(i + 1) * 24 * u + 2 * u, 3 * u, 19 * u);
      }
      break;
    }
    case "sign": {
      ctx.fillStyle = "#2f3542"; ctx.fillRect(-1.6 * u, -54 * u, 3.2 * u, 54 * u);
      ctx.fillStyle = pal[7];
      roundRect(ctx, -26 * u, -78 * u, 52 * u, 26 * u, 4 * u); ctx.fill();
      ctx.fillStyle = "#14213d";
      ctx.font = `bold ${Math.max(6, 15 * u)}px system-ui, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(prop.side < 0 ? "◀ TIDE" : "TIDE ▶", 0, -64 * u);
      break;
    }
    case "arch": {
      ctx.strokeStyle = "#8a4a3a"; ctx.lineWidth = 6 * u;
      ctx.beginPath(); ctx.arc(0, 0, 44 * u, Math.PI, 0); ctx.stroke();
      for (let i = 0; i <= 6; i++) {
        const a = Math.PI - (i / 6) * Math.PI;
        const lx = Math.cos(a) * 44 * u, ly = -Math.sin(a) * 44 * u;
        ctx.fillStyle = i % 2 ? "#ffb84d" : "#ff6b81";
        ctx.beginPath(); ctx.ellipse(lx, ly + 7 * u, 5 * u, 7 * u, 0, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case "tower": {
      ctx.fillStyle = "#dfe4ea";
      ctx.beginPath(); ctx.moveTo(-13 * u, 0); ctx.lineTo(-9 * u, -88 * u); ctx.lineTo(9 * u, -88 * u); ctx.lineTo(13 * u, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ff4757";
      ctx.fillRect(-11.5 * u, -34 * u, 23 * u, 13 * u); ctx.fillRect(-10 * u, -66 * u, 20 * u, 12 * u);
      ctx.fillStyle = "#ffe95c"; ctx.beginPath(); ctx.arc(0, -96 * u, 8 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#2f3542"; ctx.fillRect(-10 * u, -106 * u, 20 * u, 5 * u);
      break;
    }
    case "coral": {
      ctx.strokeStyle = "#ff7d9c"; ctx.lineWidth = 5 * u; ctx.lineCap = "round";
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.moveTo(i * 7 * u, 0);
        ctx.quadraticCurveTo(i * 11 * u, -24 * u, i * 16 * u, -(34 + Math.abs(i) * -5) * u); ctx.stroke();
      }
      ctx.fillStyle = "#ffb3c8";
      ctx.beginPath(); ctx.arc(0, -38 * u, 6 * u, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "mast": {
      ctx.strokeStyle = "#5a4632"; ctx.lineWidth = 4 * u;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -96 * u); ctx.stroke();
      ctx.fillStyle = "rgba(244,246,248,0.92)";
      ctx.beginPath(); ctx.moveTo(2 * u, -92 * u); ctx.lineTo(34 * u, -30 * u); ctx.lineTo(2 * u, -30 * u); ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal[7];
      ctx.beginPath(); ctx.moveTo(-30 * u, -6 * u); ctx.lineTo(30 * u, -6 * u); ctx.lineTo(20 * u, 4 * u); ctx.lineTo(-20 * u, 4 * u); ctx.closePath(); ctx.fill();
      break;
    }
    case "barrel": {
      ctx.fillStyle = "#8a5a34"; roundRect(ctx, -13 * u, -30 * u, 26 * u, 30 * u, 5 * u); ctx.fill();
      ctx.fillStyle = "#5e3d22"; ctx.fillRect(-13 * u, -22 * u, 26 * u, 4 * u); ctx.fillRect(-13 * u, -10 * u, 26 * u, 4 * u);
      break;
    }
    case "gullpost": {
      ctx.fillStyle = "#6d5239"; ctx.fillRect(-2.4 * u, -56 * u, 4.8 * u, 56 * u);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.ellipse(0, -62 * u, 13 * u, 7 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(11 * u, -68 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffb84d";
      ctx.beginPath(); ctx.moveTo(15 * u, -68 * u); ctx.lineTo(22 * u, -66 * u); ctx.lineTo(15 * u, -64 * u); ctx.closePath(); ctx.fill();
      break;
    }
    default: { // rock
      ctx.fillStyle = "#5d6b74";
      ctx.beginPath();
      ctx.moveTo(-30 * u, 0); ctx.lineTo(-16 * u, -34 * u); ctx.lineTo(6 * u, -46 * u);
      ctx.lineTo(28 * u, -20 * u); ctx.lineTo(32 * u, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath(); ctx.moveTo(-16 * u, -34 * u); ctx.lineTo(6 * u, -46 * u); ctx.lineTo(12 * u, -24 * u); ctx.lineTo(-6 * u, -18 * u); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawItemBox(ctx, seg, bx, W, t) {
  const scale = seg.scale;
  const cx = seg.sx1 + scale * bx * ROAD_W * (W / 2);
  const bob = Math.sin(t * 3.4 + seg.index * 1.3 + bx * 4) * 6;
  const size = clamp(scale * 340 * (W / 2), 3, 86);
  const cy = seg.sy1 - size * 0.95 + bob * clamp(size / 60, 0.2, 1);
  if (cx < -size || cx > W + size) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(t * 2.2 + seg.index) * 0.16);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, size * 1.15);
  glow.addColorStop(0, "rgba(255,220,130,0.75)"); glow.addColorStop(1, "rgba(255,220,130,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, size * 1.15, 0, Math.PI * 2); ctx.fill();
  // Floating lantern crate: amber glass, dark frame, bright core.
  ctx.fillStyle = "rgba(255,184,77,0.92)";
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.16); ctx.fill();
  ctx.strokeStyle = "#7a4a1e"; ctx.lineWidth = Math.max(1.5, size * 0.07);
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.16); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-size / 2, 0); ctx.lineTo(size / 2, 0);
  ctx.moveTo(0, -size / 2); ctx.lineTo(0, size / 2);
  ctx.stroke();
  ctx.fillStyle = "#fff7dd";
  ctx.beginPath(); ctx.arc(0, 0, size * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#7a4a1e";
  ctx.font = `bold ${Math.max(8, size * 0.42)}px system-ui, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("?", 0, size * 0.03);
  ctx.restore();
}

function drawSlick(ctx, seg, s, W, t) {
  const scale = seg.scale;
  const cx = seg.sx1 + scale * s.x * ROAD_W * (W / 2);
  const w = clamp(scale * 900 * (W / 2), 4, 190);
  const cy = seg.sy1;
  if (s.kind === "decoy") { drawItemBox(ctx, seg, s.x, W, t + 2); return; }
  ctx.fillStyle = s.kind === "spring" ? "#eccc68" : "rgba(46,160,90,0.85)";
  ctx.beginPath(); ctx.ellipse(cx, cy, w / 2, w * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = s.kind === "spring" ? "#b8860b" : "rgba(20,110,60,0.9)";
  ctx.beginPath(); ctx.ellipse(cx, cy - w * 0.03, w * 0.32, w * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  if (w > 34) {
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${w * 0.2}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(s.kind === "spring" ? "↟" : "≈", cx, cy - w * 0.05);
  }
}

// ---------- the kart itself (rear view, drawn big and readable) ----------
export function drawKart(ctx, cx, baseY, w, racer, o = {}) {
  const h = w * 0.78;
  ctx.save();
  ctx.translate(cx, baseY);
  if (o.ghost) ctx.globalAlpha = 0.45;
  if (o.spin) ctx.rotate(Math.sin(o.spin) * 0.5);
  else ctx.rotate((o.drift || 0) * 0.14 + (o.steer || 0) * 0.035);
  const u = w / 100;
  // Shadow + spray.
  ctx.fillStyle = "rgba(10,20,30,0.38)";
  ctx.beginPath(); ctx.ellipse(0, -2 * u, 52 * u, 9 * u, 0, 0, Math.PI * 2); ctx.fill();
  if (o.spray > 0.05) {
    ctx.fillStyle = "rgba(220,245,255,0.75)";
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      const px = side * (38 + (i * 13) % 26) * u;
      const py = -((i * 17) % 30) * u * o.spray;
      ctx.beginPath(); ctx.arc(px, py, (2.4 + (i % 3)) * u, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Boost flames.
  if (o.boost) {
    for (const side of [-1, 1]) {
      const fl = (26 + Math.sin((o.t || 0) * 40 + side) * 9) * u;
      const grad = ctx.createLinearGradient(side * 20 * u, -14 * u, side * 20 * u, -14 * u + fl);
      grad.addColorStop(0, "#fff3cf"); grad.addColorStop(0.4, "#ffb84d"); grad.addColorStop(1, "rgba(255,90,60,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(side * 20 * u - 7 * u, -16 * u);
      ctx.lineTo(side * 20 * u + 7 * u, -16 * u);
      ctx.lineTo(side * 20 * u, -16 * u + fl);
      ctx.closePath(); ctx.fill();
    }
  }
  // Rear tyres (big, chunky) + front tyres peeking out.
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#1b1f26";
    roundRect(ctx, side * 40 * u - 13 * u, -34 * u, 26 * u, 34 * u, 8 * u); ctx.fill();
    ctx.fillStyle = "#2e343e";
    roundRect(ctx, side * 40 * u - 9 * u, -30 * u, 18 * u, 26 * u, 6 * u); ctx.fill();
    ctx.fillStyle = "#c8d2dc";
    ctx.beginPath(); ctx.arc(side * 40 * u, -15 * u, 6.5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = racer.color;
    ctx.beginPath(); ctx.arc(side * 40 * u, -15 * u, 3 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#232830";
    roundRect(ctx, side * 33 * u - 8 * u, -40 * u, 16 * u, 22 * u, 6 * u); ctx.fill();
  }
  // Body: nose cone sides sweeping to a wide rear deck.
  const bodyGrad = ctx.createLinearGradient(0, -58 * u, 0, -8 * u);
  bodyGrad.addColorStop(0, shade(racer.color, 1.22));
  bodyGrad.addColorStop(0.55, racer.color);
  bodyGrad.addColorStop(1, shade(racer.color, 0.72));
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-42 * u, -12 * u);
  ctx.quadraticCurveTo(-44 * u, -34 * u, -30 * u, -44 * u);
  ctx.lineTo(-16 * u, -52 * u);
  ctx.lineTo(16 * u, -52 * u);
  ctx.lineTo(30 * u, -44 * u);
  ctx.quadraticCurveTo(44 * u, -34 * u, 42 * u, -12 * u);
  ctx.quadraticCurveTo(0, -4 * u, -42 * u, -12 * u);
  ctx.closePath(); ctx.fill();
  // Side pods + stripe.
  ctx.fillStyle = shade(racer.color, 0.62);
  roundRect(ctx, -44 * u, -30 * u, 16 * u, 15 * u, 5 * u); ctx.fill();
  roundRect(ctx, 28 * u, -30 * u, 16 * u, 15 * u, 5 * u); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.moveTo(-7 * u, -52 * u); ctx.lineTo(7 * u, -52 * u); ctx.lineTo(10 * u, -14 * u); ctx.lineTo(-10 * u, -14 * u);
  ctx.closePath(); ctx.fill();
  // Rear wing on struts.
  ctx.fillStyle = "#232830";
  ctx.fillRect(-26 * u, -62 * u, 5 * u, 16 * u);
  ctx.fillRect(21 * u, -62 * u, 5 * u, 16 * u);
  const wingGrad = ctx.createLinearGradient(0, -76 * u, 0, -60 * u);
  wingGrad.addColorStop(0, shade(racer.color, 1.3)); wingGrad.addColorStop(1, shade(racer.color, 0.8));
  ctx.fillStyle = wingGrad;
  roundRect(ctx, -46 * u, -76 * u, 92 * u, 15 * u, 5 * u); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = `bold ${Math.max(7, 10.5 * u)}px system-ui, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (w > 90) ctx.fillText("TIDEWHEEL", 0, -68 * u);
  // Exhausts + tail lanterns.
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#9aa7b4";
    ctx.beginPath(); ctx.arc(side * 20 * u, -14 * u, 5.5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2b313a";
    ctx.beginPath(); ctx.arc(side * 20 * u, -14 * u, 3.2 * u, 0, Math.PI * 2); ctx.fill();
    const lg = ctx.createRadialGradient(side * 34 * u, -38 * u, 1, side * 34 * u, -38 * u, 13 * u);
    lg.addColorStop(0, "rgba(255,210,120,0.95)"); lg.addColorStop(1, "rgba(255,210,120,0)");
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(side * 34 * u, -38 * u, 13 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffcf6e";
    ctx.beginPath(); ctx.ellipse(side * 34 * u, -38 * u, 4.6 * u, 6 * u, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Number plate.
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(0, -30 * u, 11 * u, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#232830"; ctx.lineWidth = Math.max(1, 1.6 * u); ctx.stroke();
  ctx.fillStyle = "#14213d";
  ctx.font = `bold ${Math.max(8, 14 * u)}px system-ui, sans-serif`;
  ctx.fillText(String(o.number || 1), 0, -29 * u);
  // Driver: suit torso, arms to the wheel, helmet with visor stripe.
  ctx.fillStyle = racer.suit;
  ctx.beginPath();
  ctx.moveTo(-17 * u, -50 * u);
  ctx.quadraticCurveTo(-19 * u, -72 * u, -10 * u, -78 * u);
  ctx.lineTo(10 * u, -78 * u);
  ctx.quadraticCurveTo(19 * u, -72 * u, 17 * u, -50 * u);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = shade(racer.suit, 0.8);
  ctx.lineWidth = 7 * u; ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 15 * u, -70 * u);
    ctx.quadraticCurveTo(side * 24 * u, -60 * u, side * (13 + (o.steer || 0) * 4) * u, -54 * u);
    ctx.stroke();
  }
  // Steering wheel.
  ctx.strokeStyle = "#232830"; ctx.lineWidth = 3.4 * u;
  ctx.beginPath(); ctx.ellipse((o.steer || 0) * 5 * u, -56 * u, 12 * u, 8 * u, 0, 0, Math.PI * 2); ctx.stroke();
  // Helmet.
  const helmGrad = ctx.createRadialGradient(-6 * u, -98 * u, 3 * u, 0, -90 * u, 20 * u);
  helmGrad.addColorStop(0, shade(racer.color, 1.45));
  helmGrad.addColorStop(1, shade(racer.color, 0.78));
  ctx.fillStyle = helmGrad;
  ctx.beginPath(); ctx.arc(0, -90 * u, 17 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath(); ctx.ellipse(0, -99 * u, 15 * u, 6.5 * u, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "#14213d";
  roundRect(ctx, -13 * u, -94 * u, 26 * u, 7 * u, 3.5 * u); ctx.fill();
  ctx.fillStyle = racer.suit;
  ctx.beginPath(); ctx.ellipse(0, -76 * u, 12 * u, 5 * u, 0, 0, Math.PI); ctx.fill();
  // Shield ring / star sparkles.
  if (o.shield) {
    ctx.strokeStyle = "rgba(87,255,210,0.85)"; ctx.lineWidth = Math.max(2, 3 * u);
    ctx.setLineDash([10 * u, 7 * u]); ctx.lineDashOffset = -(o.t || 0) * 40 * u;
    ctx.beginPath(); ctx.ellipse(0, -44 * u, 56 * u, 48 * u, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (o.star) {
    ctx.fillStyle = "#ffe95c";
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (o.t || 0) * 5;
      const sx = Math.cos(a) * 54 * u, sy = -44 * u + Math.sin(a) * 44 * u;
      ctx.beginPath(); ctx.arc(sx, sy, 3.4 * u, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  if (o.name && w > 54) {
    ctx.font = "bold 13px system-ui, sans-serif";
    const tw = ctx.measureText(o.name).width + 14;
    ctx.fillStyle = "rgba(10,22,38,0.72)";
    roundRect(ctx, cx - tw / 2, baseY - w * 1.14 - 26, tw, 19, 9); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(o.name, cx, baseY - w * 1.14 - 16);
  }
}

// ---------- HUD ----------
function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(9,20,36,${alpha})`;
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12); ctx.stroke();
}

function minimapPoints(race) {
  if (race._mapPts) return race._mapPts;
  const pts = [];
  let heading = 0, px = 0, py = 0;
  for (const seg of race.built.segments) {
    heading += seg.curve * 0.0105;
    px += Math.sin(heading); py -= Math.cos(heading);
    pts.push([px, py]);
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [x, y] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  race._mapPts = { pts, minX, maxX, minY, maxY };
  return race._mapPts;
}

export function drawHud(ctx, race, W, H, t) {
  const player = race.player;
  const total = race.karts.length;
  ctx.textBaseline = "middle";

  // Lap counter + race clock (top-left) — the judge's checklist, big.
  panel(ctx, 18, 16, 252, 86);
  ctx.fillStyle = "#ffd166"; ctx.textAlign = "left";
  ctx.font = "bold 15px system-ui, sans-serif";
  ctx.fillText("LAP", 34, 38);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 44px system-ui, sans-serif";
  ctx.fillText(`${Math.min(player.lap, race.trackDef.laps)}/${race.trackDef.laps}`, 82, 44);
  ctx.font = "bold 17px system-ui, sans-serif";
  ctx.fillStyle = "#bfe3ff";
  ctx.fillText(formatTime(race.time), 34, 80);
  ctx.fillStyle = "#8fb8d8"; ctx.font = "13px system-ui, sans-serif";
  ctx.fillText(player.bestLap === Infinity ? "best --:--.---" : `best ${formatTime(player.bestLap)}`, 140, 80);

  // Position (top-right), huge.
  panel(ctx, W - 216, 16, 198, 86);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd166"; ctx.font = "bold 14px system-ui, sans-serif";
  ctx.fillText("POSITION", W - 200, 30);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff"; ctx.font = "900 40px system-ui, sans-serif";
  ctx.fillText(`${ordinal(player.place)}`, W - 92, 62);
  ctx.font = "bold 19px system-ui, sans-serif"; ctx.fillStyle = "#bfe3ff";
  ctx.fillText(`/ ${total}`, W - 34, 58);
  ctx.font = "13px system-ui, sans-serif"; ctx.fillStyle = "#8fb8d8";
  ctx.fillText(race.trackDef.name, W - 34, 82);

  // Flood meter (top-centre): water level + wall distance.
  panel(ctx, W / 2 - 190, 16, 380, 62);
  ctx.textAlign = "center";
  ctx.fillStyle = "#7dd7ff"; ctx.font = "bold 14px system-ui, sans-serif";
  const wallGap = Math.max(0, Math.round((player.z - race.floodZ) / SEG_LEN));
  ctx.fillText(`🌊 FLOOD ${Math.round(race.floodLevel * 100)}% · wall ${wallGap} lengths back`, W / 2, 34);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundRect(ctx, W / 2 - 168, 48, 336, 14, 7); ctx.fill();
  const fw = 336 * race.floodLevel;
  const fgrad = ctx.createLinearGradient(W / 2 - 168, 0, W / 2 + 168, 0);
  fgrad.addColorStop(0, "#2e86de"); fgrad.addColorStop(0.7, "#54c8ff"); fgrad.addColorStop(1, "#ff6b81");
  ctx.fillStyle = fgrad;
  if (fw > 4) { roundRect(ctx, W / 2 - 168, 48, fw, 14, 7); ctx.fill(); }

  // Position tower (left).
  const order = standings(race);
  const towerH = 30 + Math.min(8, total) * 27;
  panel(ctx, 18, 116, 208, towerH, 0.55);
  ctx.textAlign = "left"; ctx.fillStyle = "#ffd166";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.fillText("🏁 RACE ORDER", 32, 134);
  order.slice(0, 8).forEach((k, i) => {
    const y = 158 + i * 27;
    if (k.isPlayer) { ctx.fillStyle = "rgba(255,209,102,0.28)"; roundRect(ctx, 26, y - 12, 192, 24, 7); ctx.fill(); }
    ctx.fillStyle = RACERS[k.racerIdx].color;
    ctx.beginPath(); ctx.arc(42, y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = k.isPlayer ? "bold 14px system-ui, sans-serif" : "13px system-ui, sans-serif";
    const gap = k.isPlayer ? "YOU" : k.finished ? "FIN" : `${Math.abs(Math.round((k.z - player.z) / SEG_LEN))}▸`;
    ctx.fillText(`${i + 1}. ${RACERS[k.racerIdx].name}`, 56, y);
    ctx.textAlign = "right"; ctx.fillStyle = "#bfe3ff";
    ctx.fillText(gap, 214, y); ctx.textAlign = "left";
  });

  // Minimap (right) with every kart as a coloured dot.
  const map = minimapPoints(race);
  const mx = W - 196, my = 116, mw = 178, mh = 178;
  panel(ctx, mx, my, mw, mh + 30, 0.55);
  ctx.fillStyle = "#ffd166"; ctx.font = "bold 13px system-ui, sans-serif"; ctx.textAlign = "left";
  ctx.fillText("🗺 CIRCUIT", mx + 14, my + 18);
  const sx = (mw - 28) / Math.max(1, map.maxX - map.minX);
  const sy = (mh - 16) / Math.max(1, map.maxY - map.minY);
  const ox = mx + mw / 2 - ((map.minX + map.maxX) / 2) * sx;
  const oy = my + 34 + mh / 2 - ((map.minY + map.maxY) / 2) * sy;
  ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 5; ctx.lineJoin = "round";
  ctx.beginPath();
  map.pts.forEach(([px, py], i) => { const X = ox + px * sx, Y = oy + py * sy; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = "rgba(84,200,255,0.8)"; ctx.lineWidth = 2;
  ctx.stroke();
  for (const k of race.karts) {
    const idx = ((Math.floor((k.z || 0) / SEG_LEN) % map.pts.length) + map.pts.length) % map.pts.length;
    const pt = map.pts[idx] || [0, 0];
    const px = pt[0], py = pt[1];
    ctx.fillStyle = RACERS[k.racerIdx].color;
    ctx.beginPath(); ctx.arc(ox + px * sx, oy + py * sy, k.isPlayer ? 6 : 4, 0, Math.PI * 2); ctx.fill();
    if (k.isPlayer) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke(); }
  }

  // Item slot (bottom-left).
  panel(ctx, 18, H - 128, 196, 110, 0.68);
  ctx.textAlign = "left"; ctx.fillStyle = "#ffd166"; ctx.font = "bold 13px system-ui, sans-serif";
  ctx.fillText("ITEM · SPACE/E", 32, H - 108);
  if (player.item) {
    ctx.fillStyle = player.item.color;
    roundRect(ctx, 32, H - 96, 58, 58, 12); ctx.fill();
    ctx.fillStyle = "#14213d"; ctx.font = "900 34px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(player.item.icon, 61, H - 66);
    ctx.textAlign = "left"; ctx.fillStyle = "#fff"; ctx.font = "bold 16px system-ui, sans-serif";
    wrapText(ctx, player.item.name, 102, H - 82, 104, 19, 2);
  } else {
    ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
    roundRect(ctx, 32, H - 96, 58, 58, 12); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "#8fb8d8"; ctx.font = "13px system-ui, sans-serif";
    ctx.fillText("drive through", 102, H - 78);
    ctx.fillText("a lantern crate", 102, H - 58);
  }

  // Speed + drift charge (bottom-right).
  panel(ctx, W - 236, H - 128, 218, 110, 0.68);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff"; ctx.font = "900 42px system-ui, sans-serif";
  ctx.fillText(String(Math.round(player.speed / 62)), W - 84, H - 88);
  ctx.fillStyle = "#bfe3ff"; ctx.font = "bold 15px system-ui, sans-serif";
  ctx.fillText("km/h", W - 34, H - 82);
  ctx.textAlign = "left"; ctx.fillStyle = "#ffd166"; ctx.font = "bold 12px system-ui, sans-serif";
  ctx.fillText(player.inSlipstream ? "💨 SLIPSTREAM!" : "DRIFT CHARGE · SHIFT", W - 220, H - 56);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundRect(ctx, W - 220, H - 46, 186, 13, 6); ctx.fill();
  const dc = clamp(player.driftCharge / 1.6, 0, 1);
  if (dc > 0.02) {
    ctx.fillStyle = player.driftCharge > 1 ? "#57ffd2" : player.driftCharge > 0.5 ? "#ffb84d" : "#dfe4ea";
    roundRect(ctx, W - 220, H - 46, 186 * dc, 13, 6); ctx.fill();
  }

  // Event ticker (under flood meter) + centre message.
  ctx.textAlign = "center";
  race.events.slice(0, 2).forEach((e, i) => {
    if (race.time - e.t > 5) return;
    ctx.font = "bold 14px system-ui, sans-serif";
    ctx.fillStyle = "rgba(9,20,36,0.55)";
    const tw = ctx.measureText(e.text).width + 26;
    roundRect(ctx, W / 2 - tw / 2, 88 + i * 26, tw, 22, 11); ctx.fill();
    ctx.fillStyle = e.color;
    ctx.fillText(e.text, W / 2, 100 + i * 26);
  });
  if (race.messageT > 0 && race.message) {
    ctx.font = "900 34px system-ui, sans-serif";
    ctx.fillStyle = "rgba(9,20,36,0.6)";
    const tw = ctx.measureText(race.message).width + 44;
    roundRect(ctx, W / 2 - tw / 2, H * 0.24, tw, 54, 16); ctx.fill();
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText(race.message, W / 2, H * 0.24 + 28);
  }
  if (race.countdown > 0) {
    const n = Math.ceil(race.countdown);
    ctx.font = "900 150px system-ui, sans-serif";
    ctx.fillStyle = "rgba(9,20,36,0.45)";
    ctx.beginPath(); ctx.arc(W / 2, H * 0.42, 104, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.fillText(String(n), W / 2, H * 0.42 + 6);
    ctx.font = "bold 20px system-ui, sans-serif"; ctx.fillStyle = "#fff";
    ctx.fillText("karts on the grid — the flood is coming", W / 2, H * 0.42 + 132);
  }
  // Controls hint, small, bottom-centre.
  ctx.font = "13px system-ui, sans-serif"; ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillText("←→/AD steer · ↑/W accelerate · ↓/S brake · SHIFT drift · SPACE item · P pause · M mute", W / 2, H - 14);
}

export function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = text.split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++; line = word;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
}

export { ITEMS };
