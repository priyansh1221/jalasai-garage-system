# Plan: merge the two Rohit records, move the 52 photos to storage

Written 2026-12-14, from the live data check (`docs/DATA_HEALTH_CHECK.md`).

**Status:** code fixes A2 and B1 are done (see `docs/CHANGELOG.md`), together with a question
when a bill is saved with no mechanic. The data steps (A3, B2) are not done yet.

## Part A: Rohit counted twice

### What the check found

There are two mechanic records named Rohit. 101 jobs count both of them, so Rohit is counted
twice and everyone else's share looks smaller.

### Cause: a bug, not staff

A job stores its mechanics twice: by id (`mechIds`, `mechanicIds`, `mechId`) and by name
(`mech`, `mechanicNames`, ...). `resolveJobMechanicIds` (`js/jobs.js`) adds both together, and a
name becomes an id through `findMechanicByIdOrName` (`js/data.js`). That function returns the
**first** mechanic with that name, and it does not skip deleted mechanics.

So a job saved with the second Rohit carries the id of Rohit 2 and the name "Rohit". The
name then resolves to Rohit 1, and the job counts both. Staff most likely tapped one Rohit.
The same will happen to any two mechanics who share a name.

Other records hold a mechanic too: income entries of kind `regular_income` have their own
`mechId` and `mechName` (`js/expenses.js`), and the Mechanics page counts them.

### Steps

1. **Ask the owner whether both records are the same person.** The rest of Part A depends on
   the answer.
2. **Fix the code** (shared `js/`, so both UIs get it; no HTML change):
   - In `resolveJobMechanicIds`, when the job has mechanic ids, a name adds a mechanic only
     if none of those ids already belongs to a mechanic with that name. Names stay the
     fallback for old records that have no ids.
   - In `findMechanicByIdOrName`, match names against live mechanics first, and fall back to
     deleted ones only when no live mechanic has that name.
   - Add cases to `tools/jobcard-regression-test.js`:
     - two mechanics with the same name, and a job with one id: it counts once;
     - a job with a name but no id: it still resolves;
     - a deleted duplicate is never matched over a live one.
   - Run `node scripts/check-ui-parity.mjs` and the regression test, then deploy and reopen
     the phones.

   This step alone stops the double count, for Rohit and for any duplicate name later.
3. **If it is one person, merge the data.** Do this only after step 2 is live on every
   phone. An old build would match the name "Rohit" to whichever record comes first, and that
   can be the deleted one.
   - The owner signs in to the live app in the browser pane and downloads a backup first
     (Admin → **Download Backup**).
   - Run a **dry run** in the page. It counts the live jobs and income entries that hold Rohit 2.
   - Remap Rohit 2 to Rohit 1:
     - on jobs, through `setJobMechanics(job, ids)` (it rewrites every copy of the field);
     - on income entries, set `mechId` and `mechName`.
     - Set `updatedAt` on each changed record.
     - Save in batches of 25 with `saveAll({ domain, changed })`. The sync pipeline is the slow
       part, so batches keep the app responsive.
   - Delete Rohit 2: set `deletedAt` on the mechanic record. After the remap no open job holds
     Rohit 2, so the app's own delete rule is met.
4. **If they are two people**, rename one in Admin → Mechanics (for example "Rohit S"). After
   step 2 no data needs to change.
5. **Check the result.** Re-run the data check: "Rohit in the app twice" should be gone and
   nothing should count both. Mechanics → Rohit's job count should equal the jobs that name
   either record, counted once.

## Part B: 52 photos stored inside records

### What the check found

52 photos (13.8 MB) are stored in the records as text (`data:` URLs) instead of in the
`job-photos` storage bucket. The latest is from 5 Nov. They still display, but every sync
and every phone carries them.

### Cause

`js/shell.js` (the photo upload loop): when `uploadPhotoToCloud` throws, or the phone is not
signed in, the photo is quietly saved with `blobToDataUrl`. Staff see nothing. So this can
happen again.

### Steps

1. **Fix the code** (shared `js/`):
   - When the fallback is used, show a toast: "Photo saved on this phone only. It will
     upload when you are back online." Keep the photo, so offline use loses nothing.
   - Add a small retry on this device. When the app starts or sync comes back online, take
     the records this device saved with `data:` photos, upload each one with
     `uploadPhotoToCloud`, swap the text for the storage URL, and save.

     Limit the retry to records this device saved: keep a local list of record ids. That way
     several phones don't upload the same photo.
   - Ship this in the same deploy as Part A, step 2.
2. **Move the 52 existing photos once.** Do it in the same signed-in sitting as Part A, step 3.
   - Download a backup first.
   - Run a **dry run** that counts the `data:` photos by record and their size. It looks at:
     - jobs: `photos`, `invoicePhotos`, `photo`, `invoicePhoto`;
     - stock: `photos`, `photo`;
     - expenses: `receipts`, `receipt`.
   - For each one, turn the text into a Blob and upload it with
     `uploadPhotoToCloud(file, { kind, recordId })`.

     The same photo is often in both `photos` and `invoicePhotos`, because Quick Invoice saves
     it twice. Replace every copy of that exact string in the record with the one new URL.
   - Set `updatedAt` and save in batches of 25.
3. **Check the result.** Re-run the data check with `--photos`: there should be 0 data URLs,
   and every new link should return 200.

## Order and what it needs

| Step | Needs |
| --- | --- |
| Is it one Rohit? | Answer from the owner |
| Code fixes A2 + B1, tests, parity check | Nothing; local work |
| Deploy, then reopen every phone | Go-ahead to deploy |
| A3 merge + B2 photo move, one sitting of about 20 minutes | Owner signs in to the live app in the browser pane; go-ahead to change live data; a backup first |
| Data check again; update the dashboard's fix list | Nothing |

Undo: both data steps only change records that the dry run lists. The backup taken just
before can restore them (Admin → **Restore Backup**). The uploaded photo files are new
files, so nothing in storage is overwritten.
