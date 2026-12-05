# css-token-ratchet

A tiny check for design systems: **no CSS file may gain raw colours or raw font sizes.** You keep your values in a token file (CSS custom properties), and this tool fails when someone writes `#f0390a` or `font-size: 14px` in another file instead of `var(--accent)` or `var(--fs-1)`.

It is a *ratchet*, not a strict lint. Existing raw values are recorded once in a baseline; after that a file may only keep or lower its count. That lets you adopt it on a project that already has legacy values, without fixing everything first.

Zero dependencies. Node 18 or newer.

## Use

```bash
# once: record the current counts (your token file may declare raw values, so allow it)
npx github:nickboon13-dev/css-token-ratchet src --allow tokens.css --update

# in CI or before a commit: fails if any file has MORE raw values than its baseline
npx github:nickboon13-dev/css-token-ratchet src --allow tokens.css
```

Or clone the repo and run `node cli.mjs <folder> ...`.

| Option | Meaning |
|---|---|
| `dir` | Folder to scan, default `.` (subfolders included, `node_modules` and dot-folders skipped) |
| `--allow a.css,b.css` | Files that may declare raw values (your token files), by file name or relative path |
| `--ext css,scss` | Extensions to scan, default `css` |
| `--baseline file` | Baseline file, default `.token-baseline.json` inside the scanned folder; commit it |
| `--update` | Record the current counts. Do this when the counts went down, not to silence a failure |

Exit code `0` when nothing got worse, `1` when a file has more raw values than its baseline, `2` for a wrong option or folder.

## GitHub Action

```yaml
- uses: actions/checkout@v4
- uses: nickboon13-dev/css-token-ratchet@main
  with:
    path: src
    allow: tokens.css
```

The step fails when a file has more raw values than the committed baseline. Commit `.token-baseline.json` (created with `--update`) first.

## What counts as a raw value

- Hex colours (`#fff`, `#ffffff`, `#ffffff80`), `rgb()`, `rgba()`, `hsl()`, `hsla()`
- `font-size` declarations with a number and no `var(...)`, such as `14px`, `1.2rem` or `clamp(1rem, 2vw, 2rem)`

Comments and `url(...)` contents are ignored. A value that uses `var(...)` anywhere, such as `calc(var(--fs) + 2px)`, is treated as tokenised. Only colours and font sizes are checked; spacing, radii and shadows are not (yet).

A deliberate raw value can opt out with `/* token-ratchet-ignore */` on the same line or the line above it.

## Limits

- It reads CSS text; it does not resolve imports, preprocessors or CSS-in-JS. For Sass use `--ext scss`, and expect false positives from variables defined in Sass itself.
- A hex-looking string inside `content: "..."` counts as a colour.
- `/* token-ratchet-ignore */` exempts its own line and the next line only, so a multi-line declaration needs the marker on the line holding the raw value.
- File moves reset a file to zero baseline: move the baseline entry too.

## Test

```bash
npm test
```

## Background

Extracted from the checks used on [boons.design](https://boons.design), where the same logic guards one token file. On that site's own CSS the two give identical counts.

MIT licence, © 2026 Nick Boon (Boons.design). See [CONTRIBUTING.md](CONTRIBUTING.md); issues and suggestions welcome.
