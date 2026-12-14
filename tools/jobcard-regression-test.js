// Job card regression test (2026-12). Runs in the browser console of the LOCAL preview
// only (python3 -m http.server 8090 → http://localhost:8090/ and /NEW%20UI/), never on
// the live site: it creates test jobs and customers in the page's memory and fakes the
// cloud sign-in flag. Paste the whole file into the console, or serve it and run
//   await (0, eval)(await (await fetch('/tools/jobcard-regression-test.js')).text())
// Expected: old UI 48/48, New UI 52/52 (four checks are New UI report checks).
// Covers every fix in docs/JOBCARD_FIXES_2026_12.md.
(async () => {
  const R = [];
  const ok = (name, cond, info = '') => R.push(`${cond ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}`);
  const auth = () => { cloudSessionActive = true; };
  document.querySelectorAll('.ovl.open').forEach(o => closeM(o.id));
  Object.keys(localStorage).filter(k => k.startsWith('jala_job_draft') || k.startsWith('jala_invoice_draft')).forEach(k => localStorage.removeItem(k));
  mechanics = [{ id: 'm1', name: 'Raju' }, { id: 'm2', name: 'Mahesh' }, { id: 'm3', name: 'Suresh', active: false }];
  window.__JALASAI_DATA_VERSION = (window.__JALASAI_DATA_VERSION || 0) + 1;
  const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); };
  const val = id => document.getElementById(id).value;
  const active = box => [...document.querySelectorAll(`#${box} .btn-p`)].map(b => b.textContent.trim());
  const tag = 'T' + Math.floor(performance.now());
  try {

  // 1-2 new job empty after save, edit prefilled
  auth(); openNewJob({ startFresh: true });
  set('jm-cust-name', 'Alpha ' + tag); set('jm-phone', '90000' + tag.slice(-5)); set('jm-veh', 'Ola S1'); set('jm-prob', 'VCU fault'); set('jm-lab', '500'); set('jm-advance', '200');
  setChoiceChipValue('jm-lane', 'jm-lane-chips', 'vcu-charger');
  toggleMechanicChipValue('jm-mech', 'jm-mech-chips', 'm1'); toggleMechanicChipValue('jm-mech', 'jm-mech-chips', 'm2');
  ok('job card multi-select chips highlight', active('jm-mech-chips').join() === 'Raju,Mahesh', active('jm-mech-chips').join());
  auth(); const a = saveJob();
  ok('VCU/Charger lane saved', a?.lane === 'vcu-charger');
  ok('two mechanics saved', a?.mechIds?.join() === 'm1,m2' && a.mech === 'Raju, Mahesh', JSON.stringify(a?.mechIds));
  ok('advance ledger at create', a.payment === 200 && a.payments.length === 1);
  auth(); openNewJob();
  ok('new job card opens empty after a save', ['jm-cust-name', 'jm-prob', 'jm-lane', 'jm-mech', 'jm-lab'].every(id => !val(id)), ['jm-cust-name', 'jm-prob', 'jm-lane'].map(val).join('|'));
  closeM('m-job');
  openEditJob(a.id);
  ok('edit opens with all data', val('jm-cust-name') === a.cust && val('jm-prob') === 'VCU fault' && val('jm-lane') === 'vcu-charger' && val('jm-mech') === 'm1,m2' && val('jm-lab') === '500' && val('jm-veh') === 'Ola S1');
  ok('edit lane chip active', active('jm-lane-chips').join() === 'VCU / Charger');
  // change one field only
  set('jm-notes', 'only this changed'); auth(); saveJob();
  let j = jobs.find(x => x.id === a.id);
  ok('edit one field keeps the rest', j.cust === a.cust && j.prob === 'VCU fault' && j.lane === 'vcu-charger' && j.lab === 500 && j.notes === 'only this changed');

  // 3 synced job with stale alias copies: untap a mechanic
  Object.assign(j, { mechanicIds: ['m1', 'm2'], mechanicId: 'm1', mechName: 'Raju, Mahesh', mechanicName: 'Raju, Mahesh', mechanicNames: ['Raju', 'Mahesh'], mechanic_names: ['Raju', 'Mahesh'] });
  openEditJob(a.id);
  toggleMechanicChipValue('jm-mech', 'jm-mech-chips', 'm2');
  auth(); saveJob();
  j = jobs.find(x => x.id === a.id);
  ok('removed mechanic stays removed on synced job', jobMechanicIds(j).join() === 'm1' && normalizeJob(j).mechIds.join() === 'm1', jobMechanicIds(j).join());

  // 5 inactive mechanic chip
  j.mechIds = ['m1', 'm3']; j.mechanicIds = ['m1', 'm3']; j.mech = 'Raju, Suresh'; j.mechName = j.mechanicName = 'Raju, Suresh'; j.mechanicNames = j.mechanic_names = ['Raju', 'Suresh'];
  window.__JALASAI_DATA_VERSION++;
  openEditJob(a.id);
  ok('inactive mechanic shows as chip', active('jm-mech-chips').includes('Suresh (inactive)'), active('jm-mech-chips').join());
  toggleMechanicChipValue('jm-mech', 'jm-mech-chips', 'm3'); auth(); saveJob();
  ok('inactive mechanic can be removed', jobMechanicIds(jobs.find(x => x.id === a.id)).join() === 'm1');

  // 2026-12-14 two mechanics with the same name: a job picked with one counts once
  const savedMechs = mechanics;
  mechanics = savedMechs.concat([{ id: 'm4', name: 'Raju' }, { id: 'm5', name: 'Kamal', deletedAt: '2026-01-01T00:00:00Z' }, { id: 'm6', name: 'Kamal' }]);
  window.__JALASAI_DATA_VERSION++;
  const dupFields = { mechIds: ['m4'], mechId: 'm4', mech: 'Raju', mechanicIds: ['m4'], mechanicId: 'm4', mechName: 'Raju', mechanicName: 'Raju', mechanicNames: ['Raju'], mechanic_names: ['Raju'] };
  const dupJob = Object.assign({}, jobs.find(x => x.id === a.id), dupFields);
  ok('same-name mechanic: job with one id counts once', jobMechanicIds(dupJob).join() === 'm4', jobMechanicIds(dupJob).join());
  ok('same-name mechanic: normalizeJob keeps one id', normalizeJob(Object.assign({}, dupJob)).mechIds.join() === 'm4');
  ok('same-name mechanics both picked stay both', canonicalMechanicIds(['m1', 'm4'], ['Raju', 'Raju']).join() === 'm1,m4');
  ok('name-only job still resolves', canonicalMechanicIds([], ['Mahesh']).join() === 'm2');
  ok('name prefers live mechanic over deleted', canonicalMechanicIds([], ['Kamal']).join() === 'm6');
  mechanics = savedMechs;
  window.__JALASAI_DATA_VERSION++;

  // 8 advance edit adds ledger adjustment
  openEditJob(a.id); set('jm-advance', '350'); auth(); saveJob();
  j = jobs.find(x => x.id === a.id);
  const sum = j.payments.reduce((s, p) => s + p.amount, 0);
  ok('advance edit adds ledger adjustment', j.payment === 350 && sum === 350 && j.payments.at(-1).source === 'edit-job-adjust', `payment=${j.payment} sum=${sum}`);

  // 4 + 6 invoice modal chips + draft
  markDone(a.id);
  ok('invoice chips preselected', active('done-mech-chips').join() === 'Raju', active('done-mech-chips').join());
  toggleMechanicChipValue('done-mech', 'done-mech-chips', 'm2');
  ok('invoice chip highlights on tap', active('done-mech-chips').join() === 'Raju,Mahesh', active('done-mech-chips').join());
  persistInvoiceDraft(); closeM('m-done');
  markDone(a.id);
  ok('invoice draft keeps mechanics', val('done-mech') === 'm1,m2' && active('done-mech-chips').join() === 'Raju,Mahesh', val('done-mech'));
  set('done-invoice-no', '9' + tag.slice(-5)); set('done-total', '500');
  auth(); confirmDone();
  j = jobs.find(x => x.id === a.id);
  ok('invoice saves both mechanics', j.status === 'done' && jobMechanicIds(j).join() === 'm1,m2' && j.mech === 'Raju, Mahesh', j.mech);

  // 15 + 9 done job edit: stays done, labour change moves total
  const totalBefore = jobTotal(j);
  openEditJob(a.id);
  ok('done job status select blank', val('jm-status') === '');
  set('jm-lab', String((j.lab || 0) + 100)); auth(); saveJob();
  j = jobs.find(x => x.id === a.id);
  ok('done job stays done after edit', j.status === 'done');
  ok('labour edit on done job moves total', jobTotal(j) === totalBefore + 100, `${totalBefore} -> ${jobTotal(j)}`);
  openEditJob(a.id); set('jm-notes', 'n2'); auth(); saveJob();
  ok('notes-only edit keeps total', jobTotal(jobs.find(x => x.id === a.id)) === totalBefore + 100);

  // 7 phone match keeps saved name; deleted customer skipped
  const custA = customers.find(c => c.id === a.custId);
  auth(); openNewJob({ startFresh: true });
  set('jm-cust-name', 'Someone Else'); set('jm-phone', custA.phone); set('jm-prob', 'x'); setChoiceChipValue('jm-lane', 'jm-lane-chips', 'bandh');
  auth(); const b = saveJob();
  ok('phone match links but keeps saved name', b.custId === custA.id && customers.find(c => c.id === custA.id).name === custA.name, customers.find(c => c.id === custA.id).name);
  ok('phone-matched job uses saved name, typed name in notes', b.cust === custA.name && /Name typed: Someone Else/.test(b.notes || ''), b.cust + ' / ' + b.notes);
  ok('phone-matched job stays in customer history', typeof customerMatchesJob !== 'function' || customerMatchesJob(customers.find(c => c.id === custA.id), b));
  const dead = { id: 'cdead' + tag, name: 'Deleted Guy', phone: '81111' + tag.slice(-5), deletedAt: nowISO(), vehicles: [] };
  customers.push(dead);
  auth(); openNewJob({ startFresh: true });
  set('jm-cust-name', 'Back Again'); set('jm-phone', dead.phone); set('jm-prob', 'x'); setChoiceChipValue('jm-lane', 'jm-lane-chips', 'petrol');
  auth(); const c = saveJob();
  ok('deleted customer not reused', c.custId !== dead.id);

  // 10 Unknown vehicle
  auth(); openNewJob({ startFresh: true });
  set('jm-cust-name', 'NoBike ' + tag); set('jm-prob', 'x'); setChoiceChipValue('jm-lane', 'jm-lane-chips', 'petrol');
  auth(); const d = saveJob();
  openEditJob(d.id);
  ok('Unknown vehicle not shown on edit', val('jm-veh') === '');
  set('jm-notes', 'n'); auth(); saveJob();
  ok('Unknown not added to customer vehicles', !(customers.find(x => x.id === d.custId).vehicles || []).includes('Unknown'));

  // 11 save as invoice keeps advance if invoice cancelled
  auth(); openNewJob({ startFresh: true });
  set('jm-cust-name', 'Inv ' + tag); set('jm-prob', 'x'); set('jm-lab', '1000'); set('jm-advance', '300'); setChoiceChipValue('jm-lane', 'jm-lane-chips', 'ev-service');
  auth(); const e = saveJobAndCreateInvoice();
  ok('save-as-invoice puts advance on the invoice payment', e.payment === 0 && val('done-payment') === '300', `job=${e.payment} field=${val('done-payment')}`);
  ok('invoice payment method is a real tender', ['cash', 'upi'].includes(val('done-pay-method')), val('done-pay-method'));
  closeM('m-done');
  markDone(e.id);
  ok('cancelled invoice keeps the advance in its draft', val('done-payment') === '300', val('done-payment'));
  closeM('m-done');
  // job with an advance (payMethod 'advance') then Mark Done: method must not be 'advance'
  auth(); openNewJob({ startFresh: true });
  set('jm-cust-name', 'Adv ' + tag); set('jm-prob', 'x'); set('jm-lab', '800'); set('jm-advance', '200'); setChoiceChipValue('jm-lane', 'jm-lane-chips', 'ev-service');
  auth(); const f = saveJob();
  markDone(f.id);
  ok('Mark Done after an advance preselects cash/UPI, not advance', ['cash', 'upi'].includes(val('done-pay-method')), val('done-pay-method'));
  rememberPaymentMethod('advance');
  ok('advance never becomes the phone default', getStoredPaymentMethod() !== 'advance', getStoredPaymentMethod());
  closeM('m-done');
  // stale invoice draft must not undo a later mechanic change
  openEditJob(f.id); toggleMechanicChipValue('jm-mech', 'jm-mech-chips', 'm1'); auth(); saveJob();
  markDone(f.id); persistInvoiceDraft(); closeM('m-done');
  openEditJob(f.id); toggleMechanicChipValue('jm-mech', 'jm-mech-chips', 'm1'); toggleMechanicChipValue('jm-mech', 'jm-mech-chips', 'm2'); auth(); saveJob();
  markDone(f.id);
  ok('old invoice draft does not undo a mechanic change', val('done-mech') === 'm2', val('done-mech'));
  closeM('m-done');
  // done job typed as one total: filling in the split must not inflate the bill
  const g = jobs.find(x => x.id === f.id);
  g.status = 'done'; g.lab = 0; g.prt = 0; g.totalOverride = 1500; g.discount = 0;
  openEditJob(g.id); set('jm-lab', '1000'); set('jm-prt', '500'); auth(); saveJob();
  ok('filling the split on a one-total invoice keeps the total', jobTotal(jobs.find(x => x.id === g.id)) === 1500, String(jobTotal(jobs.find(x => x.id === g.id))));
  // edit draft version is taken at open, not per keystroke
  openEditJob(a.id); set('jm-notes', 'draft text');
  jobs.find(x => x.id === a.id).updatedAt = new Date(Date.now() + 5000).toISOString();
  set('jm-notes', 'draft text 2'); closeM('m-job');
  openEditJob(a.id);
  ok('edit draft from an older version is not restored', val('jm-notes') !== 'draft text 2', val('jm-notes'));
  closeM('m-job');
  // late photo upload after close can still save the draft
  openNewJob({ startFresh: true }); set('jm-cust-name', 'Photo ' + tag); closeM('m-job');
  localStorage.removeItem('jala_job_draft_v2:new');
  persistJobDraft(); const noForce = localStorage.getItem('jala_job_draft_v2:new');
  persistJobDraft({ force: true }); const withForce = localStorage.getItem('jala_job_draft_v2:new');
  ok('closed modal: plain save skipped, forced photo save kept', !noForce && !!withForce);
  localStorage.removeItem('jala_job_draft_v2:new');
  // busy flag follows uploads in flight
  photoUploadsInFlight = 1; window._photoUploadBusy = true; finishPhotoUpload();
  ok('busy flag clears when the last upload ends', window._photoUploadBusy === false);

  // 12 customer search clear shows fields
  auth(); openNewJob({ startFresh: true });
  selectJobCustomer(custA.id);
  ok('picked customer hides fields', document.getElementById('jm-cust-new').style.display === 'none');
  set('jm-cust-search', 'Bharat'); filterJobCustomerSearch('Bharat');
  ok('typing another name shows the fields', document.getElementById('jm-cust-new').style.display === 'grid' && !val('jm-cust-sel'));
  closeM('m-job');

  // 13 lane forward compatibility
  ok('unknown lane kept by normalizeJob', normalizeJob({ id: 'x', lane: 'future-lane' }).lane === 'future-lane');
  ok('unknown lane shows as Unsorted', jobLaneLabel('future-lane') === 'Unsorted');

  // 14 photo session bump
  const pv = document.getElementById('jm-photo-preview');
  const s1 = pv.dataset.photoSession; setPhotoPreviewList('jm-photo-preview', [], 'x'); const s2 = pv.dataset.photoSession;
  ok('photo box gets new session on reset', s1 !== s2 && !!s2);

  } catch (err) { R.push('ERROR(main) ' + err.message); }
  try {
  // 16 New UI report bits
  if (document.querySelector('[data-report-range]')) {
    setReportRange('date');
    ok('By Date chip active', document.querySelector('[data-report-range="date"]').classList.contains('active'));
    ok('System Health card filled', !!document.getElementById('rpt-system-health')?.innerHTML.trim());
    toggleReportFilterPanel(true);
    const panel = document.getElementById('rpt-filter-panel');
    ok('By Date opens the filter panel with date fields', panel.classList.contains('open') && panel.classList.contains('custom-active'));
    toggleReportFilterPanel(false);
    ok('Apply Filters closes the panel', !panel.classList.contains('open'));
  }
  ok('pending-dues badge element present', !!document.getElementById('pending-dues'));
  if (typeof updateDuesBadge === 'function') { updateDuesBadge(); ok('pending-dues badge shows', document.getElementById('pending-dues').style.display === 'inline', document.getElementById('pending-dues').textContent); }

  } catch (err) { R.push('ERROR(report) ' + err.message); }
  return { pass: R.filter(r => r.startsWith('PASS')).length, fail: R.filter(r => r.startsWith('FAIL')), all: R };
})()
