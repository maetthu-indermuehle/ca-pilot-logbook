// Chart data (src/Charts.js). Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const serial = get('daySerial_');
const months = get('chartMonths_');
const monthlyHours = get('monthlyHours_');
const monthlyCosts = get('monthlyCosts_');
const passengers = get('passengerSeries_');
const countUntil = get('countUntil_');
const dayText = get('dayText_');

const day = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return serial(y, m, d);
};
const plain = (x) => JSON.parse(JSON.stringify(x));

// ---------------------------------------------------------------------------
// Months
// ---------------------------------------------------------------------------

test('chartMonths_: 24 months ending with the month of today, oldest first', () => {
  const list = plain(months(day('2026-12-02')));
  assert.strictEqual(list.length, 24);
  assert.strictEqual(list[0].label, '2025-01');
  assert.strictEqual(list[23].label, '2026-12');
  assert.strictEqual(dayText(list[23].start), '2026-12-01');
  assert.strictEqual(dayText(list[23].end), '2026-12-31');
  assert.strictEqual(dayText(list[1].end), '2025-02-28');
});

test('chartMonths_: months are consecutive, also across a leap February', () => {
  const list = plain(months(day('2024-03-15'), 3));
  assert.deepStrictEqual(list.map((m) => m.label), ['2024-01', '2024-02', '2024-03']);
  assert.strictEqual(dayText(list[1].end), '2024-02-29');
  list.slice(1).forEach((m, i) => assert.strictEqual(m.start, list[i].end + 1));
});

// ---------------------------------------------------------------------------
// Chart 1: hours per month
// ---------------------------------------------------------------------------

const flightOn = (date, hours) => ({ date: day(date), hours });

test('monthlyHours_: hours per month and the 90 days up to the end of each month', () => {
  const rows = plain(monthlyHours(
    [flightOn('2026-10-02', 1.5), flightOn('2026-10-31', 1), flightOn('2026-11-15', 2), flightOn('2026-12-01', 0.5)],
    day('2026-12-02'), 3));
  assert.deepStrictEqual(rows.map((r) => r.label), ['2026-10', '2026-11', '2026-12']);
  assert.deepStrictEqual(rows.map((r) => r.hours), [2.5, 2, 0.5]);
  // The 90 days ending 2026-10-31 reach back to 2026-08-03; the current month ends today.
  assert.deepStrictEqual(rows.map((r) => r.rolling), [2.5, 4.5, 5]);
});

test('monthlyHours_: the rolling window includes the last day and excludes the 91st', () => {
  const today = day('2026-12-02');
  // 90 days ending 2026-12-02 start on 2026-09-04.
  const rows = plain(monthlyHours([flightOn('2026-09-03', 1), flightOn('2026-09-04', 2)], today, 1));
  assert.strictEqual(rows[0].rolling, 2);
});

test('monthlyHours_: months before the first flight are empty, not zero; later months are zero', () => {
  const rows = plain(monthlyHours([flightOn('2026-10-10', 1)], day('2026-12-02'), 4));
  assert.deepStrictEqual(rows.map((r) => r.hours), ['', 1, 0, 0]);
  assert.deepStrictEqual(rows.map((r) => r.rolling), ['', 1, 1, 1]);
});

test('monthlyHours_: flights without flight time and flights after today are ignored', () => {
  const rows = plain(monthlyHours([flightOn('2026-11-10', 0), flightOn('2026-12-20', 3)], day('2026-12-02'), 2));
  assert.deepStrictEqual(rows.map((r) => r.hours), ['', '']);
});

test('monthlyHours_: no flights at all gives empty rows of the right length', () => {
  assert.strictEqual(monthlyHours([], day('2026-12-02')).length, 24);
});

test('monthlyHours_: flights on the first and last day of a month land in that month', () => {
  const rows = plain(monthlyHours([flightOn('2026-10-01', 1), flightOn('2026-10-31', 2), flightOn('2026-11-01', 4)], day('2026-12-02'), 3));
  assert.deepStrictEqual(rows.map((r) => r.hours), [3, 4, 0]);
});

