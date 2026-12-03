// Tests of the records pages' data (src/PrintRecords.js, src/PrintRecordsText.js)
// with made-up records. Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const LISTS = get('LISTS');
const format = get('printFormat_')('ca');
const blocksOf = get('recordsBlocks_');
const summaryRows = get('summaryRows_');
const plain = (x) => JSON.parse(JSON.stringify(x));
const cfg = (raw) => get('printConfig_')(raw || {});

/** Made-up records: two addresses, a licence, ratings, a medical and a flight review, a language and an aircraft type. */
function makeRecords() {
  return {
    pilot: { surname: 'Pilot', givenNames: 'Ann' },
    addresses: [
      { effectiveDate: '2024-01-01', address: '1 Old Road', city: 'Oldtown', province: 'BC', postalCode: 'V1A 1A1', country: 'Canada', homePhone: '', businessPhone: '', cellPhone: '604 555 0100', email: 'old@example.com' },
      { effectiveDate: '2026-03-01', address: '2 New Street', city: 'Newtown', province: 'BC', postalCode: 'V2B 2B2', country: 'Canada', homePhone: '604 555 0111', businessPhone: '604 555 0122', cellPhone: '604 555 0133', email: 'new@example.com' },
    ],
    logbooks: [{ logbookNumber: '1', fromDate: '2025-01-01', toDate: '' }],
    certifications: [
      { kind: 'Licence', type: 'Private pilot licence', category: 'Aeroplane', class: '', date: '2026-01-10', number: 'L-1', issuedBy: 'Canada', notes: 'SECRET-NOTE', scan: 'SECRET-SCAN' },
      { kind: 'Permit', type: 'Student pilot permit', category: 'Aeroplane', class: '', date: '2025-06-01', number: 'P-1', issuedBy: 'Canada' },
      { kind: 'Rating', type: 'Aircraft class rating', category: 'Aeroplane', class: 'Single-engine land', date: '2026-01-10' },
      { kind: 'Rating', type: 'Night rating', category: 'Aeroplane', class: '', date: '2026-11-27' },
      { kind: 'Medical', type: 'MEDICAL-MARKER', medicalCategory: 'Category 3', date: '2026-02-01', description: 'MEDICAL-MARKER' },
      { kind: 'Flight review', type: 'Private pilot licence', date: '2026-05-05', person: 'I. Instructor', personLicence: 'I-9' },
      { kind: 'PSTAR', date: '2025-12-12' },
      { kind: 'Recurrent training', date: '2026-05-05', option: '(a) Flight review', description: 'With the review' },
      { kind: 'Language proficiency', type: 'English', level: 'Expert', issuedBy: 'Canada', person: 'E. Xaminer', personLicence: 'E-1', date: '2025-07-07' },
      { kind: 'Type rating', type: 'C525', date: '2026-08-08' },
      { kind: 'Flight test', type: 'Night rating', date: '2026-11-27', person: 'F. Tester', personLicence: 'T-5' },
      { kind: 'Radio certificate', type: 'Radio operator certificate', issuedBy: 'Canada', number: 'R-3', date: '2025-08-08' },
      { kind: 'Something new', type: 'Odd', date: '2026-09-09' },
    ],
    aircraftTypes: [
      { typeDesignator: 'C152', makeModel: 'Cessna 152', engines: '1 piston', weightGroup: 'A', checkoutBy: 'I. Instructor', checkoutLicence: 'I-9', checkoutDate: '2026-05-01' },
      { typeDesignator: 'C172', makeModel: 'Cessna 172', engines: '1 piston', weightGroup: 'A', checkoutBy: '', checkoutLicence: '', checkoutDate: '' },
    ],
  };
}

const titles = (blocks) => blocks.map((b) => b.title);
const block = (blocks, title) => blocks.find((b) => b.title === title);

