# PDF printout, phase 2: records pages

*Plan v0.1, 2026-11-30, Status: built and merged into main on 2026-12-02 (steps 1 to 5, real print checked by the owner). Everything in this plan is part of phase 2; nothing from the paper logbook is left for later. The flight pages (phase 1) are in [print.md](print.md) and [print-implementation.md](print-implementation.md); read those first, this plan builds on them.*

## 1. What the paper logbook has

The owner's paper logbook (photos are not in the repo) has these pages besides the flight pages, in this order according to its index:

| Paper page | Content | Where the data is now |
|---|---|---|
| Personal information | Logbook number and dates, surname and given names, address, home, business and cell phone, email, "If found, please contact the owner" | Pilot tab: name, the latest address, logbook history |
| Changes of address | Effective date, address, phones, email, three boxes | Pilot tab: address history |
| Ratings record | Night, VFR over-the-top, aircraft class, second officer, instrument, flight instructor; category or class; date of original issue | Certifications, kind Rating |
| Permits and licences record | Student pilot permit, pilot permit, the licences; category or class, date, licence number. On the same page: aviation language proficiency (language, level, examiner, licence number, date) and a notes box | Certifications, kinds Permit, Licence, Language proficiency |
| Aircraft type ratings record | Type, date of original issue | Certifications, kind Type rating |
| Air time and flight time | The definitions (from the AIM) and a minutes to tenths table | Reference text, no data |
| Flight logs | The flight pages | Phase 1 |
| Recency requirements, CAR 401.05 (1)(b) | Flight review boxes ("This is to certify that the skill requirement for ... has been met", instructor's licence number, name, date, signature) and PSTAR boxes (date, signature) | Certifications, kinds Flight review and PSTAR |
| Recency requirements, CAR 401.05 (2)(a) | Recurrent training programs: date, description, signature | Certifications, kind Recurrent training |
| Aircraft flown record | Type designator, manufacturer and model, number and type of engines, weight group, check pilot or instructor (name and licence number), date | Aircraft Types tab |
| Air exercises | The numbered exercises, rotary wing and fixed wing | Lists tab (`airExercises`, fixed wing only) |
| Summary | Per year: the flight page columns (single-engine, multi-engine, ...), previous logbook totals, subtotals, grand total | Calculated from Flights |
| Personal logs, CAR 401.08 | The text of CAR 401.08 | Reference text |

What we have but the paper doesn't: the medical, the date of birth, flight tests, instrument tests (IPC), the radio certificate.

## 2. Design

### 2.1 Blocks

The records pages are made of **blocks**. A block is a title bar plus one of these bodies:

| Kind | What it draws | Used for |
|---|---|---|
| `fields` | Label and value pairs in two columns | Personal information |
| `table` | A header row and one row per record, plus a few empty rows for handwriting | Addresses, ratings, permits and licences, language proficiency, type ratings, aircraft flown, recurrent training, logbook history |
| `signoff` | Boxes to sign, the recorded ones filled in, the rest empty | Flight reviews, PSTAR |
| `text` | Paragraphs, wrapped, with the source named under them | CAR 401.08, air time and flight time |
| `list` | A short list in columns | The air exercises |

The **summary** is not a block: it is a spread like a logbook page (left and right page, the same columns, from `printFormat_`), with one row per year instead of one per flight. That is what the paper does (pages 94 and 95), and it means the summary adds up exactly like the flight pages.

Blocks are built as plain data by a pure function from plain data read from the sheet (`recordsBlocks_`), then placed on pages by another pure function (`layoutRecords_`): a block that doesn't fit on the rest of a page moves to the next one, and a table longer than a page continues on the next with its header repeated. Both are tested in Node. Only the drawing knows pdf-lib. Like the flight pages, the list of blocks is data, so another format can define its own.

Blocks are full width. The printed page is twice the paper page, so a block uses one paper page's content in about half the height, and several blocks share a page.

### 2.2 Where the records go

- **In the full printout:** in front of the flight pages, replacing the title page, as the owner asked. The summary and the recency pages come with them (in the paper logbook they are at the back; a later setting can split front and back, `bookSides_` already handles any number of sections).
- **Stand alone:** Logbook > Printing > Print records pages: only the records pages.
- **Facing pages:** records pages are single pages, not spreads, so they fill sides one after another. `bookSides_` then inserts a blank side if the first flight page's left side would land on a front. The summary spread follows the same rule as a flight spread.
- **Page labels:** "RECORDS   PAGE n" in the strip at the top, numbered from 1 within the records.

### 2.3 Settings

One new Print Settings row and a menu item instead of three Yes or No rows:

| Key | Label | Values | Default |
|---|---|---|---|
| frontPages | Pages in front of the flight pages | Title page, Records pages, Records pages and title page, None | Title page |

Stand alone is the menu item, so no "flight pages: no" setting is needed. Structure version 16.

### 2.4 What is never printed

Like the flight pages: costs, notes columns (Certifications notes, Pilot notes, Aircraft Types notes), scan links, the Check columns. Also the date of birth and the medical (decision 4).

## 3. Decisions

All agreed with the owner on 2026-11-30 [Decided].

1. **Front pages setting.** One dropdown, "Pages in front of the flight pages" (title page, records pages, both, none), default title page, plus the menu item "Print records pages".
2. **Recency pages as the sign-off page.** The flight review and PSTAR blocks print the recorded ones filled in (date, permit or licence, instructor, licence number; "signed on paper" instead of a signature) and **two empty boxes each** for the next ones. This replaces the separate sign-off page planned in phase 1. Recurrent training gets a signature column and two empty rows.
3. **Empty rows for handwriting.** Every table gets **two** empty rows after the records, like the paper.
4. **Medical and date of birth.** Not printed anywhere, neither in the records pages nor separately: the paper logbook has no place for them, the medical certificate is carried anyway, and a printed expiry would freeze a calculated date. They stay in the sheet only. Flight tests and instrument tests (IPC) and the radio certificate are printed, in a block "Flight tests, instrument tests and other certificates", because they are records the paper had no page for.
5. **Summary.** Calculated from the flights per year, with the flight page columns, a "previous logbook totals" row (the same rule as forwarded: only the totals that are one Flights column), and a grand total. No 5-year subtotals. It covers all flights, not only the printed date range.
6. **Reference pages.** Print the CAR 401.08 text, the air time and flight time definitions, the minutes to tenths table and the fixed-wing air exercises (from the Lists tab). The two texts are checked against the current CARs (Justice Laws website) when they are written, with the source and date in the code. No rotary-wing exercises (the logbook is aeroplane only so far). No index page.

## 4. Implementation steps

Same rules as phase 1 (section 0 of [print-implementation.md](print-implementation.md)): no em dashes, no personal data, sheet as code, test sheet only, commit only when the owner says so, a checkpoint after each step.

### Step 1: settings and the book

- `Schema.js`: SCHEMA_VERSION 16, list `frontPages` (the four values), the `frontPages` row in `PRINT_SETTINGS`, in the "what to print" group after `firstPageNumber`.
- `printConfig_`: `frontPages` as 'title', 'records', 'both' or 'none'.
- `bookSides_`: a `records` section with a number of single sides (`{ kind: 'records', page: i }`) and a `summary` section (a spread, `{ kind: 'summaryLeft' | 'summaryRight', page: i }`), with the same left-on-a-back rule as flight spreads. A function `printSections_(cfg, mode)` gives the section list: full printout from `frontPages`, stand alone `['records', 'summary']`.
- Tests: the sections for each setting; facing pages hold with records of 1 to 5 sides, with and without the title page; stand alone.
- Manual: the new setting in section 16. Until the records pages are drawn (step 4), the setting's note in `Schema.js` and the manual row say they are not built yet, and `drawSide_` throws for the new sides; `buildPrintout_` passes counts of 0, so the setting only decides the title page for now. Remove those notes in step 5.

**Checkpoint 1:** setup on the test sheet, self-test.

### Step 2: reading the records and building the blocks

- `Print.js`: read the Pilot fields and sections (named ranges), Certifications and Aircraft Types (by column tags, one `getValues` each). Dates to `YYYY-MM-DD` text, as for flights.
- `PrintRecords.js` (new, pure): `recordsBlocks_(records, cfg)` returns the block list of section 2.1 in the paper's order, and `summaryRows_(entries, previous, format)` the per-year totals (keys of the format's number columns) plus the previous logbook row and the grand total.
- The reference texts in `PrintRecordsText.js` (new, plain constants), each with its source and the date it was checked. Verify CAR 401.08 and the CAR 101.01 definition of flight time on laws-lois.justice.gc.ca before writing them; don't write them from memory or from the photo.
- Tests with made-up records: every block's rows and order, empty kinds (a table with only its empty rows), the summary per year and its grand total equal to the flight pages' last "to date" when all flights are printed.

