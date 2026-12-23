// BotArena entry program (Node 22, standard library only).
//
// The app itself is the static site under game/ (index.html plus plain
// classic scripts in game/src/, no build step, no network). This program
// hands it in: it copies game/ and screenshots/ next to this file into
// /output and writes /output/dossier.json with make.fun's vendored game
// library, exactly as the kit requires.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Local play:   node serve.ts   then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps from the kit's gate: dossier source text, screenshot count/size,
// and the game tree's entry count, total bytes and path length.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Pre-flight: fail loudly here, where the message is visible, rather than
// handing the gate a tree it would refuse (missing page, wrong shot count).
const problems: string[] = [];
if (!existsSync(join(here, 'game', 'index.html'))) problems.push('game/index.html is missing');
const shots = existsSync(join(here, 'screenshots'))
  ? readdirSync(join(here, 'screenshots')).filter((n) => /\.(png|jpe?g)$/i.test(n)).sort()
  : [];
if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
for (const name of shots) {
  const bytes = statSync(join(here, 'screenshots', name)).size;
  if (bytes > caps.screenshots!.max_bytes) problems.push(`screenshots/${name} is ${bytes} bytes (max ${caps.screenshots!.max_bytes})`);
}
if (problems.length > 0) {
  console.error('BotArena: not handing in —\n  ' + problems.join('\n  '));
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(
    `BotArena: game/ + ${shots.length} screenshots (${shots.join(', ')}) copied to ${out}; ` +
    `dossier.json ${Buffer.byteLength(dossier)} bytes.`);

} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('BotArena: dossier refused — ' + err.message);
  process.exitCode = 1;
}
