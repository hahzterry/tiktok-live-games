#!/usr/bin/env node
/**
 * LiveMini.games — catalogue builder
 * Generates catalogue.js from games/, tools/game-titles.json and engine/features-ui.js.
 * Keeps the existing window.TL_CATALOGUE and window.TL_FAMILIES format.
 *
 * Run from the repository root (or any working directory):
 *   node tools/build-catalogue.mjs
 *   node tools/build-catalogue.mjs --check
 *   node tools/build-catalogue.mjs --check --check-covers
 *   node tools/build-catalogue.mjs --help
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REQUIRED_FILES = ['index.html', 'game.js', 'style.css'];
const FAMILY_OVERRIDES = new Map([
  [121, 'town'],
  [122, 'stage'],
  [123, 'art'],
]);

const HELP = `LiveMini.games catalogue builder

Usage: node tools/build-catalogue.mjs [options]

  (no options)        Validate and regenerate catalogue.js if changed
  --check             Validate; fail if catalogue.js is missing or stale
  --check-covers      Also require gallery/covers/<game number>.webp
  --strict-families   Reject fallback categories and conflicting assignments
  --help, -h          Show this help

Options may be combined. No external packages or credentials are needed.
`;

function parseArgs(args) {
  const allowed = new Set(['--check', '--check-covers', '--strict-families', '--help', '-h']);
  const unknown = args.filter(arg => !allowed.has(arg));
  if (unknown.length) throw new Error('Unknown option(s): ' + unknown.join(', ') + '. Use --help.');
  return new Set(args);
}

function relative(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch (error) {
    throw new Error(`Cannot read ${relative(file)}: ${error.message}`);
  }
}

function loadTitles() {
  const file = path.join(ROOT, 'tools', 'game-titles.json');
  const source = readText(file);
  let titles;
  try {
    titles = JSON.parse(source);
  } catch (error) {
    throw new Error(`Invalid JSON in ${relative(file)}: ${error.message}`);
  }
  if (!titles || typeof titles !== 'object' || Array.isArray(titles)) {
    throw new Error('tools/game-titles.json must contain an object of game slugs and titles.');
  }
  return titles;
}

function listGames() {
  const folder = path.join(ROOT, 'games');
  let entries;
  try {
    entries = fs.readdirSync(folder, { withFileTypes: true });
  } catch (error) {
    throw new Error(`Cannot list games/: ${error.message}`);
  }
  // Stable ordering independent of filesystem iteration and OS locale.
  return entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
}

function isRegularFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false;
    throw error;
  }
}

/**
 * Read literal p17Assign() calls without evaluating the client script.
 * Supports spaced, multiline, single/double-quoted and trailing-comma
 * forms. The narrow syntax reflects the project's existing assignments.
 */