**Built, with these changes to the plan:**

- The minutes to tenths table is a `table` block with no empty rows, so there is no `grid` kind; the air exercises are a new `list` kind. A block also has an `origin` (the tab its data comes from, or `reference`) and tables and sign-off blocks a `recorded` count, which the self-test uses to check that every certification but the medical is in a block.
- Block order follows the paper index (personal information, address and logbook history, ratings, permits and licences, language proficiency, type ratings, tests and other certificates, air time, the recency pages, aircraft flown, air exercises, CAR 401.08). The summary is its own section after them.
- Address history shows every address, oldest first; the current one (latest effective date) fills the personal information. Phone numbers share one column.
- Dates on the records pages follow the "Date format" setting (the flight rows stay YYYY-MM-DD). The setting's note says "title page, meta box and file name"; add "records pages" in step 5.
- The PSTAR box wording is the logbook's own ("The PSTAR written examination (Air Regulations) has been completed."); only the flight review wording comes from Standard 421.05 (1).
- Certification rows of a kind without its own block (an unknown kind, flight tests, instrument tests, the radio certificate) go to "Flight Tests, Instrument Tests and Other Certificates", so none is lost.
- Not read at all, so they cannot be printed: notes, scan links, calculated columns, the medical category, the date of birth. Medical rows are skipped when reading and again when building.
- **Sources, checked 2026-11-30** (in `PrintRecordsText.js`, with the text copied from them): CAR 401.08 from laws-lois.justice.gc.ca (regulations current to 2026-11-12, last amended 2026-06-17); the air time and flight time wording and Table 4.1 from the TC AIM (TP 14371E) AIR chapter, **section 4.1** (not 4.0 as on the paper page), effective March 19, 2026. The current AIM table starts "0 to 02 = .0, 03 to 08 = .1"; the paper page (an older edition) shows 0 to 1 as zero. A test checks that every minute from 0 to 60 is in the table and follows the rule "nearest tenth, a half rounds up". The CAR 101.01 definitions of "air time" and "flight time" say the same as the AIM; the AIM wording is printed, as on the paper page.

