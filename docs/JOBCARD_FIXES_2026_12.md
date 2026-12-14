# Job card fixes, December 2026

Branch `bill-items`, 2026-12-14. Deployed 2026-12-14 (build jalasai-1797216349); checklist in `docs/AFTER_DEPLOY_CHECKLIST_2026_12.md`. Shared `js/` code, so every fix
reaches both UIs (old `index.html` and `NEW UI/index.html`); the few markup changes
were made in the New UI to match the old one.

## What the client asked for

| # | Request (client's words) | What was wrong | Fix |
|---|---|---|---|
| 1 | VCU and Charger new lane add karvi | No lane for VCU / charger repair | New lane **VCU / Charger** (`vcu-charger`), second in the list after MCU / LV. Shows in the job card chips, the board's lane filter, the card's lane dropdown and lane headers |
| 2 | Multiple machines select karvu ("machines" = mechanics) | Job card chips already allowed several mechanics, but: on **Mark Done / Edit Invoice** a tapped chip did not change colour (staff tapped again, which took it back off), the chips there opened with nothing selected, and saving wrote raw ids into the name field without changing the mechanic list. On jobs that came from the cloud a removed mechanic came straight back | Chips redraw on every screen; the invoice screen opens with the job's mechanics selected and saves the list properly; one helper (`setJobMechanics`) writes every copy of the list so removals stick; inactive mechanics still on a job show as "Name (inactive)" chips so they can be taken off |
| 3 | After saving a job card, New Job Card shows the old job's data | Opening the form saved the *previous* job's leftover fields as a "draft" before clearing them, then restored that draft | The form no longer saves a draft while it is being filled in by the app; drafts are only saved while the form is open |
| 4 | Edit job card: everything has to be typed again | Same cause: Edit restored a stale draft over the job's real data | Edit opens with every field filled from the job; change only what you need. An unsaved edit comes back only if the job has not changed since |

## Other bugs found and fixed

Found by a bug hunt (4 finders, each finding checked by a second agent) and then an
independent review of the fixes (3 reviewers, each finding checked again).

**Job card and invoice**
- Editing a **done** job saved its status as blank, which reopened it as In Shop. It now stays Done.
- Editing **Labour / Parts / Discount** on a done job changed nothing (the invoice total is stored separately). When the stored Labour + Parts − Discount matched the invoice total, the total now moves by exactly the change. When they did not match (invoice typed as one total), the total is left alone; change it in Edit Invoice.
- Changing the **advance / payment received** on Edit Job only changed the paid figure, not the payment history, so reports disagreed and a sync conflict could undo the edit. It now adds an "Adjusted from Edit Job" history entry with a real method (cash / UPI).
- A job with an advance carried payment method "advance"; **Mark Done** then pre-picked "advance" for the final payment, which reports file under "other" (missing from cash / UPI totals and the daily close), and the phone remembered "advance" as its default. The invoice screen now picks cash / UPI, and "advance" is never saved as a phone default (phones that already saved it fall back to cash).
- The invoice draft now keeps the mechanics picked on the invoice, but only restores them if the job's mechanics have not changed since.
- A photo that finished uploading after the form was reset could land on the **next** job card. Uploads now check that the photo box was not reset meanwhile, and the "please wait for photo upload" lock follows the number of uploads still running (it could get stuck and block Quick Invoice).
- A job created without a vehicle stored "Unknown"; editing it then added "Unknown" to the customer's vehicles. Edit now shows a blank vehicle.

**Customers**
- Typing a new customer whose **phone matches an existing customer** renamed that customer (and all their history) to the typed name. Now the job is linked to the existing customer, keeps the customer's saved name, notes "Name typed: …", and a message says it was linked. Same in Quick Invoice.
- The phone match also picked **deleted** customers, hiding the new job from every list. Deleted customers are now skipped.
- After picking a customer, typing a different name in the search box cleared the pick but hid the fields, so the job was saved under the first customer. The name / phone fields now show again.

**Lanes across phones**
- `normalizeJob` used to blank any lane the build did not know. It now keeps the stored value (the board shows unknown lanes as Unsorted). See the deploy note below.

**New UI gaps** (the old UI had these; the parity check did not look for them)
- Reports: **By Date** range chip; the active range chip is now highlighted.
- Reports: **By Date / Custom / Filter / Apply Filters** called `toggleReportFilterPanel`, which did not exist, so they did nothing. Added.
- Reports: the Mechanic / Payment / Category selects and Reset called functions that never existed. Removed until reports can filter by them (follow-up below).
- **Unpaid dues badge** in the status bar and the **System Health & Sync** card.
- Cloud settings: the sign-in note.

**Parity check** (`scripts/check-ui-parity.mjs`, run by `deploy.sh`) now also fails when:
- an element the shared `js/` fills in exists in the old UI but not in the New UI;
- a report range exists in only one UI;
- a button in either UI calls a function that is not defined anywhere.

## Testing

- `tools/jobcard-regression-test.js`: 47 checks in the New UI, 43 in the old UI (the
  four New UI report checks don't apply there). All pass. Run on the local preview only.
- The same checks against the code before these fixes: 23 fail, including the client's
  report (the new job card opened with the previous job's customer and problem).
- `node scripts/check-ui-parity.mjs`: passes.
- Not tested: real phones, two phones syncing at once, the live database. Cloud sync was
  off in the tests (the sign-in flag was faked in memory).

## Deploy notes

1. Run `./deploy.sh` (it runs the parity check).
2. **Reopen the app on every phone before anyone uses the VCU / Charger lane.** A phone
   still running the old build does not know the lane, shows the job as Unsorted, and if it
   then saves that job (status, payment, invoice) it uploads the lane as blank. Once every
   phone has reloaded, this cannot happen again for future lanes (they keep unknown lanes now).
3. No SQL. The lane is stored inside each job's record (`record_data`).

## Known limits and follow-ups

- **Reports skip negative payment entries** (`jobPaymentEntries` keeps only amounts > 0).
  Lowering a payment in Edit Job or Edit Invoice therefore still shows the old amount in
  revenue / cash reports. The data check found 15 such jobs. Fixing it changes past report
  totals and the `garage_job_payments` cloud rows, so it needs its own change and a check
  of the server table.
- **Report filters by mechanic / payment / category** for the New UI (removed controls).
- The Edit Job form on a done job shows Labour / Parts that may not match the invoice
  total (80 such invoices). Showing the invoice total there would make this clearer.
