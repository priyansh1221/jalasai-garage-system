#!/usr/bin/env node
// Data health check for a JalaSai backup file (Admin → Download Backup, JSON).
//
// Loads the app's own js/ code in a sandbox, so "live job", totals, dues, payments
// and mechanics are worked out exactly as the app does. Prints business numbers,
// data problems (with a few example ids) and a photo check.
//
//   node scripts/data-health-check.mjs <backup.json>              # data only
//   node scripts/data-health-check.mjs <backup.json> --photos     # also test every photo link
//   node scripts/data-health-check.mjs <backup.json> --out local-reports/check.md
//
// The report holds customer and money data. The repo is public: write it under
// local-reports/ (git-ignored), never into docs/.

import vm from 'node:vm';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const backupPath = args.find(a => !a.startsWith('--'));
const checkPhotos = args.includes('--photos');
const outIdx = args.indexOf('--out');
const outPath = outIdx >= 0 ? args[outIdx + 1] : '';
if (!backupPath) {
  console.error('Usage: node scripts/data-health-check.mjs <backup.json> [--photos] [--out file.md]');
  process.exit(1);
}

// ── Load the app's code with the browser parts stubbed out ─────────────────────
function makeSandbox() {
  const noop = new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => '' : noop),
    apply: () => noop,
    construct: () => noop,
  });
  const store = {};
  const ctx = {
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    queueMicrotask, structuredClone, URL, TextEncoder, TextDecoder,
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; }, key: () => null, length: 0 },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: noop,
    navigator: { userAgent: 'node', onLine: false },
    location: { href: 'http://local/', search: '', hash: '', pathname: '/' },
    indexedDB: undefined,
    fetch: async () => ({ ok: false, json: async () => ({}) }),
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: () => 0,
    addEventListener() {}, removeEventListener() {},
    history: { pushState() {}, replaceState() {} },
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ['cloud-config.js', 'utils.js', 'data.js', 'jobs.js', 'shell.js']) {
    vm.runInContext(readFileSync(path.join(root, 'js', f), 'utf8'), ctx, { filename: f });
  }
  return ctx;
}

const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
const app = makeSandbox();
app.__backup = backup;
vm.runInContext(`
  mechanics = (__backup.mechanics || []).map(m => ({ ...m }));
  customers = (__backup.customers || []).map(c => typeof normalizeCustomer === 'function' ? normalizeCustomer(c) : c);
  jobs = (__backup.jobs || []).map(j => normalizeJob(j));
  stock = (__backup.stock || []).map(s => ({ ...s }));
  expenses = (__backup.expenses || []).map(e => ({ ...e }));
  incomeEntries = (__backup.incomeEntries || []).map(e => ({ ...e }));
`, app);
const A = name => vm.runInContext(name, app);
const jobs = A('jobs');
const customers = A('customers');
const mechanics = A('mechanics');
const stock = A('stock');
const expenses = A('expenses');
const incomeEntries = A('incomeEntries');
const { isLiveJob, isLiveCustomer, jobTotal, jobPaid, jobDue, jobPaymentEntries, jobMechanicIds, jobLaneLabel } = app;

// ── Helpers ─────────────────────────────────────────────────────────────────────
const exportedAt = String(backup.meta?.exportedAt || backup.meta?.updatedAt || '').slice(0, 10) || new Date().toISOString().slice(0, 10);
const money = n => '₹' + Math.round(n || 0).toLocaleString('en-IN');
const pct = (a, b) => (b ? `${Math.round((a / b) * 1000) / 10}%` : '–');
const lines = [];
const out = (s = '') => lines.push(s);
const ex = (list, f = x => x.id) => (list.length ? ' — e.g. ' + list.slice(0, 5).map(f).join(', ') : '');
const month = d => String(d || '').slice(0, 7);
const day = d => String(d || '').slice(0, 10);
const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
const doneDate = j => day(j.doneAt) || j.date || '';
const issues = [];
const issue = (sev, title, list, f, why) => { if (list.length) issues.push({ sev, title, count: list.length, eg: ex(list, f), why }); };

const live = jobs.filter(isLiveJob);
const done = live.filter(j => j.status === 'done');
const open = live.filter(j => j.status !== 'done');
const liveCustomers = customers.filter(isLiveCustomer);
const liveMechs = mechanics.filter(m => !String(m.deletedAt || '').trim());
const mechName = id => mechanics.find(m => m.id === id)?.name || id;