**Checkpoint 2:** the block list for made-up data (below in the chat), then the self-test.

### Step 3: layout

- `layoutRecords_(blocks, geometry, measure)`: places blocks on pages; `measure` returns a block's height (and a table row's height) so the function stays pure. Rules: a title bar never ends a page alone; a table continues on the next page with its header; a `fields`, `signoff`, `grid` or `text` block is not split (a text longer than a page is the one exception, split by lines).
- Tests: blocks that fit, a table split over two and three pages, a block that moves to the next page, an empty block list.

**Built (`PrintRecordsLayout.js`), with these changes to the plan:**

- `layoutRecords_(blocks, pageHeight, measure)` and `recordsMeasure_(widthOf, width)` as planned; the measures are the constants of `RECORDS_LAYOUT`, which the drawing in step 4 uses too. `recordsPlan_(data, widthOf)` does everything from what Print.js read: blocks, pages, the summary, its pages and the `counts` that `bookSides_` needs.
- A block can be marked `keep`: when it does not fit on the rest of a page but would on a page of its own, it moves whole instead of being split. All text blocks and tables of 14 rows or fewer are marked, so the air time text, the rounding table and CAR 401.08 never break over a page; tables with more rows (many ratings, many aircraft types) split with their header repeated.
- Text blocks are split between paragraphs, not between lines. A paragraph taller than a page would be put alone and marked `overflow` (the reference texts are far from that).
- The summary spread holds `rowsPerPage` rows: the previous logbook totals, the years, and the grand total as the last row. With more than 21 years the grand total is on the next spread.
- With nothing recorded the records take 5 pages, with a typical set of records 6, with 70 ratings and 45 aircraft types more; the summary is one spread.
- Tests: the cases above plus a property test over 300 random block sets (everything is placed once and in order, nothing is too tall, no part without a unit, blocks to keep are whole), and the real blocks with made-up records.

