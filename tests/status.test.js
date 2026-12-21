// Dashboard status rules (src/Status.js). Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const serial = get('daySerial_');
const text = get('dayText_');
const lines = get('statusLines_');

/** "2026-03-14" -> day number. */
const day = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return serial(y, m, d);
};

/** A flight with defaults; hours and counts as numbers. */
const flight = (date, o = {}) => ({
  date: day(date), type: 'C172', registration: 'C-GAAA', pic: 0, copilot: 0, dual: 0,
  dayTakeoffs: 0, dayLandings: 0, nightTakeoffs: 0, nightLandings: 0, approaches: 0, ...o,
});
const cert = (kind, date, o = {}) => ({ kind, type: '', date: day(date), printedExpiry: null, option: '', ...o });
// A medical needs a category to count (finding 3): Category 1 unless a test says otherwise.
const medicalOf = (date, category = 'Category 1', o = {}) => cert('Medical', date, { medicalCategory: category, ...o });

const base = (o = {}) => ({
  today: day('2026-11-29'),
  dateOfBirth: day('1990-05-01'),
  flights: [],
  aircraft: { 'C-GAAA': { aircraftClass: 'Single-engine land', operator: 'Example Flying Club' } },
  certs: [],
  checkouts: [],
  operators: {},
  warn: { medical: 60, recency5y: 90, recurrent: 60, paxDay: 14, paxNight: 14, ifr: 30 },
  ...o,
});

/** The line whose item starts with `item`. */
const line = (data, item) => {
  const found = [...lines(data)].find((l) => l.item.startsWith(item));
  assert.ok(found, `no line ${item}`);
  return { ...found, until: found.validUntil === null ? null : text(found.validUntil) };
};

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

test('dates: months, month ends, boundary rule', () => {
  const add = get('addMonths_');
  const eom = get('endOfMonth_');
  const within = get('withinMonths_');
  assert.strictEqual(text(add(day('2024-02-29'), 12)), '2025-02-28');
  assert.strictEqual(text(add(day('2026-01-31'), 1)), '2026-02-28');
  assert.strictEqual(text(add(day('2026-11-29'), -6)), '2026-05-29');
  assert.strictEqual(text(eom(day('2026-03-14'), 60)), '2031-03-31');
  assert.strictEqual(text(within(day('2025-03-10'), 24)), '2027-03-09');
  assert.strictEqual(text(day('1899-12-30')), '1899-12-30');
  assert.strictEqual(day('1899-12-30'), 0);
});

// ---------------------------------------------------------------------------
// Medical
// ---------------------------------------------------------------------------

const ppl = cert('Licence', '2025-06-01', { type: 'Private pilot licence' });

test('medical: PPL under 40 is 60 months to the month end (regulations.md example)', () => {
  const l = line(base({ certs: [ppl, medicalOf('2026-03-14')] }), 'Medical, private');
  assert.strictEqual(l.until, '2031-03-31');
  assert.strictEqual(l.status, 'Current');
});

test('medical: turning 40 on the exam date gives 24 months', () => {
  const l = line(base({ dateOfBirth: day('1986-03-14'), certs: [ppl, medicalOf('2026-03-14')] }), 'Medical, private');
  assert.strictEqual(l.until, '2028-03-31');
});

test('medical: exam on the last day of a month', () => {
  const l = line(base({ certs: [ppl, medicalOf('2026-01-31')] }), 'Medical, private');
  assert.strictEqual(l.until, '2031-01-31');
});

test('medical: student pilot permit is 60 months at any age', () => {
  const data = base({
    dateOfBirth: day('1970-01-01'),
    certs: [cert('Permit', '2026-01-10', { type: 'Student pilot permit' }), medicalOf('2026-01-05')],
  });
  assert.strictEqual(line(data, 'Medical, student').until, '2031-01-31');
  assert.ok(![...lines(data)].some((l) => l.item === 'Medical, private privileges'));
});

test('medical: once a PPL is held, only the private line shows', () => {
  const data = base({
    dateOfBirth: day('1970-01-01'),
    certs: [cert('Permit', '2024-01-10', { type: 'Student pilot permit' }), ppl, medicalOf('2026-01-05')],
  });
  assert.strictEqual(line(data, 'Medical, private').until, '2028-01-31');
  assert.ok(![...lines(data)].some((l) => l.item.startsWith('Medical, student')));
});

test('medical: CPL at 45 has 12 months commercial, the 6-month note, and 24 months private', () => {
  const data = base({
    dateOfBirth: day('1981-02-01'),
    certs: [cert('Licence', '2020-01-01', { type: 'Commercial pilot licence' }), medicalOf('2026-03-14')],
  });
  const c = line(data, 'Medical, commercial');
  assert.strictEqual(c.until, '2027-03-31');
  assert.match(c.details, /6 months \(until 2026-09-30\)/);
  assert.strictEqual(line(data, 'Medical, private').until, '2028-03-31');
});

test('medical: CPL under 40 has no 6-month note; at 60 it is 6 months', () => {
  const cpl = cert('Licence', '2020-01-01', { type: 'Commercial pilot licence' });
  const young = line(base({ certs: [cpl, medicalOf('2026-03-14')] }), 'Medical, commercial');
  assert.strictEqual(young.until, '2027-03-31');
  assert.doesNotMatch(young.details, /6 months/);
  const old = line(base({ dateOfBirth: day('1966-03-14'), certs: [cpl, medicalOf('2026-03-14')] }), 'Medical, commercial');
  assert.strictEqual(old.until, '2026-09-30');
});

test('medical: printed expiry caps every line', () => {
  const data = base({ certs: [ppl, medicalOf('2026-03-14', 'Category 1', { printedExpiry: day('2027-03-31') })] });
  const l = line(data, 'Medical, private');
  assert.strictEqual(l.until, '2027-03-31');
  assert.match(l.details, /printed expiry/);
});

