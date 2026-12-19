# Sheet Setup Script

*Draft v0.1, 2026-11-29. Agreed with the owner [Decided].*

The sheet structure is built by **Logbook > Set up / upgrade sheet**. The structure itself is defined in [`src/Schema.js`](../../src/Schema.js): tabs, table columns, the Pilot tab, settings and lists. The builder is [`src/Setup.js`](../../src/Setup.js).

## What a run does

1. **Backup.** If the Flights tab has at least one flight, the whole spreadsheet is copied first, named "<sheet name> backup YYYY-MM-DD HHMM". The copy goes into a "Logbook backups" subfolder in the same Drive folder as the spreadsheet. If that folder can't be used (for example a folder shared without edit rights), it goes to "Logbook backups" in My Drive, and the popup says so.
2. **Tabs.** Missing tabs are created. Tabs are put in the planned order; tabs the script doesn't know go after them. An empty "Sheet1" from a new spreadsheet is removed.
3. **Columns.** Missing columns in the table tabs (Flights, Aircraft, Aircraft Types, Airports, Operators, Checkouts, Expenses, Certifications) are inserted after the previous defined column. Missing Pilot fields and sections are added (see below). The script does this for all tabs first, then applies formats and formulas, because the tabs refer to each other.
4. **Re-applied every time:** header text, header colours and notes, number formats, dropdowns, validation, column widths, frozen rows and columns, protection, and the highlight for the Check column.
5. **Summary.** A popup lists what was added.

**Speed.** Every call to Google takes a moment, so the setup writes neighbouring columns together (headers, notes, colours, validation, widths) and groups number formats, looks up the named ranges once, finds all tabs with one search, and skips the slow search for column tags when the saved layout still matches a table's header row (the same check the typing script makes).

**Temporary Google errors.** Google sometimes answers a call with a temporary error (for example "Service Spreadsheets failed while accessing document"). Every setup step can safely be run again, so a failed step is repeated up to three times, after a short wait, and the popup says which step was repeated. Any other error stops the setup, and running it again is always safe. A run takes roughly a minute or two; the self-test lists how long each step took.

## What a run never does

- Delete a tab, column or row that holds data.
- Change a cell you typed. Settings values are only written when the setting is new.
- Touch columns, conditional formatting or protections it didn't create.

The `Lists` tab is the exception: it belongs to the script and is rewritten on every run.

## How the script finds things

Every tab and every table column carries an invisible tag (Google Sheets "developer metadata") with a stable key, for example `flights` or `date`. The tag moves with the column. So you can rename a tab, move columns, insert your own columns or rename a header, and the script still finds everything. On the next run, headers are set back to the names in `Schema.js`.

The tags are visible to any script of the document ("document" visibility), not only to this script project. A copy of the spreadsheet (a backup, or File > Make a copy) gets its own copy of the script, and it must still see the tags; otherwise its setup would add every column again. Older tags are switched over on the next run.

Keys never change once a sheet uses them. To rename something, change its header or name in `Schema.js`, not its key.

## Calculated columns

`Total` (flight time: the sum of the 12 SE and ME time columns), `Total cost`, `Total cost (main)` and `Check` in Flights, `Amount (main)` in Expenses, `Expiry` and `Check` in Certifications, and the statistics columns in Aircraft, Aircraft Types and Airports, each have one formula in the header cell that fills the whole column. Sorting or adding rows can't break them. Their cells are protected with a warning, because typing into them breaks the formula.

## Summary tab

Built by the setup, but only rows 1, 2 and the year rows. Row 3 ("Previous logbook totals") is typed by the owner and never touched. Row 2 and the year rows are single array formulas (`MAP`), protected with a warning. The tab lists up to 40 years. Details in [records.md](records.md).

## Check column

Shows problems in a row, highlighted in red. Empty means the row is fine.

| Message | When |
|---|---|
| No flight time. | No time in the single- or multi-engine columns, and no simulator or ground training time either. |
| Cross-country more than Total. | |
| Instrument time more than Total. | IMC plus hood is more than Total. |
| Night take-off or landing without night time. | |
| No landings. | Total is more than 0 but there are no day or night landings. |
| Date in the future. | |
| You are named as PIC but only dual time is logged. | The PIC name is the default pilot from Settings (SELF), the flight has dual time and no PIC time. The name is filled in on every new row, so this usually means the hours are in the wrong columns (and the 5-year recency would miss the flight). |

## Certifications Check column

| Message | When |
|---|---|
| Kind missing. | A date without a Kind. |
| No date. | A Kind without a date. |
| Date in the future. | The date is after today. |
| Option missing. | Recurrent training without the option (a) to (g). |
| Date of birth missing in the Pilot tab. | A medical without a printed expiry, so the expiry can't be calculated. |
| Medical category missing. | A medical without a category. |