// ── Overview ────────────────────────────────────────────────────────────────────
out(`# JalaSai data health check`);
out();
out(`Backup: \`${path.basename(backupPath)}\` · exported ${exportedAt} · checked ${new Date().toISOString().slice(0, 10)}`);
out();
out(`| Table | Rows in file | Live | Notes |`);
out(`|---|---:|---:|---|`);
out(`| Jobs | ${jobs.length} | ${live.length} | ${done.length} done, ${open.length} open; ${jobs.length - live.length} deleted or not workshop jobs (imports) |`);
out(`| Customers | ${customers.length} | ${liveCustomers.length} | |`);
out(`| Mechanics | ${mechanics.length} | ${liveMechs.filter(m => m.active !== false).length} active | |`);
out(`| Stock items | ${stock.length} | ${stock.filter(s => !s.deletedAt).length} | |`);
out(`| Expenses | ${expenses.length} | ${expenses.filter(e => !e.deletedAt).length} | |`);
out(`| Income entries | ${incomeEntries.length} | ${incomeEntries.filter(e => !e.deletedAt).length} | Money Manager / book imports and manual income |`);
out();

// ── Business: invoices and collections by month ────────────────────────────────
const byMonth = new Map();
const bump = (m, k, v) => { if (!m) return; const r = byMonth.get(m) || { invoices: 0, invoiced: 0, collected: 0, newJobs: 0, expenses: 0 }; r[k] += v; byMonth.set(m, r); };
done.forEach(j => { bump(month(doneDate(j)), 'invoices', 1); bump(month(doneDate(j)), 'invoiced', jobTotal(j)); });
live.forEach(j => bump(month(j.date || j.createdAt), 'newJobs', 1));
const payEntries = live.flatMap(j => jobPaymentEntries(j));
payEntries.forEach(p => bump(month(p.date), 'collected', p.amount));
expenses.filter(e => !e.deletedAt).forEach(e => bump(month(e.date), 'expenses', parseFloat(e.amount || 0) || 0));
const months = [...byMonth.keys()].filter(Boolean).sort().slice(-12);
out(`## Business — last 12 months`);
out();
out(`| Month | Job cards | Invoices | Invoiced | Collected (job payments) | Avg bill | Expenses |`);
out(`|---|---:|---:|---:|---:|---:|---:|`);
months.forEach(m => {
  const r = byMonth.get(m);
  out(`| ${m} | ${r.newJobs} | ${r.invoices} | ${money(r.invoiced)} | ${money(r.collected)} | ${money(r.invoices ? r.invoiced / r.invoices : 0)} | ${money(r.expenses)} |`);
});
out();

