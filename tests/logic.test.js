// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();

test('exchange rate: same currency or none is 1', () => {
  const rate = get('exchangeRate_');
  assert.strictEqual(rate('CAD', 'CAD', 'CAD', {}), 1);
  assert.strictEqual(rate('', 'CAD', 'CAD', {}), 1);
});

test('exchange rate: from the live table when the row uses the current main currency', () => {
  const rate = get('exchangeRate_');
  assert.strictEqual(rate('USD', 'CAD', 'CAD', { USD: 1.3912345678 }), 1.391235);
});

test('exchange rate: cross rate when the row is frozen against an older main currency', () => {
  const rate = get('exchangeRate_');
  // Settings now say CHF; the row was saved against CAD. USD->CHF 0.9, CAD->CHF 0.6 => USD->CAD 1.5.
  assert.strictEqual(rate('USD', 'CAD', 'CHF', { USD: 0.9, CAD: 0.6 }), 1.5);
  // Paying in the current main currency for a row frozen against CAD: CHF->CAD = 1 / 0.6.
  assert.strictEqual(rate('CHF', 'CAD', 'CHF', { CAD: 0.6 }), 1.666667);
});

test('exchange rate: missing or invalid live rate gives null', () => {
  const rate = get('exchangeRate_');
  assert.strictEqual(rate('USD', 'CAD', 'CAD', {}), null);
  assert.strictEqual(rate('USD', 'CAD', 'CAD', { USD: '' }), null);
  assert.strictEqual(rate('USD', 'CAD', 'CAD', { USD: '#N/A' }), null);
  assert.strictEqual(rate('USD', 'CAD', 'CAD', { USD: 0 }), null);
});

test('identifiers from Via: capitals, any separator', () => {
  const split = get('splitIdentifiers_');
  assert.deepStrictEqual([...split('cycw, cypk;CYVR  cyhc/CZBB')], ['CYCW', 'CYPK', 'CYVR', 'CYHC', 'CZBB']);
  assert.deepStrictEqual([...split('')], []);
});

test('next ID: highest number plus one, blanks and text ignored', () => {
  const next = get('nextId_');
  assert.strictEqual(next([]), 1);
  assert.strictEqual(next(['', 3, 12, '', 'x', 7]), 13);
});

test('class rating: a private pilot licence (aeroplane) adds single-engine land once', () => {
  const auto = get('autoClassRating_');
  const licence = { kind: 'Licence', type: 'Private pilot licence', category: 'Aeroplane', date: 'D', number: 'N1', person: 'E', personLicence: 'L', scan: 'S' };
  const first = auto(licence, [], []);
  assert.strictEqual(first.key, 'class:Aeroplane:Single-engine land');
  assert.deepStrictEqual({ ...first.values }, {
    kind: 'Rating', type: 'Aircraft class rating', category: 'Aeroplane', class: 'Single-engine land',
    date: 'D', number: 'N1', person: 'E', personLicence: 'L', scan: 'S',
  });
  // An empty category counts as aeroplane.
  assert.ok(auto({ ...licence, category: '' }, [], []).values);
  // Offered before: never again, even if the row was deleted.
  assert.strictEqual(auto(licence, [], [first.key]), null);
});

test('class rating: not for helicopter, other licences, a missing date or an existing rating', () => {
  const auto = get('autoClassRating_');
  const licence = { kind: 'Licence', type: 'Private pilot licence', category: 'Aeroplane', date: 'D' };
  assert.strictEqual(auto({ ...licence, category: 'Helicopter' }, [], []), null);
  assert.strictEqual(auto({ ...licence, type: 'Commercial pilot licence' }, [], []), null);
  assert.strictEqual(auto({ ...licence, kind: 'Permit' }, [], []), null);
  assert.strictEqual(auto({ ...licence, date: '' }, [], []), null);
  // Already recorded by hand: only the offer is recorded, nothing is added.
  const existing = [{ kind: 'Rating', class: 'Single-engine land' }];
  const result = auto(licence, existing, []);
  assert.strictEqual(result.values, null);
  assert.strictEqual(result.key, 'class:Aeroplane:Single-engine land');
});

