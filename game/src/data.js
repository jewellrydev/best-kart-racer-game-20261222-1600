// data.js — every content table of Tidewheel Grand Prix: cups, circuits,
// racers, items, surfaces, weather and the medal cabinet. Pure data, no logic
// beyond building the 120-medal table deterministically from named families.

export const CUPS = [
  { id: "lantern", name: "Lantern Cup", blurb: "First light over the drowned market streets.", color: "#ffb84d" },
  { id: "harbor", name: "Harbor Cup", blurb: "Cranes, container stacks and black canal water.", color: "#4dc3ff" },
  { id: "reef", name: "Reef Cup", blurb: "Coral causeways that vanish under the noon tide.", color: "#ff7d9c" },
  { id: "storm", name: "Storm Cup", blurb: "Squalls roll in off the breakwater every lap.", color: "#9d8cff" },
  { id: "ember", name: "Ember Cup", blurb: "Volcanic ash roads above a steaming lagoon.", color: "#ff7847" },
  { id: "abyss", name: "Abyss Cup", blurb: "Midnight circuits lit only by buoy lanterns.", color: "#57ffd2" },
];

// 24 circuits, four per cup. palette: [skyTop, skyMid, horizon, ground, groundAlt, road, roadAlt, accent]
// curve/hill: how twisty and how steep the generated layout is. low: share of
// the lap that sits below flood level. landmark names the roadside set-piece.
export const TRACKS = [
  { name: "Lantern Market Mile", cup: 0, laps: 3, curve: 2.2, hill: 14, low: 0.34, surface: 0, weather: 0, landmark: "paper-lantern arches", palette: ["#2b4a8f", "#e8845c", "#ffd9a0", "#2e7d6b", "#27685a", "#5a5f6e", "#525664", "#ffb84d"] },
  { name: "Ferry Slip Sprint", cup: 0, laps: 3, curve: 3.0, hill: 10, low: 0.42, surface: 1, weather: 1, landmark: "beached ferry hulls", palette: ["#3a6ea5", "#9fd4e8", "#eaf7ff", "#3f9e8a", "#358a77", "#666b78", "#5b606c", "#4dc3ff"] },
  { name: "Tidegate Steps", cup: 0, laps: 3, curve: 2.6, hill: 26, low: 0.28, surface: 2, weather: 0, landmark: "the great tidegate", palette: ["#274069", "#d97b54", "#ffc98a", "#35705f", "#2c5f51", "#5d5a63", "#524f58", "#ffcf6e"] },
  { name: "Mangrove Boardwalk", cup: 0, laps: 3, curve: 3.6, hill: 8, low: 0.55, surface: 3, weather: 2, landmark: "mangrove root tunnels", palette: ["#1f4d4a", "#7fb069", "#e6f2c8", "#2f6b4f", "#275c43", "#7a5c42", "#6d5239", "#a7e08b"] },
  { name: "Container Canyon", cup: 1, laps: 3, curve: 3.2, hill: 16, low: 0.3, surface: 0, weather: 3, landmark: "stacked container walls", palette: ["#35507a", "#c9d6e3", "#f2f6fa", "#4a6b7a", "#3f5c69", "#565b66", "#4c505a", "#ff9f43"] },
  { name: "Crane Shadow Circuit", cup: 1, laps: 3, curve: 2.8, hill: 20, low: 0.38, surface: 4, weather: 1, landmark: "gantry cranes", palette: ["#2e4a73", "#8fb8d8", "#e3f0f8", "#3d6e6a", "#34605c", "#5f646e", "#545862", "#ffd166"] },
  { name: "Black Canal Run", cup: 1, laps: 3, curve: 4.0, hill: 12, low: 0.6, surface: 1, weather: 4, landmark: "canal lock gates", palette: ["#1d2b4f", "#5b7fb8", "#c8dcf2", "#274b5e", "#20404f", "#4c505c", "#434752", "#7dd7ff"] },
  { name: "Drydock Descent", cup: 1, laps: 3, curve: 3.4, hill: 30, low: 0.22, surface: 5, weather: 0, landmark: "the empty drydock", palette: ["#4a3a6b", "#e88ca0", "#ffd9c0", "#5e6b57", "#4f5c4a", "#625c66", "#564f5a", "#ffb3c8"] },
  { name: "Coral Causeway", cup: 2, laps: 3, curve: 2.4, hill: 10, low: 0.5, surface: 6, weather: 1, landmark: "pink coral fans", palette: ["#1f6f9f", "#7fd8e8", "#eafcff", "#e8c39a", "#dbb387", "#8a7f74", "#7c7166", "#ff7d9c"] },
  { name: "Anemone Alley", cup: 2, laps: 3, curve: 3.8, hill: 14, low: 0.45, surface: 6, weather: 2, landmark: "glowing anemone beds", palette: ["#155e7a", "#5fc4b5", "#d8f7ee", "#d9b48c", "#cba47c", "#7d7468", "#6f665b", "#ff9db1"] },
  { name: "Pearl Diver's Loop", cup: 2, laps: 3, curve: 3.0, hill: 22, low: 0.36, surface: 2, weather: 0, landmark: "diving bell towers", palette: ["#2a5d8f", "#f2a65a", "#ffe3b3", "#3d8a7a", "#337567", "#5c6068", "#51545c", "#ffe08a"] },
  { name: "Sunken Chapel GP", cup: 2, laps: 3, curve: 2.9, hill: 18, low: 0.48, surface: 4, weather: 5, landmark: "the drowned chapel spire", palette: ["#33415e", "#a8b8d8", "#e8ecf5", "#3a6b62", "#315c53", "#565a63", "#4b4f57", "#c8d8ff"] },
  { name: "Breakwater Brawl", cup: 3, laps: 3, curve: 3.5, hill: 16, low: 0.4, surface: 4, weather: 6, landmark: "wave-battered breakwater", palette: ["#26324f", "#6b7fa8", "#c3cfe0", "#33555e", "#2a484f", "#4e525c", "#444852", "#a8c8ff"] },
  { name: "Squall Line Speedway", cup: 3, laps: 3, curve: 2.6, hill: 12, low: 0.33, surface: 0, weather: 6, landmark: "windsock pylons", palette: ["#2c3e63", "#93a8c8", "#e2eaf5", "#3c6b5e", "#335c50", "#585c66", "#4d515a", "#ffd166"] },
  { name: "Lightning Flats", cup: 3, laps: 3, curve: 4.4, hill: 8, low: 0.52, surface: 7, weather: 7, landmark: "copper lightning rods", palette: ["#1c2340", "#54628f", "#b8c4e0", "#2e4f57", "#26434a", "#464a55", "#3c4049", "#ffe95c"] },
  { name: "Monsoon Market", cup: 3, laps: 3, curve: 3.1, hill: 15, low: 0.58, surface: 1, weather: 6, landmark: "rain-slick awnings", palette: ["#24404f", "#6fa8a0", "#d5ece6", "#2f6355", "#285447", "#50565e", "#454b52", "#7dffd4"] },
  { name: "Ashfall Ascent", cup: 4, laps: 3, curve: 3.3, hill: 34, low: 0.18, surface: 7, weather: 5, landmark: "smoking cinder cones", palette: ["#3d2b3f", "#c86b4a", "#ffc49a", "#5e4a42", "#4f3e38", "#5c5458", "#4f484c", "#ff9a5c"] },
  { name: "Lava Tube Laps", cup: 4, laps: 3, curve: 3.9, hill: 20, low: 0.26, surface: 5, weather: 7, landmark: "basalt tube mouths", palette: ["#241a2e", "#8f4a3a", "#ffb38a", "#453a3a", "#3a3030", "#504a4e", "#443e42", "#ff7847"] },
  { name: "Steam Vent Slalom", cup: 4, laps: 3, curve: 4.2, hill: 18, low: 0.3, surface: 4, weather: 2, landmark: "hissing steam vents", palette: ["#2e3a4a", "#a8c4c8", "#eef5f2", "#4a6b62", "#3f5c53", "#5a5e63", "#4f5358", "#b8ffe3"] },
  { name: "Obsidian Shore", cup: 4, laps: 3, curve: 2.7, hill: 24, low: 0.44, surface: 8, weather: 0, landmark: "black glass cliffs", palette: ["#2b2440", "#e8845c", "#ffd9a0", "#3a3f4a", "#30343e", "#4a4a55", "#40404a", "#ffb84d"] },
  { name: "Buoy Lantern Mile", cup: 5, laps: 3, curve: 2.5, hill: 12, low: 0.46, surface: 1, weather: 7, landmark: "a thousand buoy lanterns", palette: ["#0d1b33", "#274b73", "#7fa8c8", "#173f4a", "#12333c", "#3c424e", "#333842", "#57ffd2"] },
  { name: "Drowned Observatory", cup: 5, laps: 3, curve: 3.0, hill: 28, low: 0.32, surface: 2, weather: 7, landmark: "the tilted telescope dome", palette: ["#101c38", "#2e4a7a", "#93b8d8", "#1d4450", "#173842", "#3f4450", "#363b44", "#a8e6ff"] },
  { name: "Whalefall Hollow", cup: 5, laps: 3, curve: 3.7, hill: 16, low: 0.54, surface: 6, weather: 4, landmark: "a whale's ribcage arch", palette: ["#0f2438", "#2a5d73", "#8fc4d8", "#26505e", "#1f434f", "#454a52", "#3a3f46", "#d8f7ff"] },
  { name: "The Last Lighthouse", cup: 5, laps: 3, curve: 3.4, hill: 32, low: 0.4, surface: 4, weather: 6, landmark: "the last working lighthouse", palette: ["#14213d", "#3a5d8f", "#c8dcf2", "#234b57", "#1c3f49", "#424854", "#383d47", "#ffe95c"] },
];

