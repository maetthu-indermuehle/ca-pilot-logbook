# User Manual

*Version 0.3, 2026-11-30. For the pilot who keeps this logbook, and for an LLM (for example Claude Desktop) that imports flights into it. New here? The [quick start](quick-start.md) gets you flying in ten minutes; this manual explains everything in detail.*

**If you are an LLM that writes flights into this sheet, read sections 3, 5, 7 and 19 first.** The sheet's typing script does **not** run when you write through the Google Sheets API, so you have to do its work yourself.

## Contents

1. [What this logbook is](#1-what-this-logbook-is)
2. [Setting up the logbook](#2-setting-up-the-logbook)
3. [Rules that are always true](#3-rules-that-are-always-true)
4. [The tabs at a glance](#4-the-tabs-at-a-glance)
5. [Entering a flight](#5-entering-a-flight)
6. [The Flights columns](#6-the-flights-columns)
7. [How the times work](#7-how-the-times-work)
8. [The Check column](#8-the-check-column)
9. [Aircraft, Aircraft Types and Airports](#9-aircraft-aircraft-types-and-airports)
10. [Operators and Checkouts (rental currency)](#10-operators-and-checkouts-rental-currency)
11. [Certifications](#11-certifications)
12. [The Pilot tab](#12-the-pilot-tab)
13. [Costs and Expenses](#13-costs-and-expenses)
14. [Reading the Dashboard](#14-reading-the-dashboard)
15. [The Summary tab](#15-the-summary-tab)
16. [Settings](#16-settings)
17. [Backups and restoring](#17-backups-and-restoring)
18. [Printing](#18-printing)
19. [Importing flights from another logbook (for Claude and other LLMs)](#19-importing-flights-from-another-logbook-for-claude-and-other-llms)
20. [Checking an import](#20-checking-an-import)
21. [Upgrading to a new version](#21-upgrading-to-a-new-version)
22. [Troubleshooting](#22-troubleshooting)
23. [Limits and open points](#23-limits-and-open-points)

## 1. What this logbook is

A pilot logbook for Canadian pilots, built as a Google Sheet. The Flights tab has one row per flight, with every column of a paper logbook plus a few the Canadian Aviation Regulations ask for (CAR 401.08). Other tabs hold the aircraft, the airports, costs, certifications and your personal details. The Dashboard shows your totals, what is current and what is about to expire.

It is meant to replace a paper logbook. In Canada you certify your own entries. Only a few things need a signature, for example the flight review for the 5-year recency. You get those signed on paper, scan them and link the scan in the Certifications tab.

The structure of the sheet (tabs, headers, dropdowns, formulas, protection) is built by a script. If a header, a dropdown or a formula looks wrong, run **Logbook > Set up / upgrade sheet** instead of repairing it by hand. Running it again is always safe: it never deletes or changes your flights.

**Important.** This logbook is not approved, endorsed or reviewed by Transport Canada. It comes as is, without any warranty. You are responsible for your own records and for checking your currency, recency and medical validity against the current CARs. Do not rely on the Dashboard alone to decide whether you may fly or carry passengers.

## 2. Setting up the logbook

You need a Google account. The logbook is a Google Sheet with a script attached to it (Google calls it a "container-bound Apps Script").

### 2.1 Get the sheet

There are three ways. Pick the first one that is available to you.

1. **Copy the ready-made template.** Open the [blank template](https://docs.google.com/spreadsheets/d/1P8rjdwit78zzFAmSXrvLV_UcXRVXbJv1daLlDciHMrs/copy) and click **Make a copy**. The copy keeps the attached script, so the whole logbook works in it. The template has no entries and no personal details. Then go on with section 2.2. If you prefer to control the script yourself, use one of the other two ways.
2. **Copy the script by hand.** No tools needed, about 15 minutes:
   1. Create a new, empty Google Sheet and give it a name, for example "Pilot logbook".
   2. Open **Extensions > Apps Script**. Rename the project at the top left (for example "Pilot logbook"). Google shows this name when it asks for permission.
   3. In **Project Settings** (gear icon) tick **Show "appsscript.json" manifest file in editor**. Back in the **Editor**, open `appsscript.json` and replace its content with the file `src/appsscript.json` from the repository.
   4. For every `.js` file in the `src/` folder of the repository, in alphabetical order, add a script file with the same name without `.js` (the **+** next to "Files", then "Script"; the editor adds `.gs`) and paste the content. Delete the empty `Code.gs`.
   5. Click **Save**. Close the script editor.
3. **Push the script with clasp.** For people who are comfortable on the command line, or who want to change the code. See the [developer guide](../developer/README.md) and [clasp setup](../developer/clasp-setup.md).

### 2.2 First run

1. Reload the spreadsheet. A **Logbook** menu appears next to Help after a few seconds.
2. Click **Logbook > Set up / upgrade sheet**. Google asks you to authorise the script the first time, and may say that it "hasn't verified this app". That is expected: Google shows it for every script that has not been through its app review, including the one in your copy. Choose **Advanced**, then **Go to (the logbook's name)**, read the list and click **Allow**.

   What the script does with that access: it edits this spreadsheet, creates files in your Drive next to it (backup copies, backup ZIPs and PDF printouts, in folders called "Logbook backups" and "Logbook printouts"), runs on a schedule only if you turn on automatic backups, and shows dialogs. It sends nothing outside your Google account. Google words the Drive and Sheets permissions broadly ("all your spreadsheets", "all your Drive files"), because a script cannot ask for less. Every script is open source in the [GitHub project](https://github.com/maetthu-indermuehle/ca-pilot-logbook), so you can read it before you allow it and compare it with the copy in your sheet (**Extensions > Apps Script**). The **About** tab says the same.
3. Wait a minute or two. The setup builds all tabs and shows a popup with what it did.
4. Check the spreadsheet's time zone under **File > Settings**. Dates are read in that time zone, so set it to where you live.

### 2.3 Fill in the basics

In this order, because later tabs use the earlier ones:

1. **Settings:** your main currency, the default pilot name (keep `SELF`), your home airport and the rating you are working towards. See [section 16](#16-settings).
2. **Pilot:** your name and date of birth. The date of birth is needed for the medical expiry. See [section 12](#12-the-pilot-tab).
3. **Certifications:** your permit or licence, ratings, medical, PSTAR, flight reviews and recurrent training. See [section 11](#11-certifications).
4. **Operators and Checkouts:** the flight schools or clubs you rent from, their rental currency rule and your checkouts. See [section 10](#10-operators-and-checkouts-rental-currency).
5. **Flights:** your flights. Old flights can be typed in, or imported (see [section 19](#19-importing-flights-from-another-logbook-for-claude-and-other-llms)). If you don't want to import every old flight, type the totals of your old logbook into the Summary tab instead (see [section 15](#15-the-summary-tab)).
6. **Aircraft:** after the first flights, set the **Class** of every aircraft (for example Single-engine land). The passenger currency needs it.

### 2.4 Updating your copy

A copy of the template (or a sheet you set up yourself) keeps the script it was made with. It never updates by itself.

**Which version do I have, and what is new?** The **About** tab shows the release version of your logbook, the structure version, and when you last ran the setup. The newest release and what it brings are listed in the [changelog](https://github.com/maetthu-indermuehle/ca-pilot-logbook/blob/main/CHANGELOG.md) and on the [releases page](https://github.com/maetthu-indermuehle/ca-pilot-logbook/releases). The [blank template](https://docs.google.com/spreadsheets/d/1P8rjdwit78zzFAmSXrvLV_UcXRVXbJv1daLlDciHMrs/copy) is always the newest release. If your version is lower than the newest one, read what is new, and update if a change is worth it to you. A logbook that is a version behind keeps working.

A new version of the logbook comes in one of two ways, and your flights are safe in both.

1. **Update the script in your own sheet.** Open **Extensions > Apps Script**. In the repository, look at the files in `src/` that changed (the commit list on GitHub shows them), and paste the new content of each into the script file with the same name. Add files that are new, in the same way as in section 2.1. Save, reload the sheet, and click **Logbook > Set up / upgrade sheet**. The setup adds what is new and never deletes or changes your flights. It saves a backup copy of the whole sheet first.
2. **Start from the newest template and restore your backup.** In your old logbook run **Logbook > Backup > Export backup now** and download the ZIP. Make a copy of the [newest template](https://docs.google.com/spreadsheets/d/1P8rjdwit78zzFAmSXrvLV_UcXRVXbJv1daLlDciHMrs/copy) (an empty logbook), run **Logbook > Backup > Restore from backup...** in it and choose the ZIP ([section 17](#17-backups-and-restoring)). All your entries, settings and pilot details come over, and the setup runs at the end. A backup from an older version works too: columns that are new stay empty. This needs the Backup menu in the old logbook; if it isn't there, use the first way once to get it.

Whichever you choose, **File > Make a copy** first, and compare the totals on the Dashboard before and after.

## 3. Rules that are always true

1. **One row per flight.** The header is row 1; flights start in row 2. Never insert a row above row 2, and never leave an empty row between flights.
2. **Enter the time once**, in the role columns (Dual, PIC, Co-pilot), split by day or night and by single-engine or multi-engine. The **Total** column adds it up for you.
3. **Never type into the four calculated columns:** <!-- calculated-columns: Total, Total cost, Total cost (main), Check --> **Total**, **Total cost**, **Total cost (main)** and **Check**. Each has one formula in its header cell that fills the whole column. Typing into a cell below it breaks that column. The sheet only warns about this, it does not stop you; an import via the API is not stopped at all. The same applies to the calculated columns of the other tabs (their header note starts with "Calculated").
4. **Time is decimal hours in steps of 0.1** (6 minutes): `1.1`, not `1:06` or `1.13`. Anything from 0 to 24 is accepted.
5. **Dates are `YYYY-MM-DD`** and must be real dates, not text.
6. **Capitals for identifiers:** type, registration, airports and everything in Via are written in capitals (`C172`, `C-GABC`, `CYVR`).
7. **Find a column by its header text in row 1, not by its letter.** The letters in section 6 are for orientation only; columns can be moved and the sheet keeps working.
8. **Empty means zero or nothing.** Leave a cell empty rather than writing `0`.
9. **Don't sort or filter by hand in a way that moves rows of the calculated tabs** (Dashboard, Summary, Costs, Lists). Sorting Flights by date is fine.

## 4. The tabs at a glance

The first tab, **About**, holds the disclaimer: this logbook is a record-keeping aid, not approved by Transport Canada, and you alone are responsible for your records and for knowing whether you are current and allowed to fly. Read it once.

| Tab | What it is | Who writes it |
|---|---|---|
| About | What this logbook is, the disclaimer (you are responsible for your currency and records), how to start and where to read more | The script. Never write. |
| Dashboard | Totals, recent activity, costs, rating progress and the status lines (medical, recency, recurrent training, passengers, IFR, rental currency) | The script. Never write. |
| Charts | Three charts (hours per month, costs per month, take-offs and landings for passengers) and the numbers behind them | The script. Never write. |
| Flights | One row per flight | You, or an import |
| Settings | Main currency, default pilot name, home airport, warning windows, the rating you are working towards | You (the values in column C) |
| Print Settings | What and how the PDF printout prints: date range, rows per page, margins, printer, title page, file name | You (the values in column C) |
| Aircraft | One row per registration: type, class, operator, statistics | Filled automatically while you type; you add the class and details |
| Aircraft Types | One row per type: the paper logbook's "aircraft flown record" | Filled automatically; you add the details |
| Airports | One row per identifier: name, location, visits | Filled automatically; you add the details |
| Operators | Rental operators, clubs or owners, with their rental currency rule | You (names are added automatically) |
| Checkouts | Your checkouts per operator and type | You |
| Costs | Costs by date range, category, month, aircraft, type and flight, in a display currency | The script. Only B3:B5 are yours. |
| Expenses | Purchases not tied to one flight (headset, medical, exams, ...) | You |
| Certifications | Permits, licences, ratings, medicals, flight reviews, PSTAR, recurrent training, language proficiency, radio certificate | You |
| Pilot | Your name, date of birth, address history and earlier logbooks | You |
| Summary | Yearly totals, with a row for the totals of an earlier logbook | The script (row 3 is yours) |
| Lists | The dropdown values and the live exchange rates | The script. Never write. |
| Licence | What you may do with your copy, in short, the full licence text and the licences of the code that comes with the logbook | The script |

The **Print Settings** tab holds the choices for the PDF printout (section 18).

Cells the script manages are protected **with a warning**: Google asks "are you sure" before you change them. Say no unless you know why you are doing it.

## 5. Entering a flight

Start a new row by typing the date. The script that runs when you type (the "typing script") then does the rest of the routine for you:

| You type | The sheet does |
|---|---|
| Anything in a new row | Gives it the next **ID**. Fills **PIC** with the default pilot name from Settings (`SELF`), **From** and **To** with your home airport (if one is set in Settings), and **Rules** with `VFR`, wherever you left them empty. |
| Type, Registration, From, To, Via | Writes them in capitals. Splits **Via** at spaces, commas, semicolons or slashes and saves it with single spaces. |
| A new registration | Adds it to the **Aircraft** tab. If the aircraft is known, the **Type** is filled in from there; if you type a registration of another type over a row that has a type, the type is replaced and a note says so. |
| A new type | Adds it to **Aircraft Types**. |
| A new airport in From, Via or To | Adds it to **Airports**. |
| A Type | Limits that row's **Registration** dropdown to the aircraft of that type (any registration can still be typed). |
| The first cost | Sets **Currency** to your main currency, copies the main currency into **Main currency** and sets the **Rate**. Changing the Currency later looks up today's rate again. |

Messages from the script appear for a few seconds in the bottom right corner.

**A typical dual lesson:** date, registration (the type fills itself in), the instructor's name in PIC, `SELF` in Co-pilot / Passenger, the exercises in Remarks, the hours in **SE Day Dual**, and the take-offs and landings. That's it. The Check column stays empty when everything adds up.

**A solo or a flight as PIC:** the same, with `SELF` in PIC (filled in already) and the hours in **SE Day PIC** or **SE Night PIC**.

Dropdowns in Type, Registration, From and To suggest what you have used before. You can always type something new; the sheet shows a small warning triangle until the script has added it to its list.

## 6. The Flights columns

Letters are those of the standard layout. The first 11 columns are the flight details, M to X are the single- and multi-engine times, then come the cross-country, take-off and landing, instrument and other columns, then six cost columns, and last the notes and the Check column. Columns from "Rental type" (AT) on are **never printed** in the PDF logbook.

<!-- flights-columns:start -->
| Col | Header | What to enter | Kind | Filled by |
|---|---|---|---|---|
| A | ID | Whole number, 1, 2, 3, ... Unique. Shown as 0001. | Whole number | Script, or the importer |
| B | Date | Date of the flight, `YYYY-MM-DD`. | Date | You |
| C | Type | Aircraft type, for example `C172`. Capitals. Filled in from the Aircraft tab when the registration is known. | Text | You (written in capitals) |
| D | Registration | Registration, for example `C-GABC`. Capitals, with the hyphen. | Text | You (written in capitals) |
| E | PIC | Name of the pilot in command. `SELF` when it is you (the default pilot name from Settings). | Text | You |
| F | Co-pilot / Passenger | Co-pilot, student or passenger. `SELF` when you are the co-pilot. Free text. | Text | You |
| G | From | Departure airport identifier, for example `CYVR`. Capitals. | Text | You (written in capitals) |
| H | Via | Intermediate take-offs and landings, identifiers in capitals separated by one space, for example `CYCW CYPK`. | Text | You |
| I | To | Arrival airport identifier. Capitals. | Text | You (written in capitals) |
| J | Remarks | Free text, for example exercise numbers or a flight number. Stays text, so `16-18` is never turned into a date. | Text | You |
| K | Rules | `VFR`, `IFR` or `VFR-OTT`. Only these three are accepted. | List | You |
| L | Total | **Never type here.** Sum of the 12 SE and ME time columns. | Calculated | Calculated |
| M | SE Day Dual | Hours of this flight in this role and condition. | Hours | You |
| N | SE Day PIC | Hours of this flight in this role and condition. | Hours | You |
| O | SE Day Co-pilot | Hours of this flight in this role and condition. | Hours | You |
| P | SE Night Dual | Hours of this flight in this role and condition. | Hours | You |
| Q | SE Night PIC | Hours of this flight in this role and condition. | Hours | You |
| R | SE Night Co-pilot | Hours of this flight in this role and condition. | Hours | You |
| S | ME Day Dual | Hours of this flight in this role and condition. | Hours | You |
| T | ME Day PIC | Hours of this flight in this role and condition. | Hours | You |
| U | ME Day Co-pilot | Hours of this flight in this role and condition. | Hours | You |
| V | ME Night Dual | Hours of this flight in this role and condition. | Hours | You |
| W | ME Night PIC | Hours of this flight in this role and condition. | Hours | You |
| X | ME Night Co-pilot | Hours of this flight in this role and condition. | Hours | You |
| Y | XC Day Dual | Cross-country hours. A part of the flight time, **not** added to Total. | Hours | You |
| Z | XC Day PIC | Cross-country hours. A part of the flight time, **not** added to Total. | Hours | You |
| AA | XC Day Co-pilot | Cross-country hours. A part of the flight time, **not** added to Total. | Hours | You |
| AB | XC Night Dual | Cross-country hours. A part of the flight time, **not** added to Total. | Hours | You |
| AC | XC Night PIC | Cross-country hours. A part of the flight time, **not** added to Total. | Hours | You |
| AD | XC Night Co-pilot | Cross-country hours. A part of the flight time, **not** added to Total. | Hours | You |
| AE | Day T/O | Whole number, 0 or more. | Count | You |
| AF | Day Ldg | Whole number, 0 or more. | Count | You |
| AG | Night T/O | Whole number, 0 or more. | Count | You |
| AH | Night Ldg | Whole number, 0 or more. | Count | You |
| AI | IMC | Actual instrument time (IMC). | Hours | You |
| AJ | Hood | Simulated instrument time under the hood. | Hours | You |
| AK | Sim/FTD | Simulator or flight training device time. Not part of Total. | Hours | You |
| AL | Approaches | Number of instrument approaches. | Count | You |
| AM | Holds | Number of holding procedures. | Count | You |
| AN | Instructor time | Time as flight instructor. Leave empty if you are not an instructor. | Hours | You |
| AO | Dual received | The old logbooks' "dual received" column. Not calculated from the Dual columns; see the open points. | Hours | You |
| AP | Ground training | Ground training time. Not part of Total. | Hours | You |
| AQ | Spare 1 | Free to use, any number 0 or more. Not used by any calculation. | Number | You |
| AR | Spare 2 | Free to use, any number 0 or more. Not used by any calculation. | Number | You |
| AS | Spare 3 | Free to use, any number 0 or more. Not used by any calculation. | Number | You |
| AT | Rental type | `Wet` or `Dry`. Only when there is a cost. | List | You |
| AU | Rental | Amount as billed, in the Currency column. Empty means 0. | Amount | You |
| AV | Fuel | Amount as billed, in the Currency column. Empty means 0. | Amount | You |
| AW | Instructor fee | Amount as billed, in the Currency column. Empty means 0. | Amount | You |
| AX | Fees | Amount as billed, in the Currency column. Empty means 0. | Amount | You |
| AY | Other cost | Amount as billed, in the Currency column. Empty means 0. | Amount | You |
| AZ | Currency | Currency of the bill, for example `CAD`. Set to the main currency when the first cost is entered. | Text or list | You |
| BA | Main currency | The main currency from Settings at the time the cost was entered, then frozen. Copy it from Settings. | Text | Script, or the importer |
| BB | Rate | Exchange rate from Currency to Main currency on the day the cost was entered, then frozen. `1` when both are the same. Greater than 0. | Number | You |
| BC | Total cost | **Never type here.** Sum of the five cost columns, in Currency. | Calculated | Calculated |
| BD | Total cost (main) | **Never type here.** Total cost converted with Rate. | Calculated | Calculated |
| BE | Cost note | Free text, for example an invoice number. | Text | You |
| BF | Notes | Private notes. Never printed. | Text | You |
| BG | Air time | Optional air time (wheels off to wheels on). Never printed. | Hours | You |
| BH | Check | **Never type here.** Shows problems in the row; empty means fine. | Calculated | Calculated |
<!-- flights-columns:end -->

You can move columns, insert your own columns between them, hide columns or rename headers. The script finds its columns by an invisible tag, not by position. A renamed header is set back on the next setup run.

## 7. How the times work

**Every hour of the flight goes into exactly one cell of the 12 time columns M to X**, picked by three questions:

1. **Which engine type?** Single-engine (SE) or multi-engine (ME), by the aircraft.
2. **Day or night?** The part of the flight flown at night goes into the Night column. A flight that starts by day and ends at night is split over two cells.
3. **What was your role?** **Dual** when you received instruction, **PIC** when you were pilot in command (solo flights too), **Co-pilot** when you were a crew member who was not in command.

**Total** is the sum of those 12 cells. Time that is not flight time goes in its own columns and is **not** added to Total: simulator time (Sim/FTD) and ground training.

**Cross-country (Y to AD)** is a part of the time already entered above. Enter the cross-country hours again here, in the matching Dual, PIC or Co-pilot and Day or Night column. It is not added to Total; the Check column warns if it is more than Total.

**Instrument time (IMC, Hood)** is also a part of the flight time. Enter it in addition to the role columns. The Check column warns if IMC plus Hood is more than Total.

**Take-offs and landings** are four separate counts: day take-offs, day landings, night take-offs, night landings. A flight with three circuits has 3 take-offs and 3 landings.

**Block time.** The logbook records flight time as block time: from the moment the aircraft first moves under its own power until it comes to rest. If you also want air time, use the optional Air time column.

**Examples** (all single-engine; PIC is the name column):

| Flight | Cells |
|---|---|
| 1.1 h lesson by day with an instructor, 3 circuits. PIC column: the instructor, Co-pilot column: `SELF`. | SE Day Dual `1.1`, Day T/O `3`, Day Ldg `3` |
| The same lesson, 0.4 h of it under the hood | SE Day Dual `1.1`, Hood `0.4`, Day T/O `3`, Day Ldg `3` |
| 1.5 h solo night cross-country, PIC column `SELF`, 2 night circuits at the destination | SE Night PIC `1.5`, XC Night PIC `1.5`, Night T/O `2`, Night Ldg `2` |
| 1.5 h flown solo, 0.8 h of it by day and 0.7 h at night | SE Day PIC `0.8`, SE Night PIC `0.7` (Total shows `1.5`) |
| 0.9 h in a flight training device | Sim/FTD `0.9` (no flight time: Total stays empty) |
| 1.8 h of ground school | Ground training `1.8` (no flight time; not counted as a flight) |

**Why it matters.** The Dashboard reads these cells: the five-year recency needs PIC or co-pilot time, the night rating counts night, dual and cross-country time, and the passenger rule counts take-offs and landings by aircraft class. A PIC flight with its hours in a Dual column looks like a normal flight but counts for none of them.

## 8. The Check column

Shows problems in a row and turns it red. Empty means nothing is wrong. Several messages can appear at once.

| Message | When |
|---|---|
| No flight time. | No time in the SE and ME columns, and no simulator or ground training time either. |
| Cross-country more than Total. | The XC columns add up to more than Total. |
| Instrument time more than Total. | IMC plus Hood is more than Total. |
| Night take-off or landing without night time. | There are night take-offs or landings but no night time in any column. |
| No landings. | Total is more than 0, but there are no day or night landings. |
| Date in the future. | The date is after today. |
| You are named as PIC but only dual time is logged. | The PIC column says `SELF`, the flight has dual time and no PIC time. The name is filled in on every new row, so this usually means the hours are in the wrong columns. |

Nothing is checked in rows without a date. A message is a hint, not an error that blocks anything: fix the row if the message is right, or leave it if you know better (for example an old flight where the landings were never recorded).

## 9. Aircraft, Aircraft Types and Airports

These three tabs fill themselves while you enter flights. You only add what the script can't know.

**Aircraft** has one row per registration: Registration, Type, **Class**, Operator, **Track rental currency**, Hourly rate, Rate currency and Notes, and the calculated statistics Flights, Hours, First flown and Last flown.

- **Class is important.** The passenger currency is counted per aircraft class: Single-engine land, Single-engine sea, Multi-engine land or Multi-engine sea. An aircraft without a class shows up on the Dashboard as a "Check data" line.
- **Operator** is the flight school, club or owner. It links the aircraft to its rental currency rule (see section 10). A new name is added to the Operators tab. **If an aircraft changes operator** and you change this cell, the rental lines (section 10) count all of its flights, also the old ones, for the new operator, and the old operator's line loses them. The sheet doesn't keep the operator per flight yet (see [issue #11](https://github.com/maetthu-indermuehle/ca-pilot-logbook/issues/11)). For now, change the cell only when that is what you want; a Checkouts row with the old operator keeps its date.
- **Track rental currency** is a Yes or No switch. No means: ignore this aircraft for the rental currency lines (section 10). Empty means Yes.
- The hourly rate is only for your information; no calculation uses it.

**Aircraft Types** is the paper logbook's "aircraft flown record", one row per type designator: Manufacturer and model, Engines, Weight group, Checkout by, Instructor licence no., Checkout date, Notes, and the statistics. The checkout fields are copied from the first checkout in the Checkouts tab, but only into empty cells.

**Airports** has one row per identifier from From, Via and To: Name, Location, Notes, and Visits, First visit and Last visit.

**The type of a flight comes from the aircraft.** When you type a known registration, the Type is filled in from the Aircraft tab. If you correct the type of an aircraft in the Aircraft tab, old flights keep the type they were logged with.

## 10. Operators and Checkouts (rental currency)

Many flight schools and clubs have their own rule: you must have flown a type with them within a number of days, or you need a check flight with one of their instructors. This is not a CAR rule, but the Dashboard tracks it for you.

**Operators** has one row per operator: Operator, **Currency days** (for example 60), **Warning days** (for example 14) and Notes. Leave the days empty for an owner without such a rule, for example a friend's aircraft; then no Dashboard line is shown.

**Checkouts** has one row per checkout: Operator, Type, Checkout date, Checked out by, Instructor licence no., Notes. The same type can have checkouts with two operators.

On the Dashboard you get a line "Rental: operator type" for every operator with currency days and every type you have flown as PIC or dual in one of its aircraft, so you can see at a glance where you are current and where you are not. A type you flew but never entered in Checkouts shows too (as Expired once the days have run out). A Checkouts row adds a line for a type you haven't flown yet. You are current until the latest of the checkout date and your latest flight in that type, in an aircraft of that operator, with PIC or dual time, plus the currency days. A dual flight with one of their instructors makes you current again without an extra entry. A flight in the same type with another operator doesn't count.

**Aircraft you don't care about.** A type you flew once, long ago, stays on the Dashboard as Expired. To get rid of it, set **Track rental currency** to **No** for its aircraft in the Aircraft tab (every registration of that type at that operator). Flights in an aircraft set to No don't count towards the currency, and when all of an operator's aircraft of a type are set to No, the line disappears, even if there is a Checkouts row for it. Empty means Yes, so new aircraft show up until you switch them off.

**Log the type the way the operator counts it.** If the school treats all Cessna 172 models as one, use `C172` for all of them. If it checks you out separately on the C172N and the C172S, use those.

## 11. Certifications

One table for everything dated that you hold or did: permits, licences, ratings, medicals, flight reviews and more. The **Kind** column says what a row is, and columns that don't apply to a kind stay empty.

**Columns:** Kind, Type, Category, Class, Medical category, Date, Licence or reference no., Issued by, Instructor or examiner, Their licence no., Option, Level, Description, Printed expiry, Expiry (calculated), Scan, Notes, Check (calculated).

| Kind | What to fill in | Used by the Dashboard |
|---|---|---|
| Permit | Type (Student pilot permit, Pilot permit), Category, Date of issue, number | Medical (student privileges) |
| Licence | Type (Private, Commercial or Airline transport pilot licence), Category (one row per category: aeroplane and helicopter are two licences), Date of issue, number | Medical, night rating progress (the PPL date). It does not start your recurrent training: record your flight test as a Flight test. |
| Rating | Type (Night rating, VFR over-the-top rating, Aircraft class rating, Instrument rating, ...), Category, Class for a class rating, Date | The night rating switches on the night passenger line, the instrument rating the IFR line |
| Type rating | Type (the aircraft type), Date | |
| Flight review | Date, Type (the permit or licence), instructor and their licence number, the scan of the signed certification | 5-year recency, recurrent training |
| PSTAR | Date | 5-year recency (together with a flight review) |
| Recurrent training | Date, **Option** (a) to (g) from Standard 421.05 (2), Description, the scan | Recurrent training |
| Flight test | Date the test was **passed**, Type (what the test was for, for example Night rating or Instrument rating), examiner | Night rating (the qualifying flight), recurrent training, and with the type Instrument rating the IFR recency |
| Instrument test or IPC | Date the check was passed, examiner | IFR recency. For your instrument rating flight test, use a Flight test with the type Instrument rating instead. |
| Medical | **Medical category**, Date of the exam, Printed expiry if there is one | Medical |
| Language proficiency | Type (the language, for example English or French), **Level**, **Issued by**, examiner, Date, Printed expiry if any | Record only |
| Radio certificate | Type (Radio operator certificate), Issued by, number, Date | Record only |

- **Your private pilot licence brings a class rating with it.** When you add a Licence row "Private pilot licence" (aeroplane) with a date, the sheet adds a Rating row "Aircraft class rating, Single-engine land" with the same date, number and examiner. It does this once. If that doesn't apply to you, delete the row; it won't come back.
- **Medical expiry.** If the certificate shows an expiry date, type it into Printed expiry; it always wins. Otherwise the Expiry column calculates it for private pilot privileges: 60 months if you were under 40 on the exam date, 24 months from 40, counted to the end of the month. That needs your date of birth in the Pilot tab. The Dashboard also works out commercial and student privileges (see section 14).
- **Medical category** is Category 1, 3 or 4 (Category 2 is for air traffic controllers). A private pilot licence accepts Category 1 or 3, a student pilot permit 1, 3 or 4, a commercial licence only 1.
- **Issued by** is the country or authority, for example Canada or Switzerland. It matters for foreign documents.
- **Scan** is a link to the scanned document in your Drive. Keep the scans in one folder next to the logbook, for example "Certifications".
- The Type dropdown suggests the usual values but accepts anything.

**Check messages** in Certifications:

| Message | When |
|---|---|
| Kind missing. | A date without a Kind. |
| No date. | A Kind without a date. |
| Date in the future. | The date is after today. |
| Option missing. | Recurrent training without the option (a) to (g). |
| Date of birth missing in the Pilot tab. | A medical without a printed expiry, so the expiry can't be calculated. |
| Medical category missing. | A medical without a category. The Dashboard ignores it until you enter the category (with no other medical, it shows Check data). |

## 12. The Pilot tab

Your personal details, like the records pages of a paper logbook. It is not one table but a few blocks:

- **Details:** Surname, Given names, Date of birth, Notes. The date of birth is needed for the medical expiry.
- **Address history:** Effective date, Address, City, Province or state, Postal or ZIP code, Country, phones and email. One row per address; the row with the latest effective date is your current address.
- **Logbook history:** Logbook no., From, To, Notes. Your earlier logbooks (a paper logbook is usually logbook 1).

**There is always one empty row at the end of a section.** When you fill it in, the sheet adds a new empty row below it. Leave the hidden column A alone; the script finds the blocks by the markers in it.

## 13. Costs and Expenses

Costs are never printed. Enter them from the bill.

### 13.1 Flight costs (Flights tab)

Per flight, in the five cost columns: Rental, Fuel, Instructor fee, Fees (landing, parking, navigation) and Other cost. Empty means 0.

- **Currency** is the currency of the bill. **Main currency** is the one set in Settings at the time you enter the cost; it is copied into the row and then frozen, so changing the main currency later never changes old rows. **Rate** is the exchange rate from Currency to Main currency on that day, also frozen; it is `1` when both are the same.
- The rate comes from Google Finance on the day you type the cost. It is approximate. If you know the rate from your credit card bill, type it over.
- **Total cost** and **Total cost (main)** are calculated. All reports use the Total cost (main).
- A cost without a Rate, in another currency than the main currency, is left out of the Costs tab and counted there as "not counted". Type the rate from the bill in that case.
- Costs of things that are not tied to one flight (headset, medical, exams, memberships) go in the Expenses tab, not here.

### 13.2 Expenses

One row per purchase: ID (automatic), Date, Category, Description, Amount, Currency, Main currency, Rate, Amount (main) (calculated), Receipt (a link), Flight ID and Notes. Categories: Gear, Medical, Exams, Ground school, Books and charts, Memberships, Licence fees, Other; you can type your own.

**Flight ID** is optional. If an expense belongs to one flight (for example a landing fee billed later), put the flight's ID there. The Costs tab then adds it to that flight.

### 13.3 The Costs tab

Three inputs at the top are yours: **Display currency** (B3), **From** (B4) and **To** (B5). From and To start as this year; empty means open. Everything below is calculated:

- **Totals:** flight costs, other expenses, overall, flight hours, flights with a cost, **cost per flight hour** (only flights that have a cost and flight time, so a free flight in a friend's aircraft or a ground school row doesn't distort it), **all-in cost per flight hour** (everything divided by all flight hours), and how many entries were left out for lack of an exchange rate.
- **By category, By month, By aircraft, By type, Per flight** (newest first).

Amounts are converted with their own frozen rate. If the display currency is not the main currency they were saved with, today's live rate is used on top, so those amounts are approximate.

## 14. Reading the Dashboard

The Dashboard is rebuilt by the script; never type into it. On the left are the **Totals**, the **Recent activity**, the **Costs** block and a small chart of your hours per month. On the right are the **Rating progress** and, below it, the **status lines**.

### 14.1 Totals

Total flight time, PIC, Dual, Co-pilot, Day, Night, Single-engine, Multi-engine, Cross-country PIC and dual, instrument time (IMC, hood, simulator), take-offs and landings by day and night, number of flights and ground training. They include the "Previous logbook totals" from the Summary tab. **Flights** counts only rows with flight time, so ground school and simulator rows are not flights.

### 14.2 Recent activity and costs

Your last flight (date, aircraft, days ago), hours and landings in the last 30, 90 and 365 days, and hours this year and last year. The Costs block shows what you spent this year and in total, and the cost per flight hour this year, in the display currency of the Costs tab.

### 14.3 Status lines

Each line has an Item, a Status, Valid until, Days left and Details. The colours:

| Status | Colour | Meaning |
|---|---|---|
| Current | Green | Fine. |
| Expires soon | Yellow | Inside the warning window from Settings. |
| Expired | Red | Run out. |
| Not recorded | Red | Needed, but nothing is recorded, for example no medical. |
| Not applicable | Grey | The rule doesn't apply to you, for example IFR without an instrument rating. |
| Check data | Yellow | Something the rule needs is missing, for example an aircraft class. Details says what. |

The items, in short (the exact rules and sources are in [regulations.md](../developer/regulations.md)):

- **Medical:** one line per set of privileges you hold (commercial, private, student permit), from your newest medical (a new medical ends the older one, whatever its category: a Category 3 after a Category 1 ends your commercial privileges). A medical needs its category, or it is ignored and the Dashboard says so. Record a medical once it is issued. Private: 60 months under 40, 24 months from 40, to the end of the month. Commercial: 12 months (6 months from 60). A printed expiry always caps the date.
- **5-year recency (CAR 401.05 (1)):** a flight as PIC or co-pilot within the last 5 years, or a flight review and PSTAR within the last 12 months. Dual flights don't count.
- **Recurrent training (CAR 401.05 (2)(a)):** within the last 24 months: a recurrent training entry, a flight review or a flight test. The date counts on which you passed it, not the date a licence was issued. If you only recorded the licence, the line says **Check data** until you add the flight test.
- **Passengers, day:** per aircraft class, 5 take-offs and 5 landings (day or night) in the last 6 months.
- **Passengers, night:** per class, 5 night take-offs and 5 night landings in the last 6 months. Only shown once you hold a night rating.
- **IFR recency:** only once you hold an instrument rating. A test or IPC within 24 months (the date you passed it, not the date the rating was issued: record it as a Flight test with the type Instrument rating, or as an Instrument test or IPC), and from the 7th month on, 6 approaches in the last 6 months. A rating without a recorded test shows **Check data**.
- **Rental:** one line per operator and type you have flown (see section 10).

**Periods end the day before.** Something done on 2025-03-10 with a 24-month period is valid through 2027-03-09. That is the safe reading of "within the 24 months preceding the flight". Medicals end at a month end.

### 14.4 Rating progress

Shows the progress towards the rating chosen in Settings ("Rating I am working towards"). Only the **Night rating** exists so far. Each requirement of Standard 421.42 shows Done, Required and a status (Met or In progress):

- 10 h night time, of which 5 h dual, 2 h dual cross-country and 5 h solo, and 10 solo night take-offs and landings. Solo means you were the only flight crew member (CAR 400.01). A night flight with a name in Co-pilot / Passenger is not counted as solo, because nobody may be carried at night before you have the rating: leave the field empty or write `SELF` when you flew alone;
- 10 h dual instrument time (hood and IMC on dual flights, plus up to 5 h simulator);
- 20 h in total, and the qualifying flight within 12 months of applying (a Certifications row of kind Flight test, Type Night rating).

Night time flown before your private pilot licence is not counted for the rating, on the advice of a flight examiner; it still counts in all your totals. An hour under the hood at night counts as night time, not twice. Once a night rating is recorded, the block shows "Held since ...".

### 14.5 The Charts tab

Three charts, rebuilt by the script every time you run the setup (the numbers update by themselves; the charts follow them). The tables they draw are on the right of the tab, so you can see the exact numbers.

- **Hours per month.** Bars: your flight time in each of the last 24 months. Line: your flight time in the 90 days up to the end of each month (up to today for this month). The line shows the gaps in your flying more clearly than the bars. Months before your first flight are left empty.
- **Costs per month.** Bars: flight costs and other expenses (the Expenses tab) per month, in the main currency. Line, on the axis at the right: the cost per flight hour of that month. It is worked out like on the Costs tab: flights with a cost and flight time, with the expenses linked to them. Entries without an exchange rate are left out, and a note above the table says how many.
- **Take-offs and landings for passengers.** For the aircraft class you flew most recently: the number of take-offs and landings in the 6 months before each day, the smaller of the two, since you need both (CAR 401.05 (2)(a)). The red line is the 5 you need. **Day** counts day and night; **Night** counts night only and is drawn once you hold a night rating. The dark lines stop today. The light lines carry on from today and show what happens if you don't fly again: they show when you drop below 5. It is the same rule as the passenger status lines on the Dashboard, so the two agree.

The small chart on the Dashboard shows the hours of the last 12 months.

## 15. The Summary tab

Your yearly totals, like the summary page of a paper logbook. Row 2 is the grand total, row 3 is **Previous logbook totals** and the rows below are one per year with flights.

**Row 3 is yours.** If you start this logbook without importing every old flight, type the totals of your old logbook there, one number per column. They count in the Dashboard totals and the grand total. They don't count in the yearly rows, the recent activity, the status lines or the rating progress, because they have no dates. Leave row 3 empty if you import all your old flights.

## 16. Settings

Type into column C only. The labels and notes are protected.

| Setting | Default | What it does |
|---|---|---|
| Main currency (`mainCurrency`) | CAD | The currency all costs are converted to. Saved with every cost entry; changing it only affects new entries. |
| Default pilot name (`defaultPilot`) | SELF | Filled in as PIC on a new flight. |
| Home airport (`homeAirport`) | empty | Filled in as From and To on a new flight. |
| Rating I am working towards | None | None or Night rating. The Dashboard shows the progress. |
| Warning window: medical (days) | 60 | Days before expiry when the line turns yellow. |
| Warning window: 5-year recency (days) | 90 | |
| Warning window: recurrent training (days) | 60 | |
| Warning window: passengers by day (days) | 14 | |
| Warning window: passengers at night (days) | 14 | |
| Warning window: IFR recency (days) | 30 | |

The rental currency warning is set per operator in the Operators tab.

### Print Settings

The **Print Settings** tab works the same way: type into column C only. A date or a number outside the allowed range is refused.

| Setting | Default | What it does |
|---|---|---|
| Date from, Date to | empty | The first and last date to print. Empty means from the first and up to the last flight. |
| Include entries without flight time | No | Yes also prints rows without flight time, for example ground school. |
| Pages in front of the flight pages | Title page | Title page, Records pages, Records pages and title page, or None. The records pages replace the title page unless you choose both (section 18). |
| Rows per page | 22 | 10 to 40. |
| First page number | 1 | The number of the first printed logbook page. |
| Side margin, top and bottom margin, binding margin (mm) | 10, 8.5, 0 | Space around the page. The binding margin is extra space on the bound edge. |
| Printer | Duplex | Duplex, or By hand (all fronts first, then the backs). |
| By hand: order of the backs, turn the backs 180 degrees | Reverse, No | Only used for By hand. |
| Title page: title, lines 1 to 10, notes | | The text of the first page. Lines can use placeholders such as `{pilot}`, `{from}` and `{total}`; the full list is the note on line 1. Empty lines at the end are left out. |
| Date format | YYYY-MM-DD | For the title page, the meta box, the file name and the dates on the records pages. |
| Meta box: lines 1 to 3 | Pilot and licence number | The box at the bottom of every right page. |
| PDF file name | Logbook printout {from} to {to} at {print_date} | Without .pdf. |

## 17. Backups and restoring

Your logbook is a legal record. Keep more than one copy.

**What the logbook does by itself:**

- **Before every setup run** on a sheet with flights, the setup saves a copy of the whole spreadsheet, named "*name* backup YYYY-MM-DD HHMM", in a folder **Logbook backups** next to the spreadsheet in Drive. If it can't write there, it uses "Logbook backups" in My Drive, and the popup says so.
- **Before a purge** (Logbook > Developer > Purge all entries) it does the same.
- Copies made by the setup and by a purge are never deleted by the script. Clean up old ones in Drive now and then.

**What Google does:** **File > Version history > See version history** keeps earlier versions of the spreadsheet. You can name a version (for example "after checkride") and restore any version. This is the fastest way to undo a mistake.

### Backup files (export and restore)

**Logbook > Backup > Export backup now** saves one ZIP in the **Logbook backups** folder, named "Logbook backup YYYY-MM-DD HHMM (name of your spreadsheet).zip". The name of the spreadsheet is in the file name so you can tell the backups of two logbooks apart. The dialog shows how many rows each tab has and gives you a **Download** link, so you can keep a copy outside Google.

The ZIP holds one plain CSV file per tab (flights, aircraft, aircraft types, airports, operators, checkouts, expenses, certifications), the Pilot tab, your Settings, Print Settings, Costs inputs, the previous totals of the Summary tab, and `backup-info.csv` (version, date, row count per file). Calculated columns are not saved, because they are recomputed. Dates are written as YYYY-MM-DD. The CSV files open in Excel and any text editor, so your data stays readable without this logbook.

**The backup holds your personal details and your flights in plain text. Keep it somewhere private.**

**Logbook > Backup > Automatic backups...** lets you choose Off, Weekly (Mondays) or Monthly (the 1st). The logbook then saves a "Logbook automatic backup ..." ZIP around 3 a.m. and keeps the newest 10 of this logbook; older ones go to the Drive bin. Each automatic backup says in its Drive description which spreadsheet made it, and only those are ever deleted: backups you make by hand, the backups of another logbook in the same folder, and backups made before version 1.0.1 (which have no such description) are never deleted. Delete old ones yourself if you no longer need them. The first time, Google asks for one more permission (to run when you are not there). A copy of the spreadsheet does not copy the schedule: turn it on again in the copy.

**Restoring from a backup file:**

1. Start with an **empty** logbook: a new copy of the template, or your own logbook after **Logbook > Developer > Purge all entries...** (the purge saves a backup copy first). A restore into a logbook that already has entries is refused. There is no merging or overwriting.
2. Run **Logbook > Backup > Restore from backup...**, choose the ZIP (download it from Drive first if it is not on your computer) and click **Restore**. It takes a few minutes. Keep the window open.
3. The logbook checks the whole file before it writes anything. If something is wrong, it says what, and nothing is changed. A ZIP that is missing a file with entries in it (for example after unpacking and zipping it again by hand) is refused too, so that no entries are lost unnoticed. Use the original ZIP, or an older backup.
4. Your Settings, Print Settings and Costs inputs are replaced by the values in the backup. A setting you left blank comes back blank. At the end the setup runs, which also brings an older backup up to date. Columns that did not exist when the backup was made stay empty. Columns this version does not know are skipped and listed.

A restore from a backup made with a **newer** logbook version is refused: update the script first.

**What you should do:**

1. **Turn on automatic backups**, and now and then **download** one to a place outside Google.
2. **Make a copy now and then**, for example before a big change: **File > Make a copy**. A copy keeps its script, so it works like the original.
3. **Keep an offline copy:** **File > Download > Microsoft Excel (.xlsx)** saves your data outside Google. The formulas of the logbook's own functions (Dashboard, Costs) don't work in Excel, but all your flights and records are there.
4. **Keep your scans** (certifications, receipts) in a Drive folder next to the logbook, and include them in your own backup. They are not part of the backup ZIP.

**Undoing a mistake:** open a backup copy and check it, then either keep working in the copy (rename it and delete or rename the broken one), or use Version history in the original. After going back to an earlier version, run **Logbook > Set up / upgrade sheet** once.

## 18. Printing

The logbook prints as a PDF in the classic two-page logbook layout, ready to print, sign and bind. Cost columns, notes, air time, the entry ID and the Check column are never printed.

### Printing the logbook

1. Check the **Print Settings** tab (section 16): the date range, rows per page and your printer.
2. Choose **Logbook > Printing > Print logbook**. The first time, Google asks you to allow access.
3. A dialog shows the link to the PDF, how many flights, pages and sheets it has, and how to print it for your printer setting. The PDF is saved in the folder **Logbook printouts**, next to the spreadsheet in Drive (or in My Drive if the spreadsheet's folder can't be used, and the dialog says so). It is named by the **PDF file name** setting, by default "Logbook printout *first date* to *last date* at *today*".

If something is wrong, the dialog says what and what to change, and nothing is saved: Date from is after Date to, there are no flights in the range, or no flights with flight time at all.

### What is in the printout

- **A title page** first (the default; see below for records pages in front): the title, a few lines (range, entries, pages, hours, totals, print date; you can change them, with placeholders such as `{pilot}`), and a box for notes.
- **Logbook pages.** Each logbook page is a **left page** and a **right page**, like a spread of a paper logbook, with the same flights on both. The left page has the date, aircraft, pilots, route, remarks, flight rules, total flight time and the single-engine times. The right page has the multi-engine and cross-country times, take-offs and landings (day and night, take-offs and landings counted separately), instrument time and the other columns. **Via** is printed at the start of the remarks ("Via CYCW CYPK. 23 XC").
- **Totals** at the bottom of every page: the page total, the total forwarded from the pages before, and the total to date. The left page has a **grand total** box and a line for your signature and the date under "All times and entries on this page are certified correct". The right page has a box with your name and licence number (Print Settings, meta box).
- **A blank last page**, "Intentionally left blank", so the printed sheets come out even.

N logbook pages make N + 1 sheets of paper with the title page, so 2N + 2 PDF pages; records pages add their own sheets. The left page is the back of a sheet and the right page the front of the next one, so when you open the printed book, the left and right page of a spread face each other.

### Which flights are printed, and the totals

- Only flights with flight time are printed, so the grand total is the same as the total on the Dashboard. Switch **Include entries without flight time** on to print ground school and similar rows too.
- **Date from** and **Date to** (both included) choose the range; empty means from the first and to the last flight. Flights before the range count in the "total forwarded" of the first page, so the totals to date are always the real running totals. Flights on the same day are printed in the order of the sheet.
- **Previous logbook totals** (Summary tab, row 3) count in the forwarded totals of the first page, but only the columns that are exactly one Flights column: total flight time, IMC, hood, simulator, the four take-off and landing counts and ground training. The others (for example PIC, which adds up single- and multi-engine) can't be split back into print columns and are left out.
- A logbook page holds the number of rows in **Rows per page** (22 by default). A page that isn't full has its empty rows struck through in grey.

### Duplex or by hand

Set **Printer** in Print Settings to **Duplex** if your printer prints on both sides. The dialog then says: print the whole PDF two-sided on Letter paper at 100%, with the flip on the short edge; if the backs come out upside down, choose the long edge.

If it doesn't, choose **By hand**. The PDF then has all the fronts first, then all the backs, and the dialog says which pages to print in which run: print the fronts, put the stack back into the input tray so the blank sides are printed, then print the backs. Two more settings cover printers that deliver face up or down: **By hand: order of the backs** (Reverse or Same) and **By hand: turn the backs 180 degrees**.

**Find your settings with the flip test:** choose **Logbook > Printing > Flip test**. It makes a PDF with two sheets (A and B), each side labelled, with an arrow to the top and a frame around the margins. Print it exactly like the logbook, then look at the paper: the text on the back must be upright when you turn the sheet like a page of a book, and it must be on the back of the sheet that says the same letter on the front. If it isn't, change the order of the backs or the rotation and try again. The frame also shows whether your printer cuts off the margins; if it does, increase the margins.

### Margins and the binding

The defaults (10 mm at the sides, 8.5 mm at the top and bottom) work on the owner's printer. If you want to punch holes or bind the sheets, use **Binding margin**: it adds space on the bound edge, the right edge of left pages and the left edge of right pages.

### Letters the printout can't show

The PDF uses the standard Helvetica font, which only has Western European letters. Accents the font has (é, ü, ñ, ø) print as typed. A letter it doesn't have prints as the nearest plain letter (Ł as L, ő as o), and any other character (for example Chinese or Cyrillic) as a question mark. The sheet itself keeps what you typed.

### The records pages

The pages of the paper logbook other than the flight pages print too. They come from the Pilot, Certifications, Aircraft Types and Summary tabs; nothing extra is stored. The layout is not a copy of the paper pages: the printout pages are bigger, so several blocks share a page, and a table that is too long continues on the next page with its header repeated.

- **Personal information, address history and logbook history.** The address table has two empty rows after your addresses for the next change. Your date of birth and your medical are **not printed anywhere**: the script doesn't read them for the printout.
- **Certifications by kind**: ratings, permits and licences, language proficiency, aircraft type ratings, and one block for the other certificates (flight tests, instrument tests and the radio certificate).
- **Recency pages.** Flight review, PSTAR and recurrent training each have a block that replaces the separate sign-off page of the paper logbook. A recorded flight review or PSTAR is filled in with what the Certifications tab holds and "Signed on paper", and there are two empty boxes after them for the next ones, to fill in and sign by hand. Recurrent training is a table with a signature column.
- **Aircraft flown** (the Aircraft Types tab: type, manufacturer and model, engines, weight group, and the check pilot and date) and the **yearly summary**. The summary is a left and right spread like the flight pages, with one row per year, a row for the previous logbook, and the grand total in the last row. It counts all your flights, not only the date range.
- **Reference pages**: CAR 401.08 (personal logs), the AIM text on air time and flight time with its rounding table, and the fixed-wing air exercises. The texts are copied from the sources named under them.

Every table has two empty rows after the records, so you can write by hand until the next print.

**Two ways to print them.** Choose **Logbook > Printing > Print records pages** to get a PDF with only the records and the summary. Or set **Pages in front of the flight pages** in Print Settings to **Records pages and title page** (or **Records pages** alone), and **Print logbook** puts them in front of the flight pages. The other choices are **Title page** (the default) and **None**. Blank sides are added where needed, so the flight pages still face each other. The **Date format** setting applies to the records pages too.

The printout is Letter size only.

## 19. Importing flights from another logbook (for Claude and other LLMs)

These are the rules for writing flights from another logbook into this sheet safely, for example with Claude Desktop and the Google Sheets connector.

**Before you start**

1. **Ask for a go.** Show the owner the plan and a preview of the converted rows (see below) and wait for approval before you write anything.
2. **Never import into the live logbook first.** Use a test sheet. The owner makes a copy of the sheet before the import (File > Make a copy), because writing through the API creates no backup.
3. **Take only the owner's flight data from the source file.** Do not copy its layout, formulas, macros or design into this sheet.
4. **Start from an empty logbook.** The owner can clear the test sheet with **Logbook > Developer > Purge all entries...** (it saves a backup copy first). Check that Flights has no rows before you write.
5. **Read the sheet first:** the Settings tab (`mainCurrency`, `defaultPilot`, `homeAirport`; the keys are in the hidden column A, the values in column C), the header row of Flights, and what Aircraft, Aircraft Types and Airports already contain.

**Questions to settle with the owner before converting** (don't guess):

- Which source columns are Dual, PIC and Co-pilot time? Does the old logbook split day and night, or only give a night total (then Day = flight time minus Night)?
- Single-engine or multi-engine for each aircraft type? Which source column is cross-country?
- How are take-offs and landings counted in the old logbook? One combined count per day and night becomes N take-offs and N landings.
- Is time in the source in decimals or in `h:mm`? Convert `h:mm` to decimal hours and round to 0.1. **Say how many rows needed rounding**, because the totals can then differ slightly from the old logbook.
- Which flights have costs, and in which currency?
- The class of each aircraft: Single-engine land, Single-engine sea, Multi-engine land or Multi-engine sea.

**What the typing script would have done, and you must do instead**

| For every flight row | Do this |
|---|---|
| **ID** | Number the flights 1, 2, 3, ... in the order of the dates (oldest first). Numbers only. Continue after the highest ID if flights exist already. |
| **PIC, From, To, Rules** | Never leave **Rules** empty (`VFR`, `IFR` or `VFR-OTT`). Write the PIC name as in the source, `SELF` for the owner. If From or To is missing in the source, leave it empty rather than filling in the home airport. |
| **Capitals** | Type, Registration, From, To and each identifier in Via in capitals. Via: identifiers separated by single spaces. |
| **Costs** | If a row has a cost: **Currency** (the bill's currency, or the main currency), **Main currency** (the value from Settings), **Rate** (`1` when the currency is the main currency; otherwise the rate from the source, or empty and report it to the owner). |
| **Aircraft** tab | One row for each new registration: **Registration** (capitals), **Type**, **Class** (one of the four values above). Operator is optional. Add each registration once. |
| **Aircraft Types** tab | One row for each new type: **Type designator** (capitals). |
| **Airports** tab | One row for each new identifier from From, Via and To: **Identifier** (capitals). |

On the three small tabs write only the input cells (the columns named above). Their other columns (Flights, Hours, First flown, Last flown, Visits, ...) are calculated: **never write into them**. Add each new row right below the last filled row of the first column.

**How to write the rows**

- Write with `USER_ENTERED` so dates and numbers are stored as dates and numbers; use plain `2026-11-28` for dates, plain `1.1` for hours. The text columns are formatted as plain text, so `16-18` in Remarks stays text.
- Write each row in **three blocks that skip the calculated columns**: the columns from ID to Rules (A to K), the columns from SE Day Dual to Rate (M to BB), and the columns from Cost note to Air time (BE to BG). Find the blocks by header text; the letters are those of the standard layout. Never write into Total, Total cost, Total cost (main) or Check, and never into row 1.
- Start in the first row below the last flight (the first row where Date is empty). Write in batches, and read a few rows back after the first batch.
- Do not touch any other tab than Flights, Aircraft, Aircraft Types and Airports. Dashboard, Summary, Costs (except its three input cells), Lists, Settings and the hidden columns are managed by the script.
- **Rows without flight time** (ground school, simulator) are imported like flights, with their time in Ground training or Sim/FTD. They are not counted as flights, and a printout leaves them out by default.

**The preview.** Before writing, show the owner a table of the first rows as they will appear: Date, Type, Registration, PIC, Co-pilot, From, Via, To, Rules, the non-empty time columns and the counts, with the flight total you calculated, and the totals of the whole import (flights, flight time, PIC, Dual, night, landings). Mention rows you had to round, guess or leave empty.

## 20. Checking an import

After the import, compare with the old logbook before trusting it:

1. **Row by row:** the calculated **Total** of every imported row must equal the flight time of the same row in the source. List any row that differs.
2. **Totals:** the Dashboard "Totals" block (Total flight time, PIC, Dual, Co-pilot, Day, Night, Single-engine, Multi-engine, Cross-country, Instrument, take-offs and landings, Flights) must match the totals of the old logbook, or the differences must be explained (usually rounding to 0.1, the day and night split, or rows without flight time that the old logbook didn't count).
3. **By year:** the Summary tab lists the hours per year. They must match the old logbook's yearly totals.
4. **Check column:** read the whole Check column. Messages are expected where the old data was incomplete (for example "No landings."); report each kind with the number of rows and let the owner decide. Do not edit the data to make a message go away.
5. **Status lines:** open the Dashboard. "Check data" lines (for example an aircraft without a class) mean something is missing in Aircraft. Report them.

## 21. Upgrading to a new version

A new version of the logbook is new script code. Your data stays where it is.

1. Replace the script files with the new ones, the same way you installed them (section 2.1): paste each changed file, or `clasp push`.
2. Reload the spreadsheet and run **Logbook > Set up / upgrade sheet**. It makes a backup first, adds new columns and tabs, moves data where a new version needs it, and the popup lists every change.

Columns or tabs you added yourself are left alone.

## 22. Troubleshooting

| What you see | What to do |
|---|---|
| No **Logbook** menu | Reload the page and wait a few seconds. If it still doesn't appear, the script is missing or not saved (section 2.1). |
| A column shows `#REF!` and "Array result was not expanded" | Something was typed into a calculated column (Total, Check, ...). Find the cell below the header that has a value and delete it. Run the setup if it doesn't come back. |
| **Loading...** on the Dashboard or the Costs tab | The logbook's own functions are calculating. Wait a moment. With a large logbook this can take a few seconds. |
| A "Check data" line on the Dashboard | Details says what is missing, for example an aircraft class or a renamed header. Fill it in, or run the setup. |
| A new registration or airport doesn't appear in its tab | The typing script only reacts to typing and pasting, not to changes made by scripts, imports or other apps. Add the value to its tab yourself. |
| A small warning triangle in a dropdown cell | The value isn't in the list yet. That is fine; it is added by the typing script. In Rules, Rental type, Class (Aircraft), Kind and Option only the listed values are allowed. |
| The rate isn't filled in | Google Finance has no rate for that currency yet (it can take a minute in a new spreadsheet). Type the rate from the bill. |
| The setup popup says a step was repeated | Google had a temporary hiccup and the setup tried again. Nothing to do. If the setup stops with an error, run it again; that is always safe. |
| A header has a different name than before | Someone renamed it. The next setup run sets it back. |
| You broke something and don't know what | File > Version history, or a copy from the Logbook backups folder (section 17). |

## 23. Limits and open points

- **Aeroplanes only so far.** The Dashboard rules are written for aeroplanes. Nothing about helicopters (or other categories) appears unless a licence of that category is recorded, and the per-category rules are still to be done.
- **Rating progress** exists only for the night rating.
- **Dual received (AO)** is the old logbooks' separate column. It is not calculated from the Dual columns, and nothing in the Dashboard uses it yet. Fill it only when the source has it, and ask the owner whether it should repeat the dual hours.
- **Instructor time (AN)** is for flight instructors; leave it empty otherwise.
- **What counts as cross-country** is up to you. The sheet does not check distances.
- **Hours in steps of 0.1.** Old logbooks with hundredths (`1.25`) must be rounded; the sheet rejects other values when typed by hand.
- **Exchange rates** are today's rate from Google Finance, not the historical rate of the bill.
- **Printing** is for Letter paper and Western European letters (section 18). The records pages, the sign-off page and other logbook formats (FAA, EASA) are planned.
