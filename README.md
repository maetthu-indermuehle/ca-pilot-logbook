# ca-pilot-logbook

An open source pilot logbook for Canadian pilots, built on Google Sheets with Google Apps Script.

It gives you one row per flight, the time entered once and every total calculated, currency and recency on a dashboard, flight costs in any currency, and a printable PDF in the classic two-page logbook layout, with page totals, totals forwarded and a signature line.

> **New here?** Open the [demo logbook](https://docs.google.com/spreadsheets/d/1mKIrp9p7qPsuWVt0nbXgD9Lwl_cxP2VMN1tLf2OCFc8/edit) to see one with made-up flights (view only), or print the **[flyer](docs/flyer/flyer.pdf)** (PDF, one page, both sides) and hand it to your instructor, flight school or club.

## What it does

- **Flights** with every column of a paper logbook plus what CAR 401.08 asks for (intermediate stops, flight rules). A typing script fills in IDs, defaults, capitals and new aircraft, types and airports as you type, and a Check column flags rows that don't add up.
- **Dashboard** with your totals, recent activity, costs, night rating progress and status lines for the medical, 5-year recency, 24-month recurrent training, passengers by day and night, IFR recency and rental currency per operator and type. The rules are checked against the CARs and Standard 421 and tested.
- **Records** for permits, licences, ratings, medicals, flight reviews, PSTAR, recurrent training, language proficiency and radio certificate, with links to scans; your personal details, address and logbook history.
- **Charts** of your hours per month, costs per month, and the take-offs and landings you need to carry passengers, with a prediction of when you would lose that currency.
- **Costs** per flight and per purchase, in any currency, with frozen exchange rates and an overview by category, month, aircraft, type and flight.
- **PDF printout** in the layout of a paper logbook: a left and a right page per logbook page, a title page, page totals, forwarded and to date, for a duplex printer or by hand, with a flip test to find your printer's settings.
- **Sheet as code:** the whole structure is built by a setup script from this repository. Running it again upgrades a logbook without touching its data, and saves a backup first.

## Get the logbook

Open the [blank template](https://docs.google.com/spreadsheets/d/1P8rjdwit78zzFAmSXrvLV_UcXRVXbJv1daLlDciHMrs/copy) and click **Make a copy**. The copy is yours and already has the script, so there is nothing to install or paste. Then follow the [quick start](docs/user/quick-start.md).

The first time you run it, Google warns that it "hasn't verified this app". That is expected: Google shows it for every script that has not been through its app review. Click **Advanced**, then **Go to (the logbook's name)**, read the list and click **Allow**. The script edits your spreadsheet and creates backup and printout files in your Drive, and sends nothing outside your Google account. The About tab of the sheet explains it too.

Every script of the logbook is in this repository, so you can read it before you allow it, and compare it with the copy in your sheet (**Extensions > Apps Script**). If you want to control the scripts yourself, build the logbook from the repository instead of copying the template: see the [developer guide](docs/developer/README.md) and [clasp setup](docs/developer/clasp-setup.md).

## Status

Usable and in daily testing by its author. Built: all tabs, the typing script, the Dashboard, Summary, Costs and Charts tabs, the PDF printout of the flight pages and the records pages, a self-test and a purge for a fresh start. Planned: rules for helicopters and other categories, progress for more ratings. Open work is tracked in the [issues](https://github.com/maetthu-indermuehle/ca-pilot-logbook/issues).

## Important

This logbook is not approved, endorsed or reviewed by Transport Canada. It is provided as is, without any warranty. The first tab of the sheet, About, says the same. You are responsible for your own records and for checking your currency, recency and medical validity against the current Canadian Aviation Regulations (CARs). Do not rely on the dashboard alone to decide whether you may fly or carry passengers.

## Documentation

**For pilots**

- [Quick start](docs/user/quick-start.md): install, set up and log your first flight in ten minutes.
- [User manual](docs/user/manual.md): every tab and column, how to read the Dashboard, costs, backups, printing, upgrades, troubleshooting, and the rules for importing flights from another logbook (written for people and for LLMs).
- [Flyer](docs/flyer/flyer.pdf): one page, both sides, to print and hand to an instructor, a flight school or another pilot.

**For developers**

- [Developer guide](docs/developer/README.md): architecture, source files, how the setup and the typing script work, tests, the workflow and how to change things.
- [Developer setup with clasp](docs/developer/clasp-setup.md): pushing `src/` to a test sheet and a live sheet.
- Design records: [overview](docs/developer/overview.md), [column layout](docs/developer/column-layout.md), [dashboard and costs](docs/developer/dashboard.md), [records](docs/developer/records.md), [print](docs/developer/print.md), [regulations](docs/developer/regulations.md), [sheet setup](docs/developer/sheet-setup.md).

## Getting started

Pilots: follow the [quick start](docs/user/quick-start.md). Developers:

```sh
npm install -g @google/clasp   # once
node --test                    # run the tests, no dependencies needed
clasp push                     # push src/ to the test sheet (see clasp-setup.md)
```

Then run **Logbook > Set up / upgrade sheet** and **Logbook > Developer > Run self-test** in the test sheet.

## Licence

MIT. See [LICENSE](LICENSE). The last tab of the sheet, **Licence**, shows the same text with a short summary of what you may do with your copy, and the notices of the code that comes with it (the PDF library). So the licence travels with every copy.

**AI disclaimer.** This software was written by the author together with AI: Claude, by Anthropic, used through Claude Code. The author directs the AI, wrote part of the code, reviewed part of it, and tests it, but the code can still contain mistakes. See the disclaimer above and on the About tab: you are responsible for your logbook and for checking your currency.
