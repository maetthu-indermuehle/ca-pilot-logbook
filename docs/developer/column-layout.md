# Logbook Column Layout

*Draft v0.5, 2026-11-29. Source for the print layout: a printout of the owner's old logbook (not in the repo). Extra columns come from the CAR 401.08 check and the cost requirement.*

The `Flights` tab has one row per flight. It holds every printed column plus a few extra ones. Columns marked **not printed** never appear in the PDF. The exact columns, header names, types and validation are defined in [`src/Schema.js`](../../src/Schema.js); see also [sheet-setup.md](sheet-setup.md).

## A. Flight details (left print page)

| Column | Example | Notes |
|---|---|---|
| Entry ID | 0001 | Not printed. Stable ID so costs, scans and imports can point to a flight. Filled automatically. |
| Date | 2026-11-28 | YYYY-MM-DD |
| Make / Model | C172 | Filled from the Aircraft tab when the registration is known; can be overwritten. |
| Registration | C-XXXX | Dropdown from the Aircraft tab; a new value is allowed and added to the list. |
| Pilot in command | SELF / SMITH | |
| Co-pilot, student or passenger | SELF / J. Doe (1) | |
| From | CYVR | Dropdown from the Airports tab; new values allowed. |
| Via | CYCW CYPK | **New, CAR 401.08 (2)(f).** Intermediate take-offs and landings. Printed at the start of the remarks, for example "Via CYCW CYPK. 23 XC" **[Decided]**. |
| To | CYVR | |
| Remarks | 23 XC | Exercise numbers from the Flight Training Manual (list in `Lists`). |
| Flight rules | VFR | **New, CAR 401.08 (2)(d).** VFR / IFR / VFR-OTT. Printed in its own narrow column on the left page **[Decided]**. |
| Total flight time | 1.1 | **Calculated [Decided]:** the sum of all SE and ME time columns, so the time is entered only once, in Dual, PIC and Co-pilot. Block time, decimal hours. |
| SE Day: Dual, PIC, Co-pilot | 1.1 | |
| SE Night: Dual, PIC, Co-pilot | | |

## B. Times and counts (right print page)

| Group | Columns |
|---|---|
| Multi-engine Day | Dual, PIC, Co-pilot |
| Multi-engine Night | Dual, PIC, Co-pilot |
| Cross-country Day | Dual, PIC, Co-pilot |
| Cross-country Night | Dual, PIC, Co-pilot |
| Take-offs and landings | Day take-offs, Day landings, Night take-offs, Night landings (counts). **Separate columns [Decided]**, as in ForeFlight, because CAR 401.05 (2)(b) counts take-offs and landings separately. When importing old data with one combined count per day and night, a count of N becomes N take-offs and N landings. |
| Instrument | Actual IMC, Hood, Simulator/FTD, IFR approaches (count), Holding (count) |
| Other | As flight instructor, Dual received, Ground training, Column 1, 2, 3 (spare) |

## C. Costs (not printed)

Entered by hand from the bill [Decided]. Empty means zero. Currently only wet rentals.

| Column | Notes |
|---|---|
| Rental type | Wet / Dry |
| Aircraft rental | As billed. |
| Fuel | Mainly for dry rentals or own fuel purchases. |
| Instructor | As billed. |
| Fees | Landing, parking, navigation fees. |
| Other flight costs | Anything else tied to this flight. |
| Currency | CAD, USD, CHF, EUR, ... The currency on the bill. Defaults to the main currency from `Settings`. |
| Main currency | Copied from `Settings` when the cost is entered, then frozen. If the main currency changes later, this entry keeps its old value. |
| Exchange rate | Today's rate from the entry currency to the main currency, looked up by the script when the cost is entered, then frozen. 1 when both are the same. Can be overwritten. |
| Cost total | Calculated, in the entry currency. |
| Cost total (main) | Calculated: cost total x exchange rate, in this entry's main currency. All reports start from this value and convert it to the display currency. |
| Cost note | Free text, for example the invoice number. |

Non-flight purchases (headset, medical, exams, books, memberships) go in the `Expenses` tab, see [overview.md](overview.md).

## D. Other (not printed)

| Column | Notes |
|---|---|
| Notes | Private notes, weather, lessons learned. |
| Air time | Optional, if I want to track it next to block time. |

## Print layout

The print layout stays as in the reference PDF: left page with section A columns, right page with section B, 22 rows per page, page total, forwarded, to date, certification line and GRAND TOTAL box. Sections C and D are never printed.

The print engine and its plan are in [print.md](print.md).

**Take-offs and landings [Decided]:** all four counts are printed, day and night take-offs and landings, in four columns.

**Sign-off page [Decided, later phase]:** the printout gets a page for flight review certifications with the wording from Standard 421.05 (1): "This is to certify that the skill requirement for ___ (permit or licence) has been met", plus date, instructor name, signature and licence number. The instructor signs it, and the scan is linked in the `Certifications` tab. See [regulations.md](regulations.md).

**Records pages [Decided, later phase]:** the printout can include records pages similar to the paper logbook's: pilot details and address history from `Pilot`, and permits, licences, ratings and the other certifications from `Certifications`, grouped by kind. `Certifications` is stored as one table, but must print like the paper pages.

**Ground-only rows [Decided, as in the original print engine]:** entries without flight time (for example ground school) are not printed by default. A setting in the `Print Settings` tab, "Include entries without flight time" (default No), switches them on. Page totals, forwarded and to date only cover the printed entries, and FORWARDED on the first printed page includes all earlier entries that pass the same filter, so the grand total equals the Dashboard total by default.

## Open points

- The paper logbook has the route of flight on the cross-country part of the right page; the printout has From/To on the left page. Keeping the printout version.