### Step 4: drawing

- `PrintDraw.js`: `renderRecordsPage_` and one draw function per block kind, in the style of the flight pages (blue title bars, header fill, black lines, the same fonts and `pdfSafeText_`). The summary spread reuses `drawHeader_`, `drawGrid_` and `drawTotals_` with year rows.
- `buildPrintout_` draws the new sides; a new `buildRecords_` for stand alone.
- Visual check: render made-up records with `pdftoppm` and compare with the paper photos for content (not looks).

**Built (`PrintDrawRecords.js`, `PrintDraw.js`), with these changes to the plan:**

- Drawing is in its own file: a title bar (light blue, like the header of the flight pages), then one draw function per block kind, using the `RECORDS_LAYOUT` numbers the layout used. A page strip "RECORDS   PAGE n" with the pilot's name on the right. Tables have a faint header row and a grid; sign-off boxes have the sentence, the lines to write on and "Signed on paper" on recorded ones.
- The summary spread uses `summaryFormat_` (the flight page format with one wide YEAR column in place of the text columns) and the header, grid and totals drawing of the flight pages. The grand total sits in the last row of the grid, like the paper summary; unused rows are struck through.
- `orderSides_` now says whether a side is a `front` or a `back`, because the binding margin is on the left of a front and on the right of a back. `drawSide_` takes that item.
- `buildBook_(data, title, sections)` is the one builder: `buildPrintout_` (sections from the setting), `buildRecords_` (records pages and summary alone) and the flip test use it or its pieces. The records are laid out first because the book needs their number of sides. It stops with "The records were not read from the sheet." if they are missing.
- The menu item **Logbook > Printing > Print records pages** (`printRecords`) was added in this step, because the checkpoint needs it. The "not built yet" notes in the setting and the manual are removed; the manual's chapter 18 is still step 5.
- The printout part of the self-test also builds the records pages alone and a printout with the records and the title page in front, and checks the page counts.

**Checkpoint 4:** the owner runs the self-test choice "Printout", then Logbook > Printing > Print records pages, and a full printout with the setting "Records pages and title page", and compares the PDFs with the paper pages.

### Step 5: menu, self-test, docs

- Menu item Logbook > Printing > Print records pages (`printRecords`).
- Self-test: the build and saved-file parts also print records pages (page count, the facing-page rule with records in front).
- Manual section 18: the records pages, the setting, the sign-off boxes, what isn't printed. Developer guide section 8: blocks, layout, the reference texts and where their sources are. print.md: phase 2 done. TODO.md, CLAUDE.md, README.md.

**Final checkpoint:** a real print with records, then merge.

**Step 5 built (2026-12-02):** manual chapter 18 (the records pages section replaces "Not printed yet"), developer guide (file tables, tests table, section 8), print.md, TODO.md, CLAUDE.md, README.md. The "not built yet" notes are gone. What remains is the final checkpoint: a real print with records from the owner, a full self-test (Everything) and the merge.
