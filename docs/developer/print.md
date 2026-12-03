# PDF printout

*Plan v0.1, 2026-11-30. Status: phase 1 (flight pages) and phase 2 (records pages) are built and merged into main (2026-12-02).*

The logbook prints as a PDF in the layout of a paper logbook: Letter landscape, a two-page spread per logbook page, page total, forwarded and to date, a certification line and signature box, ready to print, sign and bind. The PDF is drawn by the script with [pdf-lib](https://pdf-lib.js.org/) (MIT) and saved to Drive.

## Starting point

The reference is the owner's own print engine for the old Excel logbook (Python with reportlab, not in the repo) and a printout made with it (not in the repo either). Version 1 recreates that printout closely. It is a reference, not a specification: decisions that only made sense for an Excel file on a Mac (reading columns by letter, a launcher script, the xlsx conversion) are not carried over, and anything that can be done better here is done better.

What is kept from it:

- The spread model: a logbook page is a left page (date to remarks, single-engine times, total) and a right page (multi-engine, cross-country, take-offs and landings, instrument, other), with the same rows on both.
- Totals rules: page total, forwarded and to date cover only the printed entries; forwarded on the first page includes all earlier entries that pass the same filter, so the last to date equals the Dashboard total. See [column-layout.md](column-layout.md).
- Facing pages: left page = back of sheet k, right page = front of sheet k+1. The first front is a title page, the last back says INTENTIONALLY LEFT BLANK.
- Printer order: duplex, or by hand (all fronts, then all backs, optionally reversed or rotated), and a flip test PDF to find the right setting.
- Most of the Print Settings labels, and the placeholders for the title page and the meta box.

## Decisions

- **Take-offs and landings [Decided]:** all four counts are printed.
- **Via [Decided]:** printed at the start of the remarks.
- **Flight rules [Decided]:** printed in its own narrow column.
- **Records and sign-off pages [Decided, later phase]:** not in version 1.
- **Sections [Decided, later]:** a setting to turn the title page, records pages and sign-off page on or off. Version 1 already builds the book from a list of sections, and the facing-page order and the blank page are worked out from what is actually printed, so the setting is cheap to add.

## Formats and columns as data

Later the printout should support other logbook formats (FAA, EASA and others), and columns that can be turned on or off. Neither is in version 1, but the design leaves room for both:

- **A format is a definition, not code.** The Canadian layout is one object (`PRINT_FORMATS.ca` or similar): page size, the pages of a spread, and for each page its column groups and columns. A column says which Flights key it shows (or how to combine keys, as Via with the remarks), its header text, its width as a share of the page, its number format and whether it is summed in the totals. The drawing code only walks this definition. A new format is a new definition, plus new drawing code only where it needs something that doesn't exist yet (EASA, for example, has a "single pilot / multi pilot" split and puts route and times in a different order).
- **Totals and pages don't know the format.** Choosing entries, pages, forwarded and to date work on the Flights keys that the format sums, so they are shared by every format.
- **Turning columns on and off** is a filter on the format's column list before drawing. Widths are shares, so the remaining columns take up the space. An empty group is left out.
- **Headers stay in the format,** not in the schema, because the same Flights column can be called differently in another format (for example "PIC" and "SE PIC").
- **Flights must hold what a format needs.** A format can only print columns the Flights tab has. Adding a format may mean adding columns there first (EASA asks for multi-pilot time and the pilot function times), through the usual setup and migration path.

## Rules decided while building the data side

- **Previous logbook totals.** The Summary tab's "Previous logbook totals" row counts in the printed totals, but only the totals that are exactly one Flights column: total flight time, IMC, hood, simulator, the four take-off and landing counts and ground training. They are added to "forwarded" on the first page. The others (PIC, dual, day, night, single- and multi-engine, cross-country) are sums of several Flights columns and can't be split back into print columns, so they aren't printed per column. `previousForwarded_` in `PrintLogic.js` holds the rule.
- **Facing pages.** The sides of the book are put in reading order (front of sheet 1, back of sheet 1, front of sheet 2, ...). A logbook spread is a left side followed by a right side, and the left side must land on a back, so a blank side is inserted where it wouldn't. With the title page, N logbook pages make N+1 sheets and 2N+2 PDF pages; without it, the first front is blank. This is how the "turn the title page off" setting will work later, and it also covers records pages.
- **Text the font can't show.** The standard fonts only have Western European characters. Accents the font lacks are dropped (ő becomes o), letters such as Ł become their look-alike (L), and anything else (for example Chinese) becomes `?`. Characters the font has (é, ü, ó, the euro sign, curly quotes) are kept.
- **Empty lines.** An empty title page line or meta box line is a gap on purpose. Empty lines at the end of the title page lines are left out. An empty title or file name falls back to the default.

## Steps

Each step is tested on the test sheet, with the self-test, before it is committed.

1. **pdf-lib test (go or no-go).** Bundle pdf-lib as one minified file in `src/`, version pinned, with its licence notice. Draw one left page: grid, rotated header text, text shrunk to fit, grey strike-through, signature box; save it to Drive. Time 10 full pages against the 6-minute limit. Check that pdf-lib loads in Apps Script at all, and which characters the standard Helvetica font can show (WinAnsi: "Montréal" works, "Ł" does not), so there is a rule for the others. If the server is too slow, test building the PDF in a dialog in the browser instead.
   **Result (2026-11-30): go.** pdf-lib 1.17.1 runs in Apps Script, as long as saving uses `objectsPerTick: Infinity` (otherwise it waits with `setTimeout`, which Apps Script lacks). In the test sheet: document and fonts 0.0 s, 20 pages drawn 0.3 s, saved 0.2 s (138 KB), written to Drive 1.9 s. A few hundred pages stay far below the 6-minute limit, so the PDF is built on the server. The left page drawn with the old engine's numbers matches the reference closely. The standard font only has Western European characters: "Montréal" and "Zürich" work, "Łódź" doesn't, so step 3 needs a rule for the rest (for example replacing them by their closest letter). Apps Script loads every file on every run, so pdf-lib (511 KB) is also loaded for each edit; in Node that takes 17 ms. If it is ever noticeable in the typing script, pdf-lib can move into a separate Apps Script library that only the print command loads.
2. **Print Settings tab.** Details for steps 2 to 7: [print-implementation.md](print-implementation.md). Built by the setup like every other tab, read by key, new structure version, a section in the manual.
3. **Data side.** Choosing the entries, pages, totals, number and date formats, placeholders, file name. Plain functions without Google calls, tested in Node with made-up data.
4. **Left and right pages.** Columns come from the schema keys, not from positions.
5. **The book.** Title page, blank page, facing pages, printer order, flip test.
6. **Menu and result.** Logbook > Print logbook and Flip test, a dialog with the link and the page ranges to print, errors in plain words, a self-test part.
7. **Check and finish.** Compare with a printout of the old engine on real data (read only, nothing committed), a real print, the printing chapter of the manual and the developer guide.

## Phase 2: records pages

*Built and merged (2026-12-02). The detailed plan, the decisions and what was built are in [print-records.md](print-records.md). The text below is the first idea; where it differs, print-records.md wins: one setting "Pages in front of the flight pages" instead of three Yes/No rows, the menu item is Print records pages, medical and date of birth are never printed, and the recency pages replace the sign-off page.*

The paper logbook has more pages than the flight pages: personal information and changes of address, permits, licences and ratings, flight reviews, PSTAR and recurrent training, language proficiency, the radio certificate, the aircraft flown record, logbook history and the yearly summary. The printout should be able to print them, in two ways:

- **Stand alone:** a PDF with only the records pages (menu item Logbook > Printing > Print records).
- **As part of the full printout:** in front of the flight pages, replacing the title page.

The layout does not have to copy the paper pages. The printout pages are twice the size of the paper logbook's, so several blocks share a page.

How it fits the existing design:

- **One more section.** The book is built from a list of sections (`bookSides_`); records pages are a new section of any number of sides, placed first. The facing-page rule already pads with blank sides where needed.
- **Blocks instead of fixed pages.** A block is a title plus a table: the address history, each kind of Certifications row (Permits and licences, Ratings, Flight reviews, and so on), the aircraft types, the logbook history, the yearly totals. Blocks flow onto as many pages as they need, which also covers a pilot with many rows. The data comes from the Pilot, Certifications, Aircraft Types and Summary tabs; nothing new is stored. Like the flight pages, the blocks are described as data, so another format can define its own.
- **What goes into the PDF is a setting.** New Print Settings rows, all Yes or No: title page, records pages, flight pages. Stand alone is flight pages off, and the menu item is a shortcut for that. A new structure version, a section in the manual and a self-test part come with it.
- **Cover page.** Proposal: the records pages replace the title page by default (so the date range and totals of the title page are not printed), and the title page stays a separate switch.
- **Medical.** The paper logbook has no page for it. Open: print it among the records or not.

The flight review sign-off page (see [column-layout.md](column-layout.md)) is another section in the same list and can follow the same way.

Later: the sign-off page, switching sections on and off in the settings, other logbook formats.
