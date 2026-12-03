/**
 * Data for the Charts tab: the numbers behind the three charts. Pure
 * functions without any Google services, so they are tested with Node
 * (tests/charts.test.js). The plan and the decisions are in
 * docs/developer/charts.md.
 *
 * Dates are day numbers (see Status.js). Every function takes `today` and
 * ignores entries dated after it. The rows have a fixed length, because a
 * chart's range is fixed when it is built. A cell is '' where there is no
 * number to draw (a month before the first flight), so the chart skips it
 * instead of drawing a zero.
 *
 * This file only defines functions and plain constants; nothing runs at load time.
 */

/** How many months the monthly charts show, ending with the current month. */
const CHART_MONTHS = 24;
/** The days of the rolling window of the hours chart. */
const CHART_ROLLING_DAYS = 90;
/** The passenger chart: weeks back from today, weeks ahead of today, and the number of take-offs and landings needed. */
const CHART_WEEKS_BACK = 52;
const CHART_WEEKS_AHEAD = 26;
const CHART_PASSENGERS_NEEDED = 5;

// ---------------------------------------------------------------------------
// Months
// ---------------------------------------------------------------------------

/**
 * The months of the monthly charts, oldest first: the first and last day of
 * each, and a label "YYYY-MM". The last month is the one with `today`, and
 * its `end` is the last day of the month (use `Math.min(end, today)` for
 * what has happened).
 *
 * @param {number} today Day number.
 * @param {number=} count Number of months (default CHART_MONTHS).
 * @return {{start: number, end: number, label: string}[]}
 */
function chartMonths_(today, count) {
  const n = count || CHART_MONTHS;
  const months = [];
  for (let k = n - 1; k >= 0; k--) {
    const end = endOfMonth_(today, -k);
    const start = endOfMonth_(today, -k - 1) + 1;
    months.push({ start: start, end: end, label: dayText_(start).slice(0, 7) });
  }
  return months;
}

/** Rounds to one decimal, like the flight times in the logbook. */
function chartRound_(x) {
  return Math.round(x * 10) / 10;
}

// ---------------------------------------------------------------------------
// Chart 1: hours per month
// ---------------------------------------------------------------------------

/**
 * Hours per month, and the hours in the 90 days up to the end of each month
 * (up to today for the current month). Only flights with flight time count.
 * Months before the month of the first flight have '' in both columns.
 *
 * @param {{date: number|null, hours: number}[]} flights The `flights` of costsInput_ will do.
 * @param {number} today Day number.
 * @param {number=} count Number of months.
 * @return {{label: string, hours: number|string, rolling: number|string}[]}
 */
function monthlyHours_(flights, today, count) {
  const counted = flights.filter(function (f) { return f.date !== null && f.date <= today && f.hours > 0; });
  const first = earliest_(counted.map(function (f) { return f.date; }));
  return chartMonths_(today, count).map(function (m) {
    if (first === null || m.end < first) return { label: m.label, hours: '', rolling: '' };
    const last = Math.min(m.end, today);
    let hours = 0;
    let rolling = 0;
    counted.forEach(function (f) {
      if (f.date >= m.start && f.date <= m.end) hours += f.hours;
      if (f.date > last - CHART_ROLLING_DAYS && f.date <= last) rolling += f.hours;
    });
    return { label: m.label, hours: chartRound_(hours), rolling: chartRound_(rolling) };
  });
}

// ---------------------------------------------------------------------------
// Chart 2: costs per month
// ---------------------------------------------------------------------------

/**
 * Costs per month in the display currency of the input: the flight costs of
 * the flights of the month, the other expenses dated in the month, and the
 * cost per flight hour. The cost per hour follows costsTotals_ (flights with
 * a cost and flight time, with the expenses linked to them), so it agrees
 * with the Costs tab. Months before the first flight or expense have ''.
 *
 * @param {Object} input The input of costsCompute_ (see Costs.js).
 * @param {number} today Day number.
 * @param {number=} count Number of months.
 * @return {{rows: {label: string, flightCosts: number|string, expenses: number|string, perHour: number|string}[], missing: string[]}}
 *     `missing` lists the currencies that couldn't be converted (as in costsCompute_ for the whole logbook).
 */
function monthlyCosts_(input, today, count) {
  const computed = costsCompute_(input, null, today);
  const dates = computed.flights.filter(function (f) { return f.flightCost + f.linked > 0; }).map(function (f) { return f.date; })
    .concat(computed.expenses.map(function (e) { return e.date; }));
  const first = earliest_(dates);
  const rows = chartMonths_(today, count).map(function (m) {
    if (first === null || m.end < first) return { label: m.label, flightCosts: '', expenses: '', perHour: '' };
    const inMonth = function (d) { return d >= m.start && d <= m.end; };
    const totals = costsTotals_({
      flights: computed.flights.filter(function (f) { return inMonth(f.date); }),
      expenses: computed.expenses.filter(function (e) { return inMonth(e.date); }),
    });
    return {
      label: m.label,
      flightCosts: costsRound_(totals.flightCosts),
      expenses: costsRound_(totals.otherExpenses),
      perHour: totals.perHour === '' ? '' : costsRound_(totals.perHour),
    };
  });
  return { rows: rows, missing: computed.missing };
}

// ---------------------------------------------------------------------------
// Chart 3: take-offs and landings for passengers
// ---------------------------------------------------------------------------