test('medical: no date of birth assumes 40 or older; no licence uses the PPL rule; no medical', () => {
  const noDob = line(base({ dateOfBirth: null, certs: [ppl, medicalOf('2026-03-14')] }), 'Medical, private');
  assert.strictEqual(noDob.until, '2028-03-31');
  assert.match(noDob.details, /Date of birth missing/);
  const noLicence = line(base({ certs: [medicalOf('2026-03-14')] }), 'Medical, private');
  assert.strictEqual(noLicence.until, '2031-03-31');
  assert.match(noLicence.details, /No permit or licence/);
  assert.strictEqual(line(base(), 'Medical').status, 'Not recorded');
});

test('medical: the newest medical counts; warning window', () => {
  const data = base({
    today: day('2031-02-15'),
    certs: [ppl, medicalOf('2021-01-10'), medicalOf('2026-03-14')],
  });
  const l = line(data, 'Medical, private');
  assert.strictEqual(l.until, '2031-03-31');
  assert.strictEqual(l.status, 'Expires soon');
});

// ---------------------------------------------------------------------------
// 5-year recency
// ---------------------------------------------------------------------------

test('5-year recency: last PIC or co-pilot flight + 5 years, dual only does not count', () => {
  const data = base({ flights: [flight('2022-06-01', { pic: 1.2 }), flight('2025-01-01', { dual: 1 })] });
  const l = line(data, '5-year');
  assert.strictEqual(l.until, '2027-05-31');
  assert.strictEqual(l.status, 'Current');
  // Flights exist but none with PIC or co-pilot time: red, with a hint.
  const dualOnly = line(base({ flights: [flight('2025-01-01', { dual: 1 })] }), '5-year');
  assert.strictEqual(dualOnly.status, 'Expired');
  assert.match(dualOnly.details, /PIC columns/);
  // A last flight more than 5 years ago is expired with its date.
  assert.strictEqual(line(base({ flights: [flight('2020-01-01', { pic: 1 })] }), '5-year').status, 'Expired');
});

test('5-year recency: flight review and PSTAR, the earlier + 12 months; the later rule wins', () => {
  const certs = [cert('Flight review', '2026-02-01'), cert('PSTAR', '2026-01-10')];
  const dual = [flight('2025-01-01', { dual: 1 })];
  assert.strictEqual(line(base({ certs, flights: dual }), '5-year').until, '2027-01-09');
  const both = base({ certs, flights: [flight('2021-01-01', { pic: 1 })] });
  assert.strictEqual(line(both, '5-year').until, '2027-01-09');
  // Only one of the two does not count.
  assert.strictEqual(line(base({ certs: [certs[0]], flights: [flight('2025-01-01', { dual: 1 })] }), '5-year').status, 'Expired');
});

test('flights after today do not count', () => {
  const data = base({ flights: [flight('2027-01-01', { pic: 1 })] });
  assert.strictEqual(line(data, '5-year').status, 'Not applicable');
});

// ---------------------------------------------------------------------------
// Recurrent training
// ---------------------------------------------------------------------------

test('recurrent training: 24 months from the latest training, review or flight test; ratings and licences do not count', () => {
  const r = cert('Recurrent training', '2025-03-10', { option: '(d) Self-paced study program' });
  const l = line(base({ certs: [r] }), 'Recurrent');
  assert.strictEqual(l.until, '2027-03-09');
  assert.match(l.details, /Self-paced/);
  assert.strictEqual(line(base({ certs: [r, cert('Flight review', '2026-01-05')] }), 'Recurrent').until, '2028-01-04');
  assert.strictEqual(line(base({ certs: [r, cert('Rating', '2026-06-01', { type: 'Night rating' })] }), 'Recurrent').until, '2027-03-09');
  assert.strictEqual(line(base(), 'Recurrent').status, 'Not recorded');
});

test('recurrent training: the issue date of a licence is not a test (finding 2)', () => {
  // Flight test 2024-01-01, licence issued 2024-03-01: the 24 months run from the test.
  const test = cert('Flight test', '2024-01-01', { type: 'Private pilot licence' });
  const licence = cert('Licence', '2024-03-01', { type: 'Private pilot licence' });
  const both = line(base({ today: day('2025-06-01'), certs: [test, licence] }), 'Recurrent');
  assert.strictEqual(both.until, '2025-12-31');
  assert.strictEqual(both.status, 'Current');
  assert.match(both.details, /licence was issued on 2024-03-01/);
  // Licence only: Check data, and it says what to add. Not Current, not Not recorded.
  const only = line(base({ certs: [licence] }), 'Recurrent');
  assert.strictEqual(only.status, 'Check data');
  assert.strictEqual(only.until, null);
  assert.match(only.details, /licence was issued on 2024-03-01/);
  // A licence newer than training that has run out: Check data, with the date it ran out.
  const old = line(base({ today: day('2026-11-29'), certs: [test, licence] }), 'Recurrent');
  assert.strictEqual(old.status, 'Check data');
  assert.match(old.details, /ran out on 2025-12-31/);
  // Training newer than the licence: nothing about the licence.
  const after = line(base({ today: day('2026-11-29'), certs: [licence, cert('Flight review', '2025-09-01')] }), 'Recurrent');
  assert.strictEqual(after.until, '2027-08-31');
  assert.doesNotMatch(after.details, /licence was issued/);
  // The earlier valid entry keeps the line Current, with the reminder.
  const seminar = cert('Recurrent training', '2025-01-15', { option: '(b) Transport Canada safety seminar' });
  const newer = line(base({ today: day('2025-08-01'), certs: [seminar, cert('Licence', '2025-07-01', { type: 'Commercial pilot licence' })] }), 'Recurrent');
  assert.strictEqual(newer.status, 'Current');
  assert.strictEqual(newer.until, '2027-01-14');
  assert.match(newer.details, /licence was issued on 2025-07-01/);
});