**Medical expiry.** The printed expiry wins if it is typed in. Otherwise the expiry for private pilot licence privileges: 60 months if under 40 on the exam date, 24 months if 40 or older, ending on the last day of the exam month (CAR 404.04 (6) and (7), see [regulations.md](regulations.md)).

## Pilot tab

The Pilot tab isn't a single table. On top is a block of single fields (surname, given names, date of birth, notes). Below it are the sections (address history and logbook history), one under the other, each with a title row and a header row. Rows can be inserted or deleted inside a section.

The hidden column A holds markers (`#details`, `#addresses`, `#addresses.columns`, and the field keys) that the script finds the blocks by. Each field value is a named range `Pilot_<key>`, for example `Pilot_dateOfBirth`; each section's data is a named range `Pilot_<section>`.

Each section starts with one empty row for the first entry; there are no reserved rows. **When you fill in the last row of a section, the typing script adds a new empty row below it**, with the same formats and dropdowns, and extends the section's named range. So there is always one empty row ready. The last section (logbook history) has all the rows of the tab below it and needs nothing. Rows are never removed. A missing field is inserted below the previous field; a missing section is added at the bottom. Section columns are found by position, so **new section columns may only be added at the end of a section's column list in `Schema.js`**.

## Protection

The setup reads the existing `logbook:` protections once, keeps those that already match (same sheet, range and description, warning only), creates the missing ones and removes the rest at the end (step "protection cleanup"). This is much faster than removing and recreating every protection. The self-test report lists the time spent inside the steps (`profiled_` labels), and the re-run test checks that protections are the same before and after.

All protections are warnings only: you can still edit after confirming. Protected: the ID, Main currency and calculated Flights columns, the labels and notes on the Settings tab, and the whole Lists tab.

## Costs tab

Built by the setup, but only rows 1 to 6 are yours to edit: the three inputs in B3:B5 (display currency, from, to). Their defaults are written when the tab is created and never again. The blocks from row 7 are rewritten on every run, side by side, each one filled downward by one `LOGBOOK_COSTS` custom function ([`src/Costs.js`](../../src/Costs.js) has the rules). Details and decisions in [dashboard.md](dashboard.md).

## Purge all entries

**Logbook > Developer > Purge all entries...** ([`src/Purge.js`](../../src/Purge.js)) empties every entry so the logbook is ready for an import or a fresh start: Flights, Aircraft, Aircraft Types, Airports, Operators, Checkouts, Expenses, Certifications, the Pilot tab (personal details included) and the "Previous logbook totals" row of Summary. It saves a backup copy first, in the "Logbook backups" folder next to the spreadsheet, and asks you to type `PURGE`.

It keeps the structure (tabs, headers, calculated columns, dropdowns, protection), the Settings, the Costs inputs and the Lists. It also forgets what the typing script added once (for example the single-engine land class rating), and runs the setup again so dropdowns narrowed by the typing script are reset. The self-test checks all of this on its throwaway spreadsheet.

## Backup and restore

**Logbook > Backup** ([`src/Backup.js`](../../src/Backup.js) for the format and the checks, [`src/BackupSheet.js`](../../src/BackupSheet.js) for the sheet, Drive and dialogs) has three items: export now, restore from backup, and automatic backups (weekly or monthly, newest 10 of this logbook kept). Every backup file is named "Logbook [automatic ]backup <date time> (<spreadsheet name>).zip" and gets the Drive description "ca-pilot-logbook backup of spreadsheet <ID>". The pruning (`automaticBackupsToDelete_`) deletes only files that have an automatic backup name AND this spreadsheet's ID in the description, so backups of another logbook in the same folder, backups made by hand and backups from before 1.0.1 (no description) are never deleted (code review of 1.0.0, finding 1). A backup is a ZIP with one CSV per table, the Pilot tab, Settings, Print Settings, Costs inputs, the previous totals and `backup-info.csv` (format version, structure version, release version, row counts). Settings, Print Settings and Costs inputs keep a row with an empty value (`BACKUP_KEEP_BLANK_FILES`), so a setting cleared on purpose comes back blank (except the main currency, which is never valid blank: `RESTORE_NEVER_BLANK_SETTINGS`); a row that is missing (a backup from before 1.0.1, or a setting added later) keeps the template's default (code review of 1.0.0, finding 10).

