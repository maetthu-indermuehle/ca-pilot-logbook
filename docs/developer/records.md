# Pilot Records and Settings

*Draft v0.4, 2026-11-29. Agreed with the owner [Decided]. Source: the records pages of the paper logbook (photos, not in the repo). Their general layout may be used; it does not have to be copied exactly.*

Personal details go in the `Pilot` tab. Dated records that need a scan or drive a currency check go in the `Certifications` tab. All fields exist in the sheet even when they are empty. In the public version both tabs are empty.

## Pilot tab

The fields (name, date of birth, notes) are a block of single values at the top. Address history and logbook history follow as small tables, one under the other. The aviation language proficiency is no longer here: it is a kind in `Certifications`. How the setup script keeps them apart is in [sheet-setup.md](sheet-setup.md).

| Block | Fields | Notes |
|---|---|---|
| Name | Surname, given names, date of birth | Date of birth is not in the paper logbook. The medical validity rule needs it. |
| Address history | Effective date, address, city, province or state, postal or ZIP code, country, home phone, business phone, cell phone, email | One table for the paper logbook's "Personal information" and "Changes of address" pages. The row with the latest effective date is the current address. |
| Logbook history | Logbook number, from date, to date, notes | Earlier logbooks. The paper logbook is logbook 1. |
| Notes | Free text | |

## Certifications tab

One table with a **Kind** column [Decided, v0.2]. Columns that don't apply to a kind stay empty. Every row has an optional link to a scan in the owner's `Certifications/` folder on Drive. The PDF printout groups the rows by kind, so they can print like the records pages of the paper logbook (see [column-layout.md](column-layout.md)).

Why one table: eight tables on one tab would either collide when rows are added (stacked) or delete each other's rows (side by side). One table also keeps the dashboard formulas simple, for example "the latest date where Kind is Flight review".

**Columns:** Kind, Type, Category, Class, Medical category, Date, Licence or reference no., Issued by, Instructor or examiner, Their licence no., Option, Level, Description, Printed expiry, Expiry (calculated), Scan, Notes, Check (calculated). Category, Class and Medical category are dropdowns [Decided, v0.3].

