#!/usr/bin/env node
// UI parity guard: every action in the old UI (index.html) must also exist in the
// New UI (NEW UI/index.html). Both UIs share the same js/ code, so a missing button
// means a feature quietly disappears for whoever uses the New UI.
//
// Runs automatically in deploy.sh and blocks the deploy if anything is missing.
// Run by hand:  node scripts/check-ui-parity.mjs
//
// If something is deliberately old-UI-only, add it to OLD_UI_ONLY below with a reason.

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OLD = path.join(root, 'index.html');
const NEW = path.join(root, 'NEW UI', 'index.html');

// name -> reason it is intentionally missing from the New UI
const OLD_UI_ONLY = {
  // example: someHandler: 'replaced by the report chips in the New UI',
};

// Element ids the shared js/ looks up, present in the old UI, deliberately absent from
// the New UI: id -> reason.
const OLD_UI_ONLY_IDS = {
  'rpt-range': 'the New UI picks the report range with chips (data-report-range), checked below',
  'gs-setup-instructions': 'developer setup card; hidden once the Supabase connection is built in, the New UI keeps only its Copy SQL button',
};

function collect(file) {
  const html = readFileSync(file, 'utf8');
  const handlers = new Set();
  for (const m of html.matchAll(/\son(?:click|change|input|submit)="\s*([A-Za-z_$][\w$]*)\s*\(/g)) handlers.add(m[1]);
  const modals = new Set();
  for (const m of html.matchAll(/\sid="(m-[\w-]+)"/g)) modals.add(m[1]);
  const ids = new Set();
  for (const m of html.matchAll(/\sid="([\w-]+)"/g)) ids.add(m[1]);
  // Report ranges: <option> values of the old UI's rpt-range select, chip values in the New UI.
  const ranges = new Set();
  const rangeSelect = html.match(/id="rpt-range"[\s\S]*?<\/select>/);
  if (rangeSelect) for (const m of rangeSelect[0].matchAll(/value="([\w-]+)"/g)) ranges.add(m[1]);
  for (const m of html.matchAll(/data-report-range="([\w-]+)"/g)) ranges.add(m[1]);
  return { handlers, modals, ids, ranges };
}

// Ids the shared js/ reads. An id the old UI has and js/ reads, but the New UI lacks,
// is a feature that silently does nothing in the New UI (the handler/modal checks miss
// these: e.g. the unpaid-dues badge and the System Health card).
// Function names defined in js/ (any file) and in the page's own inline <script>s.
// A handler that calls a name nobody defines throws on tap: the New UI's report filter
// buttons called toggleReportFilterPanel for months without anything noticing.
const BUILTIN_HANDLER_NAMES = new Set(['document', 'window', 'event', 'this', 'history', 'location', 'alert', 'confirm', 'prompt', 'setTimeout', 'navigator', 'console']);
function definedFunctionNames(htmlFile) {
  const names = new Set();
  const add = src => {
    for (const m of src.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)) names.add(m[1]);
    for (const m of src.matchAll(/\b(?:window\.)?([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/g)) names.add(m[1]);
  };
  const dir = path.join(root, 'js');
  for (const name of readdirSync(dir)) if (name.endsWith('.js')) add(readFileSync(path.join(dir, name), 'utf8'));
  const html = readFileSync(htmlFile, 'utf8');
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) add(m[1]);
  return names;
}
function calledHandlerNames(htmlFile) {
  const html = readFileSync(htmlFile, 'utf8');
  const names = new Set();
  for (const m of html.matchAll(/\son(?:click|change|input|submit|keydown|keyup|blur|focus)="([^"]*)"/g)) {
    // Every bare call in the attribute (not obj.method()).
    for (const c of m[1].matchAll(/(?:^|[^.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) {
      if (!BUILTIN_HANDLER_NAMES.has(c[1]) && !['if', 'return', 'function', 'typeof'].includes(c[1])) names.add(c[1]);
    }
  }
  return names;
}

function jsReferencedIds() {
  const dir = path.join(root, 'js');
  const ids = new Set();
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.js')) continue;
    const src = readFileSync(path.join(dir, name), 'utf8');
    for (const m of src.matchAll(/getElementById\(\s*['"]([\w-]+)['"]\s*\)/g)) ids.add(m[1]);
    for (const m of src.matchAll(/querySelector(?:All)?\(\s*['"]#([\w-]+)['"\s.\[:>]/g)) ids.add(m[1]);
  }
  return ids;
}

const oldUi = collect(OLD);
const newUi = collect(NEW);
const jsIds = jsReferencedIds();

const missingHandlers = [...oldUi.handlers].filter(h => !newUi.handlers.has(h) && !(h in OLD_UI_ONLY)).sort();
const missingModals = [...oldUi.modals].filter(m => !newUi.modals.has(m) && !(m in OLD_UI_ONLY)).sort();
const missingIds = [...oldUi.ids].filter(id => jsIds.has(id) && !newUi.ids.has(id) && !(id in OLD_UI_ONLY_IDS)).sort();
const missingRanges = [...oldUi.ranges].filter(r => !newUi.ranges.has(r)).sort();
const undefinedHandlers = [];
for (const [label, file] of [['index.html', OLD], ['NEW UI/index.html', NEW]]) {
  const defined = definedFunctionNames(file);
  for (const name of calledHandlerNames(file)) if (!defined.has(name)) undefinedHandlers.push(`${label}: ${name}()`);
}

if (undefinedHandlers.length) {
  console.error('\n✗ UI check failed: buttons call functions that are not defined anywhere (they throw on tap):\n    ' + undefinedHandlers.sort().join('\n    ') + '\n');
  process.exit(1);
}
if (missingHandlers.length || missingModals.length || missingIds.length || missingRanges.length) {
  console.error('\n✗ UI parity check failed: the New UI is missing features the old UI has.\n');
  if (missingHandlers.length) console.error('  Actions (onclick/onchange/...) missing in NEW UI/index.html:\n    ' + missingHandlers.join('\n    '));
  if (missingModals.length) console.error('  Modals missing in NEW UI/index.html:\n    ' + missingModals.join('\n    '));
  if (missingIds.length) console.error('  Elements js/ fills in, missing in NEW UI/index.html:\n    ' + missingIds.join('\n    '));
  if (missingRanges.length) console.error('  Report ranges missing in NEW UI/index.html:\n    ' + missingRanges.join('\n    '));
  console.error('\n  Add them to the New UI, or list them in OLD_UI_ONLY / OLD_UI_ONLY_IDS in scripts/check-ui-parity.mjs with a reason.\n');
  process.exit(1);
}
console.log(`✓ UI parity OK (${oldUi.handlers.size} actions, ${oldUi.modals.size} modals, ${[...oldUi.ids].filter(id => jsIds.has(id)).length} js-filled elements, ${oldUi.ranges.size} report ranges checked)`);