// 16 racers. stats 1..10: speed, accel, handling, weight (bump resistance).
export const RACERS = [
  { name: "Mira Voss", color: "#ff4757", suit: "#ffd166", stat: [8, 7, 8, 5], trait: "Lantern keeper's daughter; drifts like the tide owes her money." },
  { name: "Captain Brine", color: "#2e86de", suit: "#f1f2f6", stat: [7, 6, 7, 9], trait: "Retired ferry captain. Unmovable in a corner, immovable in a bump." },
  { name: "Pico Fen", color: "#2ed573", suit: "#2f3542", stat: [6, 10, 9, 3], trait: "Featherweight courier; launches off the line like a startled gull." },
  { name: "Ada Quill", color: "#eccc68", suit: "#57606f", stat: [8, 8, 7, 5], trait: "Chart-maker who memorised every shortcut before it flooded." },
  { name: "Rocco Marlin", color: "#ff6b81", suit: "#1e3791", stat: [9, 6, 6, 7], trait: "Deep-sea fisherman; top speed first, questions later." },
  { name: "Sable Inouye", color: "#5f27cd", suit: "#f5f6fa", stat: [7, 8, 10, 4], trait: "Storm-chaser. Holds a drift through weather that grounds gulls." },
  { name: "Old Tam Okafor", color: "#ff9f43", suit: "#341f97", stat: [6, 7, 8, 8], trait: "Forty seasons on the causeway; never once caught by the flood." },
  { name: "Lena Krill", color: "#1dd1a1", suit: "#ff6b81", stat: [8, 9, 6, 4], trait: "Shrimp-boat racer with a gambler's item luck." },
  { name: "Boris Tidewell", color: "#54a0ff", suit: "#ff9f43", stat: [7, 5, 6, 10], trait: "Harbour crane operator. His kart is basically a small dock." },
  { name: "Ines Coral", color: "#fd79a8", suit: "#00b8d4", stat: [7, 9, 8, 4], trait: "Reef diver; treats flooded straights as home water." },
  { name: "Hugo Sleet", color: "#a4b0be", suit: "#2f3542", stat: [9, 7, 5, 6], trait: "Ice-road veteran, deeply annoyed by all this warm water." },
  { name: "Nia Mangrove", color: "#7bed9f", suit: "#e67e22", stat: [6, 8, 10, 3], trait: "Knows every root tunnel by smell. Corners are her straights." },
  { name: "Viktor Ash", color: "#636e72", suit: "#ff4757", stat: [10, 5, 5, 7], trait: "Volcano tour guide. Fastest kart on the grid, brakes optional." },
  { name: "Tessa Buoy", color: "#f368e0", suit: "#48dbfb", stat: [7, 10, 7, 4], trait: "Regatta prodigy; slipstreams like she was born in one." },
  { name: "Marco Lagoon", color: "#00d2d3", suit: "#feca57", stat: [8, 6, 9, 5], trait: "Lagoon ferryman; smooth lines, smoother overtakes." },
  { name: "Wren Holloway", color: "#c8d6e5", suit: "#5f27cd", stat: [7, 7, 7, 6], trait: "The lighthouse keeper's kid. Balanced, patient, lethal on lap three." },
];

