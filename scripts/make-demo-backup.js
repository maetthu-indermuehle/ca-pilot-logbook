#!/usr/bin/env node
// Writes a demo backup with made-up data: a pilot who learned to fly at a club, got the
// private pilot licence and now works towards the night rating. Restore it into a fresh
// copy of the template (Logbook > Backup > Restore from backup...) to get a demo logbook,
// for example for the screenshots of the flyer (issue #32). Everything in it is invented:
// the pilot, the instructor, the examiner, the club, the registrations and the numbers.
//   node scripts/make-demo-backup.js
// Writes docs/flyer/demo/logbook-demo-backup.zip. No packages: the ZIP is written here.
const fs = require('node:fs');
const path = require('node:path');
const { loadAppsScript } = require('../tests/load');

const get = loadAppsScript();
const out = path.join(__dirname, '..', 'docs', 'flyer', 'demo', 'logbook-demo-backup.zip');

const INSTRUCTOR = 'J. SAMPLE';
const EXAMINER = 'P. EXAMINER';
const CLUB = 'Example Flying Club';
const RATE = { 'C-FEXA': 165, 'C-GDEX': 210 }; // wet rental per hour, CAD
const TYPE = { 'C-FEXA': 'C152', 'C-GDEX': 'C172' };
const INSTRUCTOR_RATE = 80;

/**
 * One flight. `role` is 'dual' (with the instructor as PIC) or 'pic' (SELF as PIC).
 * `night` and `xc` move the hours into the night or cross-country columns.
 */
function flight(date, reg, role, hours, landings, remarks, extra = {}) {
  const night = Boolean(extra.night);
  const column = 'se' + (night ? 'Night' : 'Day') + (role === 'dual' ? 'Dual' : 'Pic');
  const row = {
    date, registration: reg, aircraftType: TYPE[reg],
    pic: role === 'dual' ? INSTRUCTOR : 'SELF',
    copilot: role === 'dual' ? 'SELF' : (extra.passenger || ''),
    from: 'CYPK', via: extra.via || '', to: 'CYPK',
    remarks, rules: 'VFR',
    [column]: hours,
    rentalType: 'Wet', rentalCost: Math.round(RATE[reg] * hours),
    currency: 'CAD', mainCurrency: 'CAD', rate: 1,
  };
  if (extra.xc) row['xc' + (night ? 'Night' : 'Day') + (role === 'dual' ? 'Dual' : 'Pic')] = hours;
  row[night ? 'nightTakeoffs' : 'dayTakeoffs'] = landings;
  row[night ? 'nightLandings' : 'dayLandings'] = landings;
  if (extra.hood) row.hood = extra.hood;
  if (role === 'dual') row.instructorCost = Math.round(INSTRUCTOR_RATE * hours);
  if (extra.fees) row.feesCost = extra.fees;
  if (extra.copilot) row.copilot = extra.copilot;
  return row;
}

