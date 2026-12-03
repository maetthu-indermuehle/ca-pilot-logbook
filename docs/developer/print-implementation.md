# PDF printout: implementation plan

*Written 2026-11-30 for the implementation on the branch `print`. The why and the decisions are in [print.md](print.md); this file is the how. Work through it in order. Each step ends with a checkpoint: stop there, tell the owner what to run, and wait for the result before going on.*

## 0. Before you start

Read these first, in this order:

1. `CLAUDE.md` (hard rules), then [print.md](print.md) (decisions), then this file.
2. `src/PrintSpike.js`: the tested drawing code for the left page. Steps 4 and 5 build on it.
3. The reference engine is the author's own Python print engine for the old logbook. It is not in the repo. Port from its behaviour as described in [print.md](print.md); never copy its default values for `pilot` and `licence` (personal data) or its text into the repo.
4. A printout made with that engine was the target layout (not in the repo). Render pages of a made-up printout to compare by eye with `pdftoppm -r 110 -png -f N -l N <pdf> <scratchpad>/ref`. Pages: 1 title, 2 to 5 right pages (fronts), 6 blank, 7 to 10 left pages (backs, in reverse). Never put a printout with real data into the repo.

Rules that apply to every step:

- **Plain English, full sentences, no em dashes**, in code comments, docs, UI text and commit messages. Check with `grep -rn "$(printf '\342\200\224')" src/*.js docs` (the em dash written as bytes, so this file doesn't match itself).
- **No personal data in the repo**: no real flights, names, licence numbers, costs. Test data is made up.
- **Sheet as code**: the Print Settings tab is built by the setup script. Never edit a sheet's structure by hand.
- **Test sheet only**: `clasp push` (uses `.clasp.json`, the test sheet). Never push with `.clasp-live.json`.
- **No new dependencies.** pdf-lib is already in `src/vendor/`.
- **Commit and push only when the owner says so.** Stay on the branch `print`.
- **Apps Script rules**: one global scope; no file may use another file at load time (top-level code only defines things; a Node test checks this). Private functions end with `_`; menu and dialog functions don't. Batch sheet reads (one `getValues` per range).
- **Style**: follow "Coding conventions" in [README.md](README.md) section 3.1. Every function gets a doc comment saying what it does and why when it is not obvious.
- After each step: `node --check` every changed file, `node --test` (all must pass), then `clasp push`.

## 1. Architecture

New files in `src/` (alphabetical order doesn't matter, nothing runs at load time):

| File | Contents | Google calls |
|---|---|---|
| `PrintFormats.js` | `printFormat_(key)`: the Canadian format as data (pages, column groups, columns). A function, not a top-level constant, because it calls `flightTimeKeys_` from Schema.js. | none |
| `PrintLogic.js` | Pure functions: choosing entries, pages, totals, number and date formats, placeholders, file name, safe text, the sheet and side order, the print instructions. | none, tested in Node |
| `PrintDraw.js` | Drawing with pdf-lib: helpers, left page, right page, title page, blank page, flip test pages. | pdf-lib only |
| `Print.js` | Menu functions `printLogbook` and `printFlipTest`, reading the sheet, saving to Drive, the result dialog. | yes |

Changed files: `Schema.js` (Print Settings rows, lists, tab, version), `SetupPages.js` (settings builder shared), `Setup.js` (one step), `Menu.js`, `SelfTest.js` (new part), docs. `PrintSpike.js` and its menu item are removed at the end of step 4.

Data flow, so every rule is testable without Google:

```
Print.js reads the sheet ──> plain objects (dates as "YYYY-MM-DD" strings)
   └─> PrintLogic: selectEntries_ -> paginate_ -> context_ -> bookSides_ -> orderSides_
         └─> PrintDraw draws each side into one pdf-lib document
Print.js saves the bytes to Drive and shows the dialog
```

Dates: `Print.js` turns every date cell into a `YYYY-MM-DD` string with `Utilities.formatDate(date, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd')` before anything else. All logic compares these strings. Only `formatDate_` (PrintLogic) turns them into the chosen display format.

## 2. Step 2: Print Settings tab

### 2.1 Schema.js

- `SCHEMA_VERSION` 14 -> 15.
- `TABS`: `printSettings` gets `build: true`.
- `BUILD_ORDER`: add `'printSettings'` right after `'settings'`.
- `LISTS`: add (check how existing lists are defined and follow that):
  - `yesNo`: `['Yes', 'No']`
  - `printerModes`: `['Duplex', 'By hand']`
  - `backOrders`: `['Reverse', 'Same']`
  - `dateFormats`: `['YYYY-MM-DD', 'DD.MM.YYYY', 'MM/DD/YYYY', 'DD MMM YYYY']`
- New `PRINT_SETTINGS`, same shape as `SETTINGS`, plus new `type` values (see 2.2). Named ranges get the prefix `Print_` (so `Print_rowsPerPage`). Rows, in this order:

| key | label | value | type / list | note (shorten if you like, keep the meaning) |
|---|---|---|---|---|
| dateFrom | Date from | '' | date | First date to print. Empty: from the first flight. |
| dateTo | Date to | '' | date | Last date to print. Empty: up to the last flight. |
| includeNoFlightTime | Include entries without flight time | No | list yesNo | Yes also prints rows without flight time, for example ground school. Totals cover only the printed rows. |
| rowsPerPage | Rows per page | 22 | number 10..40 | Rows on each logbook page. |
| firstPageNumber | First page number | 1 | number 1..9999 | Number of the first printed logbook page. |
| marginSide | Side margin (mm) | 10 | number 0..40 | |
| marginTopBottom | Top and bottom margin (mm) | 8.5 | number 0..40 | |
| marginBinding | Binding margin (mm) | 0 | number 0..40 | Extra space on the bound edge: the right edge of left pages, the left edge of right pages. |
| printer | Printer | Duplex | list printerModes | Duplex: the printer prints both sides. By hand: all fronts first, then you put the stack back in and print the backs. Use Logbook > Printing > Flip test to find the right settings. |
| backOrder | By hand: order of the backs | Reverse | list backOrders | Only for By hand. |
| rotateBacks | By hand: turn the backs 180 degrees | No | list yesNo | Only for By hand. |
| title | Title page: title | LOGBOOK PRINTOUT | text | |
| dateFormat | Date format | YYYY-MM-DD | list dateFormats | For the title page, the meta box and the file name. The flight rows always use YYYY-MM-DD. |
| titleLine1 .. titleLine10 | Title page: line 1 .. 10 | see below | text | Line 1 gets the placeholder list as its note (see 2.4); the others "Empty lines at the end are left out." |
| titleNotes | Title page: notes | '' | multiline | Free text in a box under the lines. Several lines: Alt+Enter (Option+Enter on a Mac). |
| metaLine1 .. metaLine3 | Meta box: line 1 .. 3 | Pilot: {pilot} / Licence no.: {licence} / '' | text | The box at the bottom of every right page. Placeholders as for the title page. |
| fileName | PDF file name | Logbook printout {from} to {to} at {print_date} | text | Without .pdf. Placeholders as for the title page. |

  Title page line defaults (from the Mac version, `{workbook}` renamed): `Pilot: {pilot}`, `Licence: {licence}`, `Data range: {from} to {to}`, `Entries: {entries} on {pages} logbook pages`, `Page numbers: {first_page} to {last_page}`, `Hours in this printout: {hours_range}`, `Total forwarded: {forwarded}`, `Total to date: {total}`, `Printed: {print_date}`, `Source: {spreadsheet}`.

  Defaults are written only when a row is created (as in Settings), so the owner's changes survive every setup run.

### 2.2 SetupPages.js: one builder for both settings tabs

Generalize `buildSettings_` into `buildSettingsTab_(ss, sheet, fresh, log, rows, rangePrefix, tabLabel)` and call it for both tabs:

- `buildSettings_` becomes a one-line wrapper: `buildSettingsTab_(ss, sheet, fresh, log, SETTINGS, 'Settings_', 'Settings')`.
- New `buildPrintSettings_` the same with `PRINT_SETTINGS`, `'Print_'`, `'Print Settings'`.
- The log line uses `tabLabel` (today it says "Settings:" hard-coded).
- Validation per type, in addition to `list` and `days`:
  - `date`: `requireDate()`, invalid not allowed, help text "A date, for example 2026-11-28.", number format `yyyy-mm-dd`. Copy how date columns do it in `SetupTables.js` (`columnValidation_`) so the messages match.
  - `number` with `min` and `max` on the row: `requireNumberBetween(min, max)`, invalid not allowed, help text "A number from min to max."
  - `multiline`: `@` format and wrap on the value cell.
  - `text`: as today (`@`).
- Value column width: Print Settings needs a wider value column (titles and lines): pass a width or set 300 for Print Settings.
- Make sure re-running the setup on the existing Settings tab changes nothing (same keys, same rows). The self-test part "Setup again" covers this.

### 2.3 Setup.js

Add `step('print settings', function () { buildPrintSettings_(ss, sheets.printSettings, fresh.printSettings, log); });` right after the `settings` step. Nothing else: a missing tab is created by the `tabs` step because of `build: true`.

Check `Purge.js`: it keeps the Settings tab. Print Settings must be kept the same way (update the purge confirmation text and its log line: "Settings, Print Settings, ..."). Check `tests/purge.test.js` for anything that lists the kept tabs.

### 2.4 Placeholders note

Note on `titleLine1` (column D): "Placeholders: {pilot} {licence} {from} {to} {print_date} {entries} {pages} {first_page} {last_page} {hours_range} {forwarded} {total} {filter} {spreadsheet}. Empty lines at the end are left out."

### 2.5 Tests and docs

- `tests/schema.test.js`: PRINT_SETTINGS keys unique; every `list` exists in LISTS; every `number` row has `min < max` and a default inside; no key also in SETTINGS (named ranges are separate, but keep them distinct anyway).
- Manual: section 4 (tabs at a glance) gets Print Settings; section 16 (Settings) gets a short paragraph pointing to section 18; section 18 stays "not available yet" until step 6, but lists the Print Settings rows.
- Self-test, part "Setup on an empty spreadsheet": check that the Print Settings tab exists, `Print_rowsPerPage` is 22 and `Print_printer` is Duplex. Part "Setup again": a changed value (set `Print_title` to "Test") survives the second setup run.

**Checkpoint 2.** Ask the owner to run Logbook > Set up / upgrade sheet on the test sheet, look at the Print Settings tab, then run the self-test. Wait for the report.

## 3. Step 3: data side (PrintLogic.js, PrintFormats.js)

Everything in this step is pure and tested in Node with made-up data in `tests/print.test.js` (use `tests/load.js` like the other tests).

### 3.1 PrintFormats.js: the Canadian format

`printFormat_('ca')` returns:

```js
{
  key: 'ca',
  pageSize: [792, 612],            // Letter landscape, points
  pages: [left, right],            // one spread
}
```

Each page: `{ side: 'left' | 'right', columns: [...], groups: [...] }`.

A column: `{ id, label, width, kind: 'text' | 'num', format: 'time' | 'int', align: 'l' | 'c', keys: [flight keys], value: optional function (entry) -> text }`.

- `keys` lists the Flights keys the column shows; a number column shows and sums their total. Usually one key.
- `width` in points; `null` means "takes the rest" (Remarks on the left page). Right page: the date column has 44, the others share the rest equally (as `assign_right_widths`). When later a column can be turned off, the shares make the others wider.
- Groups: `{ title, sub: [{ title, from, count }], from, count }` with column indexes, as `draw_header` uses them.

Left page columns (from the spike plus the reference): DATE 46, MAKE / MODEL 38 (key `aircraftType`), REGISTRATION 46, PILOT IN COMMAND 62 (`pic`, left), CO-PILOT, STUDENT OR PASSENGER 80 (`copilot`, left), FROM 30, TO 30, REMARKS flexible (left; `value` joins Via and Remarks, see 3.3), FLIGHT RULES 24 (`rules`), TOTAL FLIGHT TIME 30 (`total`), then single-engine DAY DUAL/PIC/CO-PILOT and NIGHT DUAL/PIC/CO-PILOT, 28 each (`seDayDual` ... `seNightCopilot`, use `flightTimeKeys_({ engines: ['se'] })` for the order). Group: SINGLE-ENGINE with subs DAY and NIGHT.

Right page columns: DATE 44, MULTI-ENGINE DAY/NIGHT x DUAL/PIC/CO-PILOT (`me...`), CROSS-COUNTRY DAY/NIGHT x DUAL/PIC/CO-PILOT (`xc...`), TAKE-OFFS / LANDINGS with subs DAY and NIGHT, each with T/O and LDG (`dayTakeoffs`, `dayLandings`, `nightTakeoffs`, `nightLandings`, format int), INSTRUMENT: ACTUAL IMC (`imc`), HOOD (`hood`), SIMULATOR (`sim`), IFR APPROACHES (`approaches`, int), HOLDING (`holds`, int), OTHER: AS FLIGHT INSTRUCTOR (`instructorTime`), DUAL RECEIVED (`dualReceived`), GROUND TRAINING (`groundTraining`), then the three spare columns (`spare1` to `spare3`). The spare columns' labels are the current header text of those columns in the Flights tab (the owner may rename them there); `Print.js` passes the headers in, so the format takes `printFormat_('ca', { headers })`.

The take-off and landing group is new compared to the reference (4 columns instead of 2). Its title gets smaller text if needed; `fit` handles that.

### 3.2 Entries and pages

- `selectEntries_(rows, cfg)`: rows are `{ row, date, values: {key: value} }`, only rows with a date. Sort by date, then by row number. Filter: unless `includeNoFlightTime`, only rows with `total > 0`. Returns `{ before, inRange }`: `before` = filtered rows with date < `dateFrom`; `inRange` = filtered rows from `dateFrom` to `dateTo` (both optional, both inclusive). Port `select_entries`.
- `paginate_(before, inRange, cfg, format, previous)`: port `paginate`. Pages of `rowsPerPage` entries; each page has `entries`, `pageTotal`, `forwarded`, `toDate` (objects key -> number, over every key a number column of the format uses), `number` (from `firstPageNumber`), `firstDate`, `lastDate`. Forwarded of the first page = sum of `before` plus `previous`.
- **Previous logbook totals (decided here):** the Summary tab row 3 holds totals of an earlier logbook (see [records.md](records.md)). They must count in the printed grand total. Summary columns are the Dashboard totals (`dashboardTotals_()`), some of which add several Flights columns, so they can't all be split back into print columns. Rule: every Dashboard total with exactly one key (`total`, `imc`, `hood`, `sim`, the four take-off and landing counts, `groundTraining`) is added to the first page's forwarded for that key; the others are not printed per column. `Print.js` reads row 3 and builds `previous` as `{ key: value }`. Write this into print.md and the manual. If the owner disagrees at a checkpoint, it is one function to change.
- Number sums: add as numbers; only round when formatting. Empty or text cells count as 0 (port `num`).
- `fmtValue_(v, format)` and `fmtTotal_(v, format)`: port `fmt_val` and `fmt_total` exactly (rows: zero is blank; totals: zero is shown as a dash by the drawing code, see `draw_totals`).

### 3.3 Text

- Remarks with Via: `Via CYCW CYPK. 23 XC`; only Via: `Via CYCW CYPK`; only remarks: the remarks. Trim, collapse spaces in Via.
- `pdfSafeText_(text)`: the standard Helvetica font only has WinAnsi characters (ASCII 0x20 to 0x7E, 0xA0 to 0xFF, and in 0x80 to 0x9F the characters € ‚ ƒ „ … † ‡ ˆ ‰ Š ‹ Œ Ž ‘ ’ “ ” • ˜ ™ š › œ ž Ÿ and the two dashes U+2013 and U+2014). Keep those. For any other character: `normalize('NFD')` and drop combining marks (U+0300 to U+036F); if what is left is WinAnsi, use it; else a small map (Ł->L, ł->l, Đ->D, đ->d, ı->i, Ħ->H, ħ->h); else `?`. Tabs and line breaks become spaces (except in the title page notes, which split lines first). Test: `Łódź` -> `Lodz`, `Montréal` unchanged, `Zürich` unchanged, `東京` -> `??`.
- `expand_(template, context)`: replace `{name}` with the context value; unknown placeholders stay as they are (port `_Safe`).
- `context_(...)`: port `make_context`. `{pilot}`: given names and surname from the Pilot tab, joined; `SELF` style defaults are not used. `{licence}`: the `number` of the latest Certifications row with Kind "Licence" and a number; empty -> `______________`. `{spreadsheet}`: the spreadsheet name. `{filter}`: "entries with flight time only" or "entries with and without flight time". Hours as `12.3 h`.
- `formatDate_(iso, format)` for the four formats; `DD MMM YYYY` uses English month abbreviations (`28 Nov 2026`).
- `safeFileName_(name)`: port `safe_name`, plus trim and a fallback "Logbook printout" when empty; add `.pdf`.
- `wrapText_(text, widthOf, maxWidth)`: port `wrap_text`, taking a width function so it stays pure.

### 3.4 Book and order

- `bookSides_(pageCount)`: port `build_sheets` as data. Returns sheets `[{ front, back }]` where a side is `{ kind: 'title' }`, `{ kind: 'left', page: i }`, `{ kind: 'right', page: i }` or `{ kind: 'blank' }`. Sheet 1 front = title; left page i = back of sheet i; right page i = front of sheet i+1; last back = blank. N pages -> N+1 sheets.
- Build it from a list of sections (`['title', 'flights']` in version 1) so records and sign-off pages can be added later, and so leaving out the title page still produces correct facing pages (see print.md "Sections"). Test both with and without the title section.
- `orderSides_(sheets, cfg)`: port `order_sides`. Duplex: F1, B1, F2, B2, ... By hand: all fronts, then all backs (reversed when `backOrder` is Reverse), each back marked `rotate: true` when `rotateBacks` is Yes.
- `printInstructions_(cfg, sheetCount)`: port `instructions` (text with the page ranges, for example "Print pages 1 to 5 (fronts), put the stack back in unchanged, then print pages 6 to 10 (backs)").

### 3.5 Tests (tests/print.test.js)

Made-up flights only. Cover at least:

- 0, 1, 22, 23 and 68 entries: page count, last page's row count, `toDate.total` equals the sum of all inRange plus forwarded.
- Every page: `pageTotal` equals the sum of its rows, `toDate` = `forwarded` + `pageTotal`, next page's `forwarded` = this page's `toDate`.
- `dateFrom` later than the first flight: forwarded on page 1 holds the earlier flights; with previous logbook totals it holds those too.
- Ground-only rows on and off.
- Two flights on the same date keep their row order.
- Format: every `keys` entry exists in `FLIGHT_COLUMNS`; left page widths add up to the printable width for the default margins.
- `pdfSafeText_`, `expand_`, `formatDate_`, `safeFileName_`, Via plus remarks.
- `bookSides_` and `orderSides_` for 1 and 4 pages, duplex and by hand, reverse and same, with and without the title section.

No Google calls in this step, so no checkpoint in Google. **Checkpoint 3:** show the owner the test list and the page and order results for 4 pages (a short table), and wait for a go.

## 4. Step 4: drawing (PrintDraw.js)

- Move the helpers from `PrintSpike.js` into `PrintDraw.js` with real names (`drawText_`, `drawLine_`, `drawRect_`, `fitSize_`, `drawFitted_`, `drawRotated_`, `drawWrapped_`, `color_`). They take a `fonts` object and use `pdfSafeText_` from PrintLogic instead of `spikeSafe_`.
- `drawHeader_(page, fonts, columns, groups, x0, top, height)`: port `draw_header`, driven by the format's groups (two levels: group title, then optional subs). The spike's hand-written header for the left page is the test case: it must look the same.
- `drawGrid_`, `drawRows_`, `drawTotals_`, `drawPageStrip_`: port from the reference. Strong vertical lines at group edges.
- `renderLeft_` and `renderRight_`: port `render_left` and `render_right` (lines 403 to 506), driven by the format. Margins: left pages get the binding margin on the right, right pages on the left.
- Totals labels: the reference uses "Page total", "Total forwarded", "Total to date" (regular weight, right-aligned, inside the remarks cell) on the left page, and "PAGE TOTAL", "FORWARDED", "TO DATE" (small, in the date column) on the right page. Copy that, with 2 points of padding before the cell edge.
- Meta box on the right page: port it (3 lines from `metaLine1..3`, expanded).
- Page strip: `LOGBOOK   PAGE n  -  LEFT` / `RIGHT`, and on the right the page's first and last date (YYYY-MM-DD).
- Remove `PrintSpike.js` and its Developer menu item. Add a temporary Developer menu item "Print preview (4 pages)" that runs the whole pipeline on the sheet's flights and saves to Drive, until step 6 replaces it.

**Checkpoint 4.** Push. Ask the owner to run the preview on the test sheet (with some flights in it) and send a screenshot or describe differences against the target layout. Iterate on spacing until it matches.

## 5. Step 5: the book

- `renderTitle_`: port `render_cover` (title, the expanded lines, notes box with wrapped lines, blank lines kept).
- `renderBlank_`: "INTENTIONALLY LEFT BLANK", as `render_blank`.
- Rotated backs: pdf-lib `page.setRotation(degrees(180))` on the back pages when `rotate` is set. Check the result in a PDF viewer: the page must be upside down when viewed, as the reference engine produces it.
- `buildPrintout_(data, cfg)` in Print.js or PrintDraw.js: creates the document, embeds Helvetica and Helvetica-Bold once, draws every side in `orderSides_` order, returns the bytes (`save({ objectsPerTick: Infinity })`; without that option pdf-lib waits with `setTimeout`, which Apps Script doesn't have).
- Flip test: port `build_flip_test` (lines 821 to 865): a few sheets with big "FRONT 1", "BACK 1" and an arrow showing up, in the order the current printer settings give.

**Checkpoint 5.** Ask the owner to make the flip test PDF and a full printout, check the page order and the blank page, and print the flip test.

## 6. Step 6: menu, Drive and dialog (Print.js)

- `Menu.js`: a `Printing` submenu in the Logbook menu: "Print logbook" (`printLogbook`) and "Flip test" (`printFlipTest`). Remove the temporary preview item.
- Reading: the Flights tab by its tag and column map (look at how `OnEdit.js` or `Status.js` find the tab and columns; use the saved layout like the setup does, or `findColumns_`). One `getValues` for the data rows. The Print Settings named ranges (`Print_<key>`), the Pilot named ranges for the name, Certifications for the licence, Summary row 3 for the previous totals, the Flights headers of the spare columns.
- Validation before drawing, each with a plain message and no PDF: Date from after Date to; no entries in the range; rows per page outside 10 to 40 (cannot happen with the validation, check anyway).
- Saving: a folder "Logbook printouts" next to the spreadsheet, created when missing. Add `PRINT_FOLDER_NAME = 'Logbook printouts'` to Schema.js next to `BACKUP_FOLDER_NAME` and share the folder finding code with `backupFolder_` in Setup.js (make one helper that takes the folder name; keep the fallback to My Drive). Bytes to blob: Drive wants signed bytes (see the spike).
- Dialog: the file name as a link, the number of entries, pages and sheets, and the print instructions from `printInstructions_`. Escape all text (see `printSpikeDialog_`).
- Errors: catch, and show "The printout stopped: <reason>. Nothing was saved." Keep Google's own message after it for now (TODO "Better error messages").
- Self-test: a new part "Printout" before "Purge all entries". It enters a few flights (or reuses the ones there), sets Print Settings (rows per page 10, by hand, reverse), builds the printout, loads the bytes back with `PDFLib.PDFDocument.load` and checks the page count (2N+2), checks the file is in "Logbook printouts" next to the throwaway spreadsheet, and moves the file to the trash. Also checks the error message for Date from after Date to.

**Checkpoint 6.** Ask the owner to run Print logbook and the self-test on the test sheet.

## 7. Step 7: check and finish

- **Golden check (the owner's real data, read only):** with the owner's go, read their sheet's Flights through the Sheets connector (read only), run the PrintLogic functions on it in Node in the scratchpad, and compare with a printout made by the old engine: 4 logbook pages at 22 rows, 10 PDF pages, the totals and dates per page. Nothing from this goes into the repo. Report differences.
- Manual: rewrite section 18 Printing (how to print, every Print Settings row, duplex and by hand, the flip test, what is never printed, the previous logbook totals rule, characters the font can't show). Update the quick start only if it mentions printing. Section 23 (limits): Letter only, Latin characters only.
- Developer guide ([README.md](README.md)): the four new files in the file table, a short "Printout" section (data flow from section 1 of this file, where the format lives, how to add a format or a column).
- print.md: status, the previous totals rule, anything decided at the checkpoints. TODO.md: the printout item becomes the later phases only. CLAUDE.md: status line and next steps. README.md: remove "Planned: the PDF printout" from the status.
- Run `graphify update .` if `graphify-out/` exists in the repo.
- **Final checkpoint.** Ask the owner to print a real date range and sign it. Then ask whether to commit, push and merge the branch.

## 8. If something goes wrong

- If a step needs a decision this plan doesn't cover, stop and ask the owner; give a recommendation.
- If the self-test fails, read the failing check, reproduce the cause in Node when you can, and fix the code or the test (say which, and why).
- If Apps Script is slow for big logbooks (more than 60 s), measure each phase first (as the spike did) before changing anything.
- If `git push` says "Permission denied (publickey)", ask the owner to add the SSH key with `ssh-add`. Don't suggest keychain settings.
