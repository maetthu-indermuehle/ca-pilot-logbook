// Cost rules (src/Costs.js). Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const serial = get('daySerial_');
const compute = get('costsCompute_');
const block = get('costsBlock_');
const totals = get('costsTotals_');

const day = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return serial(y, m, d);
};
const plain = (x) => JSON.parse(JSON.stringify(x));

/** A flight; amounts are in `currency`, saved against `mainCurrency` with `rate`. */
const flight = (id, date, o = {}) => ({
  id, date: day(date), registration: 'C-GAAA', type: 'C172', hours: 1,
  rental: 0, fuel: 0, instructor: 0, fees: 0, other: 0,
  currency: 'CAD', mainCurrency: 'CAD', rate: 1, ...o,
});
const expense = (id, date, amount, o = {}) => ({
  id, date: day(date), category: 'Gear', amount, currency: 'CAD', mainCurrency: 'CAD', rate: 1, flightId: '', ...o,
});
const input = (flights, expenses = [], o = {}) => ({
  display: 'CAD', currentMain: 'CAD', live: { CAD: 1, USD: 1.5, EUR: 1.6 }, flights, expenses, ...o,
});
const run = (inp, from = null, to = null) => compute(inp, from === null ? null : day(from), to === null ? null : day(to));

test('same currency: amounts are shown as entered', () => {
  const r = run(input([flight(1, '2026-03-01', { rental: 150, fuel: 40 })]));
  const t = totals(r);
  assert.strictEqual(t.flightCosts, 190);
  assert.strictEqual(t.overall, 190);
  assert.strictEqual(t.hours, 1);
});

test('frozen rate: a USD bill is converted with its own rate to the main currency', () => {
  // 100 USD saved against CAD at 1.35.
  const r = run(input([flight(1, '2026-03-01', { rental: 100, currency: 'USD', rate: 1.35 })]));
  assert.strictEqual(totals(r).flightCosts, 135);
});

test('display currency: main currency amounts convert with today\'s live rates', () => {
  // 150 CAD shown in USD: CAD -> USD = 1 / 1.5.
  const r = run(input([flight(1, '2026-03-01', { rental: 150 })], [], { display: 'USD' }));
  assert.strictEqual(get('costsRound_')(totals(r).flightCosts), 100);
  // An entry saved against another main currency (CHF) is converted through the current main one.
  const old = run(input([flight(1, '2026-03-01', { rental: 100, mainCurrency: 'CHF', currency: 'CHF', rate: 1 })], [],
    { live: { CAD: 1, USD: 1.5, CHF: 1.6 } }));
  assert.strictEqual(get('costsRound_')(totals(old).flightCosts), 160);
});

test('a missing rate leaves the entry out and counts it', () => {
  const inp = input([
    flight(1, '2026-03-01', { rental: 100 }),
    flight(2, '2026-03-02', { rental: 100, currency: 'JPY', rate: '' }),
  ], [expense(1, '2026-03-03', 50, { currency: 'GBP', rate: '' })]);
  const r = run(inp);
  const t = totals(r);
  assert.strictEqual(t.flightCosts, 100);
  assert.strictEqual(t.otherExpenses, 0);
  assert.strictEqual(r.missing.length, 2);
  const rows = plain(block('totals', r));
  assert.strictEqual(rows[7][1], '2 entries (GBP, JPY)');
  // The flight still counts for hours.
  assert.strictEqual(t.hours, 2);
  // A display currency without a live rate leaves everything out.
  const noRate = run(input([flight(1, '2026-03-01', { rental: 100 })], [], { display: 'NZD' }));
  assert.strictEqual(totals(noRate).flightCosts, 0);
  assert.deepStrictEqual(plain(noRate.missing), ['CAD']);
});

test('date range: both ends are included, empty ends are open', () => {
  const inp = input([
    flight(1, '2026-01-01', { rental: 10 }), flight(2, '2026-06-15', { rental: 20 }), flight(3, '2026-12-31', { rental: 40 }),
    flight(4, '2027-01-01', { rental: 80 }),
  ], [expense(1, '2026-12-31', 5), expense(2, '2025-12-31', 7)]);
  assert.strictEqual(totals(run(inp, '2026-01-01', '2026-12-31')).flightCosts, 70);
  assert.strictEqual(totals(run(inp, '2026-01-01', '2026-12-31')).otherExpenses, 5);
  assert.strictEqual(totals(run(inp, '2026-06-15', null)).flightCosts, 140);
  assert.strictEqual(totals(run(inp, null, '2026-01-01')).flightCosts, 10);
  assert.strictEqual(totals(run(inp)).flightCosts, 150);
});

