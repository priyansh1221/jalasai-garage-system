# Things to check after the December 2026 deploy

Build `jalasai-1797216349`, deployed 2026-12-14 from `bill-items` (062bed3).
This deploy also put live three earlier changes that had not been deployed:
the item-wise digital bill (ecd5d17), hiding Money Manager import rows from the
board (d589aeb) and the New UI catch-up (bc7e27d).

Tick each box on a real phone. If anything fails, note the phone, the screen and the
job, and stop using that feature until it is looked at.

## 1. First, on every phone (before anyone uses the new lane)

- [ ] Close the app fully (swipe it away) and open it again.
- [ ] In New Job Card, the lane chips include **VCU / Charger**. If a phone does not
      show it, close and reopen once more. Do not save VCU / Charger jobs from a phone
      that does not show the chip: it will reset them to Unsorted.

## 2. The client's four points

- [ ] **VCU / Charger lane:** make a test job in that lane. It shows under VCU / Charger
      on the board, in the lane filter, and in the card's lane dropdown, on a second phone too.
- [ ] **Several mechanics:** pick two mechanics on a job card. Both chips stay highlighted.
      Mark it Done: the same two are already selected there. Remove one, save, reopen:
      only one is left, and it stays gone after the other phone syncs.
- [ ] **New job card starts empty:** save a job, then tap New Job Card. Every field is
      blank (name, phone, vehicle, complaint, lane, mechanics, photos).
- [ ] **Edit keeps the data:** open Edit on that job. Every field is filled in. Change only
      the complaint and save. Nothing else changed.

## 3. Other fixes to spot-check

- [ ] Edit a **finished** job and save: it stays Done (does not jump back to In Shop).
- [ ] Mark Done: the payment method shows Cash or UPI, never "advance".
- [ ] New job with an existing customer's phone but a different name: the existing
      customer's name is **not** changed, and the job appears in that customer's history.
- [ ] Add a photo and close the job card before the upload finishes, then open a new
      job card: the photo does not appear on the new card.
- [ ] New UI → Reports: the **By Date**, **Custom** and **Filter** buttons open and change
      the report. The red unpaid-dues badge and the System Health card are there.

## 3b. Quick Invoice udhaar question (build jalasai-1797234509)

- [ ] Quick Invoice with **Paid ₹** left empty: Save asks "Save this bill as udhaar / baki?".
      Cancel leaves the form open with the cursor in Paid; OK saves it fully owed.
- [ ] Typing 0 in Paid saves without the question.

## 3c. Mechanic and photo fixes (build jalasai-1797236673)

- [ ] Quick Invoice or Mark Done with no mechanic tapped: Save asks "No mechanic picked".
      Cancel leaves the form open. Edit Invoice does not ask.
- [ ] Reports → mechanics: a bill for one Rohit counts once, not for both Rohits.
- [ ] Turn the phone's internet off, add a photo to a job: the app says "Photo saved on this
      phone only". Turn the internet on: within a minute the photo uploads by itself.

## 4. Changes from the earlier commits now live

- [ ] **Item-wise bill:** on an invoice, add item rows; price suggestions appear; the
      bill-book print shows the rows and the right total.
- [ ] Money Manager import rows (income / expense imports) no longer show on the job board.
- [ ] The New UI has the same buttons and screens as the old UI.

## 5. After one day

- [ ] Totals for today in Reports match the cash and UPI actually taken.
- [ ] No job that was put in VCU / Charger has fallen back to Unsorted.
- [ ] Sync on each phone shows the newest invoice (Sync Now finishes in a few seconds).

## Not part of this deploy (still open)

- Reports ignore a payment that was lowered later (negative entries).
- New UI report filters by mechanic / payment / category.
- Photo storage is public: anyone with a photo link can open it.
- Edit Job on a finished job shows Labour / Parts, not the invoice total.