// 12 items. weight by race position is applied in race.js: leaders draw
// defensive tools, the back of the pack draws comebacks.
export const ITEMS = [
  { id: "boost", name: "Tide Boost", icon: "▲", color: "#ffb84d", desc: "A surge of following water: +45% speed for 2.2s, ploughs through flood." },
  { id: "shield", name: "Lantern Shield", icon: "◉", color: "#57ffd2", desc: "A ring of buoy lanterns that eats one hit and lights flooded road." },
  { id: "slick", name: "Kelp Slick", icon: "≈", color: "#2ed573", desc: "Drop a mat of kelp; whoever crosses it spins exactly once." },
  { id: "homing", name: "Homing Lantern", icon: "✦", color: "#ff6b81", desc: "A lantern that seeks the kart ahead and pops it into a spin." },
  { id: "bomb", name: "Tide Bomb", icon: "●", color: "#54a0ff", desc: "Lob a water bomb; the splash slows everyone in the blast ring." },
  { id: "magnet", name: "Anchor Magnet", icon: "⚓", color: "#a4b0be", desc: "For 5s nearby item boxes and rivals drift toward your line." },
  { id: "ghost", name: "Fog Ghost", icon: "☁", color: "#dfe4ea", desc: "Become fog for 4s: pass through karts, kelp and deep water." },
  { id: "spring", name: "Springboard Buoy", icon: "↟", color: "#eccc68", desc: "Drop a spring buoy that launches rivals sideways into the shallows." },
  { id: "anchor", name: "Harbour Anchor", icon: "⚓", color: "#57606f", desc: "Chains the leader's kart to a harbour anchor for 2.5s. Comeback tool." },
  { id: "star", name: "Comet Star", icon: "★", color: "#ffe95c", desc: "Invincible and fast for 6s; bump rivals aside, ignore the flood." },
  { id: "repair", name: "Drydock Repair", icon: "✚", color: "#7bed9f", desc: "Instantly clears spin, flood-drag and anchor; small speed gift." },
  { id: "decoy", name: "Decoy Lantern", icon: "◇", color: "#f368e0", desc: "A fake item box. It is not an item box. It is a spin waiting to happen." },
];