// ---------------------------------------------------------------------------
// Chart 2: costs per month
// ---------------------------------------------------------------------------

const costFlight = (id, date, o = {}) => ({
  id, date: day(date), registration: 'C-GAAA', type: 'C172', hours: 1,
  rental: 0, fuel: 0, instructor: 0, fees: 0, other: 0,
  currency: 'CAD', mainCurrency: 'CAD', rate: 1, ...o,
});
const costExpense = (id, date, amount, o = {}) => ({
  id, date: day(date), category: 'Gear', amount, currency: 'CAD', mainCurrency: 'CAD', rate: 1, flightId: '', ...o,
});
const costInput = (flights, expenses = []) => ({
  display: 'CAD', currentMain: 'CAD', live: { CAD: 1, USD: 1.5 }, flights, expenses,
});

test('monthlyCosts_: flight costs, other expenses and the cost per hour of each month', () => {
  const input = costInput(
    [costFlight('1', '2026-10-05', { hours: 1, rental: 200 }), costFlight('2', '2026-10-20', { hours: 2, rental: 300, fuel: 100 }),
      costFlight('3', '2026-11-10', { hours: 1, rental: 150 })],
    [costExpense('e1', '2026-10-12', 80), costExpense('e2', '2026-12-01', 40)]);
  const { rows, missing } = plain(monthlyCosts(input, day('2026-12-02'), 3));
  assert.deepStrictEqual(missing, []);
  assert.deepStrictEqual(rows.map((r) => r.label), ['2026-10', '2026-11', '2026-12']);
  assert.deepStrictEqual(rows.map((r) => r.flightCosts), [600, 150, 0]);
  assert.deepStrictEqual(rows.map((r) => r.expenses), [80, 0, 40]);
  // October: 600 over 3 hours. A month without flights has no cost per hour.
  assert.deepStrictEqual(rows.map((r) => r.perHour), [200, 150, '']);
});

test('monthlyCosts_: an expense linked to a flight counts in that flight\'s cost per hour, as on the Costs tab', () => {
  const input = costInput([costFlight('1', '2026-11-05', { hours: 2, rental: 200 })], [costExpense('e1', '2026-11-06', 50, { flightId: '1' })]);
  const { rows } = plain(monthlyCosts(input, day('2026-12-02'), 2));
  assert.strictEqual(rows[0].perHour, 125);
  assert.strictEqual(rows[0].expenses, 50);
});

test('monthlyCosts_: flights without a cost stay out of the cost per hour', () => {
  const input = costInput([costFlight('1', '2026-11-05', { hours: 1, rental: 100 }), costFlight('2', '2026-11-06', { hours: 3 })]);
  const { rows } = plain(monthlyCosts(input, day('2026-12-02'), 2));
  assert.strictEqual(rows[0].perHour, 100);
});

test('monthlyCosts_: months before the first cost are empty, entries after today are left out', () => {
  const input = costInput([costFlight('1', '2026-11-05', { rental: 100 }), costFlight('2', '2026-12-20', { rental: 900 })]);
  const { rows } = plain(monthlyCosts(input, day('2026-12-02'), 3));
  assert.deepStrictEqual(rows.map((r) => r.flightCosts), ['', 100, 0]);
});

test('monthlyCosts_: an amount in another currency is converted with its frozen rate', () => {
  const input = costInput([costFlight('1', '2026-11-05', { rental: 100, currency: 'USD', rate: 1.4 })]);
  const { rows } = plain(monthlyCosts(input, day('2026-12-02'), 2));
  assert.strictEqual(rows[0].flightCosts, 140);
});

test('monthlyCosts_: an amount that can\'t be converted is reported and not drawn', () => {
  const input = costInput([costFlight('1', '2026-11-05', { rental: 100, currency: 'XYZ', rate: '' })]);
  const { rows, missing } = plain(monthlyCosts(input, day('2026-12-02'), 2));
  assert.deepStrictEqual(missing, ['XYZ']);
  assert.deepStrictEqual(rows.map((r) => r.flightCosts), ['', '']);
});