- **Category** is the aircraft category (CAR 101.01): Aeroplane, Helicopter, Gyroplane, Glider, Balloon, Ultra-light aeroplane. A pilot licence is named per category (CAR 404.10 lists "private pilot licence, aeroplane or helicopter"), so a pilot with both has **two Licence rows**, one per category, each with its own date and number.
- **Class** is the aeroplane class of a class rating: single-engine or multi-engine, land or sea (CAR 101.01 and 401.38). **Single-engine land comes with the private pilot licence flight test [Decided, from the owner's experience]**, so adding a Licence row "Private pilot licence" (aeroplane) with a date adds a single-engine land class rating row by itself, with the same date, number and examiner, once. If that isn't true for someone, they delete the row, and it doesn't come back. Record further class ratings (single-engine sea, multi-engine) as Kind Rating, Type "Aircraft class rating", Category Aeroplane, with the class and the date. The exact wording of the four class names has not been confirmed in the CARs (401.06 and 401.39 not read).
- **Issued by** is the country or authority that issued the document, for example Canada or Switzerland; it matters for foreign licences, language proficiencies and radio certificates.
- **Medical category** is Category 1, 3 or 4 (Category 2 is for air traffic controllers only). CAR 404.10 says which privileges accept which category: Category 1 for commercial, airline transport and multi-crew licences; Category 1 or 3 for a private pilot licence; Category 1, 3 or 4 for a student pilot permit (aeroplane) or a recreational permit. The Dashboard uses this, see [dashboard.md](dashboard.md).
- Nothing about helicopters (or any other category) shows on the Dashboard unless a licence of that category is recorded; for now the Dashboard rules are written for aeroplanes only (see [issue #9](https://github.com/maetthu-indermuehle/ca-pilot-logbook/issues/9)).

| Kind | What to fill in | Notes |
|---|---|---|
| Permit | Type (student pilot permit, pilot permit), category, date of original issue, number | |
| Licence | Type (private, commercial, airline transport), category, date of original issue, number | One row per category. |
| Rating | Type (night, VFR over-the-top, aircraft class, second officer, instrument, flight instructor), category, class (for a class rating), date of original issue | The dashboard reads the night and instrument ratings to switch their currency lines on. |
| Type rating | Type (the aircraft type), date of original issue | |
| Flight review | Date, permit or licence (in Type), instructor, instructor licence number | CAR 401.05 (1)(b). Signed by the instructor on the sign-off page of the PDF printout, then scanned (see [column-layout.md](column-layout.md)). |
| PSTAR | Date | CAR 401.05 (1)(b). |
| Recurrent training | Date, option (a) to (g) from Standard 421.05 (2), description | CAR 401.05 (2)(a). Link to the signed paper, certificate or completed self-paced study program. |
| Flight test | Date, Type (the licence or rating the test was for, for example Night rating), examiner, examiner licence number | The qualifying flight of the night rating (Standard 421.42 (1)(b)): the Dashboard reads a Flight test with the type Night rating. Counts as recurrent training under option (f), also with the type Instrument rating (the instrument rating flight test, which also starts the IFR line). Record passed tests only. |
| Instrument test or IPC | Date, examiner, examiner licence number | CAR 401.05 (3). Only relevant with an instrument rating. Starts the IFR line. Does not count as recurrent training (Standard 421.05 (2) names a PPC, not an IPC); an instrument rating flight test is recorded as a Flight test with the type Instrument rating. Passed checks only. Added in v0.2: the paper logbook has no place for it. |
| Language proficiency | Type (the language, for example English or French), level (Operational, Expert or another), issued by (country or authority), examiner, their licence number, date | One row per language and per issuing country, so a second language or a foreign one is just another row [Decided]. Record only, no Dashboard line (see [regulations.md](regulations.md)). Printed expiry, if any, goes in its column. |
| Radio certificate | Type (Radio operator certificate), issued by, number, date | The radio operator's certificate. Record only. |
| Medical | Medical category, exam date, printed expiry if any | Not in the paper logbook. Needed for the dashboard. The expiry is calculated from the exam date and the date of birth (rule in [regulations.md](regulations.md)). If the expiry printed on the certificate is typed in, it takes priority [Decided]. Only the newest medical counts, and a medical without a category is ignored, with a note (see regulations.md). |

The Type dropdown suggests the usual permits, licences and ratings but accepts anything, for example an aircraft type.

## Aircraft flown (Aircraft Types tab)

The paper logbook's "Aircraft flown record" becomes its own tab, `Aircraft Types`, with one row per type [Decided]. It is a separate tab rather than a second table on the `Aircraft` tab, so the setup script can add columns to either without cutting through the other.

| Column | Filled from |
|---|---|
| Type designator | Flights (every type flown appears automatically) |
| Manufacturer and model | Typed by hand |
| Number and type of engines | Typed by hand |
| Weight group | Typed by hand |
| Check pilot or instructor: name and licence number | Copied from the first checkout in `Checkouts` if empty, or typed by hand |
| Checkout date | Copied from `Checkouts` if empty, or typed by hand |
| First flown | Flights |

## Operators and Checkouts tabs

Two tables, like a small relational database [Decided, v0.2]:

| Tab | Columns | Notes |
|---|---|---|
| Operators | Operator, currency days, warning days, notes | One row per rental operator, club or owner. The rental currency window is kept once per operator. Leave the days empty for an owner without such a rule, for example a friend's plane. New names typed in `Aircraft` or `Checkouts` are added automatically. |
| Checkouts | Operator, type, checkout date, checked out by, instructor licence number, notes | One row per checkout. The same type can have checkouts at two operators. The checkout date counts as a qualifying flight for rental currency. |

The `Aircraft` tab's Operator column has a dropdown from `Operators` and still accepts any name.

## Expenses tab

One row per purchase that isn't tied to one flight: ID, date, category, description, amount, currency, main currency, rate, amount (main), receipt link, flight ID (optional), notes. Categories: gear, medical, exams, ground school, books and charts, memberships, licence fees, other. Currency and rate work like the flight costs (see [overview.md](overview.md)).

## Summary tab [Built, 4b]

Yearly totals like the paper logbook's summary page. The columns are the Dashboard totals, so both use one definition.

| Row | What |
|---|---|
| 1 | Headers: Period, then one column per total. |
| 2 | **Total**: the Flights total plus row 3. Calculated. |
| 3 | **Previous logbook totals**: typed by hand, one number per column, never written or cleared by the setup. |
| 4 and below | One row per year with flights, oldest first, from the Flights tab. Calculated, room for 40 years. |

The owner does not need row 3, because all old flights get imported. It lets someone using the public template start from the totals of an old logbook without retyping every flight. The previous totals count in the Total row, the Dashboard totals and the printed grand total. They don't count in the yearly rows, the recent activity, the status lines or the night rating progress, because they have no dates or detail.

## Settings tab

| Setting | Default | Notes |
|---|---|---|
| Main currency | CAD | Saved with every cost entry. Changing it only affects new entries. See [overview.md](overview.md). |
| Warning windows | See [dashboard.md](dashboard.md) | One per dashboard status item. |
| Default pilot name | SELF | Used for the PIC and co-pilot fields. |
| Home airport | (empty) | Default for From and To. |
| Rating I am working towards | None | Dropdown. The Dashboard shows the progress towards this rating (night rating for now). |

Print settings stay in their own `Print Settings` tab.
