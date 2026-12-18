# PPL Canada Logbook: Project Overview

*Status: draft v0.7, 2026-11-29. Items marked **[Assumption]** are not confirmed yet. Items marked **[Decided]** were agreed with the owner.*

## Context

This project started when its author earned a Private Pilot Licence (PPL) in Canada and found a paper logbook and a purchased Excel logbook unsatisfying, so they built their own pilot logbook in Google Sheets. It is written in the first person of the author where it records decisions.

## Goal

An open source pilot logbook in Google Sheets that:

- **replaces the paper logbook completely** [Decided]. In Canada entries are self-certified. Only the 5-year recency flight review and the 24-month recurrent training need a sign-off; those are scanned and stored next to the logbook.
- meets all requirements of **CAR 401.08** (personal logs), see below.
- calculates all totals automatically.
- shows currency at a glance (dashboard).
- tracks the **cost** of every flight and other flying expenses.
- **prints a signed-ready PDF** in the two-page layout of a classic paper logbook, built by a Google Apps Script inside the sheet [Decided].
- can be shared publicly as a blank template.

## Scope

**In scope**

- Flight log with all columns of the current printout, plus cost columns (not printed).
- Lists for aircraft and airports that build themselves from the flight entries (see below).
- Records from the paper logbook: personal information, licences and permits, ratings, type ratings, aircraft flown, flight reviews, PSTAR, recurrent training, yearly summary.
- Dashboard with totals, currency and progress.
- Cost overview tab.
- Print version in Apps Script.
- Import of flights from another logbook with a CSV (open, see [issue #3](https://github.com/maetthu-indermuehle/ca-pilot-logbook/issues/3)) [Decided].

**Out of scope**

- Reading the old commercial Excel template. It is a commercial product, so it is not used as a source, to keep the open source version clean [Decided].
- Automatic import from ForeFlight or other apps (maybe later).

## Open source

- **Licence and hosting:** a public GitHub repository [Decided, 2026-12], MIT licence [Decided], with the Apps Script code and the docs. A blank template sheet to copy comes later (see [issue #1](https://github.com/maetthu-indermuehle/ca-pilot-logbook/issues/1)).
- **Libraries:** only one so far, **pdf-lib** (MIT licence), bundled as a file in the Apps Script project for the PDF printout [Decided].
- **Personal data:** the repo holds none: no real flights, people, costs, rental operators, pilot details or scans. Examples are made up [Decided]. Real data lives only in a pilot's own sheet.
- The general layout of a paper logbook and of a classic printout may be used, because it reflects what Transport Canada requires. It does not have to be copied exactly [Decided].

## CAR 401.08 check

The text printed in a typical Canadian paper logbook requires a personal log with the holder's name and, for every flight:

| CAR 401.08 (2) | Covered by |
|---|---|
| (a) date of the flight | Date |
| (b) type of aircraft and registration mark | Make/Model, Registration |
| (c) flight crew position | Dual / PIC / Co-pilot time columns, PIC name |
| (d) flight conditions: day, night, VFR and IFR | Day and night columns; **new column: Flight rules (VFR/IFR)** |
| (e) place of departure and place of arrival | From, To |
| (f) all intermediate take-offs and landings (aeroplane) | **new column: Via** (intermediate stops), plus landing counts |
| (g) flight time | Total flight time (block time) |
| (h), (i) glider launch method, balloon inflation | Not needed for aeroplanes; can be added later |

- **Flight time** per the AIM (TP 14371, AIR 4.0) is from first moving under own power to coming to rest, which is block time. I log block time [Decided]. Times are recorded in decimal hours, to the nearest 6 minutes.
- 401.08 (3): only the holder, or someone authorized by the holder, makes entries. That fits a personal Google Sheet.

## Tabs (planned)

| Tab | Purpose |
|---|---|
| Dashboard | Totals, currency, recent activity, progress, cost summary. See [dashboard.md](dashboard.md). |
| Flights | One row per flight. All print columns plus Via, Flight rules, costs, notes. See [column-layout.md](column-layout.md). |
| Aircraft | One row per registration, built from Flights. Type, class, operator (rental operator, club or private owner), hourly rate, notes, flight statistics. |
| Aircraft Types | One row per type, built from Flights and Aircraft: the paper logbook's "aircraft flown record". See [records.md](records.md). |
| Airports | One row per identifier, built from From, Via and To. Name, location, notes, visits. |
| Operators | One row per rental operator, club or owner: currency days, warning days, notes. Owners without a currency rule leave those empty. Placeholder data in the public version. |
| Checkouts | One row per checkout: operator (dropdown from Operators), aircraft type, date, check pilot and licence number. |
| Costs | Cost overview in a display currency and a date range: totals, per hour, by category, month, aircraft and type, and per flight. See [dashboard.md](dashboard.md). |
| Expenses | Everything bought for flying that is not tied to one flight: headset and other gear, medical, exams, ground school, books and charts, memberships, licence fees. One row per purchase: date, category, description, amount, currency, main currency, exchange rate, optional receipt link and optional link to a flight. |
| Certifications | One table with a Kind column: permits, licences, ratings, type ratings, flight reviews, PSTAR, recurrent training, instrument tests or IPCs, medical. Each with its dates and a link to the scan in `Certifications/`. See [records.md](records.md). |
| Pilot | Personal details from the records pages of the paper logbook: name, date of birth, address history, logbook history. All fields are there even if they are empty. Empty in the public version. See [records.md](records.md). |
| Summary | Yearly totals like the paper logbook summary page, with a "Previous logbook totals" row. |
| Settings | Main currency, warning windows, default pilot name, home airport. See [records.md](records.md). |
| Print Settings | Settings for the PDF printout (same labels as the Mac version). |
| Lists | Helper lists: air exercises (Flight Training Manual 1 to 30), categories, dropdown values. |
| Licence | The last tab: a short summary of what the licence allows, the licence text, and the notices of the vendored code. Text in `src/Licence.js`. |

**Aircraft and airports [Decided]:** I type the registration or identifier directly into the flight row. Every new value automatically appears in the Aircraft or Airports tab, where I can add details. In the flight row the field is a dropdown from that list, but I can still type a new value. How this is built is up to Claude and can change later. The current plan: a script adds every new value to the list tab as soon as I type it, and the dropdown is set to warn instead of reject. The CSV import has to add new values itself, because the edit script only reacts to typing.

## Currency rules to track

Verified against the CARs and Standard 421 on 2026-11-29. Full rules, quotes and sources are in [regulations.md](regulations.md).

- **5-year recency (401.05 (1)):** flown as PIC or co-pilot within the last 5 years, otherwise a flight review (certified by the instructor in the personal log) plus PSTAR within the last 12 months.
- **24-month recurrent training (401.05 (2)(a)):** one of the programs listed in Standard 421.05 (2) within the last 24 months. Not all of them need a signature; the self-paced study program only needs the completed copy kept.
- **Passengers by day (401.05 (2)(b)):** 5 take-offs and 5 landings, day or night, in the same category and class within the last 6 months.
- **Passengers at night:** 5 night take-offs and 5 night landings within the last 6 months (night flying itself needs the night rating).
- **IFR recency:** inactive until I hold an instrument rating; then a flight test or instrument proficiency check within 24 months, plus 6 approaches to minima within the last 6 months. There is no 6-hour requirement.
- **Medical:** for a PPL valid 60 months under age 40, 24 months from 40, counted from the first day of the month after the exam.
- **Rental type currency** (from my old workbook, not a CAR rule): per operator and aircraft type, dual or PIC flight within the operator's window (for example 60 days, warning at 14 days). Checkout date counts as a qualifying flight.

## Money and currencies [Decided]

- Costs are entered by hand from the bill, per flight (Flights tab) or per purchase (Expenses tab).
- The **main currency** is set in the `Settings` tab (CAD for now).
- Every amount has a **currency**. When I enter it, the script looks up **today's exchange rate** from that currency to the main currency (Google's built-in `GOOGLEFINANCE`, not an extra library) and saves the rate **and the main currency** with the entry. Both are then frozen, so old entries never change. The rate is approximate and can be overwritten.
- If I change the main currency later, old entries keep the main currency they were saved with. Only new entries use the new one.
- Dashboard and Costs tab have a **display currency** selector. Each entry is converted from its saved main currency to the display currency with today's rate, which is approximate too. This also makes totals work when old entries were saved against a different main currency.

## Decisions so far

1. Columns follow the current printout; the sheet may be structured differently but must print like it.
2. Block time, decimal hours.
3. No paper logbook; scans for sign-offs.
4. Aircraft and airports lists build from the flight rows, with dropdowns that accept new values.
5. Open source (public repo, MIT), pdf-lib as the only library.
6. No personal data in the repo, only made-up examples.
7. Rental currency included.
8. Costs entered by hand per flight, other purchases in Expenses; costs are never printed.
9. Multi-currency: main currency in Settings; today's rate and the main currency are saved and frozen with each entry; display currency selectable.
10. Dashboard: totals on top, warning window per item, night rating progress first.
11. Old flights are imported later; the data is mostly what is in the reference PDF.
12. Print order is decided later.
13. Sheet as code: the sheet structure is built by an idempotent setup script in the repo, pushed with `clasp` and run from a custom menu. Re-runs never delete or overwrite flight data. The same script produces the blank public template.
14. A `Settings` tab for general settings, a `Pilot` tab for personal details and a `Certifications` tab for dated records, covering all records pages of the paper logbook (see [records.md](records.md)).
15. The general layout of the paper logbook and the reference PDF may be used.
16. Operators and checkouts are two tables on two tabs, like a small relational database: the currency window is kept once per operator.
17. `Certifications` is one table with a Kind column instead of eight tables. The PDF printout groups it by kind, so it can print like the paper records pages.
18. **Flight time is calculated:** Total in Flights is the sum of the SE and ME time columns, so time is entered once.
19. **Old backups keep restoring:** a release that is not a new MAJOR version restores every backup made by an earlier release of the same MAJOR version. No removing or renaming backed-up tables, columns, fields or files in a MINOR or PATCH release. A sample backup per MAJOR.MINOR release is restored by a test (`tests/backup-compat.test.js`). Details: [developer guide](README.md), section 13.

## Open questions

1. ~~Repository name~~ Decided: `ca-pilot-logbook`.
2. ~~Night rating requirements~~ Verified, see [regulations.md](regulations.md). All points from that check are decided.
3. ~~General settings~~ Decided: `Settings` tab. Contents of `Settings`, `Pilot` and `Certifications` are in [records.md](records.md).
4. ~~Reading the rate from a script~~ Tested 2026-11-29: the script reads today's `GOOGLEFINANCE` rate from the `Lists` tab. Apps Script cannot read *historical* data, which is why we use today's rate.
5. ~~Warning windows~~ Decided: they live in `Settings`.

## Next steps

1. ~~Repo skeleton~~ Done: README, LICENSE, `.gitignore`, `docs/`, `src/`, clasp setup.
2. ~~Verify the CAR rules~~ Done 2026-11-29, see [regulations.md](regulations.md).
3. ~~Build the sheet structure (tabs, columns, lists, dropdowns)~~ Done.
4. ~~Formulas, then dashboard, then costs~~ Done.
5. Spike pdf-lib in Apps Script, then port the print engine.
6. CSV import of old flights.