test('records: the blocks, in the order of the paper logbook', () => {
  assert.deepStrictEqual(plain(titles(blocksOf(makeRecords(), cfg()))), [
    'Personal Information', 'Address History', 'Logbook History', 'Ratings Record', 'Permits and Licences Record', 'Aviation Language Proficiency',
    'Aircraft Type Ratings Record', 'Flight Tests, Instrument Tests and Other Certificates', 'Air Time and Flight Time',
    'Rounding of Air Time and Flight Time (AIM Table 4.1)', 'Recency Requirements: Flight Review, CAR 401.05 (1)(b)', 'Recency Requirements: PSTAR, CAR 401.05 (1)(b)',
    'Recency Requirements: Recurrent Training Programs, CAR 401.05 (2)(a)', 'Aircraft Flown Record', 'Air Exercises: Fixed Wings', 'Personal Logs: CARs 401.08',
  ]);
  assert.deepStrictEqual(plain(titles(blocksOf({}, cfg()))).length, 16, 'the same blocks when there are no records');
  assert.deepStrictEqual(plain(titles(blocksOf(undefined, cfg()))).length, 16);
});

test('records: personal information shows the current address', () => {
  const info = block(blocksOf(makeRecords(), cfg()), 'Personal Information');
  const value = (label) => info.fields.find((f) => f.label === label).value;
  assert.strictEqual(value('Surname'), 'Pilot');
  assert.strictEqual(value('Given names'), 'Ann');
  assert.strictEqual(value('Address'), '2 New Street'); // the later effective date
  assert.strictEqual(value('Home phone'), '604 555 0111');
  assert.strictEqual(value('Email'), 'new@example.com');
  assert.deepStrictEqual(plain(info.fields.map((f) => f.label)), ['Surname', 'Given names', 'Address', 'City', 'Province or state', 'Postal or ZIP code', 'Country', 'Home phone', 'Business phone', 'Cell phone', 'Email']);
  // Nothing recorded: the fields are there, empty, to write in.
  const empty = block(blocksOf({}, cfg()), 'Personal Information');
  assert.ok(empty.fields.length === 11 && empty.fields.every((f) => f.value === ''));
  // Two addresses without a date: the last one is the current one.
  const undated = blocksOf({ addresses: [{ address: 'A' }, { address: 'B' }] }, cfg());
  assert.strictEqual(block(undated, 'Personal Information').fields[2].value, 'B');
});

test('records: address and logbook history', () => {
  const blocks = blocksOf(makeRecords(), cfg({ dateFormat: 'DD.MM.YYYY' }));
  const addresses = block(blocks, 'Address History');
  assert.strictEqual(addresses.recorded, 2);
  assert.strictEqual(addresses.emptyRows, 2);
  assert.deepStrictEqual(plain(addresses.rows[0]), ['01.01.2024', '1 Old Road', 'Oldtown', 'BC', 'V1A 1A1', 'Canada', 'Cell 604 555 0100', 'old@example.com']);
  assert.strictEqual(addresses.rows[1][6], 'Home 604 555 0111; Business 604 555 0122; Cell 604 555 0133');
  const history = block(blocks, 'Logbook History');
  assert.deepStrictEqual(plain(history.rows), [['1', '01.01.2025', '']]);
});

test('records: every certification kind lands in its block, sorted by date', () => {
  const blocks = blocksOf(makeRecords(), cfg());
  const rows = (title) => plain(block(blocks, title).rows);
  assert.deepStrictEqual(rows('Permits and Licences Record'), [
    ['Student pilot permit', 'Aeroplane', '2025-06-01', 'P-1', 'Canada'],
    ['Private pilot licence', 'Aeroplane', '2026-01-10', 'L-1', 'Canada'],
  ]);
  assert.deepStrictEqual(rows('Ratings Record'), [
    ['Aircraft class rating', 'Aeroplane, Single-engine land', '2026-01-10'],
    ['Night rating', 'Aeroplane', '2026-11-27'],
  ]);
  assert.deepStrictEqual(rows('Aviation Language Proficiency'), [['English', 'Expert', 'Canada', 'E. Xaminer', 'E-1', '2025-07-07']]);
  assert.deepStrictEqual(rows('Aircraft Type Ratings Record'), [['C525', '2026-08-08']]);
  // Tests, the radio certificate and a kind without a block of its own, oldest first.
  assert.deepStrictEqual(rows('Flight Tests, Instrument Tests and Other Certificates'), [
    ['Radio certificate', 'Radio operator certificate', '2025-08-08', '', '', 'Canada', 'R-3'],
    ['Something new', 'Odd', '2026-09-09', '', '', '', ''],
    ['Flight test', 'Night rating', '2026-11-27', 'F. Tester', 'T-5', '', ''],
  ]);
  assert.deepStrictEqual(rows('Recency Requirements: Recurrent Training Programs, CAR 401.05 (2)(a)'), [['2026-05-05', '(a) Flight review', 'With the review', '']]);
});