test('monthlyCosts_: an empty logbook gives empty rows', () => {
  const { rows } = plain(monthlyCosts(costInput([]), day('2026-12-02')));
  assert.strictEqual(rows.length, 24);
  assert.ok(rows.every((r) => r.flightCosts === '' && r.expenses === '' && r.perHour === ''));
});

// ---------------------------------------------------------------------------
// Chart 3: passengers
// ---------------------------------------------------------------------------

const pax = (date, o = {}) => ({
  date: day(date), registration: 'C-GAAA', dayTakeoffs: 0, dayLandings: 0, nightTakeoffs: 0, nightLandings: 0, ...o,
});
const fleet = { 'C-GAAA': { aircraftClass: 'Single-engine land' }, 'C-GBBB': { aircraftClass: 'Multi-engine land' } };
const valueOn = (series, date) => plain(series.rows).find((r) => r.date === day(date));

test('passengerSeries_: weekly points from 52 weeks back to 26 weeks ahead, today in the middle', () => {
  const today = day('2026-12-02');
  const { rows } = plain(passengers([pax('2026-11-01', { dayTakeoffs: 1, dayLandings: 1 })], fleet, today, false));
  assert.strictEqual(rows.length, 79);
  assert.strictEqual(rows[0].date, today - 364);
  assert.strictEqual(rows[52].date, today);
  assert.strictEqual(rows[78].date, today + 182);
  assert.ok(rows.every((r, i) => i === 0 || r.date - rows[i - 1].date === 7));
  assert.ok(rows.every((r) => r.needed === 5));
});

test('passengerSeries_: the smaller of take-offs and landings counts', () => {
  const today = day('2026-12-02');
  const s = passengers([pax('2026-11-01', { dayTakeoffs: 6, dayLandings: 3 }), pax('2026-11-10', { nightTakeoffs: 1, nightLandings: 1 })], fleet, today, true);
  const now = plain(s.rows).find((r) => r.date === today);
  assert.strictEqual(now.day, 4);
  assert.strictEqual(now.night, 1);
});

test('passengerSeries_: past points use only flights up to that day; future points assume no flying', () => {
  const today = day('2026-12-02');
  // The 5 take-offs and landings of 2026-07-10 count through 2027-01-09.
  const s = passengers([pax('2026-07-10', { dayTakeoffs: 5, dayLandings: 5 })], fleet, today, false);
  const rows = plain(s.rows);
  assert.ok(rows.filter((r) => r.date < day('2026-07-10')).every((r) => r.day === 0), 'nothing before the flight');
  assert.strictEqual(rows.find((r) => r.date === today).day, 5);
  const future = rows.filter((r) => r.date > today);
  assert.ok(future.every((r) => r.day === ''), 'the actual line stops at today');
  assert.strictEqual(future.find((r) => r.date === day('2027-01-06')).dayProjected, 5);
  assert.strictEqual(future.find((r) => r.date === day('2027-01-13')).dayProjected, 0);
});

test('passengerSeries_: today is in both the actual and the projected line, so they join', () => {
  const today = day('2026-12-02');
  const now = plain(passengers([pax('2026-11-01', { dayTakeoffs: 5, dayLandings: 5 })], fleet, today, false).rows).find((r) => r.date === today);
  assert.strictEqual(now.day, 5);
  assert.strictEqual(now.dayProjected, 5);
});

test('passengerSeries_: agrees with the status rule (countUntil_) on the last valid day', () => {
  const today = day('2026-12-02');
  const flights = [
    pax('2026-06-30', { dayTakeoffs: 2, dayLandings: 2 }),
    pax('2026-08-31', { dayTakeoffs: 2, dayLandings: 2 }),
    pax('2026-09-15', { nightTakeoffs: 1, nightLandings: 1 }),
  ];
  const valid = countUntil(flights,
    (f) => (f.dayTakeoffs || 0) + (f.nightTakeoffs || 0), (f) => (f.dayLandings || 0) + (f.nightLandings || 0), 5);
  // The series puts today at its 53rd point: 5 on the last valid day, below 5 the day after.
  const before = passengers(flights, fleet, valid, false);
  assert.strictEqual(plain(before.rows).find((r) => r.date === valid).day, 5);
  const after = passengers(flights, fleet, valid + 1, false);
  assert.strictEqual(plain(after.rows).find((r) => r.date === valid + 1).day, 3);
});