const flights = [
  flight('2025-11-22', 'C-FEXA', 'dual', 1.0, 1, 'Ex 1-6 Familiarization, straight and level'),
  flight('2025-11-29', 'C-FEXA', 'dual', 1.2, 1, 'Ex 7-9 Climbs, descents, turns'),
  flight('2025-12-06', 'C-FEXA', 'dual', 1.1, 1, 'Ex 10-12 Slow flight, stalls'),
  flight('2025-12-20', 'C-FEXA', 'dual', 1.3, 1, 'Ex 13-15 Spins, spirals, sideslips'),
  flight('2026-01-10', 'C-FEXA', 'dual', 1.2, 6, 'Ex 16-18 Circuits'),
  flight('2026-01-24', 'C-FEXA', 'dual', 1.1, 7, 'Ex 17-18 Circuits'),
  flight('2026-02-07', 'C-FEXA', 'dual', 1.0, 6, 'Ex 17-18 Circuits, emergencies'),
  flight('2026-02-21', 'C-FEXA', 'dual', 0.8, 3, 'Circuits before the first solo'),
  flight('2026-02-21', 'C-FEXA', 'pic', 0.3, 1, 'Ex 19 First solo'),
  flight('2026-03-07', 'C-FEXA', 'pic', 1.0, 6, 'Solo circuits'),
  flight('2026-03-21', 'C-FEXA', 'dual', 1.4, 2, 'Ex 20-22 Forced landings, practice area', { hood: 0.4 }),
  flight('2026-04-04', 'C-FEXA', 'pic', 1.2, 2, 'Solo, practice area'),
  flight('2026-04-18', 'C-FEXA', 'dual', 2.1, 2, 'Ex 23 Navigation, dual cross-country', { via: 'CYHE', xc: true }),
  flight('2026-05-09', 'C-FEXA', 'pic', 2.4, 2, 'Solo cross-country', { via: 'CYCD', xc: true }),
  flight('2026-05-30', 'C-FEXA', 'dual', 1.5, 1, 'Ex 24 Instrument flying', { hood: 1.0 }),
  flight('2026-06-20', 'C-FEXA', 'dual', 1.3, 3, 'Flight test preparation'),
  flight('2026-07-11', 'C-FEXA', 'pic', 1.1, 4, 'Solo, practice for the flight test'),
  flight('2026-08-20', 'C-FEXA', 'pic', 1.4, 3, 'Private pilot licence flight test', { copilot: EXAMINER, fees: 300 }),
  flight('2026-09-12', 'C-GDEX', 'pic', 1.3, 2, 'First flight with a passenger', { passenger: 'Passenger' }),
  flight('2026-10-03', 'C-GDEX', 'pic', 2.0, 2, 'Cross-country with a passenger', { via: 'CYCD', xc: true, passenger: 'Passenger' }),
  flight('2026-10-24', 'C-GDEX', 'dual', 1.2, 5, 'Night rating: night circuits', { night: true }),
  flight('2026-10-25', 'C-FEXA', 'pic', 1.0, 4, 'Local flight, circuits'),
  flight('2026-11-14', 'C-GDEX', 'dual', 2.2, 2, 'Night rating: night cross-country', { via: 'CYCW', night: true, xc: true }),
  flight('2026-11-28', 'C-GDEX', 'dual', 1.0, 1, 'Night rating: instrument flying', { hood: 1.0 }),
  flight('2026-12-05', 'C-GDEX', 'pic', 1.1, 3, 'Local flight with a passenger', { passenger: 'Passenger' }),
  flight('2026-12-12', 'C-GDEX', 'dual', 1.3, 5, 'Night rating: night circuits', { night: true }),
].map((f, i) => ({ id: i + 1, ...f }));

const expense = (id, date, category, description, amount) => ({ id, date, category, description, amount, currency: 'CAD', mainCurrency: 'CAD', rate: 1 });

