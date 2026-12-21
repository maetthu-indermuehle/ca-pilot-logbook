# Dashboard and Cost Overview: Proposal

*Draft v0.9, 2026-11-29. Totals, recent activity, night rating progress, status lines, the Summary tab and the Costs tab are built (steps 4a to 4c). Rules verified against the CARs, see [regulations.md](regulations.md).*

Colours: green = current, yellow = warning, red = expired or missing, grey = not applicable.

A **display currency** selector sits at the top of the dashboard and the Costs tab (default CAD). All money values on both are shown in that currency.

## Layout [Built, 4a]

The `Dashboard` tab belongs to the setup script, like `Lists`: every run rewrites it, and it is protected with a warning. On the left: the totals, then the recent activity. On the right: the night rating progress (`LOGBOOK_NIGHT_RATING`, cell D4), and below it the status lines (`LOGBOOK_STATUS`, cell D15). Both are custom functions that return Item, Status and Details plus two more columns, and every line is coloured by its status. The rules are in `src/Status.js` and tested with Node.

Statuses: **Current** (green), **Expires soon** (yellow, within the warning window), **Expired** (red), **Not recorded** (red: needed but missing, for example no medical), **Not applicable** (grey: the rule doesn't apply, for example IFR without an instrument rating), **Check data** (yellow: data the rules need is missing, for example an aircraft class). The night rating block also uses **Met** (green) and **In progress** (yellow).

Only aeroplane rules exist so far. A helicopter (or other category) never appears on the Dashboard unless a licence of that category is recorded, and per-category lines are [issue #9](https://github.com/maetthu-indermuehle/ca-pilot-logbook/issues/9).

Periods follow the boundary rule in [regulations.md](regulations.md): valid through the day before the same date N months later. Entries dated after today don't count.

## 1. Totals (top left)

The totals are the Total row of the `Summary` tab: the Flights total plus the "Previous logbook totals" row. So the Dashboard and the Summary use one definition. **Flights** counts the rows with flight time; ground-only and simulator-only rows are not flights [Decided]. The hours of a row without a date count in the totals but not in the yearly rows.

| Total | Notes |
|---|---|
| Total flight time | Matches the printed grand total. |
| PIC, Dual, Co-pilot | |
| Day, Night | |
| Single-engine, Multi-engine | |
| Cross-country (PIC, Dual) | |
| Instrument: actual, hood, simulator | |
| Take-offs and landings, day and night, counted separately | |
| Number of flights | |
| Ground training | |

## 2. Status

One line per item, with status, "valid until" date and days left. **Each item has its own warning window** [Decided], set in the `Settings` tab (proposed defaults in brackets).

| Item | Rule [Built, 4a] | Warning |
|---|---|---|
| Medical | One line per set of privileges held: commercial, private, or student permit. Every line uses the medical in effect, the newest one (CAR 404.04 (5)(c): a new medical ends the older one), and checks its category (CAR 404.10): Category 1 for commercial, 1 or 3 for private, 1, 3 or 4 for a student permit. Not accepted: Not recorded, with the reason. Same date: the lower category. A medical without a category is ignored, with a note. Rules in [regulations.md](regulations.md). | (60 days) |
| 5-year recency | The later of: last flight with any PIC or co-pilot time + 5 years; and, if both are recorded, the earlier of flight review and PSTAR + 12 months. Dual-only flights don't count. Grey "No flights logged yet" on a blank logbook. Red **Expired** only when flights exist but none qualifies (the line then says to check that PIC hours are in the PIC columns). | (90 days) |
| Recurrent training | The latest of a Recurrent training, Flight review or Flight test row (option (f)) + 24 months, counted from the day it was completed. Licence and Rating rows never count (their issue date is not a test), and neither does an Instrument test or IPC. A Licence row newer than the newest counted entry adds a reminder to the details, and shows **Check data** when there is no counted entry or it has run out. | (60 days) |
| Passengers, day | One line per aircraft class flown in the last 5 years: 5 take-offs and 5 landings (day or night) in the last 6 months, in that class. Valid until the 5th most recent take-off or landing drops out. Flights whose aircraft has no class get one "Check data" line naming the registrations; while any class is missing, no extra "Not recorded" line is shown. Grey on a blank logbook. Simulators aren't counted. | (14 days) |
| Passengers, night | Same per class, with night take-offs and landings. Not applicable until a Rating row with a night rating exists. | (14 days) |
| IFR recency | Not applicable until a Rating row with an instrument rating exists. Test or IPC within 24 months, from an Instrument test or IPC row or a Flight test with the type Instrument rating; the rating's own date does not count, and a rating without a test shows **Check data**. From the first day of the 7th month after the test: 6 approaches in the last 6 months, flights and simulator rows. | (30 days) |
| Rental type currency | One line per operator and type in `Checkouts`, for example "Rental: Example Flying Club C172". Rule below. Operators without currency days get no line. Empty warning days: never yellow. | From the `Operators` tab (for example 14 days) |

**Rental type currency [Decided].** Not a CAR rule: each operator sets its own (for example: every type you want to rent at least once in 60 days, otherwise a flight with one of their instructors). For each `Checkouts` row (operator and type), the qualifying date is the latest of:

- the checkout date, and
- the latest flight with that Type, in a registration whose Operator in `Aircraft` is that operator, with PIC or dual time.

Current until qualifying date + the operator's currency days. Yellow inside the operator's warning days, red after. A flight in the same type from another operator doesn't count. A flight with one of the operator's instructors is a dual flight, so it makes you current again without an extra entry. Operators without currency days get no line. The Type must match exactly, so log the types the way the operator counts its models (for example C172 for all 172s, or C172N and C172S separately).

## 3. Recent activity [Built, 4b]

Below the totals. Flights dated after today don't count.

- Last flight: date, aircraft, days since.
- Hours and landings (day plus night) in the last 30, 90 and 365 days.
- Hours this year and last year.

## 4. Rating progress [Built, 4b]

Top right. It shows the progress towards the rating chosen in the Settings tab (**Rating I am working towards**, default None). With None it shows one grey line that says to choose one. Only the night rating exists so far; more ratings are added once their requirements are checked against the Standard (see [issue #10](https://github.com/maetthu-indermuehle/ca-pilot-logbook/issues/10)).

Night rating: required against done, with what is still missing, from Standard 421.42 (1), see [regulations.md](regulations.md). Each line is **Met** or **In progress**. Done and Required are shown as text ("1.5 h"); Done is empty while nothing is done yet.

| Requirement | Required | Counted from |
|---|---|---|
| Night flight time | 10 h | All night columns, on flights from the private pilot licence date on |
| of which dual | 5 h | Night dual |
| of which dual cross-country | 2 h | Cross-country night dual |
| of which solo | 5 h | Night PIC, except on flights with a name in Co-pilot / Passenger (flight crew, so not solo). The line quotes CAR 400.01 and lists the left-out flights. |
| Solo night take-offs and landings | 10 | On flights with night PIC time, without a name in Co-pilot / Passenger and without dual time at night: the lower of the night take-offs and night landings. Flights with dual and PIC time at night are listed "check by hand". |
| Dual instrument time | 10 h | Hood and IMC on flights with dual time (any date), plus simulator or FTD time, which counts up to 5 h |
| Total for the rating | 20 h | Night time plus dual instrument time, as counted above |
| Qualifying flight | within 12 months | A `Certifications` row of kind **Flight test** with the type **Night rating**. The line shows the date to apply by. |

Decided rules:

- **Night time before the private pilot licence** is not counted, as the owner's flight examiner advised. It still counts in all totals. The licence date is the earliest Licence row (private, commercial or airline transport) in `Certifications`. Without one, all night time counts, with a note, so a student can see progress.
- **Instrument time flown at night counts as night time only.** The overlap, the smaller of the flight's night time and its hood plus IMC time, is taken off the instrument time. Flights before the licence date have no counted night time, so nothing is taken off there.
- **Hood and IMC time counts only on flights with dual time**, from any date, so instrument time from PPL training counts.
- **Once a night rating is held** (a Rating row with the type Night rating), the block shows one line: "Held since ...".

## 5. Breakdowns

- **By year [Built, 4b]:** the paper logbook's summary page as a table, in the `Summary` tab (see [records.md](records.md)).
- **By aircraft type** and **by registration:** hours, flights, first and last flown. These are the statistics columns of the `Aircraft Types` and `Aircraft` tabs; there is no separate block on the Dashboard.

## 6. Cost summary (small block) [Built, 4c]

Under the recent activity, in the display currency of the `Costs` tab: spent this year (flights plus expenses), spent in total, cost per flight hour this year, and a count of entries left out for lack of an exchange rate. The Dashboard has no input of its own, because the setup rewrites it on every run; the display currency is chosen on the `Costs` tab.

## Costs tab [Built, 4c]

**Inputs [Decided]** in B3:B5, the only cells you type into; the setup never overwrites them (defaults are written when the tab is new): **Display currency** (a dropdown, default the main currency), **From** and **To** (default this year; empty means open). The Dashboard cost block uses the same display currency.

Blocks, side by side, each filled downward by one `LOGBOOK_COSTS` formula (rules in `src/Costs.js`, tested with Node):

- **Totals:** flight costs, other expenses, overall, flight hours, flights with a cost, **cost per flight hour** and **all-in cost per flight hour**, and the entries not counted.
- **By category:** rental, fuel, instructor fee, fees, other flight costs, then each expense category. Zero shows empty.
- **By month:** flight costs, expenses, total and hours per month.
- **By aircraft** and **by type:** flights with a cost, hours, cost and cost per hour, biggest first.
- **Per flight:** newest first, every flight with a cost: each cost column, linked expenses, total and per hour.

Decisions:

- **Conversion.** Each entry is converted with its own frozen rate to the main currency it was saved against. If the display currency differs from that main currency, today's live rates from the `Lists` tab are used, so those amounts are approximate. An entry without a rate (and in another currency than its main currency) is left out and counted under Totals, so no number is made up.
- **Cost per flight hour** is the cost of the flights that have a cost (their cost columns plus expenses linked to them) divided by the hours of those flights, so a free flight in a friend's plane doesn't make rental hours look cheaper. Rows without flight time (for example ground school) have no hours: their cost counts in the totals and the categories, but not in the cost per flight hour [Decided]. **All-in cost per flight hour** is the overall cost divided by all flight hours in the range.
- **Linked expenses** (the Flight ID column of `Expenses`) are added to that flight's total in the per-flight list, in the per-aircraft and per-type blocks and in the cost per hour, whatever the expense's own date. In the Totals, By category and By month blocks, an expense counts at its own date and category.
- **Date range.** A flight counts by its date, an expense by its own date; both ends of the range are included.
- No charts in the first version.

## Not in the first version

- Charts: built, on their own tab (see [charts.md](charts.md)); the Dashboard has a sparkline of the hours per month.
- Progress for other ratings (instrument, VFR-OTT, CPL), see [issue #10](https://github.com/maetthu-indermuehle/ca-pilot-logbook/issues/10).

## Rental currency lines [Built, 2026-12]

One line per operator and type, from the flying and the Checkouts tab (`rentalLines_` in `Status.js`): every operator with currency days, and every type flown as PIC or dual in one of its aircraft, gets a line; a Checkouts row adds a line for a type not flown yet and its date is a qualifying date. The Aircraft column **Track rental currency** (Yes or No, empty means Yes) takes an aircraft out: its flights don't count, and a line is left out when every known aircraft of that operator and type is switched off, also with a Checkouts row. The switch is per registration, as the owner asked; a per operator and type switch would save clicks for operators with several identical aircraft. Types flown once long ago show as Expired until their aircraft are switched off (decided: show them rather than risk hiding a lapsed currency).