test('passengerSeries_: 6 months end the day before the same date, also at a month end', () => {
  // 2026-08-31 + 6 months is 2027-02-28, so the flight counts through 2027-02-27.
  const flights = [pax('2026-08-31', { dayTakeoffs: 5, dayLandings: 5 })];
  const on = (today) => plain(passengers(flights, fleet, today, false).rows).find((r) => r.date === today).day;
  assert.strictEqual(on(day('2027-02-27')), 5);
  assert.strictEqual(on(day('2027-02-28')), 0);
});

test('passengerSeries_: the class is the one flown most recently', () => {
  const today = day('2026-12-02');
  const flights = [
    pax('2026-06-01', { dayTakeoffs: 9, dayLandings: 9 }),
    pax('2026-11-01', { registration: 'C-GBBB', dayTakeoffs: 2, dayLandings: 2 }),
  ];
  const s = passengers(flights, fleet, today, false);
  assert.strictEqual(s.className, 'Multi-engine land');
  assert.strictEqual(plain(s.rows).find((r) => r.date === today).day, 2);
});

test('passengerSeries_: night columns are empty without a night rating', () => {
  const today = day('2026-12-02');
  const s = passengers([pax('2026-11-01', { nightTakeoffs: 5, nightLandings: 5 })], fleet, today, false);
  assert.ok(plain(s.rows).every((r) => r.night === '' && r.nightProjected === ''));
});

test('passengerSeries_: no flight with a known class gives empty rows', () => {
  const s = passengers([pax('2026-11-01', { registration: 'C-GZZZ', dayTakeoffs: 5, dayLandings: 5 })], fleet, day('2026-12-02'), true);
  assert.strictEqual(s.className, '');
  assert.strictEqual(s.rows.length, 79);
  assert.ok(plain(s.rows).every((r) => r.day === '' && r.dayProjected === '' && r.night === '' && r.needed === 5));
});

test('passengerSeries_: flights after today are ignored', () => {
  const today = day('2026-12-02');
  const s = passengers([pax('2026-11-01', { dayTakeoffs: 1, dayLandings: 1 }), pax('2026-12-20', { dayTakeoffs: 9, dayLandings: 9 })], fleet, today, false);
  assert.strictEqual(plain(s.rows).find((r) => r.date === today).day, 1);
  assert.ok(plain(s.rows).filter((r) => r.date > today).every((r) => r.dayProjected <= 1));
});

// ---------------------------------------------------------------------------
// The Charts tab: blocks and the input from the tabs
// ---------------------------------------------------------------------------

const TABLES = get('TABLES');
const table = (key, rows) => {
  const headers = TABLES[key].columns.map((c) => c.header);
  return [headers].concat(rows.map((r) => TABLES[key].columns.map((c) => (c.key in r ? r[c.key] : ''))));
};
const toDay = (v) => (v === '' ? null : v);
const tabs = () => ({
  flights: table('flights', [
    { id: 1, date: day('2026-11-01'), registration: 'c-gaaa', aircraftType: 'c172', seDayPic: 1.5, dayTakeoffs: 3, dayLandings: 3, nightTakeoffs: 2, nightLandings: 2, rentalCost: 300, currency: 'CAD', mainCurrency: 'CAD', rate: 1 },
    { id: 2, date: '' },
  ]),
  aircraft: table('aircraft', [{ registration: 'C-GAAA', aircraftClass: 'Single-engine land' }]),
  certifications: table('certifications', [{ kind: 'Rating', type: 'Night rating' }]),
  expenses: table('expenses', [{ id: 1, date: day('2026-11-02'), category: 'Gear', amount: 60, currency: 'CAD', mainCurrency: 'CAD', rate: 1 }]),
});
const chartInput = () => get('chartsInput_')(tabs(), [['CAD']], [[1]], 'CAD', toDay);

