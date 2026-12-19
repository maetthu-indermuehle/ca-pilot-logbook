# ca-pilot-logbook

An open source pilot logbook for Canadian pilots, built on Google Sheets with Google Apps Script. It replaces a paper logbook: one row per flight, every total calculated, currency and recency on a dashboard, costs in any currency, charts, and a printable PDF in the layout of a classic paper logbook.

Documentation: `docs/user/` for pilots (`quick-start.md`, `manual.md`), `docs/developer/` for developers (`README.md` is the developer guide; the design records `overview.md`, `column-layout.md`, `dashboard.md`, `records.md`, `regulations.md`, `print.md`, `print-records.md`, `charts.md` and `sheet-setup.md` hold every decision). Open work is tracked in the GitHub issues (https://github.com/maetthu-indermuehle/ca-pilot-logbook/issues); there is no TODO file. Keep `docs/user/manual.md` in step with the schema; a Node test checks the Flights column table, the Check messages and some list values. Items marked [Decided] in the docs are settled, and items marked [Assumption] still need checking.

## Working on it

- Tests: `node --test` (no dependencies). After a change that touches the sheet, push to a test sheet and run Logbook > Developer > Run self-test there. Details in `docs/developer/README.md` and `docs/developer/sheet-setup.md`.
- `clasp push` goes to the sheet named in `.clasp.json` (your own test sheet, ignored by git). Use `.clasp-live.json` for a real logbook, and only push code that worked on the test sheet. See `docs/developer/clasp-setup.md`.
- Don't edit a sheet's structure by hand. The structure is code: `src/Schema.js` defines it and `src/Setup.js` builds it.
- Writing style for docs, comments, UI text and commit messages: plain English, full sentences, no em dashes.
- Explain what a change does and why, and say what a maintainer needs to check in Google (which menu item, which self-test choice) when pure code tests are not enough.

## Hard rules

- **No personal data in the repo.** No real flights, names of instructors or passengers, costs, licence numbers, addresses, phone numbers, emails, scans or exports, also not in tests, comments or docs. Use made-up examples (registrations like C-GAAA, an "Example Flying Club"). `.gitignore` keeps out PDFs, spreadsheets, CSVs, images and clasp project files.
- **No commercial templates.** Never copy, reproduce or ask for a commercial logbook template. The general layout of a paper logbook may be used, because it reflects what Transport Canada requires a pilot to record. It does not have to be copied exactly.
- **Libraries.** Tell the maintainer about every library or dependency before adding it. Approved so far: `pdf-lib` (MIT, with its licence in `src/vendor/`), bundled into the Apps Script project for the PDF printout. Google built-ins such as `GOOGLEFINANCE` are fine. Dev tool: `@google/clasp` (Apache-2.0), installed globally, not part of the repo or the sheet.
- **Old backups keep restoring.** A release that is not a new MAJOR version must restore every backup of an earlier release of the same MAJOR version (details and the test: developer guide, section 13). Don't remove or rename backed-up columns, tables or fields in a MINOR or PATCH release; add a sample backup with `node scripts/make-backup-fixture.js` for each new MAJOR.MINOR release.
- **Regulations.** The log must meet CAR 401.08. Verify currency rules (CAR 401.05), medical validity and the night rating requirements (Standard 421.42) against the current CARs before coding them, and note the source and the date checked. Don't trust memory.

## Key decisions (details in docs/)

- Native Google Sheet with a container-bound Apps Script (Apps Script cannot bind to .xlsx).
- **Sheet as code [Decided approach, 2026-11-29]:** the sheet structure (tabs, headers, validations, dropdowns, named ranges, formulas, formatting, protection) is built by an idempotent setup script in the repo, pushed with `clasp push` and run from a custom menu (Logbook > Set up / upgrade sheet). Re-runs must never delete or overwrite flight data. Test on a throwaway sheet first. The same script produces the blank public template. Don't edit the live sheet directly, except to read data. Structure is defined in `src/Schema.js`, built by `src/Setup.js`; details in `docs/developer/sheet-setup.md`. Dashboard status and night rating rules are pure JavaScript in `src/Status.js`, and the cost rules in `src/Costs.js`, used through the custom functions in `src/CustomFunctions.js`. Run the tests with `node --test`, and after a push that changes the sheet, Logbook > Developer > Run self-test in the test sheet. Logbook > Developer > Purge all entries empties a sheet for an import (backup first, type PURGE).
- `Flights` tab: one row per flight, with all columns of a classic paper logbook plus `Via` and `Flight rules` (needed by CAR 401.08) and cost columns that are never printed.
- Block time in decimal hours.
- Aircraft and airports: type the registration or identifier straight into the flight row. New values flow into the `Aircraft` and `Airports` tabs automatically, and the row field is a dropdown that still accepts new values. Implementation is Claude's choice: an `onEdit` script appends new values to the list tab, and the dropdown uses "show warning" validation. Can be changed later.
- Tabs: About, Dashboard, Charts, Flights, Settings, Print Settings, Aircraft, Aircraft Types, Airports, Operators, Checkouts, Costs, Expenses, Certifications, Pilot, Summary, Lists.
- `Settings` tab: main currency, warning windows, default pilot name, home airport. `Pilot` tab: personal details. `Certifications` tab: one table with a Kind column for permits, licences, ratings, sign-offs, medical and the rest, each with a scan link; the printout groups it by kind like the paper records pages. Together they cover every records page of the paper logbook, including fields a pilot has not filled in. Details in `docs/developer/records.md`.
- Dashboard order: totals at the top, then status with a warning window per item, then recent activity, night rating progress and a cost summary. Charts are on their own tab.
- Costs: entered by hand from the bill. Multi-currency. The main currency (CAD for now) is set in `Settings`. When a cost is entered, the script looks up today's rate from the entry currency to the main currency and saves the rate and the main currency with the entry. Both are frozen. Changing the main currency later only affects new entries. The display currency can be changed on the Dashboard and Costs tabs.
- Rental type currency per operator and aircraft type (for example Example Flying Club, 60 days, warning at 14 days). The window lives in `Operators`, the checkouts in `Checkouts`. 
- The sheet replaces the paper logbook, so entries are self-certified. The 5-year recency flight review and the 24-month recurrent training are signed off on paper, scanned, and linked from the `Certifications` tab.
- Print [Built]: the author's earlier Python/reportlab print engine was ported to Apps Script with pdf-lib (`src/Print*.js`, plan and decisions in `docs/developer/print.md`). Letter landscape, two-page spread, 22 rows, page total / forwarded / to date, duplex or by hand. Records pages (stand alone and in front of the flight pages, with the yearly summary and reference pages) are built. Later: other formats.
- Flights from another logbook are imported with the rules in section 19 of the user manual; a CSV import is open (issue #3).

## Next steps

Work is tracked in the GitHub issues.

**Branches.** `main` is what gets released. `develop` collects finished work before it goes into `main`. Both are protected: every change goes through a pull request, and the checks must pass first. One branch per issue, with a pull request into `develop`. An AI assistant may merge its own pull requests into `develop` once the checks pass and a review found nothing blocking, but **never merges into `main`**: the maintainer reviews the pull request from `develop` into `main`, runs the full self-test (Everything), merges it with a merge commit (so `main` keeps one commit per issue) and releases. Every pull request into `develop` says what still needs a check in Google.

The checks: `node --test` and `scripts/check-personal-data.sh` (emails, phone numbers and local paths; it runs in GitHub Actions on every pull request, and you can run it locally). The script can't find names, so still read the diff for personal details. Done so far: the sheet structure and setup script, the typing script, Dashboard, Charts, Costs, Summary, the PDF printout (flight pages, records pages, yearly summary), self-test and purge.
