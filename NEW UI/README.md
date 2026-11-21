# New UI Shell

This folder contains the New UI HTML/CSS shell and its assets.

Runtime JavaScript is not mirrored here. `NEW UI/index.html` loads the shared source files from root `../js/`, including the New UI-specific `../js/new-ui.js`.

Do not recreate `NEW UI/js/`. Keep all business/runtime JavaScript changes in root `js/`.

## Keep both UIs matching

Every action in the old UI (`index.html`) must also exist here. When you add a button,
modal or filter to one UI, add it to the other in the same change.

`node scripts/check-ui-parity.mjs` checks this, and `deploy.sh` runs it and refuses to
deploy if the New UI is missing something. Anything deliberately old-UI-only goes in
`OLD_UI_ONLY` in that script, with a reason.
