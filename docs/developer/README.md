# Developer Guide

*Version 0.1, 2026-11-30. How the logbook works inside, why it is built this way, and how to change it safely. For using the logbook, see the [user manual](../user/manual.md).*

## 1. The idea in one paragraph

The logbook is a native Google Sheet with a container-bound Apps Script. Its whole structure (tabs, headers, dropdowns, validation, named ranges, formulas, formats, protection) is **code in this repository**: [`src/Schema.js`](../../src/Schema.js) describes it, and [`src/Setup.js`](../../src/Setup.js) builds it, from **Logbook > Set up / upgrade sheet**. The setup is idempotent: run it on an empty spreadsheet and you get a blank logbook; run it on a logbook with years of flights and it adds what is missing without touching the data. Everything the sheet calculates is either a formula the setup writes, or a pure JavaScript rule that runs as a custom function and is tested with Node.

## 2. Repository layout

| Path | What |
|---|---|
| `src/` | The Apps Script project. Pushed to the sheet with clasp. Plain `.js` files, V8 runtime, no build step. |
| `src/appsscript.json` | The manifest (runtime V8, no Apps Script libraries). |
| `src/vendor/` | Third-party code: pdf-lib 1.17.1, unchanged, with its licence and a README. |
| `tests/` | Node tests (`node --test`). Never pushed to the sheet. |
| `docs/user/` | [Quick start](../user/quick-start.md) and [user manual](../user/manual.md). |
| `docs/developer/` | This guide, the [clasp setup](clasp-setup.md), how the [blank template](template.md) is made, the [self-test from GitHub](self-test-ci.md), and the design records (section 12). |
| `CLAUDE.md` | Working rules for Claude Code sessions on this repo. |
| `clasp.example.json` | Template for `.clasp.json`, which is ignored by git. |
| `scripts/` | Helper scripts: `check-personal-data.sh`, which CI runs on every pull request. |
| `.github/workflows/` | GitHub Actions: the tests and the personal data check. |

## 3. The source files

Apps Script puts all files into one global scope, so a function in one file can call any function in another. Top-level code runs at load time, in file order, so **no file may use another file's constants at load time** (inside functions is fine). The Node loader ([`tests/load.js`](../../tests/load.js)) loads the files the same way, sorted by name, and `schema.test.js` has a test that no file uses another at load time.

