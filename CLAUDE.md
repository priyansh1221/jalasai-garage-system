# JalaSai project rules

- Two UIs share the same `js/` code: the old UI (`index.html`) and the New UI (`NEW UI/index.html`).
  Every feature, button, modal and filter must exist in BOTH. When you change one UI, make the
  matching change in the other in the same commit.
- Run `node scripts/check-ui-parity.mjs` before committing UI changes. `deploy.sh` runs it and
  refuses to deploy on a mismatch.
- Keep runtime JavaScript in root `js/` only (see `NEW UI/README.md`).
