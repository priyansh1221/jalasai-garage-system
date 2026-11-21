#!/usr/bin/env node
// UI parity guard: every action in the old UI (index.html) must also exist in the
// New UI (NEW UI/index.html). Both UIs share the same js/ code, so a missing button
// means a feature quietly disappears for whoever uses the New UI.
//
// Runs automatically in deploy.sh and blocks the deploy if anything is missing.
// Run by hand:  node scripts/check-ui-parity.mjs
//
// If something is deliberately old-UI-only, add it to OLD_UI_ONLY below with a reason.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OLD = path.join(root, 'index.html');
const NEW = path.join(root, 'NEW UI', 'index.html');

// name -> reason it is intentionally missing from the New UI
const OLD_UI_ONLY = {
  // example: someHandler: 'replaced by the report chips in the New UI',
};

function collect(file) {
  const html = readFileSync(file, 'utf8');
  const handlers = new Set();
  for (const m of html.matchAll(/\son(?:click|change|input|submit)="\s*([A-Za-z_$][\w$]*)\s*\(/g)) handlers.add(m[1]);
  const modals = new Set();
  for (const m of html.matchAll(/\sid="(m-[\w-]+)"/g)) modals.add(m[1]);
  return { handlers, modals };
}

const oldUi = collect(OLD);
const newUi = collect(NEW);

const missingHandlers = [...oldUi.handlers].filter(h => !newUi.handlers.has(h) && !(h in OLD_UI_ONLY)).sort();
const missingModals = [...oldUi.modals].filter(m => !newUi.modals.has(m) && !(m in OLD_UI_ONLY)).sort();

if (missingHandlers.length || missingModals.length) {
  console.error('\n✗ UI parity check failed: the New UI is missing features the old UI has.\n');
  if (missingHandlers.length) console.error('  Actions (onclick/onchange/...) missing in NEW UI/index.html:\n    ' + missingHandlers.join('\n    '));
  if (missingModals.length) console.error('  Modals missing in NEW UI/index.html:\n    ' + missingModals.join('\n    '));
  console.error('\n  Add them to the New UI, or list them in OLD_UI_ONLY in scripts/check-ui-parity.mjs with a reason.\n');
  process.exit(1);
}
console.log(`✓ UI parity OK (${oldUi.handlers.size} actions, ${oldUi.modals.size} modals checked)`);