test('chartsInput_: reads the tabs by header text', () => {
  const input = chartInput();
  assert.strictEqual(input.costs.flights.length, 1);
  assert.strictEqual(input.costs.flights[0].hours, 1.5);
  assert.strictEqual(input.pax.flights.length, 1);
  assert.strictEqual(input.pax.flights[0].registration, 'C-GAAA');
  assert.strictEqual(input.pax.flights[0].nightTakeoffs, 2);
  assert.strictEqual(input.pax.aircraft['C-GAAA'].aircraftClass, 'Single-engine land');
  assert.strictEqual(input.pax.night, true);
});

test('chartsInput_: no night rating, no night columns', () => {
  const t = tabs();
  t.certifications = table('certifications', [{ kind: 'Rating', type: 'Instrument rating' }]);
  assert.strictEqual(get('chartsInput_')(t, [['CAD']], [[1]], 'CAD', toDay).pax.night, false);
});

test('chartsRows_: every block returns as many columns as its headers and as many rows as planned', () => {
  const blocks = get('CHARTS_BLOCKS');
  const rows = get('chartsRows_');
  const today = day('2026-12-02');
  for (const b of blocks) {
    const r = plain(rows(b.key, chartInput(), today));
    assert.strictEqual(r.length, b.rows, `${b.key}: rows`);
    for (const row of r) assert.strictEqual(row.length, b.headers.length, `${b.key}: columns`);
    assert.strictEqual(b.formats.length, b.headers.length, `${b.key}: formats`);
    if (b.note) assert.strictEqual(plain(rows(b.note, chartInput(), today)).length, 1, `${b.note}: one cell`);
  }
  assert.throws(() => rows('nope', chartInput(), today), /Unknown charts block/);
});

test('chartsRows_: the blocks hold the numbers of the flights', () => {
  const rows = get('chartsRows_');
  const today = day('2026-12-02');
  const hours = plain(rows('hours', chartInput(), today));
  assert.deepStrictEqual(hours[22], ['2026-11', 1.5, 1.5]);
  const costs = plain(rows('costs', chartInput(), today));
  assert.deepStrictEqual(costs[22], ['2026-11', 300, 60, 200]);
  const pax = plain(rows('passengers', chartInput(), today));
  assert.deepStrictEqual(pax[52], [today, 5, 5, 5, 2, 2]);
  assert.deepStrictEqual(plain(rows('passengersNote', chartInput(), today)), [['Aircraft class: Single-engine land. The lighter lines assume you don\'t fly again.']]);
  assert.deepStrictEqual(plain(rows('costsNote', chartInput(), today)), [['']]);
});

test('chartsRows_: the notes say what is missing', () => {
  const rows = get('chartsRows_');
  const today = day('2026-12-02');
  const t = tabs();
  t.aircraft = table('aircraft', []);
  t.flights = table('flights', [{ id: 1, date: day('2026-11-01'), registration: 'C-GAAA', seDayPic: 1, rentalCost: 100, currency: 'XYZ', mainCurrency: 'CAD', rate: '' }]);
  const input = get('chartsInput_')(t, [['CAD']], [[1]], 'CAD', toDay);
  assert.match(plain(rows('passengersNote', input, today))[0][0], /No flight with an aircraft class/);
  assert.match(plain(rows('costsNote', input, today))[0][0], /1 amounts left out: no exchange rate for XYZ/);
});

