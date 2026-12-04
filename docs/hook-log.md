# Hook log

One row per command-hook firing, written by `scripts/hooks/hook.mjs`. Hooks 3 and 5 are prompt hooks: they add text to the agent context and do not write here.

| Time (UTC) | Hook | Target | Result |
|---|---|---|---|
| 2026-12-03T16:06:32.982Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:09:53.953Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:11:40.273Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:11:40.312Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:13:34.938Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:22:08.379Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:25:50.010Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:41:03.335Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:41:34.456Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:41:34.641Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:41:34.752Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:42:16.663Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:43:11.667Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:45:40.067Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T16:58:46.896Z | 1 related-tests | src/core/result.ts | pass · exclude: **/node_modules/**, **/.git/** |
| 2026-12-03T16:58:56.438Z | 1 related-tests | src/core/bytes.ts | pass · exclude: **/node_modules/**, **/.git/** |
| 2026-12-03T16:59:28.461Z | 1 related-tests | src/core/page/model.ts | pass · exclude: **/node_modules/**, **/.git/** |
| 2026-12-03T16:59:28.626Z | 2 page-budget | src/core/page/model.ts | skipped: scripts/check-pages.ts not built yet |
| 2026-12-03T16:59:35.626Z | 1 related-tests | src/core/page/render.ts | pass · exclude: **/node_modules/**, **/.git/** |
| 2026-12-03T16:59:35.747Z | 2 page-budget | src/core/page/render.ts | skipped: scripts/check-pages.ts not built yet |
| 2026-12-03T16:59:52.598Z | 1 related-tests | src/core/page/codec.ts | pass · exclude: **/node_modules/**, **/.git/** |
| 2026-12-03T16:59:52.706Z | 2 page-budget | src/core/page/codec.ts | skipped: scripts/check-pages.ts not built yet |
| 2026-12-03T16:59:54.342Z | 1 related-tests | src/core/page/freshness.ts | pass · exclude: **/node_modules/**, **/.git/** |
| 2026-12-03T16:59:54.476Z | 2 page-budget | src/core/page/freshness.ts | skipped: scripts/check-pages.ts not built yet |
| 2026-12-03T17:00:06.174Z | 1 related-tests | src/core/seal/keys.ts | pass · exclude: **/node_modules/**, **/.git/** |
| 2026-12-03T17:00:17.991Z | 1 related-tests | src/core/seal/sign.ts | pass · exclude: **/node_modules/**, **/.git/** |
| 2026-12-03T17:02:35.078Z | 1 related-tests | src/core/page/codec.ts | FAIL · Tests no tests |
| 2026-12-03T17:02:35.198Z | 2 page-budget | src/core/page/codec.ts | skipped: scripts/check-pages.ts not built yet |
| 2026-12-03T17:03:41.882Z | 1 related-tests | src/core/page/codec.ts | pass · Tests 9 passed (9) |
| 2026-12-03T17:06:13.142Z | 1 related-tests | src/core/compress.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:06:24.448Z | 1 related-tests | src/core/seal/family.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:06:42.599Z | 1 related-tests | src/core/relay/mailbag.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:06:47.609Z | 1 related-tests | src/core/relay/radiogram.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:06:56.617Z | 1 related-tests | src/core/compress.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:06:58.127Z | 1 related-tests | src/core/compress.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:07:59.661Z | 1 related-tests | src/core/relay/radiogram.ts | pass · Tests 10 passed (10) |
| 2026-12-03T17:11:06.997Z | 1 related-tests | src/core/carriers/telegram.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:11:14.142Z | 1 related-tests | src/core/carriers/qr.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:11:23.673Z | 1 related-tests | src/core/carriers/sound/frames.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:11:28.999Z | 1 related-tests | src/core/carriers/sound/tones.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:11:43.837Z | 1 related-tests | src/core/carriers/morse/morse.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:11:51.787Z | 1 related-tests | src/core/carriers/onair.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:12:00.779Z | 1 related-tests | src/core/carriers/sound/modem.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:13:31.639Z | 1 related-tests | src/core/carriers/telegram.ts | pass · Tests 11 passed (11) |
| 2026-12-03T17:22:06.031Z | 1 related-tests | src/core/carriers/telegram.ts | pass · Tests 11 passed (11) |
| 2026-12-03T17:22:08.006Z | 1 related-tests | src/core/carriers/telegram.ts | pass · Tests 11 passed (11) |
| 2026-12-03T17:30:24.933Z | 1 related-tests | src/core/operator/operator.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:43:57.131Z | 1 related-tests | src/core/carriers/sound/modem.ts | FAIL · Tests 1 failed \| 5 passed (6) |
| 2026-12-03T17:44:03.622Z | 1 related-tests | src/core/carriers/sound/modem.ts | FAIL · Tests 2 failed \| 4 passed (6) |
| 2026-12-03T17:47:08.474Z | 1 related-tests | src/core/carriers/sound/modem.ts | FAIL · Tests 1 failed \| 5 passed (6) |
| 2026-12-03T17:47:11.223Z | 1 related-tests | src/core/carriers/sound/modem.ts | FAIL · Tests 1 failed \| 5 passed (6) |
| 2026-12-03T17:47:12.992Z | 1 related-tests | src/core/carriers/sound/modem.ts | FAIL · Tests 1 failed \| 5 passed (6) |
| 2026-12-03T17:47:16.009Z | 1 related-tests | src/core/carriers/sound/frames.ts | pass · Tests 9 passed (9) |
| 2026-12-03T17:51:18.564Z | 1 related-tests | src/core/sim/prng.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:51:28.796Z | 1 related-tests | src/core/sim/world.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:52:27.872Z | 1 related-tests | src/core/sim/sim.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:52:35.165Z | 1 related-tests | src/core/sim/debrief.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:53:12.510Z | 1 related-tests | src/core/sim/sim.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:53:15.436Z | 1 related-tests | src/core/sim/sim.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:53:17.499Z | 1 related-tests | src/core/sim/sim.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:53:18.954Z | 1 related-tests | src/core/sim/sim.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:53:20.499Z | 1 related-tests | src/core/sim/sim.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:53:22.405Z | 1 related-tests | src/core/sim/sim.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:53:23.832Z | 1 related-tests | src/core/sim/sim.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:53:26.006Z | 1 related-tests | src/core/sim/sim.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T17:54:15.667Z | 1 related-tests | src/core/sim/sim.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T18:00:54.410Z | 1 related-tests | src/core/sim/debrief.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T18:00:55.007Z | 1 related-tests | src/core/sim/debrief.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T18:11:25.348Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T18:21:13.691Z | 1 related-tests | src/core/page/clearchannel.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T18:21:14.094Z | 2 page-budget | src/core/page/clearchannel.ts | pass · Page budget: all 6 pages pass. |
| 2026-12-03T18:46:03.237Z | 1 related-tests | src/core/operator/operator.ts | pass · Tests 4 passed (4) |
| 2026-12-03T18:46:04.690Z | 1 related-tests | src/core/operator/operator.ts | pass · Tests 4 passed (4) |
| 2026-12-03T18:53:14.715Z | 1 related-tests | src/core/operator/operator.ts | FAIL · Tests 1 failed \| 6 passed (7) |
| 2026-12-03T18:53:18.599Z | 1 related-tests | src/core/operator/operator.ts | pass · Tests 7 passed (7) |
| 2026-12-03T19:52:45.418Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-03T20:33:23.562Z | 1 related-tests | src/core/relay/mailbag.ts | FAIL · Tests 9 passed (19) |
| 2026-12-03T20:33:23.747Z | 1 related-tests | src/core/relay/mailbag.ts | FAIL · Tests 21 passed (21) |
| 2026-12-03T20:54:26.244Z | 1 related-tests | src/core/carriers/qr.ts | pass · Tests 9 passed (9) |
| 2026-12-03T20:54:28.282Z | 1 related-tests | src/core/carriers/qr.ts | pass · Tests 9 passed (9) |
| 2026-12-03T20:54:34.997Z | 1 related-tests | src/core/carriers/qrdraw.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T20:54:37.355Z | 1 related-tests | src/core/carriers/qrscan.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:12:52.252Z | 1 related-tests | src/core/editor/split.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:12:59.387Z | 1 related-tests | src/core/editor/validate.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:13:26.425Z | 1 related-tests | src/core/editor/extract.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:14:00.923Z | 1 related-tests | src/core/editor/compose.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:14:28.199Z | 1 related-tests | src/core/editor/compose.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:14:28.892Z | 1 related-tests | src/core/editor/compose.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:14:48.894Z | 1 related-tests | src/core/editor/compose.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:14:49.295Z | 1 related-tests | src/core/editor/compose.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:14:49.593Z | 1 related-tests | src/core/editor/compose.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:14:50.608Z | 1 related-tests | src/core/editor/compose.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:15:31.132Z | 1 related-tests | src/core/editor/bulletin.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:15:44.220Z | 1 related-tests | src/core/editor/bulletin.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:15:45.177Z | 1 related-tests | src/core/editor/bulletin.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:16:03.786Z | 1 related-tests | src/core/editor/draft.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:18:33.134Z | 1 related-tests | src/core/editor/extract.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:18:33.366Z | 1 related-tests | src/core/editor/compose.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:18:45.869Z | 1 related-tests | src/core/editor/compose.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:34:59.225Z | 1 related-tests | src/core/relay/inventory.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-03T21:35:26.582Z | 1 related-tests | src/core/relay/bundle.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-04T03:31:51.355Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-04T03:34:18.751Z | 1 related-tests | src/core/relay/inventory.ts | FAIL · Tests 2 failed \| 1 passed (3) |
| 2026-12-04T03:34:18.752Z | 1 related-tests | src/core/relay/bundle.ts | FAIL · Tests 2 failed \| 1 passed (3) |
| 2026-12-04T03:34:21.418Z | 1 related-tests | src/core/relay/inventory.ts | FAIL · Tests 2 failed \| 1 passed (3) |
| 2026-12-04T03:34:53.746Z | 1 related-tests | src/core/carriers/qr.ts | pass · Tests 17 passed (17) |
| 2026-12-04T03:34:53.750Z | 1 related-tests | src/core/carriers/qr.ts | pass · Tests 17 passed (17) |
| 2026-12-04T03:38:25.222Z | 1 related-tests | src/core/relay/inventory.ts | pass · Tests 3 passed (3) |
| 2026-12-04T03:59:43.020Z | 1 related-tests | src/core/sim/osm-town.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-04T03:59:54.467Z | 1 related-tests | src/core/sim/world.ts | pass · Tests 16 passed (16) |
| 2026-12-04T03:59:55.781Z | 1 related-tests | src/core/sim/world.ts | pass · Tests 16 passed (16) |
| 2026-12-04T04:00:50.140Z | 1 related-tests | src/core/sim/sim.ts | pass · Tests 13 passed (13) |
| 2026-12-04T04:00:51.343Z | 1 related-tests | src/core/sim/debrief.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-04T04:00:51.829Z | 1 related-tests | src/core/sim/sim.ts | pass · Tests 13 passed (13) |
| 2026-12-04T04:00:52.203Z | 1 related-tests | src/core/sim/debrief.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-04T04:00:53.485Z | 1 related-tests | src/core/sim/sim.ts | FAIL · Tests 8 failed \| 5 passed (13) |
| 2026-12-04T04:00:54.494Z | 1 related-tests | src/core/sim/sim.ts | FAIL · Tests 8 failed \| 5 passed (13) |
| 2026-12-04T04:00:55.926Z | 1 related-tests | src/core/sim/sim.ts | pass · Tests 13 passed (13) |
| 2026-12-04T04:05:55.470Z | 1 related-tests | src/core/sim/osm-town.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-04T04:05:58.402Z | 1 related-tests | src/core/sim/osm-town.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-04T04:11:15.183Z | 1 related-tests | src/core/sim/world.ts | pass · Tests 16 passed (16) |
| 2026-12-04T04:11:19.934Z | 1 related-tests | src/core/sim/osm-town.ts | pass · No affected test files found, exiting with code 0 |
| 2026-12-04T05:23:26.902Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-04T05:42:14.605Z | 1 related-tests | src/core/relay/radiogram.ts | pass · Tests 12 passed (12) |
| 2026-12-04T05:42:15.520Z | 1 related-tests | src/core/relay/radiogram.ts | pass · Tests 12 passed (12) |
| 2026-12-04T07:26:45.824Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-04T08:15:55.402Z | 1 related-tests | src/core/carriers/sound/tones.ts | pass · Tests 28 passed (28) |
| 2026-12-04T08:25:23.445Z | 1 related-tests | src/core/carriers/sound/tones.ts | FAIL · Tests 1 failed \| 30 passed (31) |
| 2026-12-04T08:52:50.894Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-04T09:37:24.604Z | 4 reminder | prompt submitted | reminder added to context |
| 2026-12-04T14:55:26.714Z | 4 reminder | prompt submitted | reminder added to context |