A restore reads and checks the whole ZIP first, refuses a logbook that already has entries, writes column by column found by key (so a moved column doesn't matter), and runs the setup at the end. Columns are matched by key: new columns stay empty, unknown ones are skipped and listed. A file the info lists with rows but that is missing from the ZIP stops the restore (code review of 1.0.0, finding 6). Before it writes anything, the restore makes room in the Pilot sections (`pilotSectionRoom_`): a new template has one entry row in the address history, and a backup with two addresses used to stop half way (finding 4). The self-test part "Backup and restore" shrinks every Pilot section to one row after its purge, so the restore has to make room in each.

**Old backups keep restoring.** A release that is not a new MAJOR version must restore every backup of an earlier release of the same MAJOR version (developer guide, section 13). Change what a backup holds only by adding. `BACKUP_FORMAT_VERSION` changes only with a new MAJOR version.

## Language proficiency moved to Certifications

Structure version 14: the aviation language proficiency records are no longer a section of the Pilot tab. They are Certifications rows of kind **Language proficiency** (Type = the language, Level, Issued by, examiner, date), so there can be several, in other languages or from other countries. The first setup run after this change copies the rows of the old section to Certifications once, removes the section from the Pilot tab (and its named range), and says so in the popup. Nothing else about the Pilot tab changes. The copy runs after the dropdowns are renewed (the step "migrate rows"): a dropdown keeps the cells of its list from when it was made, so an old Kind dropdown rejects "Language proficiency" until then. The self-test rebuilds this old shape (a language section in the Pilot tab and an old Kind dropdown) before its second setup run and checks the upgrade.

## Total (flight time)

Total in Flights is calculated, not typed (structure version 10): the sum of all single- and multi-engine time columns, rounded to 0.1. You enter the time once, in Dual, PIC and Co-pilot. The first setup run after this change removes the typed Total values, because they would block the formula. It makes the usual backup first, and the popup lists the rows where the typed Total differed from the sum of the time columns.

## Versions

The structure version (`SCHEMA_VERSION` in `Schema.js`) is stored in the spreadsheet's document properties. As long as the owner has no irreplaceable data in the sheet, structure changes don't need upgrade steps. Once real data is in, every change that renames or moves data gets an upgrade step for its version.

## Tests

The pure parts (formulas, schema checks, the dashboard status rules) are tested with Node's built-in test runner, no extra library:

```sh
node --test
```

The tests live in `tests/`, outside `src/`, so they are never pushed to the sheet.

**Self-test in the sheet.** **Logbook > Developer > Run self-test** ([`src/SelfTest.js`](../../src/SelfTest.js)) tests what Node can't. It creates a throwaway spreadsheet in a new folder of its own, "ca-pilot-logbook self-test folder <date time>", next to the logbook (in My Drive if the logbook's folder can't be used), and, on it:

1. runs the setup on the empty spreadsheet and checks tabs, columns, named ranges and the saved layout;
2. types test rows by calling the typing script, and checks IDs, defaults, capitals, the new Aircraft, Aircraft Types, Airports and Operators rows, the copied checkout, the currency and rate, and what Sheets calculated (Check messages, costs, medical expiry, statistics, Dashboard totals, the Summary and its previous logbook totals, the recent activity);
3. feeds the cell values through the Dashboard rules, the same code the `LOGBOOK_STATUS` and `LOGBOOK_NIGHT_RATING` cells run;
4. runs the setup again and checks that no value changed, then moves a column and checks that the typing script and the setup follow it.

It also checks that the open spreadsheet's own layout was not touched. It runs the setup twice (on the empty spreadsheet, and again after a column was moved); the purge part skips its own setup run, because the setup is tested on its own. It runs in a small dialog that starts each part separately, so each part has its own 6-minute script limit, and shows how long each part took. On success the throwaway spreadsheet and its folder go to the trash; on a failure they are kept and the report links to the spreadsheet. Everything the test saves ("Logbook backups", "Logbook printouts", the copies the setup makes) lands in that folder, never beside the files of a real logbook. The backup part prunes old automatic backups, which deletes files, so it checks first that the backup folder is inside the throwaway folder, and skips the pruning (and fails that check) if it is not. Reason: the code review of 1.0.0 (#39, finding 1) found that the test used to prune the folder beside the logbook, and so deleted all but one of the real automatic backups. Not covered: the `LOGBOOK_STATUS` cell itself (a custom function only works in its own spreadsheet), and how things look. If GOOGLEFINANCE has no rate yet in the new spreadsheet, the rate check becomes a warning instead of a failure.

**Choosing what to run.** The dialog opens with quick choices instead of starting everything: Everything (before a merge, about 13 minutes), Printout (about 6), Setup and upgrade (about 7), Typing script (about 4), Records and Dashboard rules, and Purge. You can also tick parts yourself. Every part says which parts it needs (they fill the throwaway spreadsheet with the data it works on), and those are added automatically and run first, so a partial run is still valid. The report of a partial run starts with "PARTIAL RUN" and lists what was not run; run Everything before a merge. The parts, their needs and their time estimates are in `selfTestParts_` (update an estimate when a report shows a big change); `tests/selftest.test.js` checks that every need comes earlier in the list, that Everything runs every part, and that the dialog's script compiles.

**When to run what.** Run the part for what you changed after every `clasp push` that changes the setup, the typing script, a formula or the printout's Google code (Print.js). Changes to pure code (rules, the layout, the print logic) are covered by `node --test` and need no self-test.

## Dashboard and custom functions

The `Dashboard` tab is rewritten on every run, like `Lists`. The totals come from the `Summary` tab, the recent activity is plain formulas, and the night rating progress comes from `LOGBOOK_NIGHT_RATING`. The cost block comes from `LOGBOOK_COSTS`. The status lines come from the custom function `LOGBOOK_STATUS` ([`src/CustomFunctions.js`](../../src/CustomFunctions.js)), which hands the tab values to the pure rules in [`src/Status.js`](../../src/Status.js).

- A custom function is used in a cell like a formula. Google Sheets recalculates it when one of its input ranges changes. `TODAY()` is one of its inputs, so it also updates every day. A large logbook may show "Loading..." for a moment.
- It receives the cell values only, not the tags, so it gets each tab from row 1 and finds columns by header text. The setup script sets those headers. If one is missing (for example a renamed header before the next run), the Dashboard shows one "Check data" line saying to run the setup.
- Dates are turned into day numbers in the spreadsheet's time zone, so time zones never shift a date.

## Typing script

[`src/OnEdit.js`](../../src/OnEdit.js) reacts when you type or paste in the table tabs. It is a Google Sheets "simple trigger": it runs for edits made by a person, not for changes made by scripts. A future CSV import has to do the same steps itself.

In **Flights**, for every edited row that isn't empty:

| What | Rule |
|---|---|
| New row | Gets the next ID. Empty fields get defaults: PIC from Settings ("SELF"), From and To from the home airport (if set), Rules VFR. |
| Capitals | Registration, Type, From, Via and To are written in capitals. Via is split at spaces, commas, semicolons or slashes and saved with spaces. |
| Aircraft | A new registration is added to `Aircraft`. If Type is empty, it is filled in from the Aircraft row. If you type a registration (and not the type) and the Aircraft row has another type, the type is replaced, with a note. If the Aircraft row has no type yet, it gets the flight's type. |
| Registration dropdown | When the Type or the Registration of a row is edited, that row's Registration dropdown offers only the aircraft of that type (plus aircraft whose type isn't known yet). Any registration can still be typed. Without a type, all registrations are offered again. Skipped for pastes of more than 10 rows, to stay fast. A setup run resets the dropdowns to the full list. |
| Aircraft Types | A new type is added to `Aircraft Types`. |
| Airports | New identifiers from From, Via and To are added to `Airports`. |
| Costs | When the first cost is entered: Currency is set to the main currency if empty, Main currency is frozen, and Rate is set (1 for the same currency, otherwise today's rate). Changing Currency looks up today's rate again. Otherwise Rate never changes. |

In **Certifications**, a new Licence row with the type "Private pilot licence", a date and the category Aeroplane (or none) also adds a row Rating / Aircraft class rating / Aeroplane / Single-engine land with the same date, licence number, examiner, their licence number and scan link, because the single-engine land class rating comes with the PPL flight test. This happens **once**: the script remembers it in the spreadsheet file (the tag `logbook.autoAdded`), so a row you delete never comes back. Nothing is added for a helicopter licence or when a single-engine land class rating is already recorded. Later changes to the licence row don't change the class rating row.

In **Expenses**, a new row gets the next ID, and the amount gets Currency, Main currency and Rate with the same rules as flight costs.

In the other table tabs, the key columns are written in capitals. In **Aircraft**, a new type is added to `Aircraft Types` and a new operator to `Operators`. In **Checkouts**, the same, and the checkout date, check pilot and licence number are copied to the type's row in `Aircraft Types`, but only into empty cells. Operator names keep the capitals you type.

**Exchange rates.** The `Lists` tab has a live rates column: each currency's rate to the main currency, from Google's `GOOGLEFINANCE`. The typing script copies today's value into the row, where it stays fixed. If no rate is available, a message asks you to type it in. For a row frozen against an older main currency, the script calculates the cross rate from the same table.

**Speed.** The setup script saves the tab and column positions in the spreadsheet file (an invisible tag on the file, `logbook.layout`, next to `logbook.schemaVersion`). The typing script checks them against the header row and searches the tags again only if a column was moved.
