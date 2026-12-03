# Charts

*Plan v0.1, 2026-12-02. Status: agreed, branch `charts`. Step 1 (data code) and step 2 (the Charts tab with the data tables, `LOGBOOK_CHARTS`, structure version 17) are built; step 2 was compared by the owner on the test sheet (numbers match). Step 3 (the three charts and the Dashboard sparkline) was checked by the owner. Step 4 (self-test check, manual section 14.5, developer guide) is built; the Everything self-test and the merge remain.*

The Dashboard answers "am I current and legal today?". The charts answer "how am I flying over time, and what does it cost?". They get their own tab, so the status lines stay at the top of the Dashboard, plus one or two small sparklines on the Dashboard for a quick look.

## 1. What is built

A new tab **Charts**, right after the Dashboard. Like the Dashboard it belongs to the script: every setup run clears and rebuilds it, and it is protected with a warning. It holds three charts, each with its data table next to it (small, grey, visible, so you can see the numbers the chart draws).

### Chart 1: Hours per month

- Bars: flight time per calendar month (Flights column Total).
- Line: flight time in the 90 days before the end of each month (for the current month: before today). It shows the gaps in your flying more clearly than the bars.
- The last 24 months, ending with the current month. Months before your first flight have no bar (not a zero bar).
- Only flights with flight time count, like the Dashboard totals. Entries dated after today don't count.

### Chart 2: Costs per month

- Stacked bars: flight costs (Flights, total in main currency) and other expenses (Expenses tab) per month, in the main currency.
- Line on a second axis: cost per flight hour, the month's flight costs divided by the hours of the flights that have a cost. Months without costed flights have no point.
- The same 24 months as chart 1.
- The conversion is the one the Costs tab already uses (`Costs.js`), so the numbers match.

### Chart 3: Take-offs and landings for passengers

- Weekly points, from 52 weeks back to 26 weeks ahead. Each point is the count in the 6 months before that day, the same window as the passenger status line (CAR 401.05(2)(a)): the smaller of take-offs and landings, because both are needed.
- Lines: day (day and night take-offs and landings, as in the status rule) and night (night only, shown when a night rating is recorded), and a flat line at 5, the number needed.
- The weeks after today assume you don't fly again, so you see when each line drops below 5. That part is drawn as a separate, lighter series ("if you don't fly").
- Per aircraft class, like the status lines. Most pilots fly one class; with more than one, the chart shows the class flown most recently, and the data table has the others. [Open, see section 3]

### Sparklines on the Dashboard

One new row in the "Recent activity" block: **Hours per month (12 months)**, a column sparkline (`SPARKLINE`) over the last 12 rows of chart 1's data. Optionally a second one for costs per month.

## 2. How it is built

Same split as the rest of the sheet: the rules are pure functions tested in Node, the setup only places cells.

- **`src/Charts.js`** (new, no Google calls): `monthlyHours_`, `monthlyCosts_`, `passengerCountSeries_` take plain flights and expenses and return the rows of each data table. Chart 3 reuses the passenger rule from `Status.js` (same window, same counting), so the chart and the status line can never disagree.
- **`LOGBOOK_CHARTS(block, ...)`** (new custom function in `CustomFunctions.js`): reads the tabs like `LOGBOOK_STATUS` and `LOGBOOK_COSTS` do and returns one data table per block ("hours", "costs", "passengers"). The tables have a fixed number of rows (24 months, 79 weeks), because a chart's range is fixed when it is built.
- **`buildCharts_`** (new, in `SetupPages.js`): writes the three formulas, removes the old charts and inserts the new ones with `sheet.newChart()` (column chart with a line series, combo chart, line chart). Positions in rows and columns, so they don't move when the Dashboard changes.
- **Schema:** a new entry in `TABS` and `BUILD_ORDER` (after costs, before or after the dashboard), `SCHEMA_VERSION` 17. No new Flights columns, no new settings.
- **No new dependency.** Charts and `SPARKLINE` are built into Google Sheets.

Tests:

- `tests/charts.test.js`: months with no flights, flights on the first and last day of a month, the 90-day window across a month end, future-dated entries, cost per hour with uncosted flights, the passenger count agreeing with `passengerLines_` on the same data, the projection after today.
- Self-test: a new check in the Dashboard part: the Charts tab exists, has three charts, and the hours of the test flights show in the right month.
- Manual: a new section for the Charts tab, and the sparkline row in the Dashboard section.

## 3. Decisions

The owner agreed with all five proposals on 2026-12-02: 24 months fixed, expenses included in chart 2, the class flown most recently in chart 3, the projection kept, and one sparkline only. The data tables sit in columns M onward (the charts take A to L), so they stay visible next to the charts.

## 3a. Open questions (closed)

1. **24 months.** Fixed, or a setting (12, 24, 36)? Proposal: fixed at 24 for now; a setting can come later without changing the data.
2. **Expenses in chart 2.** Include the Expenses tab (memberships, headset, medical) as a second bar, or flight costs only? Proposal: include them, stacked, because the question is "what does flying cost me".
3. **Chart 3 with more than one class.** Show the class flown most recently, or one chart per class? Proposal: most recently flown, since almost every PPL flies one class.
4. **The projection in chart 3.** Keep the "if you don't fly" part, or stop at today? Proposal: keep it; it is the part that tells you something the status line doesn't show at a glance.
5. **A second sparkline** for costs per month on the Dashboard: yes or no? Proposal: no, one is enough.

## 4. Steps

1. `Charts.js` with the three data functions and their Node tests. No Google needed.
2. `LOGBOOK_CHARTS` and the Charts tab with the data tables only (no charts yet). Checkpoint: owner runs the setup on the test sheet and compares the numbers with the Flights tab.
3. The three charts and the sparkline. Checkpoint: owner looks at the charts on the test sheet.
4. Self-test check, manual, developer guide, TODO. Final checkpoint: Everything self-test, then merge.