test('cost per flight hour: flights with a cost only; all-in: everything over all hours', () => {
  const inp = input([
    flight(1, '2026-03-01', { rental: 200, hours: 2 }),
    flight(2, '2026-03-02', { hours: 3 }), // a free flight in a friend's plane
  ], [expense(1, '2026-03-05', 100)]);
  const t = totals(run(inp));
  assert.strictEqual(t.perHour, 100); // 200 / 2 h
  assert.strictEqual(t.allInPerHour, 60); // 300 / 5 h
  assert.strictEqual(t.flightsWithCost, 1);
  assert.strictEqual(totals(run(input([flight(1, '2026-03-01')]))).perHour, '');
});

test('a ground-only row with a cost counts in the totals but not in the cost per flight hour', () => {
  const inp = input([
    flight(1, '2026-03-01', { rental: 200, hours: 2 }),
    flight(2, '2026-03-02', { rental: 150, hours: 0 }), // ground school, no flight time
  ]);
  const t = totals(run(inp));
  assert.strictEqual(t.flightCosts, 350);
  assert.strictEqual(t.flightsWithCost, 1);
  assert.strictEqual(t.perHour, 100); // 200 / 2 h, not 350 / 2 h
  assert.strictEqual(t.allInPerHour, 175); // everything over all flight hours
});

test('an expense linked to a flight belongs to that flight, whatever its own date', () => {
  const inp = input([flight(7, '2026-03-01', { rental: 100, hours: 2 })],
    [expense(1, '2027-02-01', 50, { category: 'Fees', flightId: 7 })]);
  const r = run(inp, '2026-01-01', '2026-12-31');
  // Per flight and per hour: 150 / 2 h. In the range's totals the expense is outside.
  assert.strictEqual(totals(r).perHour, 75);
  assert.strictEqual(totals(r).otherExpenses, 0);
  const row = plain(block('flights', r))[0];
  assert.strictEqual(row[9], 50); // linked expenses
  assert.strictEqual(row[10], 150); // total
  assert.strictEqual(row[11], 75); // per hour
  // A flight outside the range does not take the expense.
  assert.strictEqual(plain(block('flights', run(inp, '2025-01-01', '2025-12-31'))).length, 0);
});

test('categories: flight cost columns first, then the expense categories, zeros left empty', () => {
  const inp = input([flight(1, '2026-03-01', { rental: 100, fuel: 20, fees: 5 })],
    [expense(1, '2026-03-02', 60, { category: 'Gear' }), expense(2, '2026-03-03', 40, { category: 'Gear' }),
      expense(3, '2026-03-04', 9, { category: 'Something else' }), expense(4, '2026-03-05', 3, { category: '' })]);
  const rows = plain(block('categories', run(inp)));
  const by = (n) => rows.find((r) => r[0] === n)[1];
  assert.deepStrictEqual(rows.slice(0, 5).map((r) => r[0]), ['Rental', 'Fuel', 'Instructor', 'Fees', 'Other flight costs']);
  assert.strictEqual(by('Rental'), 100);
  assert.strictEqual(by('Instructor'), '');
  assert.strictEqual(by('Gear'), 100);
  assert.strictEqual(by('Something else'), 9);
  assert.strictEqual(by('Uncategorised'), 3);
  assert.strictEqual(by('Medical'), '');
});

test('months: flights by flight date, expenses by their own date, ascending', () => {
  const inp = input([
    flight(1, '2026-03-10', { rental: 100, hours: 1.5 }), flight(2, '2026-03-20', { rental: 50, hours: 1 }),
    flight(3, '2026-05-02', { hours: 2 }),
  ], [expense(1, '2026-04-02', 30)]);
  const rows = plain(block('months', run(inp)));
  assert.deepStrictEqual(rows, [
    ['2026-03', 150, '', 150, 2.5],
    ['2026-04', '', 30, 30, ''],
    ['2026-05', '', '', '', 2],
  ]);
});

test('by aircraft and by type: flights with a cost, biggest first, with cost per hour', () => {
  const inp = input([
    flight(1, '2026-03-01', { registration: 'C-GAAA', type: 'C172', rental: 100, hours: 1 }),
    flight(2, '2026-03-02', { registration: 'C-GBBB', type: 'C152', rental: 90, hours: 1.5 }),
    flight(3, '2026-03-03', { registration: 'C-GAAA', type: 'C172', rental: 140, hours: 1.5 }),
    flight(4, '2026-03-04', { registration: 'C-GCCC', type: 'PA28', hours: 2 }), // no cost
  ]);
  const aircraft = plain(block('aircraft', run(inp)));
  assert.deepStrictEqual(aircraft, [['C-GAAA', 'C172', 2, 2.5, 240, 96], ['C-GBBB', 'C152', 1, 1.5, 90, 60]]);
  const types = plain(block('types', run(inp)));
  assert.deepStrictEqual(types, [['C172', 2, 2.5, 240, 96], ['C152', 1, 1.5, 90, 60]]);
});

