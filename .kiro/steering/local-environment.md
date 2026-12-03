---
inclusion: always
---

# Build machine notes (temporary)

Drive C: on the build machine ran out of space on 2026-12-03 (Kiro itself crashed with `ENOSPC`). It now has about 4 GB free, which Kiro needs for its own session data. Keep npm caches and temp files off C: until it has more room:

- Before any `npm`, `npx` or `node` command that installs packages or writes temp files, point the cache and temp folders into the repo (PowerShell, in the same command, because each shell call starts fresh):
  `New-Item -ItemType Directory -Force .cache\npm, .cache\tmp | Out-Null; $env:npm_config_cache = "$PWD\.cache\npm"; $env:TEMP = "$PWD\.cache\tmp"; $env:TMP = $env:TEMP; <your command>`
- Headless Chrome screenshots: set TEMP the same way and pass `--user-data-dir` pointing into `.cache\`. Chrome is at `C:\Program Files\Google\Chrome\Application\chrome.exe`. Reference designs are wider than 1280 px, so size the window to the design's own canvas.
- Drive D: has about 4 GB free. Keep installs and assets lean.
- `.cache/` is git-ignored. Delete this file once C: has free space again.
