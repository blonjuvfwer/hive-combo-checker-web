# Hive Combo Checker Web

A standalone browser edition. Import a screenshot or build a hive by hand, review the bees, then explore the combo catalog and plan swaps. The Windows checker is maintained separately.

## Using the checker

1. Open Hive View and move the pointer away. Capture all five columns, including the level numbers and bottom row. Use a full-resolution PNG when possible.
2. Paste, drop or select the screenshot. Compare the slot count with your hive. If the grid is wrong, try a closer crop with all edges visible or enter the hive manually.
3. Select pale red cells with a red **?** to confirm or correct the guessed bee. Unconfirmed cells are excluded from planning. Check gifted status and active outlines, and set mutations manually.
4. Open the catalog to see each combo’s discovery reward and effects. Search by reward name (for example, `Atomic Treat`) in the catalog or while planning swaps. Hover over or focus a combo’s **?** for a quick preview.
5. Keep active combos reserved or release their bees. Add available combos to see the swap plan. Perform swaps yourself in game.

Screenshots are processed in the browser. The app does not upload images, control Roblox or save the session across reloads. It compares all 46 reference faces at multiple positions and scales. Low-confidence matches get a second colour-aware comparison using local contrast, a wider alignment search and partially obscured facial features. Compression, effects, covered faces and similar colors can cause errors even without a warning. A screenshot may not show enough information to resolve a gifted border.

## Cloudflare Workers

Connect this private GitHub repository to a Worker named `hive-combo-checker-web`. Use branch `main`, the repository root, no build command and deploy command `npx wrangler deploy`. The included wrangler.jsonc serves only public/. The WebAssembly binary is already built. Review access settings before publishing. A private repository does not restrict visitors to the deployed site.

## Local development

From the repository root, run `python -m http.server 8704 --bind 127.0.0.1 --directory public` or use any static server. Open http://127.0.0.1:8704/ in a modern browser. Opening index.html directly from disk won't load the data files.

To run the face recognition regression suite, serve the repository root with `python -m http.server 8704 --bind 127.0.0.1` and open http://127.0.0.1:8704/tests/recognition.html. The suite creates 276 test samples from the existing references without using player screenshots. It covers changes in scale, alignment, compression, lighting and partial obstruction.

The Rust grid detector and planner live in core/. To rebuild public/core.wasm after Rust changes, install Rust with rustup and run in PowerShell

```powershell
rustup target add wasm32-unknown-unknown
.\build.ps1
```

## Credits

[Face credits and individual sources](public/credits.txt) via [BSS Directory](https://bssdirectory.com/hive-builder) and Bee Swarm Simulator Wiki contributors. Face references and adaptations retain [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Combo data and effect descriptions come from the desktop checker. This is an unofficial fan tool.
