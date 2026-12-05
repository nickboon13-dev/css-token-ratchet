import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scan, run } from '../cli.mjs';

test('scan counts hex, rgb and raw font sizes, ignores var(), comments and url()', () => {
  const css = `/* #fff */ a{color:#fff;background:rgba(0,0,0,.5);font-size:14px}
  b{color:var(--ink);font-size:var(--fs-1);background:url(#abc)} c{font-size:clamp(1rem,2vw,2rem)}`;
  const h = scan(css);
  assert.equal(h.filter(x => x.kind === 'colour').length, 2); // #fff and rgba(); the commented #fff and url(#abc) are ignored
  assert.equal(h.filter(x => x.kind === 'font-size').length, 2);
});

function project(files) {
  const d = mkdtempSync(join(tmpdir(), 'ratchet-'));
  for (const [n, c] of Object.entries(files)) { mkdirSync(join(d, n, '..'), { recursive: true }); writeFileSync(join(d, n), c); }
  return d;
}
const quiet = () => {};

test('baseline then no change passes, a new raw value fails, an allowed file is skipped', () => {
  const d = project({ 'tokens.css': ':root{--c:#111;--fs:14px}', 'a.css': 'a{color:#fff}' });
  assert.equal(run([d, '--allow', 'tokens.css', '--update'], quiet), 0);
  assert.equal(run([d, '--allow', 'tokens.css'], quiet), 0);
  writeFileSync(join(d, 'a.css'), 'a{color:#fff;font-size:13px}');
  assert.equal(run([d, '--allow', 'tokens.css'], quiet), 1);
});

test('a file added after the baseline starts at zero', () => {
  const d = project({ 'a.css': 'a{color:var(--c)}' });
  run([d, '--update'], quiet);
  writeFileSync(join(d, 'b.css'), 'b{color:#000}');
  assert.equal(run([d], quiet), 1);
});

test('fixing values passes and notes the improvement', () => {
  const d = project({ 'a.css': 'a{color:#fff;color:#000}' });
  run([d, '--update'], quiet);
  writeFileSync(join(d, 'a.css'), 'a{color:#fff}');
  const lines = []; assert.equal(run([d], l => lines.push(l)), 0);
  assert.ok(lines.some(l => l.startsWith('note')));
});

test('unknown option and missing folder return 2', () => {
  assert.equal(run(['--nope'], quiet), 2);
  assert.equal(run(['/does/not/exist'], quiet), 2);
});

test('scan counts raw spacing, border-radius and box-shadow, ignores var() and zero/none', () => {
  const css = `
    .card { padding: 16px 24px; margin: 0 auto; gap: 8px; border-radius: 6px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
    .ok { padding: var(--s-4); margin: var(--s-2); gap: var(--s-1); border-radius: var(--r-1); box-shadow: none; }
  `;
  const h = scan(css);
  assert.equal(h.filter(x => x.kind === 'spacing').length, 2);
  assert.equal(h.filter(x => x.kind === 'border-radius').length, 1);
  assert.equal(h.filter(x => x.kind === 'box-shadow').length, 1);
});

test('old baseline missing new kinds treats them as not tracked yet', () => {
  const d = project({
    '.token-baseline.json': JSON.stringify({ 'a.css': { colour: 1, 'font-size': 0 } }),
    'a.css': 'a{color:#fff;padding:12px;border-radius:4px;box-shadow:0 1px 2px currentColor}',
  });
  assert.equal(run([d], quiet), 0);
  writeFileSync(join(d, 'a.css'), 'a{color:#fff;color:#000;padding:12px;border-radius:4px;box-shadow:0 1px 2px currentColor}');
  assert.equal(run([d], quiet), 1);
});