| File | Role | Uses Google services |
|---|---|---|
| `Schema.js` | The structure: `TABS`, `BUILD_ORDER`, the column lists of every table (`FLIGHT_COLUMNS` and the others, collected in `TABLES`), `PILOT_FIELDS` and `PILOT_SECTIONS`, `SETTINGS`, `LISTS`, the Dashboard totals, `COSTS_BLOCKS`, `SCHEMA_VERSION`. | No |
| `Formulas.js` | Builds the formula strings: calculated columns (`tableFormulas_`), validation, Summary, recent activity, live rates. | No |
| `Status.js` | Dashboard rules: date helpers (day numbers), medical, 5-year recency, recurrent training, passengers, IFR, rental currency, night rating progress. | No |
| `Costs.js` | Cost rules for the Costs tab and the Dashboard cost block. | No |
| `About.js` | The text of the About tab (disclaimer, how to start, links) as data, and the reminder line of the Dashboard. | No |
| `Licence.js` | The text of the Licence tab: a summary, the licence text (same as `LICENSE`) and the notices of the vendored libraries, as data. | No |
| `Charts.js` | The numbers behind the Charts tab: hours and costs per month, take-offs and landings for passengers, and the rows of each data block. | No |
| `Logic.js` | Small pure helpers of the typing script and setup: exchange rate, ID counter, Via splitting, the automatic class rating, registration narrowing, Pilot section rows, `retry_`. | No |
| `CustomFunctions.js` | `LOGBOOK_STATUS`, `LOGBOOK_NIGHT_RATING`, `LOGBOOK_COSTS`: turn cell values into the input of the pure rules. | Session time zone only |
| `Setup.js` | `setupSheet` and `runSetup_`: the setup's steps, plus tabs, saved layout, file tags, named ranges, protection and backup. | Yes |
| `SetupTables.js` | The table tabs: finding and tagging columns, headers, formats, validation, widths, protection, the Check highlight. | Yes |
| `SetupPilot.js` | The Pilot tab: markers, fields block, sections. | Yes |
| `SetupPages.js` | Lists, Settings, Summary, Costs and Dashboard. | Yes |
| `Migrations.js` | Upgrades of existing data (Total column, language rows, address country). | Yes |
| `OnEdit.js` | The typing script (`onEdit` simple trigger). | Yes |
| `Backup.js` | The backup format: CSV writer and parser, cell rules, file list, building a backup from values, reading and checking one (`backupParse_`), file names and descriptions, which automatic backups of a logbook to delete. Format version `BACKUP_FORMAT_VERSION`. | No |
| `BackupSheet.js` | Logbook > Backup: reading the sheet into a snapshot, ZIP and Drive, the export, restore and automatic backup dialogs, the trigger, writing a restore. | Yes |
| `Purge.js` | Logbook > Developer > Purge all entries. | Yes |
| `SelfTest.js` | Logbook > Developer > Run self-test, on a throwaway spreadsheet. | Yes |
| `Template.js` | The blank template: `setupFromApi` (the setup without a popup, for the release workflow) and the template check (`templateProblems_`), also shown in the setup popup in the template. | Yes |
| `PrintFormats.js` | The printed layout as data: pages, columns, groups, widths (`printFormat_`). | No |
| `PrintLogic.js` | The printout's rules: settings with defaults, choosing entries, pages and totals, number and date formats, placeholders, text the PDF font can show, the sheets and their order, the print instructions. | No |
| `PrintRecordsText.js` | The reference texts (CAR 401.08, AIM 4.1 and its rounding table) with their sources and check date. | No |
| `PrintRecords.js` | The records as blocks (fields, table, signoff, list, text) from the Pilot, Certifications and Aircraft tabs, and the yearly summary rows. | No |
| `PrintRecordsLayout.js` | Where the blocks go: measuring, placing on pages, summary pages. | No |
| `PrintDraw.js` | Drawing with pdf-lib: header, grid, rows, totals, title page, flip test, and the whole book (`buildBook_`, `buildPrintout_`, `buildRecords_`). | pdf-lib only |
| `PrintDrawRecords.js` | Drawing the records pages and the summary spread. | pdf-lib only |
| `Print.js` | Logbook > Printing: reads the sheet, saves to Drive, shows the dialog. | Yes |
| `Menu.js` | `onOpen`: the Logbook menu. | Yes |

**The split is deliberate.** Everything that decides something (a rule, a formula, an ID, a rate) lives in a pure function that Node can test. The files that talk to Google only read cells, call those functions and write the result.

### 3.1 Coding conventions

- **Plain ES2015 for Apps Script V8:** `const` and `let`, `function` expressions rather than arrow functions, no classes, no modules, no build step. Files must run as they are in the script editor and in Node's `vm`.
- **A trailing underscore marks a private function** (`runSetup_`). Apps Script hides those from the Run menu, from `google.script.run` and from the cell autocomplete. Public are only the menu entries (`setupSheet`, `selfTest`, `purgeEntries`), the triggers (`onOpen`, `onEdit`), the functions the self-test dialog calls, and the custom functions, which are written in capitals (`LOGBOOK_STATUS`).
- **Keys, not positions.** Code refers to tabs and columns by their schema key (`map.registration`), never by a letter or number. Tab and column keys come from `Schema.js`; the shared key lists are built there too (`flightTimeKeys_`, `FLIGHT_COST_KEYS`).
- **Dates are day numbers** in the pure code (`Status.js` helpers). Only `cellDay_` turns a cell value into one.
- **Batch calls to Google.** Every `getRange`, `setValue` or `setNumberFormat` is a round trip of tens to hundreds of milliseconds. Read a block with one `getValues`, write neighbouring columns together (`columnRuns_`), group formats with `getRangeList`.
- **Every setup step can run twice.** It checks what exists before it adds anything, and only writes user cells when they are new.
- **Comments say why**, in plain English. Each file starts with a comment on what it is for; each function has a one-line summary, and the parameters when they aren't obvious. Rules from the CARs name their section.
- **Messages to the user** (popups, toasts, Check texts, Dashboard details) are full sentences that say what to do.

