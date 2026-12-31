# Web version maintenance

- Keep the browser edition independent of the desktop/Rust edition.
- For every shipped update to the web app, bump the visible `vMAJOR.MINOR.PATCH` version in `public/index.html` in the same commit. Use a patch bump for fixes and small improvements, a minor bump for new features, and a major bump for breaking changes. Documentation-only or test-only changes do not require a release bump.
- Keep screenshot processing on the device and private screenshots out of commits. Preserve the Made by Bloon attribution and its Discord hover text.