test('recurrent training: an Instrument test or IPC does not count, and the line says how to record a rating flight test', () => {
  const ipc = cert('Instrument test or IPC', '2026-05-01');
  const alone = line(base({ certs: [ipc] }), 'Recurrent');
  assert.strictEqual(alone.status, 'Not recorded');
  assert.match(alone.details, /Flight test with the type Instrument rating/);
  const withReview = line(base({ certs: [ipc, cert('Flight review', '2025-01-05')] }), 'Recurrent');
  assert.strictEqual(withReview.until, '2027-01-04');
  assert.match(withReview.details, /does not count here/);
  // An IPC older than the review is not worth a hint.
  const older = line(base({ certs: [cert('Instrument test or IPC', '2024-05-01'), cert('Flight review', '2025-01-05')] }), 'Recurrent');
  assert.doesNotMatch(older.details, /does not count here/);
});

// ---------------------------------------------------------------------------
// Passengers
// ---------------------------------------------------------------------------

const circuits = [
  flight('2026-10-01', { pic: 1, dayTakeoffs: 2, dayLandings: 2 }),
  flight('2026-08-15', { pic: 1, dayTakeoffs: 1, nightTakeoffs: 1, dayLandings: 1, nightLandings: 1 }),
  flight('2026-07-01', { pic: 1, dayTakeoffs: 1, dayLandings: 1 }),
];

test('passengers by day: the date the 5th take-off and landing drop out; night ones count too', () => {
  const l = line(base({ flights: circuits }), 'Passengers, day: Single-engine land');
  assert.strictEqual(l.until, '2026-12-31');
  assert.strictEqual(l.status, 'Current');
  assert.match(l.details, /^5 take-offs and 5 landings/);
});

test('passengers by day: 4 landings is expired; the edge of the window', () => {
  const four = [circuits[0], flight('2026-08-15', { pic: 1, dayTakeoffs: 3, dayLandings: 2 })];
  assert.strictEqual(line(base({ flights: four }), 'Passengers, day').status, 'Expired');
  // The 5th landing was exactly 6 months ago: expired yesterday.
  const edge = base({ today: day('2027-01-01'), flights: circuits });
  const l = line(edge, 'Passengers, day');
  assert.strictEqual(l.until, '2026-12-31');
  assert.strictEqual(l.status, 'Expired');
});

test('passengers: classes are separate; missing class is flagged; old classes are left out', () => {
  const data = base({
    aircraft: {
      'C-GAAA': { aircraftClass: 'Single-engine land', operator: '' },
      'C-FSEA': { aircraftClass: 'Single-engine sea', operator: '' },
      'C-GNEW': { aircraftClass: '', operator: '' },
      'C-GOLD': { aircraftClass: 'Multi-engine land', operator: '' },
    },
    flights: circuits.concat([
      flight('2026-09-01', { registration: 'C-FSEA', pic: 1, dayTakeoffs: 9, dayLandings: 9 }),
      flight('2026-09-02', { registration: 'C-GNEW', pic: 1, dayTakeoffs: 9, dayLandings: 9 }),
      flight('2015-01-01', { registration: 'C-GOLD', pic: 1, dayTakeoffs: 9, dayLandings: 9 }),
    ]),
  });
  assert.strictEqual(line(data, 'Passengers, day: Single-engine land').until, '2026-12-31');
  assert.strictEqual(line(data, 'Passengers, day: Single-engine sea').until, '2027-02-28');
  assert.ok(![...lines(data)].some((l) => l.item.includes('Multi-engine')));
  const check = line(data, 'Aircraft class');
  assert.strictEqual(check.status, 'Check data');
  assert.match(check.details, /C-GNEW/);
});

test('passengers at night: not applicable without a night rating, counted with one', () => {
  assert.strictEqual(line(base({ flights: circuits }), 'Passengers, night').status, 'Not applicable');
  const night = [flight('2026-11-01', { pic: 1, nightTakeoffs: 5, nightLandings: 5 })];
  const data = base({ flights: night, certs: [cert('Rating', '2026-10-01', { type: 'Night rating' })] });
  assert.strictEqual(line(data, 'Passengers, night: Single-engine land').until, '2027-04-30');
});

// ---------------------------------------------------------------------------
// IFR recency
// ---------------------------------------------------------------------------

test('IFR: not applicable without an instrument rating', () => {
  assert.strictEqual(line(base(), 'IFR').status, 'Not applicable');
});

const iRating = cert('Rating', '2026-03-14', { type: 'Instrument rating' });
const iTest = cert('Flight test', '2026-03-14', { type: 'Instrument rating' });

test('IFR: approaches only needed from the 1st of the 7th month after the test', () => {
  const none = line(base({ today: day('2026-09-01'), certs: [iRating, iTest] }), 'IFR');
  assert.strictEqual(none.until, '2026-09-30');
  assert.match(none.details, /6 needed from 2026-10-01/);
  const six = base({ today: day('2026-11-29'), certs: [iRating, iTest], flights: [flight('2026-09-15', { approaches: 6 })] });
  assert.strictEqual(line(six, 'IFR').until, '2027-03-14');
  // Capped by the test + 24 months.
  const late = base({ today: day('2028-01-10'), certs: [iRating, iTest], flights: [flight('2028-01-05', { approaches: 6 })] });
  assert.strictEqual(line(late, 'IFR').until, '2028-03-13');
  // A newer IPC moves the test date.
  const ipc = base({ today: day('2028-01-10'), certs: [iRating, iTest, cert('Instrument test or IPC', '2027-12-01')], flights: [flight('2028-01-05', { approaches: 6 })] });
  assert.strictEqual(line(ipc, 'IFR').until, '2028-07-04');
});