/**
 * The aircraft class of the most recent flight up to `today` whose registration
 * has a class in the Aircraft tab. '' if there is none.
 *
 * @param {{date: number, registration: string}[]} flights
 * @param {Object<string, {aircraftClass: string}>} aircraft By registration.
 * @param {number} today
 * @return {string}
 */
function chartClass_(flights, aircraft, today) {
  let best = null;
  let name = '';
  flights.forEach(function (f) {
    const a = aircraft[f.registration];
    if (!a || !a.aircraftClass || f.date === null || f.date > today) return;
    if (best === null || f.date > best) { best = f.date; name = a.aircraftClass; }
  });
  return name;
}

/**
 * The passenger take-offs and landings over time, for the aircraft class flown
 * most recently, one point a week from 52 weeks before today to 26 weeks after.
 * The value of a day is the smaller of the take-offs and the landings still
 * within their 6 months on that day: the same rule as the Dashboard line
 * (a flight counts through the day before the same date 6 months later, see
 * countUntil_), so the chart reaches 5 and drops below it on the same days as
 * the status line. Day counts day and night; night counts night only. After
 * today the chart assumes no more flights: those points are `projected`, and
 * today itself is in both, so the two lines join.
 *
 * @param {Object[]} flights { date, registration, dayTakeoffs, dayLandings, nightTakeoffs, nightLandings } as in statusInput_.
 * @param {Object<string, {aircraftClass: string}>} aircraft By registration.
 * @param {number} today Day number.
 * @param {boolean} night Whether to fill in the night columns (a night rating is recorded).
 * @return {{className: string, rows: {date: number, label: string, day: number|string, dayProjected: number|string,
 *     night: number|string, nightProjected: number|string, needed: number}[]}}
 */
function passengerSeries_(flights, aircraft, today, night) {
  const className = chartClass_(flights, aircraft, today);
  const inClass = flights.filter(function (f) {
    const a = aircraft[f.registration];
    return a && a.aircraftClass === className && f.date !== null && f.date <= today;
  });
  // The smaller of the take-offs and the landings of the flights still within 6 months on `day`.
  const count = function (day, takeoffs, landings) {
    let t = 0;
    let l = 0;
    inClass.forEach(function (f) {
      if (f.date > day || addMonths_(f.date, 6) <= day) return;
      t += takeoffs(f) || 0;
      l += landings(f) || 0;
    });
    return Math.min(t, l);
  };
  const dayTakeoffs = function (f) { return (f.dayTakeoffs || 0) + (f.nightTakeoffs || 0); };
  const dayLandings = function (f) { return (f.dayLandings || 0) + (f.nightLandings || 0); };
  const rows = [];
  for (let i = 0; i <= CHART_WEEKS_BACK + CHART_WEEKS_AHEAD; i++) {
    const date = today - CHART_WEEKS_BACK * 7 + i * 7;
    const row = { date: date, label: dayText_(date), day: '', dayProjected: '', night: '', nightProjected: '', needed: CHART_PASSENGERS_NEEDED };
    if (className !== '') {
      const d = count(date, dayTakeoffs, dayLandings);
      const n = night ? count(date, function (f) { return f.nightTakeoffs; }, function (f) { return f.nightLandings; }) : '';
      if (date <= today) { row.day = d; row.night = n; }
      if (date >= today) { row.dayProjected = d; row.nightProjected = n; }
    }
    rows.push(row);
  }
  return { className: className, rows: rows };
}

// ---------------------------------------------------------------------------
// The blocks of the Charts tab
// ---------------------------------------------------------------------------

/**
 * The rows of one data block of the Charts tab (see CHARTS_BLOCKS).
 *
 * @param {string} block 'hours', 'costs', 'costsNote', 'passengers' or 'passengersNote'.
 * @param {{costs: Object, pax: {flights: Object[], aircraft: Object, night: boolean}}} input
 *     `costs` is the input of costsCompute_, `pax` what passengerSeries_ needs.
 * @param {number} today Day number.
 * @return {Array<Array<*>>} Where there is nothing to draw the cell is null (an empty
 *     cell), not '': a chart draws a text cell as a zero.
 */
function chartsRows_(block, input, today) {
  const blank = function (rows) {
    return rows.map(function (row) { return row.map(function (v) { return v === '' ? null : v; }); });
  };
  switch (block) {
    case 'hours':
      return blank(monthlyHours_(input.costs.flights, today).map(function (r) { return [r.label, r.hours, r.rolling]; }));
    case 'costs':
      return blank(monthlyCosts_(input.costs, today).rows.map(function (r) { return [r.label, r.flightCosts, r.expenses, r.perHour]; }));
    case 'costsNote': {
      const missing = monthlyCosts_(input.costs, today).missing;
      if (!missing.length) return [['']];
      const codes = missing.filter(function (c, i) { return missing.indexOf(c) === i; }).join(', ');
      return [[missing.length + ' amounts left out: no exchange rate for ' + codes + '.']];
    }
    case 'passengers':
      return blank(passengerSeries_(input.pax.flights, input.pax.aircraft, today, input.pax.night).rows.map(function (r) {
        return [r.date, r.day, r.dayProjected, r.needed, r.night, r.nightProjected];
      }));
    case 'passengersNote': {
      const s = passengerSeries_(input.pax.flights, input.pax.aircraft, today, input.pax.night);
      return [[s.className === '' ? 'No flight with an aircraft class in the Aircraft tab yet.' : 'Aircraft class: ' + s.className + '. The lighter lines assume you don\'t fly again.']];
    }
    default:
      throw new Error('Unknown charts block: ' + block);
  }
}