const rowsOf = (tableKey, objects) => objects.map((o) => get('backupColumns_')(tableKey).map((c) => (c.key in o ? o[c.key] : '')));
const snapshot = {
  schemaVersion: get('SCHEMA_VERSION'),
  logbookVersion: get('LOGBOOK_VERSION'),
  created: '2026-12-19 12:00',
  spreadsheetName: 'Demo logbook (made-up data)',
  tables: {
    flights: rowsOf('flights', flights),
    aircraft: rowsOf('aircraft', [
      { registration: 'C-FEXA', aircraftType: 'C152', aircraftClass: 'Single-engine land', operator: CLUB, trackRental: 'Yes', hourlyRate: RATE['C-FEXA'], rateCurrency: 'CAD' },
      { registration: 'C-GDEX', aircraftType: 'C172', aircraftClass: 'Single-engine land', operator: CLUB, trackRental: 'Yes', hourlyRate: RATE['C-GDEX'], rateCurrency: 'CAD' },
    ]),
    aircraftTypes: rowsOf('aircraftTypes', [
      { typeDesignator: 'C152', makeModel: 'Cessna 152', engines: 1 },
      { typeDesignator: 'C172', makeModel: 'Cessna 172', engines: 1, checkoutBy: INSTRUCTOR, checkoutDate: '2026-09-05' },
    ]),
    airports: rowsOf('airports', [
      { identifier: 'CYPK', name: 'Pitt Meadows', location: 'Pitt Meadows, BC' },
      { identifier: 'CYHE', name: 'Hope', location: 'Hope, BC' },
      { identifier: 'CYCD', name: 'Nanaimo', location: 'Nanaimo, BC' },
      { identifier: 'CYCW', name: 'Chilliwack', location: 'Chilliwack, BC' },
    ]),
    operators: rowsOf('operators', [{ operator: CLUB, currencyDays: 60, warningDays: 14 }]),
    checkouts: rowsOf('checkouts', [{ operator: CLUB, aircraftType: 'C172', checkoutDate: '2026-09-05', checkedOutBy: INSTRUCTOR }]),
    expenses: rowsOf('expenses', [
      expense(1, '2025-10-15', 'Medical', 'Category 3 medical', 120),
      expense(2, '2025-11-01', 'Gear', 'Headset', 350),
      expense(3, '2025-11-05', 'Books and charts', 'Books, charts and flight computer', 160),
      expense(4, '2025-11-10', 'Ground school', 'Ground school course', 650),
      expense(5, '2026-06-01', 'Exams', 'Private pilot written exam', 105),
      expense(6, '2026-09-02', 'Licence fees', 'Private pilot licence', 85),
    ]),
    certifications: rowsOf('certifications', [
      { kind: 'Medical', medicalCategory: 'Category 3', date: '2025-10-15' },
      { kind: 'Radio certificate', type: 'Radio operator certificate', issuedBy: 'Canada', number: 'EXAMPLE', date: '2025-10-04' },
      { kind: 'Language proficiency', type: 'English', level: 'Expert', issuedBy: 'Canada', date: '2025-10-15' },
      { kind: 'PSTAR', date: '2025-11-15' },
      { kind: 'Permit', type: 'Student pilot permit', category: 'Aeroplane', number: 'EXAMPLE', date: '2025-12-15' },
      { kind: 'Flight test', type: 'Private pilot licence', person: EXAMINER, date: '2026-08-20' },
      { kind: 'Licence', type: 'Private pilot licence', category: 'Aeroplane', number: 'EXAMPLE', person: EXAMINER, date: '2026-09-02' },
      { kind: 'Rating', type: 'Aircraft class rating', category: 'Aeroplane', class: 'Single-engine land', number: 'EXAMPLE', person: EXAMINER, date: '2026-09-02' },
    ]),
  },
  pilotSections: {
    addresses: [['2025-10-01', '1 Example Street', 'Maple Ridge', 'BC', 'V0V 0V0', 'Canada', '', '', '', '']],
    logbooks: [],
  },
  keyValues: {
    pilot: [['surname', 'Example'], ['givenNames', 'Alex'], ['dateOfBirth', '2001-06-14']],
    settings: [['mainCurrency', 'CAD'], ['homeAirport', 'CYPK'], ['workingRating', 'Night rating']],
    'costs-inputs': [['displayCurrency', 'CAD']],
  },
};

const assembled = get('backupAssemble_')(snapshot);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, zip(assembled.files.map((f) => ({ name: f.name, data: Buffer.from(f.text, 'utf8') }))));
console.log('Wrote ' + path.relative(process.cwd(), out) + ': ' + flights.length + ' flights, ' + assembled.files.length + ' files.');

// ---------------------------------------------------------------------------
// A minimal ZIP writer (stored, not compressed): enough for a backup of a few kilobytes.
// ---------------------------------------------------------------------------

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  const dosTime = 12 << 11; // 12:00
  const dosDate = ((2026 - 1980) << 9) | (12 << 5) | 19; // 2026-12-19
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const crc = crc32(e.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(e.data.length, 18);
    local.writeUInt32LE(e.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, name, e.data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // made by
    central.writeUInt16LE(20, 6); // needed
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(e.data.length, 20);
    central.writeUInt32LE(e.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + e.data.length;
  }
  const centralSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, end]);
}