test('IFR: the issue date of the rating is not a test (finding 2)', () => {
  // The rating alone switches the line on, but gives it no date.
  const bare = line(base({ certs: [iRating] }), 'IFR');
  assert.strictEqual(bare.status, 'Check data');
  assert.strictEqual(bare.until, null);
  assert.match(bare.details, /Flight test with the type Instrument rating/);
  // Rating issued two months after the test: the clock runs from the test.
  const test = cert('Flight test', '2024-01-01', { type: 'Instrument rating' });
  const issued = base({ today: day('2025-02-01'), certs: [cert('Rating', '2024-03-01', { type: 'Instrument rating' }), test] });
  assert.strictEqual(line(issued, 'IFR').until, '2024-07-31');
  assert.match(line(issued, 'IFR').details, /6 needed from 2024-08-01/);
  // An IPC alone is enough.
  assert.strictEqual(line(base({ certs: [iRating, cert('Instrument test or IPC', '2026-05-01')] }), 'IFR').until, '2026-11-30');
});

test('IFR: only a Flight test with the type Instrument rating counts, not any flight test', () => {
  const other = line(base({ certs: [iRating, cert('Flight test', '2026-05-01', { type: 'Night rating' })] }), 'IFR');
  assert.strictEqual(other.status, 'Check data');
  const spaced = line(base({ certs: [iRating, cert('Flight test', '2026-05-01', { type: ' instrument rating ' })] }), 'IFR');
  assert.strictEqual(spaced.until, '2026-11-30');
});

// ---------------------------------------------------------------------------
// Rental currency
// ---------------------------------------------------------------------------

const rentalBase = (flights) => base({
  aircraft: {
    'C-GAAA': { aircraftClass: 'Single-engine land', operator: 'Example Flying Club' },
    'C-FPAL': { aircraftClass: 'Single-engine land', operator: 'A friend' },
  },
  operators: {
    'EXAMPLE FLYING CLUB': { name: 'Example Flying Club', currencyDays: 60, warningDays: 14 },
    'A FRIEND': { name: 'A friend', currencyDays: 0, warningDays: 0 },
  },
  checkouts: [
    { operator: 'example flying club', type: 'c172', date: day('2026-09-01') },
    { operator: 'A friend', type: 'C172', date: day('2026-09-01') },
  ],
  flights,
});

test('rental: last PIC or dual flight in the operator\'s type, + 60 days', () => {
  const l = line(rentalBase([flight('2026-11-01', { pic: 1 })]), 'Rental: Example Flying Club C172');
  assert.strictEqual(l.until, '2026-12-30');
  assert.strictEqual(l.status, 'Current');
});

test('rental: the same type from another operator does not count; the checkout does', () => {
  const l = line(rentalBase([flight('2026-11-01', { registration: 'C-FPAL', pic: 1 })]), 'Rental: Example Flying Club');
  assert.strictEqual(l.until, '2026-10-30');
  assert.strictEqual(l.status, 'Expired');
  assert.match(l.details, /Checkout 2026-09-01/);
});

test('rental: a dual flight with their instructor counts; no line without currency days', () => {
  const data = rentalBase([flight('2026-11-20', { dual: 1.1 })]);
  assert.strictEqual(line(data, 'Rental: Example Flying Club').until, '2027-01-18');
  assert.ok(![...lines(data)].some((l) => l.item.includes('A friend')));
});

// Rental lines come from the flying, not only from Checkouts rows, and an aircraft can be switched off.
const rentalFleet = (o = {}) => base({
  aircraft: {
    'C-GAAA': { type: 'C172', aircraftClass: 'Single-engine land', operator: 'Example Flying Club' },
    'C-GBBB': { type: 'C152', aircraftClass: 'Single-engine land', operator: 'Example Flying Club' },
    'C-GCCC': { type: 'PA28', aircraftClass: 'Single-engine land', operator: 'Example Flying Club' },
    'C-GDDD': { type: 'PA28', aircraftClass: 'Single-engine land', operator: 'Example Flying Club' },
    'C-FPAL': { type: 'C172', aircraftClass: 'Single-engine land', operator: 'A friend' },
  },
  operators: {
    'EXAMPLE FLYING CLUB': { name: 'Example Flying Club', currencyDays: 60, warningDays: 14 },
    'A FRIEND': { name: 'A friend', currencyDays: 0, warningDays: 0 },
  },
  ...o,
});
const rentalItems = (data) => [...lines(data)].filter((l) => l.item.startsWith('Rental:')).map((l) => l.item);

test('rental: a type flown without a Checkouts row gets a line, Current or Expired', () => {
  const data = rentalFleet({
    flights: [
      flight('2026-11-10', { pic: 1 }),
      flight('2026-11-12', { type: 'C152', registration: 'C-GBBB', dual: 1 }),
      flight('2026-04-01', { type: 'PA28', registration: 'C-GCCC', pic: 1 }),
    ],
  });
  assert.deepStrictEqual(rentalItems(data), ['Rental: Example Flying Club C152', 'Rental: Example Flying Club C172', 'Rental: Example Flying Club PA28']);
  assert.strictEqual(line(data, 'Rental: Example Flying Club C172').status, 'Current');
  assert.strictEqual(line(data, 'Rental: Example Flying Club C152').until, '2027-01-10');
  const pa28 = line(data, 'Rental: Example Flying Club PA28');
  assert.strictEqual(pa28.status, 'Expired');
  assert.strictEqual(pa28.until, '2026-05-30');
  assert.match(pa28.details, /Last PIC or dual flight 2026-04-01/);
});

test('rental: only PIC or dual flights make a line; a co-pilot flight does not', () => {
  const data = rentalFleet({ flights: [flight('2026-11-10', { copilot: 1 })] });
  assert.deepStrictEqual(rentalItems(data), []);
});