test('records: a kind without records still has its block, with the empty rows', () => {
  const blocks = blocksOf({ certifications: [] }, cfg());
  for (const title of ['Ratings Record', 'Permits and Licences Record', 'Aviation Language Proficiency', 'Aircraft Type Ratings Record', 'Aircraft Flown Record', 'Address History']) {
    const b = block(blocks, title);
    assert.deepStrictEqual([b.rows.length, b.recorded, b.emptyRows], [0, 0, 2], title);
  }
});

test('records: the medical, the date of birth, notes and scan links are never in the blocks', () => {
  const records = makeRecords();
  records.pilot.dateOfBirth = '1990-04-04';
  records.pilot.notes = 'PILOT-NOTE';
  records.aircraftTypes[0].notes = 'TYPE-NOTE';
  const json = JSON.stringify(blocksOf(records, cfg()));
  for (const secret of ['MEDICAL-MARKER', 'Category 3', '1990-04-04', 'PILOT-NOTE', 'TYPE-NOTE', 'SECRET-NOTE', 'SECRET-SCAN']) assert.ok(!json.includes(secret), secret);
  // Every certification except the medical is in a block.
  const recorded = blocksOf(records, cfg()).filter((b) => b.origin === 'certifications').reduce((n, b) => n + b.recorded, 0);
  assert.strictEqual(recorded, records.certifications.filter((c) => c.kind !== 'Medical').length);
});

test('records: flight review and PSTAR boxes are filled in, then two empty ones', () => {
  const blocks = blocksOf(makeRecords(), cfg());
  const review = block(blocks, 'Recency Requirements: Flight Review, CAR 401.05 (1)(b)');
  assert.strictEqual(review.recorded, 1);
  assert.strictEqual(review.boxes.length, 3);
  assert.deepStrictEqual(plain(review.boxes[0]), {
    lead: 'This is to certify that the skill requirement for', fill: 'Private pilot licence', tail: '(permit or licence) has been met.',
    lines: [{ label: 'Instructor’s licence no.', value: 'I-9' }, { label: 'Instructor’s name', value: 'I. Instructor' }, { label: 'Date', value: '2026-05-05' }],
    signatureLabel: 'Instructor’s signature', signature: 'Signed on paper',
  });
  for (const empty of review.boxes.slice(1)) {
    assert.strictEqual(empty.fill, '');
    assert.ok(empty.lines.every((l) => l.value === '') && empty.signature === '');
  }
  const pstar = block(blocks, 'Recency Requirements: PSTAR, CAR 401.05 (1)(b)');
  assert.deepStrictEqual([pstar.recorded, pstar.boxes.length], [1, 3]);
  assert.deepStrictEqual(plain(pstar.boxes[0].lines), [{ label: 'Date', value: '2025-12-12' }]);
  assert.strictEqual(pstar.boxes[0].signature, 'Signed on paper');
  // Nothing recorded: only the two empty boxes.
  const none = block(blocksOf({}, cfg()), 'Recency Requirements: Flight Review, CAR 401.05 (1)(b)');
  assert.deepStrictEqual([none.recorded, none.boxes.length], [0, 2]);
});

test('records: the aircraft flown record', () => {
  const flown = block(blocksOf(makeRecords(), cfg()), 'Aircraft Flown Record');
  assert.deepStrictEqual(plain(flown.rows), [
    ['C152', 'Cessna 152', '1 piston', 'A', 'I. Instructor (I-9)', '2026-05-01'],
    ['C172', 'Cessna 172', '1 piston', 'A', '', ''],
  ]);
});

