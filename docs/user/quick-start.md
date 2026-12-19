# Quick Start

*Ten minutes from an empty Google Sheet to your first logged flight. Details for every step are in the [user manual](manual.md).*

> The first tab, **About**, says what this logbook is and that you are responsible for your records and your currency. Read it first.

## 1. Install

1. **Open the [blank template](https://docs.google.com/spreadsheets/d/1P8rjdwit78zzFAmSXrvLV_UcXRVXbJv1daLlDciHMrs/copy) and click Make a copy.** The copy is yours, and it already has the script. (No template? Create a new Google Sheet and add the script files from the `src/` folder of this repository: manual, [section 2.1](manual.md#21-get-the-sheet).)
2. Open your copy. Click **Logbook > Set up / upgrade sheet** and allow the script when Google asks. Google may say it "hasn't verified this app": that is expected, see the **About** tab (Advanced, Go to the logbook, Allow). Wait for the popup.
3. **File > Settings:** check that the time zone is where you live.

## 2. Tell the logbook about you

| Tab | Fill in |
|---|---|
| **Settings** (column C) | Main currency, home airport, the rating you are working towards. Keep the default pilot name `SELF`. |
| **Pilot** | Surname, given names, **date of birth** (needed for the medical expiry). |
| **Certifications** | One row each: your **Licence** or **Permit** (with Category), your **Medical** (with Medical category and exam date), **PSTAR** and any **Flight review**, **Recurrent training** or **Rating**. A private pilot licence adds its single-engine land class rating by itself. |
| **Operators** | The school or club you rent from, with its rental currency rule in days (for example 60 and a 14-day warning). |
| **Checkouts** | One row per type you are checked out on: operator, type, date. |

## 3. Log a flight

In **Flights**, type the date in the first empty row. The ID, PIC (`SELF`), From and To (home airport) and Rules (`VFR`) fill themselves in. Then:

1. **Registration.** A new one is added to the Aircraft tab; a known one fills in the Type.
2. **The time, once**, in the right cell: single-engine or multi-engine, day or night, **Dual**, **PIC** or **Co-pilot**. Total adds it up. Never type into Total.
3. **Take-offs and landings**, day and night, as four counts.
4. Cross-country and instrument time, if any, **in addition** to the time above.
5. Costs from the bill, if you like. Currency and rate fill themselves in.

If the **Check** column at the far right shows a red message, something doesn't add up.

## 4. One more thing after the first flight

Open **Aircraft** and set the **Class** of the aircraft (for example Single-engine land). The passenger currency needs it.

## 5. Read the Dashboard

Green is current, yellow expires soon or needs data, red is expired or missing, grey doesn't apply. The totals are on the left, the status lines on the right. The Dashboard is a help, not a legal check: you remain responsible for your currency.

## 6. Keep it safe

- **File > Make a copy** now and then, and **File > Download > Microsoft Excel** for an offline copy.
- **File > Version history** undoes mistakes.
- The last tab, **Licence**, says in a few lines what you may do with your copy: use it, change it and share it, with no warranty. Your entries are yours.
- **Logbook > Backup > Automatic backups...** saves a ZIP of all your entries in the **Logbook backups** folder every week or month. **Export backup now** does it on demand, and **Restore from backup...** brings it back into an empty logbook.
- The setup saves a backup in the **Logbook backups** folder before it changes a sheet with flights.

## Coming from another logbook?

Either type the totals of your old logbook into row 3 of the **Summary** tab, or import every old flight ([manual, section 19](manual.md#19-importing-flights-from-another-logbook-for-claude-and-other-llms)). An LLM such as Claude can do the import with the rules in that section.
