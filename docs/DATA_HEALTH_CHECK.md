# Data health check

`scripts/data-health-check.mjs` reads a backup file (Admin → **Download Backup**) and
runs the app's own `js/` code on it, so live jobs, totals, dues, payments and mechanics
are counted exactly as the app counts them.

```
node scripts/data-health-check.mjs ~/Downloads/jalasai-backup-YYYY-MM-DD.json --photos --out local-reports/data-check-YYYY-MM-DD.md
```

- `--photos` also tests every photo link (HEAD request, nothing downloaded). Takes a
  minute or two for ~3,000 files.
- `--out` writes the report to a file. **Keep reports in `local-reports/`** (git-ignored):
  they hold customer and money data and this repo is public.
- Exit code 2 means at least one high-severity problem was found.

The report has three parts:

1. **Business**: job cards, invoices, invoiced and collected amounts and expenses per month;
   payment methods; mechanic split; lanes; top vehicles; how long after the bill date
   invoices reach the app; invoices with no mechanic; repeat customers; weekdays; money owed;
   stock.
2. **Data problems**, by severity, each with a count, a few example ids and what to do:
   duplicate invoice numbers, payment history mismatches, overpaid invoices, mechanic copies
   that disagree, raw ids in the mechanic name, missing or deleted customers, duplicate phones,
   old open job cards, negative stock, and more.
3. **Photos**: where they are stored, photos kept inside records (data URLs), photos shared
   between different jobs, coverage, the public bucket, and (with `--photos`) broken links
   and sizes.

Suggested rhythm: download a backup and run the check once a month, and after any large
import or cleanup.

## Checking the live data without a backup

The public (anon) key reads nothing from the live tables, because row-level security allows
signed-in staff only. To check live data, the owner signs in to the app in a browser
themselves; the check then reads every table **read-only** through that session. This was
done on 2026-12-14.

1. Open the live app and sign in (the owner types the password).
2. In the page, read each table with the app's own client and record builder
   (`cloudClient`, `SHADOW_PULL_TABLES`, `shadowRowToRecord`). Page by `id`
   (`order('id')` with `.gt('id', last)`), 125 rows at a time for `garage_jobs`. Sorting by
   `source_updated_at` with offsets times out on the jobs table. Skip rows with `deleted_at`.
3. Save each table to disk as soon as it is read: the page can reload by itself during a
   long read. A small local receiver on `http://localhost` works from the live page
   (`127.0.0.1` is blocked).
4. Put the tables together as one backup-shaped JSON file
   (`{meta, customers, mechanics, jobs, stock, expenses, incomeEntries}`) and run the script
   above on it.
5. Delete the copy when finished: it holds every customer's details.

### Reading the bill photos

Invoice photos are pictures of the paper bill. Staff write **"Done Paytm 2000/-"** (or Done,
Paid, a tick) when paid, and **બાકી (baki)** when the bill is on credit. So a photo can
settle what the record cannot:

- Bill against record: book number, total, discount and vehicle on the photo against the
  typed invoice. Use this to find dropped zeros, ₹0 totals and the same bill typed twice.
- Payment marks: for invoices that show nothing paid, a "Done" mark means a payment was not
  entered, and "baki" means the money really is owed.

Have every mismatch read a second time by someone else before anyone corrects a record.
The 2026-12-14 results are in `local-reports/INSIGHTS-LIVE-2026-12-14.md` (not in git).