// Payment methods (last 90 days of collections)
const cutoff90 = new Date(Date.parse(exportedAt) - 90 * 86400000).toISOString().slice(0, 10);
const recentPays = payEntries.filter(p => p.date >= cutoff90);
const methods = new Map();
recentPays.forEach(p => methods.set(p.method || '(blank)', (methods.get(p.method || '(blank)') || 0) + p.amount));
const payTotal = recentPays.reduce((s, p) => s + p.amount, 0);
out(`**Payment methods, last 90 days:** ` + [...methods.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${money(v)} (${pct(v, payTotal)})`).join(' · '));
out();

// Mechanics (last 90 days, invoice value split equally between the job's mechanics)
const mechStats = new Map();
done.filter(j => doneDate(j) >= cutoff90).forEach(j => {
  const ids = jobMechanicIds(j);
  const share = ids.length ? jobTotal(j) / ids.length : 0;
  (ids.length ? ids : ['(none)']).forEach(id => {
    const r = mechStats.get(id) || { jobs: 0, value: 0 };
    r.jobs += 1; r.value += share; mechStats.set(id, r);
  });
});
out(`**Mechanics, last 90 days (invoice value split equally on shared jobs):**`);
out();
out(`| Mechanic | Jobs | Value |`);
out(`|---|---:|---:|`);
[...mechStats.entries()].sort((a, b) => b[1].value - a[1].value).forEach(([id, r]) => out(`| ${id === '(none)' ? 'No mechanic' : mechName(id)} | ${r.jobs} | ${money(r.value)} |`));
out();
const multiMech = done.filter(j => jobMechanicIds(j).length > 1).length;
out(`Jobs with more than one mechanic: ${multiMech} of ${done.length} done (${pct(multiMech, done.length)}).`);
out();

// Lanes, vehicles, turnaround
const laneCount = new Map();
open.forEach(j => { const k = jobLaneLabel(j.lane); laneCount.set(k, (laneCount.get(k) || 0) + 1); });
out(`**Open jobs by lane:** ` + [...laneCount.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · '));
out();
const vehCount = new Map();
live.filter(j => (j.date || '') >= cutoff90).forEach(j => { const v = String(j.veh || '').trim().replace(/\s+/g, ' ').toUpperCase(); if (v && v !== 'UNKNOWN') vehCount.set(v, (vehCount.get(v) || 0) + 1); });
out(`**Top vehicles, last 90 days:** ` + [...vehCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${v}`).join(' · '));
out();
// When was the record typed in, compared with the date on the bill? A positive lag
// means the invoice was entered after the fact (from the paper book), not live.
const lagJobs = done.filter(j => j.createdAt && doneDate(j) >= cutoff90);
const lags = lagJobs.map(j => daysBetween(j.doneAt || `${doneDate(j)}T12:00:00`, j.createdAt)).filter(Number.isFinite).sort((a, b) => a - b);
if (lags.length) {
  const late = lags.filter(d => d > 1).length;
  out(`**When invoices reach the app, last 90 days:** ${late} of ${lags.length} (${pct(late, lags.length)}) were typed in more than a day after the bill date; median ${Math.round(lags[Math.floor(lags.length / 2)] * 10) / 10} days later. (Based on the record's created time.)`);
}
const recentDone = done.filter(j => doneDate(j) >= cutoff90);
const noMech = recentDone.filter(j => !jobMechanicIds(j).length).length;
out(`**Invoices with no mechanic, last 90 days:** ${noMech} of ${recentDone.length} (${pct(noMech, recentDone.length)}).`);
out();
const custJobs = new Map();
done.forEach(j => { if (j.custId) custJobs.set(j.custId, (custJobs.get(j.custId) || 0) + 1); });
const repeat = [...custJobs.values()].filter(n => n > 1).length;
out(`**Repeat customers:** ${repeat} of ${custJobs.size} invoiced customers came back at least once (${pct(repeat, custJobs.size)}).`);
out();
const weekday = new Map();
done.filter(j => doneDate(j) >= cutoff90).forEach(j => { const d = new Date(doneDate(j) + 'T12:00:00Z').getUTCDay(); weekday.set(d, (weekday.get(d) || 0) + 1); });
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
out(`**Invoices by weekday, last 90 days:** ` + [0, 1, 2, 3, 4, 5, 6].map(d => `${WD[d]} ${weekday.get(d) || 0}`).join(' · '));
out();

// Money owed
const openDue = open.filter(j => jobDue(j) > 0);
const doneDue = done.filter(j => jobDue(j) > 0.5);
out(`**Money owed:** ${doneDue.length} invoiced jobs still owe ${money(doneDue.reduce((s, j) => s + jobDue(j), 0))}; open job cards carry ${money(openDue.reduce((s, j) => s + jobDue(j), 0))} not yet invoiced.`);
const oldDue = doneDue.filter(j => daysBetween(doneDate(j), exportedAt) > 60);
out(`Of the invoiced dues, ${oldDue.length} (${money(oldDue.reduce((s, j) => s + jobDue(j), 0))}) are older than 60 days. ${doneDue.filter(j => !jobPaid(j)).length} of the ${doneDue.length} have no payment recorded at all.`);
out();

