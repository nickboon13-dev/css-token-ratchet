#!/usr/bin/env node
// css-token-ratchet: no CSS file may contain MORE raw colours or raw font sizes than its recorded baseline.
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync, realpathSync } from 'node:fs';
import { join, relative, basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const USAGE = `Usage: css-token-ratchet [dir] [options]

  dir                  folder to scan, default "."
  --allow a.css,b.css  files that may declare raw values (your token files), matched by file name or relative path
  --ext css,scss       file extensions to scan, default "css"
  --baseline file      baseline file, default ".token-baseline.json"
  --update             record the current counts as the new baseline
  -h, --help           show this help

Exit code 0: nothing got worse. Exit code 1: a file has more raw values than its baseline.`;

const strip = css => css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*\)/g, 'url()');

export function scan(css) {
  const hits = [];
  // A deliberate raw value can opt out: /* token-ratchet-ignore */ on its
  // own line or the line above removes that line from the scan.
  const ignore = /\/\*\s*token-ratchet-ignore\s*\*\//;
  const lines = css.split('\n');
  css = lines
    .map((line, i) => (ignore.test(line) || (i > 0 && ignore.test(lines[i - 1])) ? '' : line))
    .join('\n');
  css = strip(css);
  for (const m of css.matchAll(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g)) hits.push({ kind: 'colour', value: m[0] });
  for (const m of css.matchAll(/\b(?:rgba?|hsla?)\([^)]*\)/g)) hits.push({ kind: 'colour', value: m[0] });
  for (const m of css.matchAll(/font-size\s*:\s*([^;}]+)/g)) if (/\d/.test(m[1]) && !/var\(/.test(m[1])) hits.push({ kind: 'font-size', value: m[1].trim() });
  return hits;
}

function walk(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, exts, out);
    else if (exts.some(e => name.endsWith('.' + e))) out.push(p);
  }
  return out;
}

export function run(argv, log = console.log) {
  const opt = { dir: '.', allow: [], ext: ['css'], baseline: '.token-baseline.json', update: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { log(USAGE); return 0; }
    else if (a === '--update') opt.update = true;
    else if (a === '--allow') opt.allow = (argv[++i] || '').split(',').filter(Boolean);
    else if (a === '--ext') opt.ext = (argv[++i] || '').split(',').filter(Boolean);
    else if (a === '--baseline') opt.baseline = argv[++i];
    else if (a.startsWith('-')) { log(`Unknown option ${a}\n\n${USAGE}`); return 2; }
    else opt.dir = a;
  }
  const dir = resolve(opt.dir);
  if (!existsSync(dir)) { log(`Folder not found: ${opt.dir}`); return 2; }
  const baselinePath = resolve(dir, opt.baseline);
  const files = walk(dir, opt.ext).map(p => relative(dir, p)).filter(f => !opt.allow.some(a => a === f || a === basename(f))).sort();
  const counts = {}, details = {};
  for (const f of files) {
    const h = scan(readFileSync(join(dir, f), 'utf8'));
    counts[f] = { colour: h.filter(x => x.kind === 'colour').length, 'font-size': h.filter(x => x.kind === 'font-size').length };
    details[f] = h;
  }
  if (opt.update) { writeFileSync(baselinePath, JSON.stringify(counts, null, 2) + '\n'); log(`baseline written to ${opt.baseline} (${files.length} files)`); return 0; }
  const base = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')) : {};
  let bad = 0, legacy = 0;
  for (const f of files) {
    const b = base[f] || { colour: 0, 'font-size': 0 }, c = counts[f];
    for (const kind of ['colour', 'font-size']) {
      legacy += c[kind];
      if (c[kind] > b[kind]) {
        bad++;
        log(`FAIL ${f}: ${c[kind]} raw ${kind} value(s), baseline ${b[kind]}. Latest:`);
        details[f].filter(x => x.kind === kind).slice(-(c[kind] - b[kind])).forEach(x => log(`    ${x.value}`));
      } else if (c[kind] < b[kind]) log(`note ${f}: raw ${kind} values went down (${b[kind]} -> ${c[kind]}); run with --update to lock it in.`);
    }
  }
  log(bad ? `css-token-ratchet: ${bad} problem(s)` : `css-token-ratchet: OK (no new raw values; ${legacy} in total across ${files.length} files)`);
  return bad ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exit(run(process.argv.slice(2)));
