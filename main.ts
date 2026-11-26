// Skyline Run — entry point for make.fun's "Make the best flight game" bounty.
//
// The game itself is plain static files in game/ (index.html plus its ES modules and
// the vendored three.js build), so it needs no build step: any static server serves
// it and index.html plays offline with no network request. This program only hands
// the entry in. It copies game/ and screenshots/ beside it to the output directory
// and writes dossier.json — the summary of paths, bytes and source text the judge
// reads — using the kit's own buildDossier, so the dossier is byte for byte what the
// gate rebuilds.
//
// Locally, MAKEFUN_OUTPUT_DIR stands in for the grader's /output:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve it and play with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The scorer's caps, from the gate's own limits. */
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Refuse to hand in an entry the gate would refuse, before writing anything. */
function assertEntryFiles() {
  const index = join(here, 'game', 'index.html');
  if (!existsSync(index)) throw new Error(`missing game/index.html at ${index}`);
  if (statSync(index).size > 1048576) throw new Error('game/index.html is over 1 MiB');

  const shots = join(here, 'screenshots');
  if (!existsSync(shots)) throw new Error(`missing screenshots/ at ${shots}`);
  const names = readdirSync(shots).filter((n) => !n.startsWith('.'));
  if (names.length < 3 || names.length > CAPS.screenshots.max) {
    throw new Error(`screenshots/ holds ${names.length} files, the gate wants 3 or 4`);
  }
  for (const name of names) {
    if (statSync(join(shots, name)).size > CAPS.screenshots.max_bytes) {
      throw new Error(`${name} is over 256 KiB`);
    }
  }
  return names;
}

/** Copy the game and its screenshots, then write the dossier the judge reads. */
function handIn() {
  const shots = assertEntryFiles();
  mkdirSync(out, { recursive: true });

  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

  writeFileSync(join(out, 'dossier.json'), buildDossier(out, CAPS));
  process.stdout.write(`handed in game/ and ${shots.length} screenshots to ${out}\n`);
}

handIn();