// Expenses by category (last 90 days)
const expCat = new Map();
expenses.filter(e => !e.deletedAt && (e.date || '') >= cutoff90).forEach(e => expCat.set(e.cat || '(none)', (expCat.get(e.cat || '(none)') || 0) + (parseFloat(e.amount || 0) || 0)));
out(`**Expenses by category, last 90 days:** ` + [...expCat.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${money(v)}`).join(' · '));
out();

// Stock
const liveStock = stock.filter(s => !s.deletedAt);
const stockValue = liveStock.reduce((s, x) => s + Math.max(0, parseFloat(x.qty || 0) || 0) * (parseFloat(x.cost || 0) || 0), 0);
out(`**Stock:** ${liveStock.length} items, value at cost ${money(stockValue)}; ${liveStock.filter(s => (parseFloat(s.qty) || 0) <= (parseFloat(s.min) || 0)).length} at or below minimum.`);
out();

// ── Data problems ───────────────────────────────────────────────────────────────
const invNo = new Map();
done.forEach(j => { const n = String(j.invoiceNo || '').trim().toUpperCase(); if (n) invNo.set(n, (invNo.get(n) || []).concat(j)); });
const dupInv = [...invNo.entries()].filter(([, l]) => l.length > 1);
issue('high', 'Invoice numbers used on more than one live invoice', dupInv, ([n, l]) => `${n} ×${l.length}`, 'The paper book number should be unique. Check the book and correct the extra ones with Edit Invoice.');
issue('medium', 'Done jobs with no invoice number', done.filter(j => !String(j.invoiceNo || '').trim()), j => j.id, 'Book mode needs the paper number on every invoice.');
const ledgerOff = live.filter(j => Array.isArray(j.payments) && j.payments.length && Math.abs(j.payments.reduce((s, p) => s + (parseFloat(p.amount || 0) || 0), 0) - jobPaid(j)) > 0.5);
issue('high', 'Paid amount does not match the payment history', ledgerOff, j => j.id, 'Reports read the history, dues read the paid amount, so they disagree. Edit Job used to change the advance without a history entry (fixed now).');
const negEntries = live.filter(j => (j.payments || []).some(p => (parseFloat(p.amount || 0) || 0) < 0));
issue('low', 'Jobs with a negative payment adjustment', negEntries, j => j.id, 'Collection reports skip negative entries, so a lowered payment still counts the old amount in revenue.');
const overpaid = live.filter(j => jobPaid(j) - jobTotal(j) > 1 && j.status === 'done');
issue('medium', 'Invoices paid more than their total', overpaid, j => `${j.id} (${money(jobPaid(j) - jobTotal(j))})`, 'Either the total or the payment is wrong, or it is an advance that should move to another job.');
const setEq = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const aliasDrift = live.filter(j => {
  const own = (j.mechIds || []).map(String);
  const alias = (j.mechanicIds || []).map(String);
  return alias.length && !setEq(own, alias);
});
issue('high', 'Jobs whose mechanic copies disagree', aliasDrift, j => j.id, 'Caused by the old Edit Job / invoice save. A removed mechanic kept coming back. Opening and saving the job once now fixes the record.');
const idLabel = live.filter(j => mechanics.some(m => m.id && String(j.mech || '').includes(m.id)));
issue('high', 'Mechanic name field holds raw ids', idLabel, j => j.id, 'Written by the old Mark Done / Edit Invoice save. Shows ids on cards and bills; re-saving the invoice with the right chips fixes it.');
const unknownMech = live.filter(j => jobMechanicIds(j).some(id => !mechanics.some(m => m.id === id)));
issue('medium', 'Jobs pointing at a mechanic that does not exist', unknownMech, j => j.id, 'Earnings for these jobs go nowhere.');
const inactiveMech = open.filter(j => jobMechanicIds(j).some(id => { const m = mechanics.find(x => x.id === id); return m && (m.active === false || m.deletedAt); }));
issue('low', 'Open jobs assigned to an inactive or deleted mechanic', inactiveMech, j => j.id, 'They now show as "(inactive)" chips and can be untapped.');
issue('low', 'Open jobs with no lane', open.filter(j => !String(j.lane || '').trim()), j => j.id, 'They sit in Unsorted on the board.');
const custIds = new Map(customers.map(c => [c.id, c]));
issue('medium', 'Jobs whose customer record is missing', live.filter(j => j.custId && !custIds.has(j.custId)), j => j.id, 'History and dues for that customer are split.');
issue('medium', 'Jobs linked to a deleted customer', live.filter(j => j.custId && custIds.has(j.custId) && !isLiveCustomer(custIds.get(j.custId))), j => j.id, 'The customer is hidden from lists but still gets jobs (phone match used deleted customers; fixed now).');
const phoneMap = new Map();
liveCustomers.forEach(c => { const p = String(c.phone || '').replace(/\D/g, '').slice(-10); if (p.length === 10) phoneMap.set(p, (phoneMap.get(p) || []).concat(c)); });
const dupPhones = [...phoneMap.entries()].filter(([, l]) => l.length > 1);
issue('medium', 'Phone numbers shared by more than one live customer', dupPhones, ([p, l]) => `…${p.slice(-4)} ×${l.length}`, 'Duplicates split history and dues. Merge them in Customers.');
issue('low', 'Customers with a phone that is not 10 digits', liveCustomers.filter(c => { const p = String(c.phone || '').replace(/\D/g, ''); return p && p.slice(-10).length !== 10; }), c => c.id, 'WhatsApp bills and reminders will not reach them.');
issue('low', 'Customers without a phone', liveCustomers.filter(c => !String(c.phone || '').trim()), c => c.id, 'No reminders or WhatsApp bills possible.');
issue('low', 'Customers with "Unknown" as a vehicle', liveCustomers.filter(c => (c.vehicles || []).includes('Unknown') || c.lastVehicle === 'Unknown'), c => c.id, 'Left by editing jobs saved without a vehicle (fixed now).');
const stuck = open.filter(j => daysBetween(j.date || day(j.createdAt), exportedAt) > 30);
issue('medium', 'Open job cards older than 30 days', stuck, j => `${j.id} (${Math.round(daysBetween(j.date || day(j.createdAt), exportedAt))}d)`, 'Either finished and never invoiced, or forgotten. Close or invoice them so the board shows real work.');
issue('low', 'Jobs dated in the future', live.filter(j => (j.date || '') > exportedAt), j => `${j.id} (${j.date})`, 'Usually a typo in the date.');
issue('low', 'Done jobs whose Labour + Parts are 0 but the invoice has a total', done.filter(j => !((j.lab || 0) + (j.prt || 0)) && jobTotal(j) > 0), j => j.id, 'Normal for invoices typed as one total. Edit Job shows Labour 0 / Parts 0 for these; edit money on the invoice instead.');
issue('medium', 'Stock with negative quantity', liveStock.filter(s => (parseFloat(s.qty) || 0) < 0), s => `${s.sku || s.id} (${s.qty})`, 'Parts were used without being received. Do a Set Count.');
issue('low', 'Stock sold below cost', liveStock.filter(s => (parseFloat(s.sellPrice) || 0) > 0 && (parseFloat(s.sellPrice) || 0) < (parseFloat(s.cost) || 0)), s => s.sku || s.id, 'Check the sell price.');
issue('low', 'Stock with no sell price', liveStock.filter(s => !(parseFloat(s.sellPrice) || 0)), s => s.sku || s.id, 'Job parts then fall back to 0.');
issue('low', 'Expenses with no amount or no category', expenses.filter(e => !e.deletedAt && (!(parseFloat(e.amount) || 0) || !e.cat)), e => e.id, 'They distort the expense split.');

out(`## Data problems`);
out();
if (!issues.length) out('None found.');
['high', 'medium', 'low'].forEach(sev => {
  const list = issues.filter(i => i.sev === sev);
  if (!list.length) return;
  out(`### ${sev[0].toUpperCase() + sev.slice(1)}`);
  out();
  list.forEach(i => out(`- **${i.title}: ${i.count}**${i.eg}. ${i.why}`));
  out();
});

// ── Photos ──────────────────────────────────────────────────────────────────────
const photos = [];
const addPhotos = (v, kind, id) => [].concat(v || []).forEach(u => { if (typeof u === 'string' && u) photos.push({ u, kind, id }); });
jobs.forEach(j => { if (j.deletedAt) return; addPhotos(j.photos, 'job photo', j.id); addPhotos(j.invoicePhotos, 'invoice photo', j.id); });
stock.forEach(s => { if (!s.deletedAt) addPhotos(s.photos || s.photo, 'stock photo', s.sku || s.id); });
expenses.forEach(e => { if (!e.deletedAt) addPhotos(e.receipts || e.receipt, 'expense receipt', e.id); });
const dataUrls = photos.filter(p => p.u.startsWith('data:'));
const httpUrls = photos.filter(p => p.u.startsWith('http'));
const other = photos.filter(p => !p.u.startsWith('data:') && !p.u.startsWith('http'));
const kinds = new Map(); photos.forEach(p => kinds.set(p.kind, (kinds.get(p.kind) || 0) + 1));
out(`## Photos`);
out();
out(`${photos.length} photo references: ` + [...kinds.entries()].map(([k, v]) => `${v} ${k}s`).join(', ') + '.');
out();
out(`- Stored in cloud storage: ${httpUrls.length}`);
out(`- Stored inside the record as text (data URL): ${dataUrls.length}, ${Math.round(dataUrls.reduce((s, p) => s + p.u.length, 0) / 1e5) / 10} MB${ex(dataUrls, p => p.id)}. These bloat every sync and the phone's storage; re-attach them so they upload to storage.`);
if (other.length) out(`- Unreadable references: ${other.length}${ex(other, p => p.id)}`);
const urlOwners = new Map(); httpUrls.forEach(p => urlOwners.set(p.u, (urlOwners.get(p.u) || new Set()).add(`${p.kind.startsWith('stock') ? 's' : p.kind.startsWith('expense') ? 'e' : 'j'}:${p.id}`)));
const crossShared = [...urlOwners.entries()].filter(([, owners]) => owners.size > 1);
const sameJobReuse = live.filter(j => (j.photos || []).length && JSON.stringify(j.photos) === JSON.stringify(j.invoicePhotos || [])).length;
out(`- Photo files used on two different records: ${crossShared.length}${crossShared.length ? ex(crossShared, ([, o]) => [...o].join('+')) + ' (check these: a photo from one job ended up on another)' : ' (no photo mixing between jobs)'}.`);
out(`- Jobs whose invoice photo is the same file as the vehicle photo: ${sameJobReuse}.`);
const jobsWithPhoto = live.filter(j => (j.photos || []).length).length;
out(`- Live jobs with a vehicle photo: ${jobsWithPhoto} of ${live.length} (${pct(jobsWithPhoto, live.length)}); invoices with an invoice photo: ${done.filter(j => (j.invoicePhotos || []).length).length} of ${done.length}.`);
const publicBucket = httpUrls.filter(p => p.u.includes('/object/public/')).length;
if (publicBucket) out(`- ${publicBucket} links point at a **public** storage bucket: anyone who gets a link can open the photo without signing in.`);
out();

if (checkPhotos && httpUrls.length) {
  const unique = [...new Set(httpUrls.map(p => p.u))];
  const results = new Map();
  let next = 0;
  const worker = async () => {
    while (next < unique.length) {
      const u = unique[next++];
      let status = 0, size = 0, type = '';
      for (let attempt = 0; attempt < 2 && !status; attempt++) {
        try {
          const res = await fetch(u, { method: 'HEAD', signal: AbortSignal.timeout(20000) });
          status = res.status; size = parseInt(res.headers.get('content-length') || '0', 10) || 0; type = res.headers.get('content-type') || '';
        } catch (_) { status = 0; }
      }
      results.set(u, { status, size, type });
    }
  };
  await Promise.all(Array.from({ length: 12 }, worker));
  const byStatus = new Map(); [...results.values()].forEach(r => byStatus.set(r.status, (byStatus.get(r.status) || 0) + 1));
  const broken = httpUrls.filter(p => results.get(p.u)?.status !== 200);
  const notImage = [...results.entries()].filter(([, r]) => r.status === 200 && !r.type.startsWith('image/'));
  const sizes = [...results.values()].filter(r => r.status === 200).map(r => r.size).sort((a, b) => a - b);
  const totalMB = sizes.reduce((s, n) => s + n, 0) / 1e6;
  out(`### Photo link check (${unique.length} files)`);
  out();
  out(`- Status: ` + [...byStatus.entries()].map(([s, n]) => `${s === 0 ? 'no answer' : s} × ${n}`).join(', '));
  out(`- Broken references: ${broken.length}${ex(broken, p => `${p.kind} on ${p.id}`)}`);
  if (notImage.length) out(`- Not an image: ${notImage.length}`);
  if (sizes.length) out(`- Size: ${Math.round(totalMB)} MB in total, median ${Math.round(sizes[Math.floor(sizes.length / 2)] / 1000)} KB, largest ${Math.round(sizes[sizes.length - 1] / 1000)} KB.`);
  out();
}

const report = lines.join('\n');
if (outPath) {
  mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  writeFileSync(outPath, report + '\n');
  console.log(`Report written to ${outPath}`);
} else {
  console.log(report);
}
// Summary for scripts: count of high-severity problems.
process.exitCode = issues.some(i => i.sev === 'high') ? 2 : 0;