## 4. How the setup works

[`runSetup_(ss, options)`](../../src/Setup.js) runs in **two passes**, because tabs refer to each other (Flights' dropdowns read Aircraft, the Summary reads Flights, and so on):

1. **Backup** (only from the menu, and only if Flights has a flight): a copy of the file into "Logbook backups" next to it.
2. **Pass 1, existence.** Every tab in `BUILD_ORDER` exists and is tagged; every table column exists and is tagged. Missing columns are inserted after the previous defined column.
3. **Pass 2, content.** Lists, Settings, Pilot, migrations, then per table: headers, notes, colours, number formats, validation, widths, frozen panes, calculated columns, protection, Check highlight. Then Summary, Costs and Dashboard.
4. **Layout.** The tab and column positions are saved in the file, tabs are put in order, and the structure version is written.

Each step runs through `step()`, which times it and wraps it in `retry_` (three tries on errors that look temporary, for example "Service Spreadsheets failed while accessing document"). That is only safe because **every step can run twice**.

**What the setup never does:** delete a tab, column or row with data; change a cell the user typed (Settings values are written only when the setting is new; Costs inputs and Summary row 3 only when the tab is new); touch columns, conditional formats or protections it didn't create (its own protections carry the description prefix `logbook:`). The Lists and Dashboard tabs belong to the script and are rewritten every run.

### 4.1 Tags: how the script finds things

Every tab and every table column carries **developer metadata** with a stable key: `logbook.tab = flights`, `logbook.column = date`. Metadata moves with its column, so the user can rename tabs, move columns, insert their own columns or rename headers. Headers are set back to the schema on the next run.

- **Visibility is DOCUMENT**, not PROJECT: a copy of the file (backup, File > Make a copy) gets a new script project, and that one must still see the tags.
- **Keys never change** once a sheet uses them. Rename a header, not a key.
- **Searching metadata is slow** (seconds per table). So the setup saves the positions in the file (`logbook.layout`) and trusts them when the header row still matches; the typing script does the same check on every edit. Only a moved or renamed column triggers a search.

File-level metadata: `logbook.layout` (positions), `logbook.schemaVersion`, `logbook.autoAdded` (things the typing script added once, for example the class rating of a licence row, so a deleted row never comes back).

### 4.2 Calculated columns

A calculated column (`type: 'calc'`) has **one array formula in its header cell**: `={"Total"; ARRAYFORMULA(...)}`. It fills the whole column, survives sorting and new rows, and can't be half-copied. The cells below are protected with a warning. The formulas are built in `Formulas.js` from a `ref(tab, key)` function that turns a column key into a range like `'Flights'!L2:L`, so they follow moved columns.

The Summary and Costs blocks work the same way: Summary rows are single `MAP`/`LAMBDA` formulas, and each Costs block is one `LOGBOOK_COSTS` call that spills downward.

### 4.3 The Pilot tab

Not a table but blocks: single fields, then sections (address history, logbook history), each with a title row and a header row. The hidden column A holds markers (`#details`, `#addresses`, `#addresses.columns`, field keys); each field and section is a named range `Pilot_<key>`. Section columns are found by position, so **new section columns go at the end of a section's column list**. Each section has one empty entry row, and the typing script adds a new one below when the last row is filled.

### 4.4 Structure version and migrations

`SCHEMA_VERSION` is written to the file on every run. Most changes need no migration: a new column, setting, list value or tab is simply added. A change that **moves or reshapes existing data** needs a migration in `runSetup_`: in the `migrate` step if it must run before the formulas are written (typed values block an array formula), or in the `migrate rows` step if it writes into dropdown columns. A dropdown keeps the cells of its list from when it was made, so before the `apply` steps renew it, a strict dropdown still rejects list values added since. Migrations detect the old shape (for example the `#languages` marker in the Pilot tab) instead of reading the version number, so they are idempotent and safe on any old copy. Existing examples: `migrateTotalColumn_` (typed Total values removed when Total became calculated), `migrateLanguageProficiency_` (Pilot section moved to Certifications rows), `migrateAddressCountry_`. Every migration logs what it did, and the backup runs before it.

## 5. The typing script

[`OnEdit.js`](../../src/OnEdit.js) is a **simple trigger**: Google runs `onEdit(e)` for edits by a person (typing, pasting, deleting), not for writes by scripts or the Sheets API. It has a 30-second limit and can't use services that need authorisation beyond the spreadsheet.

`handleEdit_` builds an edit context (layout, settings, live rates, registries of known aircraft, types, airports and operators) lazily, only for what the edit needs, then dispatches by tab: `handleFlightRows_`, `handleExpenseRows_`, `handleRecordRows_`, `handlePilotRows_`. What each does is listed in [sheet-setup.md](sheet-setup.md#typing-script).

**Consequence for imports:** anything that writes through the API must do the typing script's work itself. The rules are in the [user manual, section 19](../user/manual.md#19-importing-flights-from-another-logbook-for-claude-and-other-llms).

## 6. Custom functions and the Dashboard

**The Charts tab.** `LOGBOOK_CHARTS(block, ...)` fills the data blocks of the Charts tab (`CHARTS_BLOCKS` in `Schema.js`: hours, costs and passengers, each with a fixed number of rows, plus two note cells). The numbers come from `Charts.js` (`monthlyHours_`, `monthlyCosts_`, `passengerSeries_`, `chartsRows_`), which reuses `costsCompute_` and the passenger counting rule of `Status.js` (a flight counts through the day before the same date 6 months later), so the charts and the status lines can't disagree. Where there is nothing to draw the cell is empty (null), not an empty text, because a chart draws a text cell as zero. `buildCharts_` in `SetupPages.js` writes the formulas and builds the three charts from `chartsDefinitions_` (Google chart options per chart; the position is rows and columns of columns A to L, so a chart doesn't move when the Dashboard changes). Sheet charts take stacking as the option `isStacked`; `setStacked()` only exists on standalone chart builders. Changing a chart's look means editing `chartsDefinitions_`; changing what it shows means a new column in `CHARTS_BLOCKS` and `chartsRows_`. Plan and decisions: [charts.md](charts.md).

`LOGBOOK_STATUS`, `LOGBOOK_NIGHT_RATING` and `LOGBOOK_COSTS` are used in cells like formulas. They receive **values only** (whole tabs from row 1, plus `TODAY()` and named settings), so they find columns by **header text**, not by tags. If a header is missing they return one "Check data" line asking to run the setup. `TODAY()` as an argument makes them recalculate daily.

They convert dates to **day numbers** in the spreadsheet's time zone (`cellDay_`), and all rules in `Status.js` and `Costs.js` work on day numbers, so time zones never shift a date. Custom functions only exist in their own bound spreadsheet, which is why the self-test (on another spreadsheet) checks the rules on real cell values instead of reading these cells.

**Period boundary rule:** a 24-month period from 2025-03-10 is valid through 2027-03-09 (`withinMonths_`, `addMonths_`). Medicals end at a month end (`endOfMonth_`). See [regulations.md](regulations.md).

## 7. Money

Every amount carries its own **currency**, the **main currency** at the time of entry, and the **rate** between them on that day. The typing script freezes the last two from the live `GOOGLEFINANCE` rates on the Lists tab (Apps Script can't read historical rates). Reports convert with the frozen rate to that entry's main currency, then with today's live rate to the display currency. An entry that can't be converted is left out and counted, never estimated. Rules: [`Costs.js`](../../src/Costs.js) and [dashboard.md](dashboard.md#costs-tab-built-4c).

## 8. The PDF printout

Logbook > Printing > Print logbook builds the printout; the decisions and the plan are in [print.md](print.md) and [print-implementation.md](print-implementation.md). The data flows one way, and everything but the first and last step is testable in Node:

```
Print.js reads the sheet -> plain objects (dates as "YYYY-MM-DD" text)
  -> PrintLogic: selectEntries_ -> paginate_ -> printContext_ -> bookSides_ -> orderSides_
  -> PrintDraw: one pdf-lib page per side
Print.js saves the bytes in the "Logbook printouts" folder and shows the dialog
```

- **The layout is data.** `printFormat_('ca')` describes the left and right page: columns with the Flights keys they show, their widths, the column groups and the totals labels. `PrintDraw.js` and `PrintLogic.js` only walk it. A new logbook format (FAA, EASA) or switchable columns means another definition or a filtered column list, see "Formats and columns as data" in [print.md](print.md).
- **Add or change a printed column:** change the column list in `PrintFormats.js` (a Flights key, a label, a width, a group). Widths without a number share what is left, so the page stays full. A new Flights column needs the usual schema change first. `print.test.js` checks that every key exists and the widths add up.
- **Settings** are the rows of `PRINT_SETTINGS` in `Schema.js`; `printConfig_` turns the cell values into typed settings with defaults, so a missing or wrong value never stops a printout.
- **The book.** `bookSides_` puts the sides in reading order and inserts a blank side wherever a left page would land on a front, so the facing pages hold with or without a title page (or later with records pages). `orderSides_` then gives the PDF order for duplex or by hand.
- **Totals.** Forwarded on page 1 is everything before the range plus the previous logbook totals that are exactly one Flights column; later pages carry the previous page's "to date". Page totals are the sum of the rows printed on the page.
- **pdf-lib in Apps Script.** It is asynchronous, but Apps Script runs promises to the end before an execution finishes, so the dialog is shown from inside the promise. Saving needs `objectsPerTick: Infinity`, because without it pdf-lib waits with `setTimeout`, which Apps Script doesn't have. Apps Script loads every file for every run, including pdf-lib for each edit in the typing script (about 17 ms in Node). If that is ever noticeable, move pdf-lib into a separate Apps Script library that only the print code loads.
- **The font.** Helvetica and Helvetica-Bold are standard PDF fonts and only have Western European letters. `pdfSafeText_` replaces the others, so drawing never throws.
- **The records pages (phase 2).** `printReadRecords_` reads the Pilot, Certifications and Aircraft Types tabs into plain objects (never the date of birth or the medical). `recordsBlocks_` turns them into blocks, `recordsPlan_` places the blocks on pages (`layoutRecords_`: a block that doesn't fit moves to the next page, a long table splits with its header repeated, a block marked `keep` moves whole if it fits on a page by itself) and builds the summary spread rows. `PrintDrawRecords.js` draws what the plan says. The sections are `title`, `records` (single sides), `summary` and `flights` (spreads); `printSections_(cfg, mode)` picks them from the setting "Pages in front of the flight pages" and the menu item, and `bookSides_` pads with blank sides so every spread's left page is a back. `buildBook_` is the one builder behind Print logbook, Print records pages and the flip test; `orderSides_` gives each side its face (front or back), which decides the side of the binding margin. To add or change a block, edit `recordsBlocks_` in `PrintRecords.js`; the drawing already handles the five kinds.
- **Reference texts.** CAR 401.08 and the AIM text are law and official guidance: copy them from the source named in `PrintRecordsText.js`, never from memory, and update the "checked" date when you compare them with the source again. The rounding table is tested against the rule "nearest tenth, a half rounds up".
- **Self-test.** The "Printout: build" part builds a PDF and leaves the result in a file-level tag; "Printout: saved file" checks it (page count, folder next to the spreadsheet) and moves the file to the trash. Two parts, because a part returns before the pdf-lib promise is done.
- **Looks.** Node can't tell how a page looks. After changing the drawing, render a made-up printout with `pdftoppm` and compare it with the reference printout by eye.

## 9. Development workflow

1. **One-time:** install clasp and connect a **test sheet** (`.clasp.json`) and later the live sheet (`.clasp-live.json`): [clasp-setup.md](clasp-setup.md). A plain `clasp push` only ever reaches the test sheet.
2. Change `src/` and the tests. Run `node --test`.
3. `clasp push`, reload the test sheet, run **Logbook > Set up / upgrade sheet**, then **Logbook > Developer > Run self-test** and choose the part for what you changed (Everything before a merge). Pure changes need only `node --test`.
4. Check the result by hand where the self-test can't (looks, the custom function cells).
5. Update the docs in the same change (section 11). Commit.
6. Only after that, push to the live sheet: `clasp push --project .clasp-live.json`, and run the setup there.

### 9.1 Releasing

A release has a version `MAJOR.MINOR.PATCH` (`LOGBOOK_VERSION` in `src/Schema.js`), separate from the structure version (`SCHEMA_VERSION`, bumped only when the structure changes). MINOR is for new features, PATCH for fixes, MAJOR for a change that older backups or copies can't follow (see the rule on old backups, section 13). The `0.x` releases (0.9.0 to 0.10.1) were test releases, to try the release process; 1.0.0 is the first full release.

1. On a branch: set `LOGBOOK_VERSION` and `LOGBOOK_RELEASE_DATE`, and bump `SCHEMA_VERSION` only if the structure changed (with its migration).
2. Add the new section at the top of `CHANGELOG.md`: `## X.Y.Z (YYYY-MM-DD)`, the structure version, what is new and changed, and a line saying older backups restore (or, for a MAJOR, what to do first). The tests check that version, date and structure version agree.
3. For a new MAJOR.MINOR, make the sample backup: `node scripts/make-backup-fixture.js`, and commit the files under `tests/fixtures/backups/`.
4. `node --test`, `clasp push` to the test sheet, run the self-test **Everything**.
5. Open a pull request, wait for the checks, merge.
6. On `main`: tag and release. Add `--prerelease` only for a release you mark as a test.

   ```sh
   git checkout main && git pull
   git tag -a vX.Y.Z -m "Release X.Y.Z" && git push origin vX.Y.Z
   gh release create vX.Y.Z --title "X.Y.Z" --notes-file <the changelog section> [--prerelease]
   ```
7. The template updates itself. Publishing the release starts the workflow `release-template.yml`, which updates the template in place and checks it ([template.md](template.md)). Its run page (Actions, then the run) has a summary: the result of the template check, the commits and the files changed in `src/` since the previous release. If it fails, the run's log says what, and you can start it again with **Run workflow** (from `main`, give the tag) after fixing the cause.
8. Close or update the issues the release finishes.

**Template automation (issue #20, decided 2026-12-19).** The template update in step 7 runs fully on GitHub, without a local development environment, so that work can also be done from issues and pull requests alone. When the owner publishes a release, the workflow pushes `src/` to the template with clasp, runs the setup there with `clasp run setupFromApi` (the Apps Script API, through an API deployment), and fails if the template check finds a problem. The workflow holds a clasp token of the project account. That is acceptable because the account owns nothing but the template; the token sits in a GitHub environment that only release tags (and `main`) can use, and tags can only be created by the owner. So the template, which every new pilot copies, never changes without a step the owner takes: publishing a release, or starting the workflow by hand. An approval in GitHub before each run was tried and removed on 2026-12-19: the approval page shows nothing about what is approved, so it added a click and no protection (someone with the owner's login could approve too). The run page has a summary instead. An approval that shows the summary first is issue #34. The "make a copy" test and the version history check are not automated (they can't be read from code, and the copy has always worked). The workflow adds `executionApi` (access: only the owner) to the manifest it pushes, which `clasp run` needs; the manifest in the repository stays as it is. Tried and found: `clasp run` in development mode (`Head`) failed with "reading from storage ... NOT_FOUND", with an API deployment (`--nondev`) it works; the Google Drive API has to be enabled in the Cloud project; the template setup takes about 160 seconds that way.

**Never edit the structure of a sheet by hand.** Change the schema and run the setup. Reading data from a sheet is fine.

## 10. Tests

**Node tests** (`node --test`, no dependencies) load `src/` into a `vm` context and call the pure functions:

| File | Covers |
|---|---|
| `schema.test.js` | Schema consistency: unique keys, lists exist, formulas well formed, the Dashboard and Summary definitions. |
| `logic.test.js` | `Logic.js` helpers, including `retry_`. |
| `status.test.js` | Every Dashboard rule, with dates around each boundary. |
| `costs.test.js` | Conversion, totals, blocks. |
| `purge.test.js` | Which columns a purge empties. |
| `backup-compat.test.js` | Every sample backup in `tests/fixtures/backups/` (one per MAJOR.MINOR release) still restores with the current code: no errors, no lost rows, no unknown columns. |
| `selftest.test.js` | The self-test's part selection: needs come earlier, Everything runs every part, the dialog's script compiles. |
| `print.test.js` | The printout's logic with made-up flights: settings, entries and pages, totals and forwarded, text and dates, the order of the sheets. |
| `print-draw.test.js` | Drawing: the pages are drawn with the bundled pdf-lib and read back (page counts, rotation, odd text). How they look is checked by eye against the reference printout. |
| `print-records.test.js` | The records blocks and the summary rows with made-up data: what is printed and what never is, the empty rows, the reference texts and the rounding table. |
| `print-records-layout.test.js` | Placing blocks on pages: splitting tables, the keep-together rule, summary pages. |
| `print-draw-records.test.js` | Drawing the records pages and a full book with records, read back with pdf-lib. |
| `about.test.js` | The About text: the disclaimer comes first and says the pilot is responsible, links, no em dashes, the tab is first. |
| `licence.test.js` | The Licence tab text: it equals `LICENSE` and the pdf-lib licence file, every file in `src/vendor/` has a notice, the summary and the tab order. |
| `charts.test.js` | The chart data with made-up flights: months, the rolling 90 days, costs per hour, the passenger count agreeing with the status rule, the Charts tab blocks. |
| `manual.test.js` | The user manual matches the schema: the Flights column table (letters, headers, calculated columns), every Check message, list values and setting keys; no em dashes and no personal details. |

Arrays from the `vm` context belong to another realm, so compare them with `JSON.parse(JSON.stringify(x))` or spread them first.

**Self-test in the sheet** ([`SelfTest.js`](../../src/SelfTest.js)) covers what Node can't: it creates a throwaway spreadsheet in a folder of its own next to the logbook, so nothing it saves mixes with real files, and runs the setup, calls the typing script with test rows, reads what Sheets calculated, runs the setup again after moving a column, and purges. A small dialog lets you choose the parts to run (quick choices such as Printout, or tick parts yourself; the parts they need are added) and starts each part separately, so each has its own 6-minute limit, and reports timings. Run Everything before a merge. A failed run keeps the throwaway file and folder and links to the file. Details: [sheet-setup.md](sheet-setup.md#tests).

## 11. How to change things

| You want to | Do this |
|---|---|
| Add a column to a table | Add it to the column list in `Schema.js` with a **new key**. Run the setup: it is inserted after the previous column. If it is in Flights, add it to the column table in the user manual (the test fails otherwise). |
| Rename a header | Change `header`, never `key`. Custom functions look up columns by the schema's header text, so the Dashboard shows "Check data" between the push and the next setup run. Update the manual. |
| Add a calculated column | `type: 'calc'` plus a `format`, and its formula in `Formulas.js` (`tableFormulas_`). For Flights, update the `calculated-columns` marker in the manual. |
| Add a Check message | In `Formulas.js`. Add it to the Check table in the manual; the test checks it. |
| Add a setting | Add it to `SETTINGS`. It gets a named range `Settings_<key>`. Existing sheets get the default once. |
| Add a list value | Add it to `LISTS`. The Lists tab is rewritten on every run. |
| Add a Dashboard rule | Verify it against the CARs first and record it in [regulations.md](regulations.md). Write it in `Status.js`, test it in `status.test.js`, feed its input in `statusInput_`. |
| Add a rating to the progress block | See issue #10: requirements from Standard 421, a requirement list in `Status.js`, tests, and the value in the `workingRatings` list. |
| Move or reshape existing data | A migration in the `migrate` or `migrate rows` step (section 4.4), bump `SCHEMA_VERSION`, describe it in [sheet-setup.md](sheet-setup.md), test it on a copy with real data. |
| Add a Print Settings row | Add it to `PRINT_SETTINGS` in `Schema.js` (key, label, default, type) and read it in `printConfig_`. Existing sheets get the default once. Add it to the Print Settings table in the manual. |
| Change what a backup holds | Entry columns of every table, the Pilot fields and sections, Settings, Print Settings and Costs inputs are picked up from the schema by key, so a new column needs no backup change (an older backup just leaves it empty). Anything else (a new kind of stored value) needs a part in `backupSnapshot_` and `restoreWrite_`, and a new file name in `BACKUP_KEY_VALUE_FILES`. Renaming or removing a file or changing what a column means needs a new `BACKUP_FORMAT_VERSION` (older versions then refuse the backup). Test with the self-test part "Backup and restore". |
| Add or update a vendored library | Put the file in `src/vendor/` with its licence, tell the maintainer first, describe it in `src/vendor/README.md`, and add its notice (the licence text, copied from the published package) to `LICENCE_THIRD_PARTY` in `src/Licence.js`. `licence.test.js` fails until every vendored file has a notice. |
| Add a tab | Add it to `TABS` (with `build: true`) and to `BUILD_ORDER`, and a build function in `SetupPages.js` (called from `runSetup_`). |

## 12. Design decisions

The reasoning behind the logbook is kept in decision records. Items marked [Decided] were agreed; [Assumption] items still need checking.

| Record | What it decides |
|---|---|
| [overview.md](overview.md) | Goals, scope, the tabs, CAR 401.08 coverage, the money model, the numbered list of key decisions. |
| [column-layout.md](column-layout.md) | The Flights columns and the print layout (two-page spread, sign-off page, records pages, ground-only rows). |
| [print.md](print.md) | The PDF printout: what is kept from the old print engine, the decisions and the plan. |
| [print-implementation.md](print-implementation.md) | Step-by-step implementation plan for the printout, with checkpoints. |
| [print-records.md](print-records.md) | Phase 2 of the printout: the records pages (personal information, certifications, recency, aircraft flown, summary, reference pages). |
| [dashboard.md](dashboard.md) | Totals, every status line, recent activity, rating progress, the Costs tab. |
| [records.md](records.md) | Pilot, Certifications, Aircraft Types, Operators and Checkouts, Expenses, Summary, Settings. |
| [regulations.md](regulations.md) | The rules as verified against the CARs and Standard 421, with sources and the logbook's interpretation. |
| [sheet-setup.md](sheet-setup.md) | How the setup, the typing script, the purge and the self-test behave, in detail. |

The decisions that shape the code most:

1. **Sheet as code, idempotent setup.** The repo is the source of truth; a sheet is never edited structurally by hand. The same setup produces the blank public template.
2. **Tags instead of positions.** Users may rearrange the sheet; the script follows.
3. **Header-cell array formulas** for calculated columns, so no formula can be lost by sorting or inserting rows.
4. **Pure rules, tested in Node.** Every regulatory rule is plain JavaScript with tests around its boundaries, run in the sheet as a custom function.
5. **Time is entered once.** Total is calculated from the role, day/night and engine columns.
6. **One Certifications table with a Kind column** instead of one table per record type.
7. **Frozen exchange rates** per entry, plus a display currency converted with live rates.
8. **Safe-side interpretations** of the CARs where the text is ambiguous (boundary rule, night time before the PPL), each written down in regulations.md.
9. **No libraries without asking.** Only `pdf-lib` (MIT) is approved, for the PDF printout (bundled in `src/vendor/`).

## 13. Rules for contributors

- **No personal data in git**: no real flights, names, costs, licence numbers, addresses or scans. Use made-up test data.
- **No commercial templates.** Don't copy the layout, formulas or macros of a commercial logbook product.
- **Verify regulations** against the current CARs and Standards; don't code from memory. Record the source.
- **Tell the maintainer before adding a dependency.**
- **Old backups keep restoring.** A release that is not a new MAJOR version must restore every backup made by an earlier release of the same MAJOR version (the 0.x test releases count as 1.x, because real logbooks have backups from them), without errors and without losing entries. Do not remove or rename a table, a column key, a Pilot field or a backup file, and do not change what a value means, in a MINOR or PATCH release. If a column has to be renamed, keep the old key readable (read it into the new one in `backupParse_`). Adding columns, tables or settings is fine: an older backup leaves them empty. A change that cannot keep this rule is a new MAJOR version, with a new `BACKUP_FORMAT_VERSION` and a line in `CHANGELOG.md` saying that older backups need the old version first. The rule is tested: every MAJOR.MINOR release adds a sample backup to `tests/fixtures/backups/` (`node scripts/make-backup-fixture.js`), and `tests/backup-compat.test.js` restores all of them with the current code.
- **Docs in plain English**, full sentences, no em dashes (the manual test checks the manual). Keep the user manual in step with the schema.

## 14. Not built yet

See the [issues](https://github.com/maetthu-indermuehle/ca-pilot-logbook/issues): other print formats, per-category status lines (helicopters), progress for more ratings, an operator per flight, a CSV import and a shareable template.
