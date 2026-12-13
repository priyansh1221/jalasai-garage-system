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