function readFamilies() {
  const source = readText(path.join(ROOT, 'engine', 'features-ui.js'));
  const assignments = new Map();
  const conflicts = new Map();
  const pattern = /\bp17Assign\s*\(\s*(['"])([a-z]+)\1\s*,\s*\[\s*(\d+(?:\s*,\s*\d+)*\s*,?)?\s*\]\s*,?\s*\)/g;

  // Preserve the original literal-call extraction contract, including
  // calls on the same line. Skip lines that are entirely line comments.
  // This is deliberately not a general-purpose JavaScript parser.
  const activeSource = source.replace(/^[ \t]*\/\/[^\r\n]*/gm, '');
  let callCount = 0;
  for (const match of activeSource.matchAll(pattern)) {
    callCount++;
    const name = match[2];
    const numbers = (match[3] || '').split(',').map(n => n.trim()).filter(Boolean);
    for (const raw of numbers) {
      const num = Number(raw);
      if (!Number.isSafeInteger(num) || num < 1 || num > 999) {
        throw new Error(`Invalid game number "${raw}" in p17Assign('${name}', ...).`);
      }
      if (assignments.has(num) && assignments.get(num) !== name) {
        const previous = conflicts.get(num) || new Set([assignments.get(num)]);
        previous.add(name);
        conflicts.set(num, previous);
      }
      // Preserve the original builder's last-assignment-wins behavior.
      assignments.set(num, name);
    }
  }
  if (!callCount || !assignments.size) {
    throw new Error('No literal p17Assign() game assignments found in engine/features-ui.js. Check its format before regenerating.');
  }
  return { assignments, conflicts };
}

function buildCatalogue(options) {
  const dirs = listGames();
  const titles = loadTitles();
  const { assignments, conflicts } = readFamilies();
  const errors = [];
  const warnings = [];
  const catalogue = [];
  const seenNumbers = new Map();
  const seenSlugs = new Set(dirs);
  const fallback = [];

  if (!dirs.length) errors.push('No game directories found in games/.');

  for (const slug of dirs) {
    const match = /^(\d{3})-[a-z0-9-]+$/.exec(slug);
    if (!match || Number(match[1]) === 0) {
      errors.push(`Invalid game directory: games/${slug} (expected 001-game-name format).`);
      continue;
    }

    const num = Number(match[1]);
    if (seenNumbers.has(num)) {
      errors.push(`Duplicate game number ${match[1]}: ${seenNumbers.get(num)} and ${slug}.`);
    } else {
      seenNumbers.set(num, slug);
    }

    const title = Object.hasOwn(titles, slug) ? titles[slug] : undefined;
    if (typeof title !== 'string' || !title.trim()) {
      errors.push(`Missing or invalid title for ${slug} in tools/game-titles.json.`);
    }

    for (const filename of REQUIRED_FILES) {
      const file = path.join(ROOT, 'games', slug, filename);
      if (!isRegularFile(file)) errors.push(`Missing required file: ${relative(file)}.`);
    }

    if (options.has('--check-covers')) {
      const cover = path.join(ROOT, 'gallery', 'covers', `${num}.webp`);
      if (!isRegularFile(cover)) errors.push(`Missing game cover: ${relative(cover)}.`);
    }

    const assigned = FAMILY_OVERRIDES.get(num) || assignments.get(num);
    if (!assigned) fallback.push(slug);
    catalogue.push({ num, slug, title, family: assigned || 'arcade' });
  }

  for (const slug of Object.keys(titles).sort()) {
    if (!seenSlugs.has(slug)) {
      errors.push(`Orphan title: "${slug}" has no matching games/ directory.`);
    }
  }

  const issueFamily = options.has('--strict-families') ? errors : warnings;
  for (const [num, names] of conflicts) {
    if (!seenNumbers.has(num) || FAMILY_OVERRIDES.has(num)) continue;
    issueFamily.push(`Game ${seenNumbers.get(num)} has conflicting categories (${[...names].join(', ')}); using "${assignments.get(num)}".`);
  }
  if (fallback.length) {
    issueFamily.push(`${fallback.length} game(s) have no explicit family and use "arcade": ${fallback.join(', ')}.`);
  }

  // Number order and property order match the existing generated catalogue.
  catalogue.sort((a, b) => a.num - b.num);
  const families = Object.create(null);
  for (const game of catalogue) {
    families[game.family] = (families[game.family] || 0) + 1;
  }

  for (const warning of warnings) console.warn('Warning: ' + warning);
  if (errors.length) {
    throw new Error(`Catalogue validation failed (${errors.length} issue(s)):\n` +
      errors.map(error => '  - ' + error).join('\n'));
  }
  return { catalogue, families };
}

function serialize(catalogue, families) {
  // Preserve the legacy format byte-for-byte for the same game inputs.
  return '// GENERATED by tools/build-catalogue.mjs from games/ — do not edit.\n' +
    '// Regenerate after adding/removing a game; --check verifies no drift.\n' +
    'window.TL_CATALOGUE = ' + JSON.stringify(catalogue, null, 1) + ';\n' +
    'window.TL_FAMILIES = ' + JSON.stringify(families) + ';\n';
}

function readExisting(target) {
  try {
    return fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function writeAtomic(target, output) {
  // Never leave a partially written catalogue if generation is interrupted.
  const temp = path.join(path.dirname(target), `.${path.basename(target)}.${randomUUID()}.tmp`);
  let created = false;
  try {
    let mode = 0o644;
    try {
      mode = fs.statSync(target).mode & 0o777;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const fd = fs.openSync(temp, 'wx', mode);
    created = true;
    try {
      fs.writeFileSync(fd, output, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, target);
    created = false;
  } finally {
    if (created) fs.rmSync(temp, { force: true });
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.has('--help') || options.has('-h')) {
    console.log(HELP);
    return;
  }

  const { catalogue, families } = buildCatalogue(options);
  const output = serialize(catalogue, families);
  const target = path.join(ROOT, 'catalogue.js');
  const current = readExisting(target);
  const summary = `${catalogue.length} games, ${Object.keys(families).length} families ${JSON.stringify(families)}`;

  if (options.has('--check')) {
    if (current !== output) {
      throw new Error(`catalogue.js is ${current === null ? 'missing' : 'stale'} — run node tools/build-catalogue.mjs and commit catalogue.js.`);
    }
    console.log(`catalogue check OK: ${summary}`);
  } else if (current === output) {
    console.log(`catalogue.js already up to date: ${summary}`);
  } else {
    writeAtomic(target, output);
    console.log(`wrote catalogue.js: ${summary}`);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
