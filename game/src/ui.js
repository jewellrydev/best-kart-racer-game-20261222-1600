// ui.js — every non-race screen: title with the flood story, the cup /
// circuit / racer select wall (24 circuits, 16 racers, items, medals all
// visible at once), results with podium and championship table, and pause.

import { CUPS, TRACKS, RACERS, ITEMS, SURFACES, WEATHERS, DIFFICULTIES, MEDALS, VOLUME_LINE } from "./data.js";
import { drawKart, roundRect, wrapText } from "./render.js";
import { formatTime } from "./rng.js";
import { ordinal } from "./race.js";

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(8,18,34,${alpha})`;
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 16); ctx.stroke();
}

function titleText(ctx, W, y, scale = 1) {
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `900 ${Math.round(84 * scale)}px system-ui, sans-serif`;
  ctx.lineWidth = 10 * scale; ctx.strokeStyle = "rgba(8,24,48,0.9)";
  ctx.strokeText("TIDEWHEEL", W / 2, y);
  const grad = ctx.createLinearGradient(0, y - 44 * scale, 0, y + 44 * scale);
  grad.addColorStop(0, "#fff3cf"); grad.addColorStop(0.5, "#ffb84d"); grad.addColorStop(1, "#ff7847");
  ctx.fillStyle = grad;
  ctx.fillText("TIDEWHEEL", W / 2, y);
  ctx.font = `900 ${Math.round(40 * scale)}px system-ui, sans-serif`;
  ctx.lineWidth = 7 * scale;
  ctx.strokeText("G R A N D   P R I X", W / 2, y + 62 * scale);
  ctx.fillStyle = "#bfe3ff";
  ctx.fillText("G R A N D   P R I X", W / 2, y + 62 * scale);
  ctx.font = `italic bold ${Math.round(23 * scale)}px system-ui, sans-serif`;
  ctx.lineWidth = 5 * scale;
  const sub = "Outrun the Flood That Eats the Track";
  ctx.strokeText(sub, W / 2, y + 102 * scale);
  ctx.fillStyle = "#ffe9a8";
  ctx.fillText(sub, W / 2, y + 102 * scale);
}

export const MENU_ITEMS = [
  { id: "cup", label: "🏆  Grand Prix — 6 cups, 24 circuits" },
  { id: "single", label: "🏁  Single Race — pick any circuit" },
  { id: "trial", label: "⏱  Time Trial — you vs the water" },
  { id: "medals", label: "🎖  Medal Cabinet — 120 to earn" },
];

export function menuRect(i, W) {
  return { x: W / 2 + 30, y: 322 + i * 58, w: 540, h: 48 };
}

// Title screen: the live grid scene behind (drawn by main), story + menu on
// top. The flood mechanic is explained before a single key is pressed.
export function drawTitle(ctx, state, W, H, t) {
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, "rgba(6,16,32,0.42)");
  shade.addColorStop(0.45, "rgba(6,16,32,0.05)");
  shade.addColorStop(1, "rgba(6,16,32,0.55)");
  ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
  titleText(ctx, W, 104);

  // Story strip, left of the menu so the grid stays visible.
  panel(ctx, 36, 252, 600, 58, 0.66);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#eaf4ff"; ctx.font = "15.5px system-ui, sans-serif";
  ctx.fillText("The harbour city sank, so its racers kept racing. Every lap the sea", 336, 272);
  ctx.fillText("climbs the streets — low corners drown, floating shortcuts open,", 336, 292);
  // (third line sits in the menu column header below)

  // Menu buttons (keyboard ↑↓ + Enter, or click), right column.
  ctx.fillStyle = "rgba(9,22,40,0.72)";
  roundRect(ctx, W / 2 + 62, 278, 476, 28, 14); ctx.fill();
  ctx.fillStyle = "#ffe9a8"; ctx.font = "italic bold 16px system-ui, sans-serif";
  ctx.fillText("…and a wall of water hunts the whole pack.", W / 2 + 300, 293);
  MENU_ITEMS.forEach((item, i) => {
    const r = menuRect(i, W);
    const y = r.y;
    const sel = state.menuIndex === i;
    ctx.fillStyle = sel ? "rgba(255,184,77,0.95)" : "rgba(9,22,40,0.82)";
    roundRect(ctx, r.x, y, r.w, r.h, 14); ctx.fill();
    ctx.strokeStyle = sel ? "#fff3cf" : "rgba(255,255,255,0.3)"; ctx.lineWidth = sel ? 3 : 1.5;
    roundRect(ctx, r.x, y, r.w, r.h, 14); ctx.stroke();
    ctx.fillStyle = sel ? "#14213d" : "#eaf4ff";
    ctx.font = sel ? "900 20px system-ui, sans-serif" : "bold 19px system-ui, sans-serif";
    ctx.fillText(item.label, r.x + r.w / 2, y + 25);
    if (sel) {
      ctx.fillStyle = "#fff3cf";
      ctx.fillText("▶", r.x - 26, y + 25);
    }
  });

  // Volume strip + controls, bottom.
  panel(ctx, W / 2 - 470, H - 92, 940, 76, 0.72);
  ctx.fillStyle = "#ffd166"; ctx.font = "900 19px system-ui, sans-serif";
  ctx.fillText(VOLUME_LINE, W / 2, H - 66);
  ctx.fillStyle = "#bfe3ff"; ctx.font = "14.5px system-ui, sans-serif";
  ctx.fillText("←→/AD steer · ↑/W accelerate · ↓/S brake · SHIFT drift-boost · SPACE/E use item · mouse works too", W / 2, H - 38);
}

// Select wall: cups down the left, all 24 circuit cards in the middle
// (grouped by cup colour), racer + stats + item/medals summary right.
export function drawSelect(ctx, state, W, H, t) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#12263f"); bg.addColorStop(1, "#0a1830");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // Lantern dots along the top.
  for (let i = 0; i < 26; i++) {
    const lx = 30 + i * ((W - 60) / 25);
    const ly = 22 + Math.sin(i * 1.7 + t * 1.4) * 5;
    ctx.fillStyle = i % 3 ? "#ffb84d" : "#57ffd2";
    ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.ellipse(lx, ly, 5, 7, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff3cf"; ctx.font = "900 40px system-ui, sans-serif";
  const modeName = state.sel.mode === "cup" ? "GRAND PRIX — CHOOSE YOUR CUP" : state.sel.mode === "trial" ? "TIME TRIAL — CHOOSE A CIRCUIT" : "SINGLE RACE — CHOOSE A CIRCUIT";
  ctx.fillText(modeName, W / 2, 66);
  ctx.fillStyle = "#bfe3ff"; ctx.font = "15px system-ui, sans-serif";
  ctx.fillText("↑↓←→ choose circuit · TAB racer · 1/2/3 difficulty · ENTER race · ESC back", W / 2, 96);

  // Cups column.
  CUPS.forEach((cup, i) => {
    const y = 122 + i * 86;
    const active = Math.floor(state.sel.track / 4) === i;
    panel(ctx, 22, y, 196, 76, active ? 0.92 : 0.6);
    if (active) { ctx.strokeStyle = cup.color; ctx.lineWidth = 3; roundRect(ctx, 22, y, 196, 76, 16); ctx.stroke(); }
    ctx.fillStyle = cup.color; ctx.font = "900 19px system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillText(`🏆 ${cup.name}`, 38, y + 24);
    ctx.fillStyle = "#cfe6f8"; ctx.font = "12.5px system-ui, sans-serif";
    wrapText(ctx, cup.blurb, 38, y + 46, 168, 15, 2);
  });

  // 24 circuit cards: 4 columns x 6 rows, each a tiny palette preview.
  TRACKS.forEach((track, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 236 + col * 172, y = 122 + row * 86;
    const sel = state.sel.track === i;
    panel(ctx, x, y, 160, 76, sel ? 0.95 : 0.62);
    if (sel) { ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3.5; roundRect(ctx, x, y, 160, 76, 16); ctx.stroke(); }
    // Mini scene: sky, sea, road wedge in the track's own palette.
    ctx.save();
    roundRect(ctx, x + 8, y + 8, 144, 34, 8); ctx.clip();
    const sky = ctx.createLinearGradient(0, y + 8, 0, y + 42);
    sky.addColorStop(0, track.palette[0]); sky.addColorStop(1, track.palette[2]);
    ctx.fillStyle = sky; ctx.fillRect(x + 8, y + 8, 144, 34);
    ctx.fillStyle = track.palette[3]; ctx.fillRect(x + 8, y + 30, 144, 12);
    ctx.fillStyle = track.palette[5];
    ctx.beginPath();
    ctx.moveTo(x + 62, y + 42); ctx.lineTo(x + 76, y + 28); ctx.lineTo(x + 84, y + 28); ctx.lineTo(x + 98, y + 42);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = track.palette[7];
    ctx.beginPath(); ctx.arc(x + 126, y + 18, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = sel ? "#ffe9a8" : "#eaf4ff";
    ctx.font = "bold 12.5px system-ui, sans-serif"; ctx.textAlign = "left";
    wrapText(ctx, track.name, x + 10, y + 54, 142, 14, 2);
  });

  // Right column: chosen circuit detail, racer, difficulty, items.
  const track = TRACKS[state.sel.track];
  const racer = RACERS[state.sel.racer];
  panel(ctx, 936, 122, 322, 516, 0.85);
  ctx.textAlign = "left";
  ctx.fillStyle = CUPS[track.cup].color; ctx.font = "900 15px system-ui, sans-serif";
  ctx.fillText(`${CUPS[track.cup].name.toUpperCase()} · RACE ${(state.sel.track % 4) + 1}/4`, 956, 146);
  ctx.fillStyle = "#ffffff"; ctx.font = "900 25px system-ui, sans-serif";
  wrapText(ctx, track.name, 956, 176, 284, 29, 2);
  ctx.fillStyle = "#cfe6f8"; ctx.font = "14.5px system-ui, sans-serif";
  ctx.fillText(`🏁 ${track.laps} laps · ${SURFACES[track.surface].name}`, 956, 238);
  ctx.fillText(`🌦 ${WEATHERS[track.weather].name} · ${Math.round(track.low * 100)}% floods`, 956, 262);
  ctx.fillText(`📍 ${track.landmark}`, 956, 286);
  ctx.fillStyle = "#8fb8d8"; ctx.font = "italic 13px system-ui, sans-serif";
  wrapText(ctx, SURFACES[track.surface].note, 956, 310, 284, 16, 2);

  ctx.strokeStyle = "rgba(255,255,255,0.2)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(956, 344); ctx.lineTo(1238, 344); ctx.stroke();

  ctx.fillStyle = "#ffd166"; ctx.font = "900 15px system-ui, sans-serif";
  ctx.fillText(`RACER ${state.sel.racer + 1}/16 · TAB TO CHANGE`, 956, 366);
  drawKart(ctx, 1018, 494, 112, racer, { number: state.sel.racer + 1, t });
  ctx.fillStyle = "#ffffff"; ctx.font = "900 21px system-ui, sans-serif";
  ctx.fillText(racer.name, 1096, 402);
  const labels = ["SPD", "ACC", "HND", "WGT"];
  racer.stat.forEach((v, i) => {
    const y = 428 + i * 20;
    ctx.fillStyle = "#8fb8d8"; ctx.font = "bold 11px system-ui, sans-serif";
    ctx.fillText(labels[i], 1096, y);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    roundRect(ctx, 1134, y - 5, 104, 10, 5); ctx.fill();
    ctx.fillStyle = racer.color;
    roundRect(ctx, 1134, y - 5, 104 * (v / 10), 10, 5); ctx.fill();
  });
  ctx.fillStyle = "#cfe6f8"; ctx.font = "italic 12.5px system-ui, sans-serif";
  wrapText(ctx, racer.trait, 956, 516, 284, 15, 2);

  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.beginPath(); ctx.moveTo(956, 548); ctx.lineTo(1238, 548); ctx.stroke();
  DIFFICULTIES.forEach((d, i) => {
    const x = 956 + i * 96;
    const sel = state.sel.difficulty === i;
    ctx.fillStyle = sel ? "#ffb84d" : "rgba(255,255,255,0.12)";
    roundRect(ctx, x, 560, 88, 34, 10); ctx.fill();
    ctx.fillStyle = sel ? "#14213d" : "#cfe6f8";
    ctx.font = "bold 12.5px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(d.name, x + 44, 578);
    ctx.textAlign = "left";
  });
  ctx.fillStyle = "#8fb8d8"; ctx.font = "12.5px system-ui, sans-serif";
  ctx.fillText(DIFFICULTIES[state.sel.difficulty].note, 956, 614);

  // Bottom strip: the 12 items + volume, so depth reads at a glance.
  panel(ctx, 22, H - 66, W - 44, 50, 0.8);
  ctx.textAlign = "left"; ctx.fillStyle = "#ffd166"; ctx.font = "900 14px system-ui, sans-serif";
  ctx.fillText("ITEMS", 40, H - 41);
  ITEMS.forEach((item, i) => {
    const x = 104 + i * 62;
    ctx.fillStyle = item.color;
    roundRect(ctx, x, H - 58, 34, 34, 9); ctx.fill();
    ctx.fillStyle = "#14213d"; ctx.font = "900 19px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(item.icon, x + 17, H - 40);
    ctx.textAlign = "left";
  });
  ctx.fillStyle = "#bfe3ff"; ctx.font = "bold 14px system-ui, sans-serif";
  ctx.fillText("120 medals · drift · slipstream · shortcuts", 862, H - 41);
}

// Medal cabinet: family rows with earned tiers lit.
export function drawMedals(ctx, state, W, H, t) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#1a2c47"); bg.addColorStop(1, "#0a1830");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff3cf"; ctx.font = "900 42px system-ui, sans-serif";
  ctx.fillText("🎖 MEDAL CABINET", W / 2, 58);
  const earned = state.profile.medals.length;
  ctx.fillStyle = "#bfe3ff"; ctx.font = "17px system-ui, sans-serif";
  ctx.fillText(`${earned} of 120 medals earned · ${state.profile.wins} wins · ${state.profile.races} races · ESC back`, W / 2, 94);
  for (let f = 0; f < 10; f++) {
    const y = 128 + f * 56;
    panel(ctx, 90, y, W - 180, 48, 0.7);
    const first = MEDALS[f * 12];
    ctx.textAlign = "left"; ctx.fillStyle = "#ffe9a8"; ctx.font = "bold 16px system-ui, sans-serif";
    ctx.fillText(first.name.split(" ").slice(1).join(" "), 116, y + 17);
    ctx.fillStyle = "#8fb8d8"; ctx.font = "12.5px system-ui, sans-serif";
    ctx.fillText(first.rule, 116, y + 36);
    for (let tier = 0; tier < 12; tier++) {
      const idx = f * 12 + tier;
      const cx = 640 + tier * 46;
      const got = state.profile.medals.includes(idx);
      ctx.fillStyle = got ? ["#cd7f32", "#b87333", "#c0c8d4", "#f2e8d8", "#ffd166", "#ff7d9c", "#d8f7ee", "#e8ecf5", "#a8e6ff", "#ffe95c", "#ffb84d", "#57ffd2"][tier] : "rgba(255,255,255,0.13)";
      ctx.beginPath(); ctx.arc(cx, y + 24, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = got ? "#14213d" : "rgba(255,255,255,0.4)";
      ctx.font = "900 13px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("★", cx, y + 25);
      ctx.textAlign = "left";
    }
  }
}

// Results: podium karts, full 16-place table, championship points, medals.
export function drawResults(ctx, state, W, H, t) {
  const race = state.race;
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, "rgba(6,16,32,0.55)");
  shade.addColorStop(1, "rgba(6,16,32,0.82)");
  ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
  // Confetti lanterns.
  for (let i = 0; i < 70; i++) {
    const cx = ((i * 173.3 + t * (14 + (i % 5) * 6)) % W + W) % W;
    const cy = ((i * 97.7 + t * (26 + (i % 4) * 9)) % H + H) % H;
    ctx.fillStyle = ["#ffb84d", "#57ffd2", "#ff6b81", "#54a0ff", "#ffe95c"][i % 5];
    ctx.globalAlpha = 0.8;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 2 + i);
    ctx.fillRect(-5, -2.5, 10, 5);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const player = race.player;
  ctx.font = "900 52px system-ui, sans-serif";
  ctx.lineWidth = 9; ctx.strokeStyle = "rgba(8,24,48,0.9)";
  const headline = player.place === 1 ? "🏆 YOU CROSSED FIRST!" : `FINISHED ${ordinal(player.place).toUpperCase()} OF ${race.karts.length}`;
  ctx.strokeText(headline, W / 2, 62);
  ctx.fillStyle = player.place === 1 ? "#ffd166" : "#eaf4ff";
  ctx.fillText(headline, W / 2, 62);
  ctx.font = "bold 18px system-ui, sans-serif"; ctx.fillStyle = "#bfe3ff";
  ctx.fillText(`${race.trackDef.name} · ${CUPS[race.trackDef.cup].name} · time ${formatTime(player.finishTime || race.time)} · best lap ${formatTime(player.bestLap)}`, W / 2, 102);

  const order = state.resultsOrder;
  // Podium: 2nd, 1st, 3rd on stepped blocks with their karts.
  const podium = [[1, W / 2 - 300, 372, 80], [0, W / 2, 336, 116], [2, W / 2 + 300, 398, 54]];
  for (const [placeIdx, cx, baseY, blockH] of podium) {
    const k = order[placeIdx];
    if (!k) continue;
    ctx.fillStyle = ["#ffd166", "#c0c8d4", "#cd7f32"][placeIdx];
    roundRect(ctx, cx - 105, baseY, 210, blockH, 10); ctx.fill();
    ctx.fillStyle = "#14213d"; ctx.font = "900 40px system-ui, sans-serif";
    ctx.fillText(String(placeIdx + 1), cx, baseY + blockH / 2);
    const kw = placeIdx === 0 ? 228 : 190;
    drawKart(ctx, cx, baseY + 4, kw, RACERS[k.racerIdx], { number: k.gridPos + 1, t, boost: placeIdx === 0 });
    ctx.font = "900 19px system-ui, sans-serif";
    if (placeIdx === 0) {
      ctx.fillStyle = "#14213d"; ctx.font = "900 17px system-ui, sans-serif";
      ctx.fillText((k.isPlayer ? "★ " : "") + RACERS[k.racerIdx].name, cx, baseY + blockH - 18);
    } else {
      ctx.fillStyle = k.isPlayer ? "#ffd166" : "#ffffff";
      ctx.fillText((k.isPlayer ? "★ " : "") + RACERS[k.racerIdx].name, cx, baseY - kw * 1.14 - 12);
    }
  }

  // Full table, two columns of eight, with points.
  panel(ctx, W / 2 - 470, 470, 940, 196, 0.85);
  order.forEach((k, i) => {
    const col = i < 8 ? 0 : 1;
    const row = i % 8;
    const x = W / 2 - 440 + col * 470;
    const y = 494 + row * 22;
    if (k.isPlayer) { ctx.fillStyle = "rgba(255,209,102,0.25)"; roundRect(ctx, x - 8, y - 10, 440, 20, 6); ctx.fill(); }
    ctx.fillStyle = RACERS[k.racerIdx].color;
    ctx.beginPath(); ctx.arc(x + 8, y, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = "left"; ctx.fillStyle = "#fff";
    ctx.font = k.isPlayer ? "bold 14.5px system-ui, sans-serif" : "14px system-ui, sans-serif";
    ctx.fillText(`${i + 1}. ${RACERS[k.racerIdx].name}${k.isPlayer ? " (you)" : ""}`, x + 24, y);
    ctx.textAlign = "right"; ctx.fillStyle = "#bfe3ff";
    const pts = state.cup ? ` · ${state.cup.points[k.racerIdx] || 0} pts` : "";
    ctx.fillText((k.finished ? formatTime(k.finishTime) : "racing…") + pts, x + 424, y);
    ctx.textAlign = "center";
  });
  ctx.fillStyle = "#ffe9a8"; ctx.font = "bold 17px system-ui, sans-serif";
  const next = state.cup && state.cup.raceIdx < 3
    ? `ENTER — next circuit of the ${CUPS[state.cup.index].name} (${state.cup.raceIdx + 2}/4) · ESC menu`
    : state.cup ? "ENTER — cup complete, back to menu · ESC menu" : "ENTER — race again · ESC menu";
  ctx.fillText(next, W / 2, H - 26);
  if (state.newMedals && state.newMedals.length) {
    ctx.fillStyle = "#57ffd2"; ctx.font = "900 17px system-ui, sans-serif";
    ctx.fillText(`🎖 New medal: ${state.newMedals.map((m) => MEDALS[m].name).join(" · ")}`, W / 2, 132);
  }
}

export function drawPause(ctx, W, H) {
  ctx.fillStyle = "rgba(6,16,32,0.62)"; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 300, H / 2 - 190, 600, 380, 0.92);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff3cf"; ctx.font = "900 44px system-ui, sans-serif";
  ctx.fillText("⏸ PAUSED", W / 2, H / 2 - 140);
  ctx.fillStyle = "#eaf4ff"; ctx.font = "17px system-ui, sans-serif";
  const lines = [
    "←→ / A D — steer        ↑ / W — accelerate",
    "↓ / S — brake            SHIFT — hold to drift, release to boost",
    "SPACE / E — use item     P — pause      M — mute      ESC — menu",
    "",
    "🌊 The flood rises every lap. Low road drowns and slows you;",
    "boost, ghost or star through it — or take the floating",
    "shortcut pontoon that only floats once the water is high.",
    "💨 Sit in a rival's wake to charge a slipstream slingshot.",
    "🎁 Lantern crates hold 12 items; the back of the pack",
    "draws the comebacks, the leader draws the shields.",
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, H / 2 - 88 + i * 27));
}