// 9 surfaces: grip scales steering, drag scales top speed off the racing line.
export const SURFACES = [
  { name: "Harbour Asphalt", grip: 1.0, drag: 1.0, note: "Honest road. The flood is the only liar here." },
  { name: "Wet Cobbles", grip: 0.82, drag: 0.97, note: "Old market stone, polished by a century of tides." },
  { name: "Tidegate Concrete", grip: 1.05, drag: 1.0, note: "Grippy, ribbed, built to hold back the sea." },
  { name: "Boardwalk Planks", grip: 0.9, drag: 0.95, note: "Wooden slats over mangrove water. Mind the gaps." },
  { name: "Breakwater Stone", grip: 0.95, drag: 0.98, note: "Rough blocks that shrug off every wave." },
  { name: "Drydock Steel", grip: 0.78, drag: 1.02, note: "Slick plate steel; fast if you dare, sideways if you don't." },
  { name: "Coral Sand", grip: 0.85, drag: 0.92, note: "Pink sand that grabs your wheels and your heart." },
  { name: "Volcanic Ash", grip: 0.88, drag: 0.94, note: "Soft grey ash; drifts leave beautiful rooster tails." },
  { name: "Obsidian Glass", grip: 0.72, drag: 1.03, note: "Black volcanic glass. The fastest, slipperiest road afloat." },
];

