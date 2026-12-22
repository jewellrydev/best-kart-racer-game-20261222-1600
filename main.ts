// Tidewheel Grand Prix — hand-in program (Node 22, standard library only).
//
// The game is the static site under game/ (index.html plus its ES modules,
// no library, no network). This program is not a server: it copies game/
// and screenshots/ beside this file into /output — or into
// MAKEFUN_OUTPUT_DIR outside the grader — writes /output/dossier.json with
// the vendored make.fun library, and exits 0. Both grader runs therefore
// write identical bytes.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The scorer's caps: 160 KiB of dossier text, at most 4 screenshots of at
// most 256 KiB each, and game/ within 993 entries / 48 MiB / 1000-byte
// paths, leaving room beside /output's own entry cap.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log(`Tidewheel Grand Prix handed in: game/, screenshots/, dossier.json (${dossier.length} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // Local runs are where a refusal can be read and fixed before submitting.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