test('rental: the switch No takes an aircraft out; an empty switch counts as Yes', () => {
  const fleet = rentalFleet();
  fleet.aircraft['C-GCCC'].trackRental = false;
  fleet.aircraft['C-GDDD'].trackRental = true;
  fleet.aircraft['C-GAAA'].trackRental = undefined; // empty
  const data = { ...fleet, flights: [
    flight('2026-11-10', { type: 'PA28', registration: 'C-GCCC', pic: 1 }),
    flight('2026-11-11', { pic: 1 }),
  ] };
  // The flight in the switched-off PA28 doesn't count, and C-GDDD (switched on) hasn't flown: no PA28 line.
  assert.deepStrictEqual(rentalItems(data), ['Rental: Example Flying Club C172']);
  // Flying the other PA28 makes the line, with its own date.
  const flown = { ...data, flights: data.flights.concat([flight('2026-11-20', { type: 'PA28', registration: 'C-GDDD', pic: 1 })]) };
  assert.strictEqual(line(flown, 'Rental: Example Flying Club PA28').until, '2027-01-18');
});

test('rental: when every aircraft of an operator and type is off, the line goes, also with a Checkouts row', () => {
  const fleet = rentalFleet({ checkouts: [{ operator: 'Example Flying Club', type: 'PA28', date: day('2026-09-01') }] });
  assert.deepStrictEqual(rentalItems(fleet), ['Rental: Example Flying Club PA28']);
  fleet.aircraft['C-GCCC'].trackRental = false;
  assert.deepStrictEqual(rentalItems(fleet), ['Rental: Example Flying Club PA28']); // C-GDDD is still on
  fleet.aircraft['C-GDDD'].trackRental = false;
  assert.deepStrictEqual(rentalItems(fleet), []);
});

test('rental: a Checkouts row for a type not flown yet gives a line from the checkout date', () => {
  const data = rentalFleet({ checkouts: [{ operator: 'example flying club', type: 'c152', date: day('2026-11-01') }] });
  const l = line(data, 'Rental: Example Flying Club C152');
  assert.strictEqual(l.until, '2026-12-30');
  assert.match(l.details, /Checkout 2026-11-01, no PIC or dual flight since/);
});

test('rental: no line for an operator without currency days, and none for a type only flown with another operator', () => {
  const data = rentalFleet({ flights: [flight('2026-11-10', { type: 'C172', registration: 'C-FPAL', pic: 1 })] });
  assert.deepStrictEqual(rentalItems(data), []);
});

// ---------------------------------------------------------------------------
// Reading the tabs (CustomFunctions.js)
// ---------------------------------------------------------------------------

test('statusInput_: reads tabs by header text and sums the role columns', () => {
  const TABLES = get('TABLES');
  const table = (key, rows) => {
    const headers = TABLES[key].columns.map((c) => c.header);
    return [headers].concat(rows.map((r) => headers.map((h, i) => {
      const k = TABLES[key].columns[i].key;
      return k in r ? r[k] : '';
    })));
  };
  const flights = table('flights', [
    { date: day('2026-11-01'), aircraftType: 'c172', registration: 'c-gaaa', seDayPic: 1, seNightPic: 0.5, dayLandings: 3 },
    { date: '', total: 1 },
  ]);
  const input = get('statusInput_')({
    flights,
    aircraft: table('aircraft', [
      { registration: 'C-GAAA', aircraftType: 'c172', aircraftClass: 'Single-engine land', operator: 'Example Flying Club' },
      { registration: 'C-GBBB', aircraftType: 'PA28', operator: 'Example Flying Club', trackRental: 'No' },
      { registration: 'C-GCCC', aircraftType: 'C152', operator: 'Example Flying Club', trackRental: 'Yes' },
    ]),
    certifications: table('certifications', [{ kind: 'Medical', date: day('2026-03-14') }]),
    operators: table('operators', [{ operator: 'Example Flying Club', currencyDays: 60 }]),
    checkouts: table('checkouts', []),
  }, [['warnMedical', 'x', 30]], null, day('2026-11-29'), (v) => (v === '' ? null : v));

  assert.strictEqual(input.flights.length, 1);
  assert.strictEqual(input.flights[0].pic, 1.5);
  assert.strictEqual(input.flights[0].registration, 'C-GAAA');
  assert.strictEqual(input.flights[0].dayLandings, 3);
  assert.strictEqual(input.aircraft['C-GAAA'].operator, 'Example Flying Club');
  assert.strictEqual(input.aircraft['C-GAAA'].type, 'C172');
  assert.strictEqual(input.aircraft['C-GAAA'].trackRental, true, 'empty means Yes');
  assert.strictEqual(input.aircraft['C-GBBB'].trackRental, false);
  assert.strictEqual(input.aircraft['C-GCCC'].trackRental, true);
  assert.strictEqual(input.operators['EXAMPLE FLYING CLUB'].warningDays, 0);
  assert.strictEqual(input.warn.medical, 30);
  assert.strictEqual(input.warn.recency5y, 90);
});

test('statusInput_: a missing column says to run the setup', () => {
  assert.throws(
    () => get('tableObjects_')('flights', [['ID', 'Something']], ['date'], 'date'),
    /Column "Date" not found in the Flights tab/
  );
});

// ---------------------------------------------------------------------------
// Night rating progress
// ---------------------------------------------------------------------------

const nflight = (date, o = {}) => ({
  date: day(date), dual: 0, nightTotal: 0, nightDual: 0, nightPic: 0, xcNightDual: 0,
  nightTakeoffs: 0, nightLandings: 0, hood: 0, imc: 0, sim: 0, copilot: '', ...o,
});
const nightLines = get('nightRatingLines_');
const nbase = (flights, certs = [], o = {}) => ({ today: day('2026-11-29'), flights, certs, ...o });
const nline = (data, item) => {
  const found = [...nightLines(data)].find((l) => l.item.startsWith(item));
  assert.ok(found, `no line ${item}`);
  return found;
};
const pplCert = cert('Licence', '2025-06-01', { type: 'Private pilot licence' });

