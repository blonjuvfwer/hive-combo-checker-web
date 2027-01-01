# Hive Utils

A browser-only successor to Hive Combo Checker Web. The standalone Windows Hive Combo Checker is a separate project and has not been changed.

## Workflow

1. Open Hive View, move the pointer away and capture all five columns with level numbers visible. Paste, drop or choose a PNG, JPEG or WebP. You can alternatively build a hive manually.
2. Review red question marks, verify the bee names, gifted stars, combo outlines and mutations. Levels are read locally using best-effort digit matching; check them against the screenshot. Use **Review uncertain levels** to step through highlighted cells with a magnified digit crop and optional OCR suggestion, or **Set bee levels** to fill unknowns or set every level. The level review does not confirm uncertain bee identities. Unknown levels are permitted.
3. Confirm the hive to open the utilities page. **My hive** returns to review; the confirmed hive is shared between both tools.
4. **Hive Combo Checker**: explore available and active combos, reserve or release groups, inspect traits, preview and add swaps. The independent 204-combo catalog remains available before importing a hive, with discovery rewards and effects searchable by name.
5. **Hive Advisor**: inspect the estimated mixed, blue, red or white hive type, level coverage and stage. Optionally indicate whether you have a suitable Supreme Star Amulet, then choose **View recommendations**. Accept or skip each recommendation to produce an ordered plan. Highlighted hexagons identify affected original slots. No changes are made automatically.

The app processes screenshots locally. It does not upload images, control Roblox or save the session across reloads. Face matching includes color-aware and beequip-aware recognition. Gifted detection checks individual visible rim sides, distinguishing neon trim from ordinary gold and combo stripes; partially covered rims may be flagged for manual review. Level recognition handles shadowed and mutation-colored digits with separate confidence and review states. Screenshot identification and gifted/outline inference are imperfect; always confirm the review. Level OCR is an estimate, not a guarantee. If it cannot confidently read a level, the value remains unknown.

## Advisor methodology

Rules in public/progression.js are deliberately conservative. Type is inferred from the composition of confirmed bees, specializing around concentrations of mythics or strongly weighted color counts. Stage combines median bee level, slot count and specialist mythic core; it is withheld if fewer than 70% of bees have recorded levels. These thresholds are application heuristics, not official in-game progression tiers.

The progression review uses structured bee cards with exact slots, projected counts and targets. Accepted actions appear in a responsive grid marked Priority, Do ASAP / when available, Do soon, or Do on the side. Counts reflect accepted replacement actions, not skipped ones. Replacements are limited to ordinary surplus duplicates, excluding gifted, mutated, reserved, Basic, mythic, event, active/planned-combo bees and ingredients/affected positions of displayed combo opportunities. The planner does not know actual gear, quest progress, honey, beequips, alt support or unrecognized active combos, and therefore does not dictate a complete optimal build. Active combos receive one of six ratings from their catalog effects, composition, and SSA context. The advisor shows active ratings separately from the accept/skip queue. The existing web solver tests available layouts and releases of individual lower-rated combos, and tracks the exact original bees and swap sequence. Suggested layouts are independent alternatives, not a combined plan; other active and planned combos remain protected. Stage-aware bee targets identify surplus and missing bees, reserving exact slots without overfilling a target. The optional SSA answer enables specialist guidance. Ratings and counts are contextual heuristics, not simulations. The advisor never modifies the hive.

Community sources, checked January 1, 2027:
- [BSSMeta Hive Meta](https://bssmeta.org/guides/hive-meta), including the December 26, 2026 combo blue build (still being tested).
- [BSSMeta Progression](https://bssmeta.org/guides/progression), early-game and post-SSA priorities.
- [Timesaver December 31, 2026 combo guide](https://timesaver.gg/blog/bee-swarm-simulator-hive-combos), recent color-specific and mixed combo guidance.
- [Bee Swarm Simulator Wiki: Hive Combos](https://beeswarmsimulatorwiki.com/wiki/hive-combos/), combo requirements and effects.

Rules should be reviewed again after major patches, especially while the new combo meta stabilizes. The guides are community guidance, not official or in-game verified optimization.

## Local development

From this folder run:

    python -m http.server 8704 --bind 127.0.0.1 --directory public

Open http://127.0.0.1:8704/. Opening index.html directly from disk does not load the catalog.

The existing web Rust core and prebuilt WebAssembly binary are unchanged. To rebuild the web binary only, install Rust with rustup and run:

    rustup target add wasm32-unknown-unknown
    .\build.ps1

Tests: node tests/progression.test.js; node tests/combo-opportunities.test.js (real web WASM solver). Optional browser smoke test: python tests/smoke.py (requires Playwright and Chromium; set HIVE_TEST_BROWSER to the browser executable if necessary, and HIVE_TEST_SCREENSHOT to a local hive screenshot to exercise detection). For a standalone grid/level check on a local screenshot: `node tests/level-smoke.js path/to/hive.png` (requires Python and Pillow).

The existing face regression suite remains available by serving the repository root and opening /tests/recognition.html. The suite uses synthetic samples only.

## Cloudflare Workers

The existing configuration targets the original Worker named hive-combo-checker-web (kept for deployment compatibility) and serves public/. The prebuilt WASM is present. No deployment has been performed. Set access policy before publishing; private GitHub code does not make a deployed application private.

## Credits

[Credits](public/credits.html) and [individual face sources](public/credits.txt) via [BSS Directory](https://bssdirectory.com/hive-builder) and Bee Swarm Simulator Wiki contributors. Face reference adaptations retain [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The existing combo catalog and effects come from the desktop checker data snapshot. This is an unofficial fan tool.