test('per flight: newest first, one row per flight with a cost', () => {
  const inp = input([
    flight(1, '2026-03-01', { rental: 100, fuel: 10, hours: 1 }),
    flight(2, '2026-04-01', { instructor: 80, hours: 1.6 }),
    flight(3, '2026-05-01', { hours: 1 }),
  ]);
  const rows = plain(block('flights', run(inp)));
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[0][0], day('2026-04-01'));
  assert.deepStrictEqual(rows[0].slice(4, 12), ['', '', 80, '', '', '', 80, 50]);
  assert.deepStrictEqual(rows[1].slice(4, 12), [100, 10, '', '', '', '', 110, 110]);
});

test('every block returns as many columns as its headers', () => {
  const blocks = get('COSTS_BLOCKS');
  const inp = input([flight(1, '2026-03-01', { rental: 100 })], [expense(1, '2026-03-02', 10)]);
  const r = run(inp);
  for (const b of blocks) {
    const rows = block(b.key, r);
    assert.ok(rows.length > 0, b.key);
    for (const row of rows) assert.strictEqual(row.length, b.headers.length, b.key);
    assert.strictEqual(b.formats.length, b.headers.length, `${b.key}: formats`);
  }
  assert.strictEqual(blocks.find((b) => b.key === 'totals').rowFormats.length, block('totals', r).length);
  assert.throws(() => block('nope', r), /Unknown cost block/);
});

test('Costs tab blocks do not overlap and leave a gap column', () => {
  const blocks = get('COSTS_BLOCKS');
  for (let i = 1; i < blocks.length; i++) {
    const end = blocks[i - 1].col + blocks[i - 1].headers.length - 1;
    assert.ok(blocks[i].col > end + 1, `${blocks[i].key} starts at ${blocks[i].col}, previous ends at ${end}`);
  }
});

test('Dashboard cost block: this year, in total, cost per hour this year', () => {
  const inp = input([
    flight(1, '2025-06-01', { rental: 300, hours: 3 }),
    flight(2, '2026-03-01', { rental: 200, hours: 2 }),
    flight(3, '2026-04-01', { hours: 2 }),
  ], [expense(1, '2026-05-01', 100), expense(2, '2025-05-01', 50)]);
  const rows = plain(get('costsDashboardRows_')(inp, day('2026-11-29')));
  assert.deepStrictEqual(rows, [
    ['Spent this year', 300],
    ['Spent in total', 650],
    ['Cost per flight hour, this year', 100],
    ['Not counted: no exchange rate', ''],
  ]);
  const missing = get('costsDashboardRows_')(input([flight(1, '2026-03-01', { rental: 5, currency: 'JPY', rate: '' })]), day('2026-11-29'));
  assert.strictEqual(plain(missing)[3][1], '1 entries');
});

test('costsInput_: reads the tabs, sums the hour columns and finds the live rates', () => {
  const TABLES = get('TABLES');
  const table = (key, rows) => {
    const headers = TABLES[key].columns.map((c) => c.header);
    return [headers].concat(rows.map((r) => TABLES[key].columns.map((c) => (c.key in r ? r[c.key] : ''))));
  };
  const toDay = (v) => (v === '' ? null : v);
  const inp = get('costsInput_')({
    flights: table('flights', [
      { id: 1, date: day('2026-03-01'), registration: 'c-gaaa', aircraftType: 'c172', seDayPic: 1, meNightDual: 0.5, rentalCost: 100, fuelCost: 20, currency: 'USD', mainCurrency: 'CAD', rate: 1.35 },
      { id: 2, date: '', rentalCost: 5 },
    ]),
    expenses: table('expenses', [{ id: 1, date: day('2026-03-02'), category: 'Gear', amount: 60, currency: 'CAD', mainCurrency: 'CAD', rate: 1, flightId: 1 }]),
  }, [['CAD'], ['usd']], [[1], [1.5]], ' cad', 'USD', toDay);
  assert.strictEqual(inp.display, 'USD');
  assert.strictEqual(inp.currentMain, 'CAD');
  assert.deepStrictEqual(plain(inp.live), { CAD: 1, USD: 1.5 });
  assert.strictEqual(inp.flights.length, 1);
  assert.strictEqual(inp.flights[0].hours, 1.5);
  assert.strictEqual(inp.flights[0].registration, 'C-GAAA');
  assert.strictEqual(inp.flights[0].rate, 1.35);
  assert.strictEqual(inp.expenses[0].flightId, 1);
  // Without a display currency the main currency is used.
  assert.strictEqual(get('costsInput_')({ flights: table('flights', []), expenses: table('expenses', []) }, [], [], 'CAD', '', toDay).display, 'CAD');
});