test('night rating: night time before the licence date is not counted', () => {
  const data = nbase([
    nflight('2025-03-01', { nightTotal: 2, nightDual: 2 }),
    nflight('2025-08-01', { nightTotal: 1.5, nightDual: 1.5 }),
  ], [pplCert]);
  const l = nline(data, 'Night flight time');
  assert.strictEqual(l.done, 1.5);
  assert.match(l.details, /2 h before the licence date \(2025-06-01\) are not counted/);
  assert.strictEqual(l.status, 'In progress');
  assert.match(l.details, /8\.5 h missing/);
  assert.strictEqual(nline(data, 'of which dual').done, 1.5);
});

test('night rating: without a licence recorded all night time counts, with a note', () => {
  const l = nline(nbase([nflight('2025-03-01', { nightTotal: 2, nightDual: 2 })]), 'Night flight time');
  assert.strictEqual(l.done, 2);
  assert.match(l.details, /No private pilot licence/);
});

test('night rating: night, dual, cross-country and solo parts', () => {
  const data = nbase([
    nflight('2026-01-10', { nightTotal: 3, nightDual: 3, xcNightDual: 2.1, dual: 3 }),
    nflight('2026-02-10', { nightTotal: 5.5, nightPic: 5.5 }),
    nflight('2026-03-10', { nightTotal: 2, nightDual: 2, dual: 2 }),
  ], [pplCert]);
  assert.strictEqual(nline(data, 'Night flight time').done, 10.5);
  assert.strictEqual(nline(data, 'Night flight time').status, 'Met');
  assert.strictEqual(nline(data, 'of which dual').done, 5);
  assert.strictEqual(nline(data, 'of which dual cross-country').status, 'Met');
  assert.strictEqual(nline(data, 'of which solo').done, 5.5);
  assert.strictEqual(nline(data, 'of which solo').status, 'Met');
});

test('night rating: solo take-offs and landings count the lower number, on night PIC flights only', () => {
  const data = nbase([
    nflight('2026-01-10', { nightPic: 1, nightTotal: 1, nightTakeoffs: 6, nightLandings: 5 }),
    nflight('2026-02-10', { nightPic: 1, nightTotal: 1, nightTakeoffs: 3, nightLandings: 5 }),
    nflight('2026-03-10', { nightDual: 1, nightTotal: 1, dual: 1, nightTakeoffs: 9, nightLandings: 9 }),
  ], [pplCert]);
  const l = nline(data, 'Solo night take-offs');
  assert.strictEqual(l.done, 9);
  assert.match(l.details, /9 take-offs and 10 landings/);
  assert.strictEqual(l.status, 'In progress');
});

test('night rating: solo means sole flight crew member; a name in Co-pilot / Passenger is not solo (finding 11)', () => {
  const data = nbase([
    nflight('2026-01-10', { nightPic: 2, nightTotal: 2, nightTakeoffs: 4, nightLandings: 4, copilot: 'SELF' }),
    nflight('2026-02-10', { nightPic: 1.5, nightTotal: 1.5, nightTakeoffs: 3, nightLandings: 3, copilot: '' }),
    // A name before the night rating: the person was flight crew, so this is not solo.
    nflight('2026-03-10', { nightPic: 4, nightTotal: 4, nightTakeoffs: 5, nightLandings: 5, copilot: 'J. Instructor' }),
  ], [pplCert]);
  const solo = nline(data, 'of which solo');
  assert.strictEqual(solo.done, 3.5);
  assert.strictEqual(solo.status, 'In progress');
  assert.match(solo.details, /sole flight crew member \(CAR 400\.01\)/);
  assert.match(solo.details, /1 flight \(2026-03-10\) with a name in Co-pilot \/ Passenger is not counted \(4 h\)/);
  const landings = nline(data, 'Solo night take-offs');
  assert.strictEqual(landings.done, 7);
  assert.match(landings.details, /7 take-offs and 7 landings/);
  // The night time itself still counts in the total.
  assert.strictEqual(nline(data, 'Night flight time').done, 7.5);
  // Without any name there is no warning, only the rule.
  const clean = nline(nbase([nflight('2026-01-10', { nightPic: 5, nightTotal: 5 })], [pplCert]), 'of which solo');
  assert.strictEqual(clean.status, 'Met');
  assert.doesNotMatch(clean.details, /not counted/);
  assert.match(clean.details, /CAR 400\.01/);
});

test('night rating: a flight with both dual and PIC time at night is left out of the solo landings and listed', () => {
  const data = nbase([
    nflight('2026-01-10', { nightPic: 1, nightDual: 1, dual: 1, nightTotal: 2, nightTakeoffs: 6, nightLandings: 6 }),
    nflight('2026-02-10', { nightPic: 1, nightTotal: 1, nightTakeoffs: 2, nightLandings: 2 }),
  ], [pplCert]);
  const landings = nline(data, 'Solo night take-offs');
  assert.strictEqual(landings.done, 2);
  assert.match(landings.details, /2 take-offs and 2 landings/);
  assert.match(landings.details, /1 flight \(2026-01-10\) with dual and PIC time at night left out: check by hand/);
  // The PIC hours of that flight are still solo time.
  const solo = nline(data, 'of which solo');
  assert.strictEqual(solo.done, 2);
  assert.match(solo.details, /with both dual and PIC time at night.*Check by hand/);
});