test('Charts tab: the data blocks do not overlap each other or the chart area, and leave a gap column', () => {
  const blocks = get('CHARTS_BLOCKS');
  assert.ok(blocks[0].col > 12, 'the charts take columns A to L');
  for (let i = 1; i < blocks.length; i++) {
    const end = blocks[i - 1].col + blocks[i - 1].headers.length - 1;
    assert.ok(blocks[i].col > end + 1, `${blocks[i].key} starts at ${blocks[i].col}, previous ends at ${end}`);
  }
  assert.strictEqual(blocks.find((b) => b.key === 'hours').rows, get('CHART_MONTHS'));
  assert.strictEqual(blocks.find((b) => b.key === 'passengers').rows, get('CHART_WEEKS_BACK') + get('CHART_WEEKS_AHEAD') + 1);
});

test('chartsRows_: where there is nothing to draw the cell is empty (null), never a text', () => {
  const rows = get('chartsRows_');
  const today = day('2026-12-02');
  const hours = rows('hours', chartInput(), today);
  assert.strictEqual(hours[0][1], null, 'before the first flight');
  assert.strictEqual(hours[0][2], null);
  const pax = rows('passengers', chartInput(), today);
  assert.strictEqual(pax[60][1], null, 'the actual line stops at today');
  assert.strictEqual(pax[10][2], null, 'the projection starts today');
  for (const b of get('CHARTS_BLOCKS')) {
    assert.ok(rows(b.key, chartInput(), today).every((row) => row.every((v) => v !== '')), `${b.key}: no empty text`);
  }
});

test('the chart definitions point at existing blocks, with a series for every column after the first', () => {
  const defs = get('chartsDefinitions_')();
  const blocks = get('CHARTS_BLOCKS');
  assert.strictEqual(defs.length, 3);
  for (const d of defs) {
    const b = blocks.find((x) => x.key === d.block);
    assert.ok(b, `${d.title}: unknown block`);
    assert.strictEqual(Object.keys(d.options.series).length, b.headers.length - 1, `${d.title}: series`);
    assert.ok(['COMBO', 'LINE'].includes(d.type));
  }
  // Charts are 400 pixels high, about 19 rows, so they don't overlap.
  const rowsOf = defs.map((d) => d.row);
  rowsOf.slice(1).forEach((r, i) => assert.ok(r - rowsOf[i] >= 20, 'charts overlap'));
});

test('every chart has a description that fits above it, and the charts and descriptions do not overlap', () => {
  const defs = get('chartsDefinitions_')();
  for (const d of defs) {
    assert.ok(d.text && d.text.length > 50, `${d.title}: description`);
    assert.ok(d.text.length <= 700, `${d.title}: description of ${d.text.length} characters is too long for four rows`);
    assert.ok(!d.text.includes('—'), `${d.title}: em dash`);
    assert.ok(d.row - 4 >= 3, `${d.title}: description would start above row 3`);
  }
  // Four description rows and about 19 rows of chart (400 pixels): 24 rows per chart at least.
  defs.slice(1).forEach((d, i) => assert.ok(d.row - defs[i].row >= 24, 'a chart overlaps the next description'));
  assert.match(defs[2].text, /5 take-offs and 5 landings/);
});

test('passengers chart: the optional night columns come last, so the series styles stay right without a night rating', () => {
  const block = get('CHARTS_BLOCKS').find((b) => b.key === 'passengers');
  assert.deepStrictEqual(plain(block.headers), ['Date', 'Day', 'Day (if you don\'t fly)', 'Needed', 'Night', 'Night (if you don\'t fly)']);
  const series = get('chartsDefinitions_')().find((d) => d.block === 'passengers').options.series;
  assert.strictEqual(series[2].labelInLegend, 'Needed (5)');
  assert.strictEqual(series[3].labelInLegend, 'Night');
  assert.strictEqual(series[4].labelInLegend, 'Night, if you don\'t fly');
  // Without a night rating the night columns are all empty; the first columns are still full.
  const t = tabs();
  t.certifications = table('certifications', []);
  const rows = plain(get('chartsRows_')('passengers', get('chartsInput_')(t, [['CAD']], [[1]], 'CAD', toDay), day('2026-12-02')));
  assert.ok(rows.every((r) => r[4] === null && r[5] === null));
  assert.ok(rows.every((r) => r[3] === 5));
});