test('records: the air exercises are the fixed-wing list, and the reference texts are the verified ones', () => {
  const blocks = blocksOf({}, cfg());
  const exercises = block(blocks, 'Air Exercises: Fixed Wings');
  assert.deepStrictEqual(plain(exercises.items), plain(LISTS.find((l) => l.key === 'airExercises').values));
  assert.strictEqual(exercises.items.length, 30);
  const law = block(blocks, 'Personal Logs: CARs 401.08');
  assert.strictEqual(law.paragraphs.length, 16);
  assert.ok(law.paragraphs[0].text.startsWith('401.08 (1) Every applicant for, and every holder of, a flight crew permit'));
  assert.ok(law.paragraphs.some((p) => p.text === '(f) in the case of a flight in an aeroplane, all of the intermediate take-offs and landings;'));
  assert.ok(/current to 2026-11-12/.test(law.credit));
  const air = block(blocks, 'Air Time and Flight Time');
  assert.ok(air.paragraphs[0].text.startsWith('Air Time is the period of time commencing when the aircraft leaves the supporting surface'));
  assert.ok(/nearest 6 minutes when using the decimal system/.test(air.paragraphs[2].text));
  assert.ok(/AIR 4\.1/.test(air.reference));
});

test('records: the minutes table is the nearest tenth of an hour, a half rounding up', () => {
  const table = get('PRINT_TEXT_AIM_41').table;
  assert.strictEqual(table.length, 11);
  const seen = new Set();
  for (const [range, hours] of table) {
    const [from, to] = range.split(' to ').map(Number);
    for (let minutes = from; minutes <= to; minutes++) {
      seen.add(minutes);
      const tenths = Math.floor(minutes / 6 + 0.5) / 10; // one tenth of an hour is 6 minutes; 3 minutes is half a tenth and rounds up
      assert.strictEqual(tenths.toFixed(1).replace(/^0\./, '.'), hours, `${minutes} minutes`);
    }
  }
  assert.strictEqual(seen.size, 61, 'every minute from 0 to 60 is in exactly one range');
});

test('summary: a row per year, the previous logbook and the grand total', () => {
  const entries = [
    { row: 2, date: '2025-11-30', values: { total: 1.5, seDayPic: 1.5, dayLandings: 2, imc: 0.2 } },
    { row: 3, date: '2026-01-02', values: { total: 1, seDayDual: 1, dayLandings: 1 } },
    { row: 4, date: '2026-12-31', values: { total: 2, seDayPic: 2, nightLandings: 1 } },
  ];
  const s = summaryRows(entries, { total: 10, imc: 1, notAColumn: 5 }, format);
  assert.deepStrictEqual(plain(s.years.map((y) => y.label)), ['2025', '2026']);
  assert.strictEqual(s.years[0].values.total, 1.5);
  assert.strictEqual(s.years[1].values.total, 3);
  assert.strictEqual(s.years[1].values.seDayPic, 2);
  assert.strictEqual(s.previous.label, 'Previous logbook totals');
  assert.deepStrictEqual([s.previous.values.total, s.previous.values.imc, s.previous.values.notAColumn], [10, 1, undefined]);
  assert.strictEqual(s.grand.label, 'Grand total');
  assert.strictEqual(s.grand.values.total, 14.5);
  assert.strictEqual(s.grand.values.imc, 1.2);
  assert.strictEqual(s.grand.values.dayLandings, 3);
  // No flights: only the previous totals.
  const none = summaryRows([], {}, format);
  assert.deepStrictEqual([none.years.length, none.grand.values.total], [0, 0]);
});

test('summary: the grand total equals the last "to date" of a printout of all flights', () => {
  const entries = [];
  for (let i = 0; i < 70; i++) {
    entries.push({ row: i + 2, date: new Date(Date.UTC(2025, 9, 1 + i * 5)).toISOString().slice(0, 10), values: { total: 1.1, seDayPic: 1.1, dayLandings: 1 + (i % 3), groundTraining: i % 4 ? 0 : 0.5 } });
  }
  const c = cfg({ includeNoFlightTime: 'Yes' });
  const { before, inRange } = get('selectEntries_')(entries, c);
  const pages = get('paginate_')(before, inRange, c, format, { total: 12.3 });
  const s = summaryRows(entries, { total: 12.3 }, format);
  const last = pages[pages.length - 1].toDate;
  for (const key of Object.keys(last)) assert.ok(Math.abs(last[key] - s.grand.values[key]) < 1e-9, key);
});

test('no em dashes in the records code', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  for (const f of ['PrintRecords.js', 'PrintRecordsText.js']) {
    assert.ok(!fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8').includes('—'), f);
  }
});