test('night rating: instrument time flown at night counts as night time only', () => {
  // 1.0 h night dual with 0.4 h hood: the 0.4 h is night time, nothing is left for instrument.
  assert.strictEqual(nline(nbase([nflight('2026-01-10', { nightTotal: 1, nightDual: 1, dual: 1, hood: 0.4 })], [pplCert]), 'Dual instrument').done, 0);
  // 0.5 h at night with 1.2 h hood: 0.7 h is left for instrument.
  assert.strictEqual(nline(nbase([nflight('2026-01-10', { nightTotal: 0.5, nightDual: 0.5, dual: 1.2, hood: 1.2 })], [pplCert]), 'Dual instrument').done, 0.7);
});

test('night rating: instrument time needs dual, counts from any date, simulator is capped at 5 h', () => {
  const data = nbase([
    nflight('2026-01-10', { hood: 2, dual: 2 }),
    nflight('2026-02-10', { hood: 3 }), // solo hood time does not count
    nflight('2024-05-10', { imc: 1.5, dual: 1.5 }), // before the licence: counts
    nflight('2026-03-10', { sim: 4 }),
    nflight('2026-04-10', { sim: 3 }),
  ], [pplCert]);
  const l = nline(data, 'Dual instrument');
  assert.strictEqual(l.done, 3.5 + 5);
  assert.match(l.details, /3\.5 h in the air.*5 h simulator \(at most 5 h count, 7 h logged\)/);
});

test('night rating: total for the rating, and floating point sums', () => {
  const data = nbase([
    nflight('2026-01-10', { nightTotal: 0.1, nightPic: 0.1 }),
    nflight('2026-01-11', { nightTotal: 0.2, nightPic: 0.2 }),
  ], [pplCert]);
  assert.strictEqual(nline(data, 'of which solo').done, 0.3);
  assert.strictEqual(nline(data, 'Total for the rating').done, 0.3);
  assert.strictEqual(nline(data, 'Total for the rating').required, 20);
});

test('night rating: qualifying flight is a Flight test with the type Night rating, within 12 months', () => {
  assert.strictEqual(nline(nbase([]), 'Qualifying').status, 'Not recorded');
  const test = (date) => cert('Flight test', date, { type: 'Night rating' });
  const ok = nline(nbase([], [test('2026-06-10')]), 'Qualifying');
  assert.strictEqual(ok.status, 'Current');
  assert.match(ok.details, /Apply by 2027-06-09/);
  assert.strictEqual(nline(nbase([], [test('2025-06-10')]), 'Qualifying').status, 'Expired');
  // A flight test for something else does not count.
  assert.strictEqual(nline(nbase([], [cert('Flight test', '2026-06-10', { type: 'Instrument rating' })]), 'Qualifying').status, 'Not recorded');
});

test('night rating: once the rating is held, one line is left; flights after today do not count', () => {
  const held = [...nightLines(nbase([], [cert('Rating', '2026-05-01', { type: 'Night rating' })]))];
  assert.strictEqual(held.length, 1);
  assert.match(held[0].details, /Held since 2026-05-01/);
  const future = nbase([nflight('2027-01-10', { nightTotal: 4, nightPic: 4 })], [pplCert]);
  assert.strictEqual(nline(future, 'Night flight time').done, 0);
});

test('recurrent training: a flight test counts (option f)', () => {
  const l = line(base({ certs: [cert('Flight test', '2026-06-10', { type: 'Night rating' })] }), 'Recurrent');
  assert.strictEqual(l.until, '2028-06-09');
  assert.match(l.details, /Flight test/);
});

test('nightRatingInput_: reads the tabs and sums the night columns', () => {
  const TABLES = get('TABLES');
  const table = (key, rows) => {
    const headers = TABLES[key].columns.map((c) => c.header);
    return [headers].concat(rows.map((r) => TABLES[key].columns.map((c) => (c.key in r ? r[c.key] : ''))));
  };
  const input = get('nightRatingInput_')({
    flights: table('flights', [
      { date: day('2026-01-10'), seNightDual: 1, meNightDual: 0.5, seNightPic: 2, xcNightDual: 0.5, nightTakeoffs: 3, nightLandings: 2, hood: 0.3, seDayDual: 1, copilot: ' J. Smith ' },
      { date: '', total: 1 },
    ]),
    certifications: table('certifications', [{ kind: 'Flight test', type: 'Night rating', date: day('2026-06-10') }]),
  }, day('2026-11-29'), (v) => (v === '' ? null : v));
  assert.strictEqual(input.flights.length, 1);
  const f = input.flights[0];
  assert.strictEqual(f.nightTotal, 3.5);
  assert.strictEqual(f.nightDual, 1.5);
  assert.strictEqual(f.nightPic, 2);
  assert.strictEqual(f.dual, 2.5);
  assert.strictEqual(f.hood, 0.3);
  assert.strictEqual(f.copilot, 'J. Smith');
  assert.strictEqual(input.certs[0].kind, 'Flight test');
});

test('night rating rows: Done and Required are text, and empty while nothing is done', () => {
  const data = nbase([nflight('2026-01-10', { nightTotal: 1.5, nightDual: 1.5, dual: 1.5 })], [pplCert]);
  const rows = get('nightRatingRows_')(nightLines(data));
  const row = (item) => rows.find((r) => r[0].startsWith(item));
  assert.deepStrictEqual([...row('Night flight time').slice(2, 4)], ['1.5 h', '10 h']);
  assert.deepStrictEqual([...row('of which dual').slice(2, 4)], ['1.5 h', '5 h']);
  // Nothing done: empty, not "0 h".
  assert.deepStrictEqual([...row('of which solo').slice(2, 4)], ['', '5 h']);
  // Counts have no unit.
  assert.deepStrictEqual([...row('Solo night take-offs').slice(2, 4)], ['', '10']);
  // The qualifying flight has neither.
  assert.deepStrictEqual([...row('Qualifying').slice(2, 4)], ['', '']);
});