test('registrations for a type: that type plus aircraft of unknown type, sorted', () => {
  const regs = get('registrationsForType_');
  const aircraft = [
    { registration: 'C-GBBB', type: 'C172' },
    { registration: 'C-GAAA', type: 'c172' },
    { registration: 'C-FXXX', type: 'C152' },
    { registration: 'C-GNEW', type: '' },
    { registration: '', type: 'C172' },
  ];
  assert.deepStrictEqual([...regs(aircraft, 'C172')], ['C-GAAA', 'C-GBBB', 'C-GNEW']);
  assert.deepStrictEqual([...regs(aircraft, ' c152 ')], ['C-FXXX', 'C-GNEW']);
  assert.deepStrictEqual([...regs(aircraft, 'PA28')], ['C-GNEW']);
  // No type: all registrations are offered (null).
  assert.strictEqual(regs(aircraft, ''), null);
  assert.strictEqual(regs(aircraft, undefined), null);
});

test('Pilot sections: a new empty row is needed when the last entry row of a section is edited', () => {
  const need = get('pilotSectionNeedingRow_');
  const keys = ['a', 'b', 'c'];
  // Rows: 1 #a, 2 #a.columns, 3 entry, 4 entry (the empty one), 5 #b, 6 #b.columns, 7 entry, 8 #c, 9 #c.columns, 10.. free
  const markers = ['#a', '#a.columns', '', '', '#b', '#b.columns', '', '#c', '#c.columns', '', '', ''];
  const plain = (x) => (x ? JSON.parse(JSON.stringify(x)) : x);
  // The last row of section a is row 4.
  assert.deepStrictEqual(plain(need(markers, keys, 12, 4, 4)), { key: 'a', header: 2, end: 4 });
  // An edit in an earlier entry row of the section needs nothing.
  assert.strictEqual(need(markers, keys, 12, 3, 3), null);
  // A paste that includes the last row counts.
  assert.deepStrictEqual(plain(need(markers, keys, 12, 3, 4)), { key: 'a', header: 2, end: 4 });
  // Section b has one row, which is its last.
  assert.deepStrictEqual(plain(need(markers, keys, 12, 7, 7)), { key: 'b', header: 6, end: 7 });
  // The last section needs nothing: all the rows below it are free.
  assert.strictEqual(need(markers, keys, 12, 10, 10), null);
  assert.strictEqual(need(markers, keys, 12, 12, 12), null);
  // Edits above the sections (the fields) need nothing either.
  assert.strictEqual(need(['#d', 'surname', '', '#a', '#a.columns', ''], ['a'], 6, 2, 2), null);
});

test('language proficiency: the old Pilot rows become Certifications rows, empty rows left out', () => {
  const convert = get('languageRowsToCertifications_');
  const rows = convert([
    ['English', 'Operational', 'Some Examiner', 'L123', 'DATE'],
    ['', '', '', '', ''],
    ['French', 'Expert', '', '', ''],
  ]);
  assert.strictEqual(rows.length, 2);
  assert.deepStrictEqual({ ...rows[0] }, {
    kind: 'Language proficiency', type: 'English', level: 'Operational', person: 'Some Examiner', personLicence: 'L123', date: 'DATE',
  });
  assert.strictEqual(rows[1].type, 'French');
  assert.strictEqual(convert([]).length, 0);
});

test('retry: temporary Google errors are repeated, other errors are thrown at once', () => {
  const retry = get('retry_');
  const noWait = () => {};
  // Fails twice with a temporary error, then works.
  let calls = 0;
  const notes = [];
  const value = retry(() => {
    calls++;
    if (calls < 3) throw new Error('Service Spreadsheets failed while accessing document with ID abc.');
    return 'ok';
  }, (m) => notes.push(m), noWait);
  assert.strictEqual(value, 'ok');
  assert.strictEqual(calls, 3);
  assert.strictEqual(notes.length, 2);
  // Never succeeds: three attempts, then the error is thrown.
  let tries = 0;
  assert.throws(() => retry(() => { tries++; throw new Error('Service Spreadsheets failed'); }, null, noWait), /Service Spreadsheets failed/);
  assert.strictEqual(tries, 3);
  // A normal error is not repeated.
  let once = 0;
  assert.throws(() => retry(() => { once++; throw new Error('Cannot read properties of undefined'); }, null, noWait), /Cannot read/);
  assert.strictEqual(once, 1);
});