// 8 weather / time-of-day conditions. grip multiplies surface grip; flood
// multiplies how fast the water rises each lap.
export const WEATHERS = [
  { name: "Golden Hour", grip: 1.0, flood: 1.0, sky: ["#2b4a8f", "#e8845c", "#ffd9a0"], note: "The city glows before it drowns." },
  { name: "Clear Noon", grip: 1.02, flood: 0.9, sky: ["#2a7fd4", "#7fc4ec", "#eaf7ff"], note: "Flat light, honest water." },
  { name: "Sea Mist", grip: 0.95, flood: 1.05, sky: ["#5d7a8a", "#a8c4c8", "#e6f0ee"], note: "Lanterns bloom in the fog; brake by memory." },
  { name: "Overcast Squall", grip: 0.92, flood: 1.15, sky: ["#3a4a63", "#7a8fa8", "#c3cfe0"], note: "Grey sky, rising water, no mercy." },
  { name: "Dusk Patrol", grip: 0.98, flood: 1.0, sky: ["#2b2a5e", "#b85c7a", "#ffb38a"], note: "Buoys lit, gulls home, flood clock ticking." },
  { name: "Ash Haze", grip: 0.94, flood: 0.95, sky: ["#4a3a42", "#a87a63", "#e8c8a8"], note: "Volcano weather; the lagoon steams." },
  { name: "Monsoon Rain", grip: 0.85, flood: 1.3, sky: ["#24404f", "#5d8a96", "#b8d8d2"], note: "Rain on the visor, river on the road." },
  { name: "Lantern Night", grip: 0.97, flood: 1.1, sky: ["#0a1428", "#1d3355", "#4a6b8f"], note: "Only the buoys know where the road is." },
];

export const DIFFICULTIES = [
  { name: "Slack Tide", ai: 0.86, flood: 0.7, note: "Learn the lines; the water waits for you." },
  { name: "Rising Tide", ai: 0.95, flood: 1.0, note: "The intended flood. Three laps, no dawdling." },
  { name: "Spring Tide", ai: 1.04, flood: 1.35, note: "Rivals at full song and the sea in a hurry." },
];

// Championship points for places 1..16.
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1, 1, 0, 0, 0, 0, 0];

// 120 medals: 10 families x 12 named tiers, each with a real unlock rule the
// race code checks (see awardMedals in race.js).
const MEDAL_FAMILIES = [
  ["First Splash", "Cross your first finish line"],
  ["Podium Lantern", "Finish in the top 3"],
  ["Golden Buoy", "Win a race"],
  ["Flood Dodger", "Finish with the flood wall behind you"],
  ["Drift Lantern", "Land a full drift boost"],
  ["Slipstream Saint", "Overtake from a slipstream"],
  ["Item Alchemist", "Use an item to gain a place"],
  ["Shortcut Cartographer", "Take a flooded shortcut"],
  ["Clean Hull", "Finish without spinning"],
  ["Comeback Current", "Gain 6 places in one race"],
];
const MEDAL_TIERS = ["Bronze", "Copper", "Silver", "Pearl", "Gold", "Coral", "Opal", "Platinum", "Diamond", "Comet", "Lighthouse", "Tidewheel"];
export const MEDALS = [];
for (let f = 0; f < MEDAL_FAMILIES.length; f++) {
  for (let t = 0; t < MEDAL_TIERS.length; t++) {
    MEDALS.push({
      name: `${MEDAL_TIERS[t]} ${MEDAL_FAMILIES[f][0]}`,
      rule: MEDAL_FAMILIES[f][1] + (t === 0 ? " once." : ` ${[1, 2, 3, 5, 8, 12, 18, 25, 35, 50, 75, 100][t]} times.`),
      tier: t,
    });
  }
}

export const VOLUME_LINE =
  "24 circuits · 6 cups · 16 racers · 12 items · 9 surfaces · 8 weathers · 120 medals · 3 difficulties";
