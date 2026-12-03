// Wordchain Harvest — the hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ into the output directory
// (MAKEFUN_OUTPUT_DIR outside the grader, /output inside it) and writes
// /output/dossier.json with buildDossier from the vendored make.fun library,
// so the judge reads exactly the game and screenshots handed in.
//
// Local check:  MAKEFUN_OUTPUT_DIR=/tmp/wordgame-out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";
import type { DossierCaps } from "./vendor/makefun-game.ts";

const repoRoot = fileURLToPath(new URL(".", import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The scorer's own caps, from the bounty's gate: the text cap shapes the dossier
// bytes; the rest refuse an entry the scorer would refuse (too many screenshots,
// one over 256 KiB, game/ over 993 entries or 48 MiB, a game path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn(): void {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoRoot, "game"), join(outDir, "game"), { recursive: true });
  mkdirSync(join(outDir, "screenshots"), { recursive: true });
  if (!existsSync(join(repoRoot, "screenshots"))) {
    console.error("main.ts: screenshots/ is missing — the entry needs 3 screenshots");
    process.exitCode = 1;
    return;
  }
  cpSync(join(repoRoot, "screenshots"), join(outDir, "screenshots"), { recursive: true });
  try {
    const dossier = buildDossier(outDir, caps);
    writeFileSync(join(outDir, "dossier.json"), dossier);
    console.log(`main.ts: wrote ${join(outDir, "dossier.json")} (${dossier.length} bytes)`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: no dossier.json written: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

handIn();