test('rating progress: only the selected rating is shown', () => {
  const progress = get('ratingProgressLines_');
  const data = nbase([nflight('2026-01-10', { nightTotal: 1, nightDual: 1, dual: 1 })], [pplCert]);
  const none = [...progress(data, 'None')];
  assert.strictEqual(none.length, 1);
  assert.strictEqual(none[0].status, 'Not applicable');
  assert.match(none[0].details, /Settings tab/);
  assert.strictEqual([...progress(data, '')].length, 1);
  assert.strictEqual([...progress(data, 'Night rating')].length, 8);
});

test('5-year recency and passengers: a blank logbook is grey, not red', () => {
  const blank = base();
  assert.strictEqual(line(blank, '5-year').status, 'Not applicable');
  assert.match(line(blank, '5-year').details, /No flights logged yet/);
  assert.strictEqual(line(blank, 'Passengers, day').status, 'Not applicable');
});

test('passengers: with a missing aircraft class only the "Aircraft class" line is shown', () => {
  const data = base({
    aircraft: { 'C-GAAA': { aircraftClass: '', operator: '' } },
    flights: [flight('2026-10-01', { pic: 1, dayTakeoffs: 2, dayLandings: 2 })],
  });
  const all = [...lines(data)].map((l) => l.item);
  assert.ok(!all.some((i) => i.startsWith('Passengers, day')), all.join(', '));
  assert.strictEqual(line(data, 'Aircraft class').status, 'Check data');
});

// ---------------------------------------------------------------------------
// Medical category (CAR 404.10)
// ---------------------------------------------------------------------------

const cplCert = cert('Licence', '2020-01-01', { type: 'Commercial pilot licence' });

test('medical category: a Category 3 medical covers private privileges, not commercial', () => {
  const data = base({ certs: [ppl, cplCert, medicalOf('2026-03-14', 'Category 3')] });
  assert.strictEqual(line(data, 'Medical, private').until, '2031-03-31');
  const commercial = line(data, 'Medical, commercial');
  assert.strictEqual(commercial.status, 'Not recorded');
  assert.match(commercial.details, /current medical is Category 3.*need Category 1/);
});

test('medical in effect: a newer Category 3 ends an older Category 1 (CAR 404.04 (5)(c))', () => {
  const data = base({
    certs: [ppl, cplCert, medicalOf('2025-03-14', 'Category 1'), medicalOf('2026-03-14', 'Category 3')],
  });
  // The older Category 1 would still run until 2026-03-31, but it ended when the newer medical was issued.
  const commercial = line(data, 'Medical, commercial');
  assert.strictEqual(commercial.status, 'Not recorded');
  assert.strictEqual(commercial.until, null);
  assert.match(commercial.details, /current medical is Category 3 \(exam 2026-03-14\)/);
  assert.match(commercial.details, /older Category 1 medical \(exam 2025-03-14\) ended when the newer one was issued/);
  assert.strictEqual(line(data, 'Medical, private').until, '2031-03-31');
  // The other way round, an upgrade: the newer Category 1 counts for both.
  const up = base({ certs: [ppl, cplCert, medicalOf('2025-03-14', 'Category 3'), medicalOf('2026-03-14', 'Category 1')] });
  assert.strictEqual(line(up, 'Medical, commercial').until, '2027-03-31');
  assert.strictEqual(line(up, 'Medical, private').until, '2031-03-31');
  // A medical dated after today is not in effect yet.
  const future = base({ certs: [ppl, cplCert, medicalOf('2026-03-14', 'Category 1'), medicalOf('2027-01-01', 'Category 3')] });
  assert.strictEqual(line(future, 'Medical, commercial').until, '2027-03-31');
});

test('medical in effect: two medicals on the same date, the lower category counts, with a note', () => {
  const data = base({ certs: [ppl, cplCert, medicalOf('2026-03-14', 'Category 1'), medicalOf('2026-03-14', 'Category 3')] });
  assert.strictEqual(line(data, 'Medical, commercial').status, 'Not recorded');
  const priv = line(data, 'Medical, private');
  assert.strictEqual(priv.until, '2031-03-31');
  assert.match(priv.details, /Two medicals on the same date \(Category 3 and Category 1\): the lower category counts/);
  // The same category twice is not worth a note.
  const twice = line(base({ certs: [ppl, medicalOf('2026-03-14', 'Category 3'), medicalOf('2026-03-14', 'Category 3')] }), 'Medical, private');
  assert.doesNotMatch(twice.details, /Two medicals/);
});

test('medical category: a student permit accepts Category 4; a PPL does not', () => {
  const student = cert('Permit', '2026-01-10', { type: 'Student pilot permit' });
  assert.strictEqual(line(base({ certs: [student, medicalOf('2026-01-05', 'Category 4')] }), 'Medical, student').until, '2031-01-31');
  const noPpl = line(base({ certs: [ppl, medicalOf('2026-01-05', 'Category 4')] }), 'Medical, private');
  assert.strictEqual(noPpl.status, 'Not recorded');
});

test('medical category: a medical without a category is ignored, with a note', () => {
  const none = cert('Medical', '2026-03-14');
  // Alone: nothing to go by, so Check data.
  const alone = line(base({ certs: [ppl, none] }), 'Medical');
  assert.strictEqual(alone.status, 'Check data');
  assert.match(alone.details, /No medical with a category.*medical of 2026-03-14.*Enter its category/);
  // Next to an older medical with a category: the older one counts, and the note says what was ignored.
  const l = line(base({ certs: [ppl, medicalOf('2024-01-10', 'Category 1'), none] }), 'Medical, private');
  assert.strictEqual(l.until, '2029-01-31');
  assert.match(l.details, /Ignored, because no medical category is entered: the medical of 2026-03-14/);
  assert.strictEqual(get('medicalNumber_')('Category 3'), 3);
  assert.strictEqual(get('medicalNumber_')(''), null);
});
