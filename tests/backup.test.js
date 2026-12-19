// The pure part of backup and restore (src/Backup.js). Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const plain = (x) => JSON.parse(JSON.stringify(x));
const csvStringify = get('csvStringify_');
const csvParse = (t) => plain(get('csvParse_')(t));
const encodeCell = get('encodeCell_');
const decodeCell = get('decodeCell_');
const BOM = '﻿';

test('csv: a round trip keeps commas, quotes, line breaks, accents and empty cells', () => {
  const rows = [
    ['id', 'remarks', 'note'],
    ['1', 'Circuits, 5 landings', ''],
    ['2', 'He said "go around"', 'two\nlines'],
    ['3', 'Zürich – Genève', 'line one\r\nline two'],
    ['', '', ''],
    ['5', ' leading and trailing ', ','],
  ];
  assert.deepStrictEqual(csvParse(csvStringify(rows)), rows);
});

test('csv: the output follows RFC 4180 (CRLF lines, quotes only where needed)', () => {
  assert.strictEqual(csvStringify([['a', 'b c'], ['x,y', 'say "hi"']]), 'a,b c\r\n"x,y","say ""hi"""\r\n');
});

test('csv: a byte order mark, LF-only lines and a missing final line break are accepted', () => {
  assert.deepStrictEqual(csvParse(BOM + 'a,b\n1,2'), [['a', 'b'], ['1', '2']]);
  assert.deepStrictEqual(csvParse('a,b\r1,2\r'), [['a', 'b'], ['1', '2']]);
});

test('csv: blank lines are skipped, but a row of empty cells is kept', () => {
  assert.deepStrictEqual(csvParse('a,b\n\n,\n'), [['a', 'b'], ['', '']]);
  assert.deepStrictEqual(csvParse(''), []);
});

test('csv: a quote that never closes is an error with a plain message', () => {
  assert.throws(() => get('csvParse_')('a,"b\n1,2'), /never closed/);
});

test('cells: numbers, text, empty and booleans are written to read back the same', () => {
  assert.strictEqual(encodeCell(1.5), '1.5');
  assert.strictEqual(encodeCell(0.1 + 0.2), '0.30000000000000004');
  assert.strictEqual(Number(encodeCell(0.1 + 0.2)), 0.1 + 0.2);
  assert.strictEqual(encodeCell(1.3552), '1.3552');
  assert.strictEqual(encodeCell(''), '');
  assert.strictEqual(encodeCell(null), '');
  assert.strictEqual(encodeCell(undefined), '');
  assert.strictEqual(encodeCell(NaN), '');
  assert.strictEqual(encodeCell('C-GAAA'), 'C-GAAA');
  assert.strictEqual(encodeCell(true), 'TRUE');
  assert.strictEqual(encodeCell(0), '0');
});

test('cells: a date reads back as a day number, and only a real date is accepted', () => {
  const day = get('daySerial_')(2026, 3, 1);
  assert.strictEqual(decodeCell('2026-03-01', 'date'), day);
  assert.strictEqual(get('dayText_')(decodeCell('2024-02-29', 'date')), '2024-02-29');
  assert.throws(() => decodeCell('2026-02-30', 'date'), /not a real date/);
  assert.throws(() => decodeCell('01/03/2026', 'date'), /YYYY-MM-DD/);
  assert.strictEqual(decodeCell('', 'date'), '');
});

test('cells: number columns read back as numbers, text columns stay text, ids are numbers when they look like one', () => {
  assert.strictEqual(decodeCell('1.5', 'hours'), 1.5);
  assert.strictEqual(decodeCell('3', 'count'), 3);
  assert.strictEqual(decodeCell('1.3552', 'rate'), 1.3552);
  assert.strictEqual(decodeCell('', 'money'), '');
  assert.throws(() => decodeCell('abc', 'hours'), /not a number/);
  assert.strictEqual(decodeCell('007', 'text'), '007');
  assert.strictEqual(decodeCell('C-GAAA', 'text'), 'C-GAAA');
  assert.strictEqual(decodeCell('Wet', 'list'), 'Wet');
  assert.strictEqual(decodeCell('12', 'id'), 12);
  assert.strictEqual(decodeCell('X1', 'id'), 'X1');
  assert.strictEqual(decodeCell('CAD', 'script'), 'CAD');
});

test('cells: every value of every entry column survives a write and a read', () => {
  const cases = { date: '2026-12-01', count: '4', hours: '1.2', money: '99.5', number: '2', rate: '0.7345', days: '60', text: 'Remark, with "quotes"', list: 'Wet', id: '17', script: 'CAD', multiline: 'a\nb' };
  const TABLES = get('TABLES');
  for (const [table] of Object.entries(TABLES)) {
    for (const c of get('backupColumns_')(table)) {
      assert.ok(c.type in cases, `${table}.${c.key} has the type ${c.type}, which the test doesn't know`);
      const value = decodeCell(cases[c.type], c.type);
      const text = encodeCell(c.type === 'date' ? get('dayText_')(value) : value);
      assert.strictEqual(text, cases[c.type], `${table}.${c.key}`);
    }
  }
});

test('files: one per table, named like the table, plus the Pilot and settings files, info first', () => {
  const names = [...get('backupFileNames_')()];
  assert.strictEqual(names[0], 'backup-info.csv');
  for (const f of ['flights.csv', 'aircraft.csv', 'aircraft-types.csv', 'airports.csv', 'operators.csv', 'checkouts.csv', 'expenses.csv', 'certifications.csv',
    'pilot.csv', 'pilot-addresses.csv', 'pilot-logbooks.csv', 'settings.csv', 'print-settings.csv', 'costs-inputs.csv', 'summary-previous.csv', 'script-memory.csv']) {
    assert.ok(names.includes(f), f);
  }
  assert.strictEqual(new Set(names).size, names.length);
  assert.strictEqual(names.length, Object.keys(get('TABLES')).length + 1 + 2 + 6);
});

test('files: every table is in the backup, with the entry columns and no calculated column', () => {
  for (const t of get('backupTables_')()) {
    const keys = [...get('backupColumns_')(t.key)].map((c) => c.key);
    const purge = [...get('entryColumnKeys_')(t.key)];
    assert.deepStrictEqual(keys, purge, `${t.key}: the backup and the purge must agree on what is an entry`);
  }
});

test('files: a file starts with the byte order mark, the header keys and then the rows', () => {
  const text = get('backupFileText_')(['id', 'remarks', 'hours'], [[1, 'Circuits, 5', 1.2], [2, '', '']]);
  assert.strictEqual(text.charAt(0), BOM);
  assert.deepStrictEqual(csvParse(text), [['id', 'remarks', 'hours'], ['1', 'Circuits, 5', '1.2'], ['2', '', '']]);
});

test('files: rows without any entry are left out', () => {
  const rows = get('nonEmptyRows_')([[1, 'a'], ['', ''], [null, undefined], [0, '']]);
  assert.deepStrictEqual(plain(rows), [[1, 'a'], [0, '']]);
});

test('assemble: every backup has the same files, in the order of the file list, info first', () => {
  const r = get('backupAssemble_')({ schemaVersion: 19, created: '2026-12-18 10:30', spreadsheetName: 'My logbook' });
  assert.deepStrictEqual([...r.files].map((f) => f.name), [...get('backupFileNames_')()]);
  for (const f of r.files) assert.strictEqual(f.text.charAt(0), BOM, f.name);
});

test('assemble: rows are counted, empty rows dropped, and the counts are in the info file', () => {
  const cols = [...get('backupColumns_')('flights')];
  const row = (id, date, reg) => cols.map((c) => (c.key === 'id' ? id : c.key === 'date' ? date : c.key === 'registration' ? reg : ''));
  const r = get('backupAssemble_')({
    schemaVersion: 19, created: '2026-12-18 10:30', spreadsheetName: 'My logbook',
    tables: { flights: [row(1, '2026-03-01', 'C-GAAA'), row('', '', ''), row(2, '2026-03-02', 'C-GBBB')] },
    keyValues: { settings: [['mainCurrency', 'CAD'], ['defaultPilot', 'SELF']] },
  });
  assert.strictEqual(r.counts['flights.csv'], 2);
  assert.strictEqual(r.counts['settings.csv'], 2);
  assert.strictEqual(r.counts['aircraft.csv'], 0);
  const files = Object.fromEntries(r.files.map((f) => [f.name, f.text]));
  assert.deepStrictEqual(csvParse(files['flights.csv']).map((x) => x.slice(0, 1)), [['id'], ['1'], ['2']]);
  assert.deepStrictEqual(csvParse(files['settings.csv']), [['key', 'value'], ['mainCurrency', 'CAD'], ['defaultPilot', 'SELF']]);
  const parsedInfo = plain(get('backupInfoParse_')(files['backup-info.csv']));
  assert.strictEqual(parsedInfo.counts['flights.csv'], 2);
  assert.strictEqual(parsedInfo.counts['aircraft.csv'], 0);
  // The result passes its own checks.
  const named = Object.fromEntries(r.files.map((f) => [f.name, f.text]));
  assert.deepStrictEqual(plain(get('checkBackup_')(named, 19).errors), []);
  assert.deepStrictEqual(plain(get('checkBackup_')(named, 19).warnings), []);
});

test('assemble: a blank setting is kept (it differs from the default), a blank Pilot field or total is left out', () => {
  const r = get('backupAssemble_')({
    schemaVersion: 19, created: 'x', spreadsheetName: 'x',
    keyValues: {
      settings: [['mainCurrency', 'CAD'], ['homeAirport', '']],
      'print-settings': [['titleLine1', ''], ['rowsPerPage', 22]],
      'costs-inputs': [['displayCurrency', 'CAD'], ['from', ''], ['to', '']],
      pilot: [['surname', 'Example'], ['givenNames', '']],
      'summary-previous': [['Total', '']],
    },
  });
  const files = Object.fromEntries(r.files.map((f) => [f.name, f.text]));
  assert.deepStrictEqual(csvParse(files['settings.csv']), [['key', 'value'], ['mainCurrency', 'CAD'], ['homeAirport', '']]);
  assert.deepStrictEqual(csvParse(files['print-settings.csv']), [['key', 'value'], ['titleLine1', ''], ['rowsPerPage', '22']]);
  assert.deepStrictEqual(csvParse(files['costs-inputs.csv']), [['key', 'value'], ['displayCurrency', 'CAD'], ['from', ''], ['to', '']]);
  assert.deepStrictEqual(csvParse(files['pilot.csv']), [['key', 'value'], ['surname', 'Example']]);
  assert.deepStrictEqual(csvParse(files['summary-previous.csv']), [['key', 'value']]);
  assert.strictEqual(r.counts['print-settings.csv'], 2);
  // It reads back as a blank, so the restore writes a blank (a missing row keeps the default instead).
  const parsed = plain(get('backupParse_')(files, 19));
  assert.deepStrictEqual(parsed.errors, []);
  assert.deepStrictEqual(parsed.keyValues['print-settings'], [['titleLine1', ''], ['rowsPerPage', '22']]);
  assert.deepStrictEqual(parsed.keyValues['costs-inputs'], [['displayCurrency', 'CAD'], ['from', ''], ['to', '']]);
});

test('assemble: written values read back to the same values (flights, with a date and a comma)', () => {
  const cols = [...get('backupColumns_')('flights')];
  const values = { id: 7, date: '2026-03-01', registration: 'C-GAAA', remarks: 'Circuits, "touch and go"', dayLandings: 5, seDayPic: 1.3 };
  const r = get('backupAssemble_')({ schemaVersion: 19, created: 'x', spreadsheetName: 'x', tables: { flights: [cols.map((c) => (c.key in values ? values[c.key] : ''))] } });
  const text = r.files.find((f) => f.name === 'flights.csv').text;
  const back = get('backupTableParse_')(text, cols);
  const row = Object.fromEntries(plain(back.keys).map((k, i) => [k, plain(back.rows[0])[i]]));
  assert.strictEqual(row.id, 7);
  assert.strictEqual(row.date, get('daySerial_')(2026, 3, 1));
  assert.strictEqual(row.registration, 'C-GAAA');
  assert.strictEqual(row.remarks, 'Circuits, "touch and go"');
  assert.strictEqual(row.dayLandings, 5);
  assert.strictEqual(row.seDayPic, 1.3);
  assert.deepStrictEqual(plain(back.unknown), []);
  assert.deepStrictEqual(plain(back.missing), []);
});

const info = (over) => get('backupInfoText_')(Object.assign({ schemaVersion: get('SCHEMA_VERSION'), created: '2026-12-18 10:30', spreadsheetName: 'My logbook', counts: { 'flights.csv': 2 } }, over));
const flightsFile = () => get('backupFileText_')(['id', 'date'], [[1, '2026-03-01'], [2, '2026-03-02']]);

test('info: the file reads back what was written', () => {
  const parsed = plain(get('backupInfoParse_')(info()));
  assert.strictEqual(parsed.formatVersion, 1);
  assert.strictEqual(parsed.structureVersion, get('SCHEMA_VERSION'));
  assert.strictEqual(parsed.created, '2026-12-18 10:30');
  assert.strictEqual(parsed.spreadsheet, 'My logbook');
  assert.deepStrictEqual(parsed.counts, { 'flights.csv': 2 });
});

test('info: the release version that made the backup is kept, and an older backup without it reads as empty', () => {
  assert.strictEqual(plain(get('backupInfoParse_')(info({ logbookVersion: '0.9.0' }))).logbookVersion, '0.9.0');
  assert.strictEqual(plain(get('backupInfoParse_')(info())).logbookVersion, '');
  const old = info().split('\r\n').filter((l) => l.indexOf('logbookVersion') !== 0).join('\r\n');
  assert.strictEqual(plain(get('backupInfoParse_')(old)).logbookVersion, '');
  const r = get('backupAssemble_')({ schemaVersion: get('SCHEMA_VERSION'), logbookVersion: get('LOGBOOK_VERSION'), created: 'x', spreadsheetName: 'x' });
  assert.strictEqual(plain(get('backupInfoParse_')(r.files[0].text)).logbookVersion, get('LOGBOOK_VERSION'));
});

test('check: a backup made before release numbers, or without the logbookVersion row, still passes the checks', () => {
  const old = info().split('\r\n').filter((l) => l.indexOf('logbookVersion') !== 0).join('\r\n');
  const r = get('checkBackup_')({ 'backup-info.csv': old, 'flights.csv': flightsFile() }, get('SCHEMA_VERSION'));
  assert.deepStrictEqual(plain(r.errors), []);
});

test('check: a good backup has no errors', () => {
  const r = get('checkBackup_')({ 'backup-info.csv': info(), 'flights.csv': flightsFile() }, get('SCHEMA_VERSION'));
  assert.deepStrictEqual(plain(r.errors), []);
  assert.ok(r.warnings.some((w) => /no aircraft\.csv/.test(w)), 'a missing file is a warning, not an error');
});

test('check: a missing file that the info says had rows stops the restore; with 0 rows it is only a warning', () => {
  const text = info({ counts: { 'flights.csv': 2, 'aircraft.csv': 1, 'airports.csv': 0 } });
  const r = get('checkBackup_')({ 'backup-info.csv': text, 'flights.csv': flightsFile() }, get('SCHEMA_VERSION'));
  assert.ok(r.errors.some((e) => /no aircraft\.csv, but its info file says it held 1 row\./.test(e)), plain(r.errors).join(' | '));
  assert.ok(!r.errors.some((e) => /airports\.csv/.test(e)), 'a file listed with 0 rows is not an error');
  assert.ok(r.warnings.some((w) => /no airports\.csv/.test(w)));
  // Through backupParse_ nothing is read at all.
  const parsed = plain(get('backupParse_')({ 'backup-info.csv': text, 'flights.csv': flightsFile() }, get('SCHEMA_VERSION')));
  assert.ok(parsed.errors.length > 0);
  assert.ok(!parsed.tables || !parsed.tables.flights || parsed.tables.flights.rows.length === 0, 'nothing is read from a refused backup');
});

test('check: a missing file with a damaged row count is refused too', () => {
  const text = info().replace('rows:flights.csv,2', 'rows:flights.csv,2\r\nrows:aircraft.csv,abc');
  const r = get('checkBackup_')({ 'backup-info.csv': text, 'flights.csv': flightsFile() }, get('SCHEMA_VERSION'));
  assert.ok(r.errors.some((e) => /no aircraft\.csv, but its info file says it held rows\./.test(e)), plain(r.errors).join(' | '));
});

test('check: a zip without the info file is not a logbook backup', () => {
  const r = get('checkBackup_')({ 'flights.csv': flightsFile() }, get('SCHEMA_VERSION'));
  assert.match(r.errors[0], /not a logbook backup/);
});

test('check: a newer structure version is refused with the way out', () => {
  const r = get('checkBackup_')({ 'backup-info.csv': info({ schemaVersion: get('SCHEMA_VERSION') + 1 }), 'flights.csv': flightsFile() }, get('SCHEMA_VERSION'));
  assert.ok(r.errors.some((e) => /newer logbook/.test(e) && /Update the script/.test(e)));
});

test('check: an older structure version is allowed and the pilot is told', () => {
  const r = get('checkBackup_')({ 'backup-info.csv': info({ schemaVersion: 12 }), 'flights.csv': flightsFile() }, get('SCHEMA_VERSION'));
  assert.deepStrictEqual(plain(r.errors), []);
  assert.ok(r.warnings.some((w) => /older version/.test(w)));
});

test('check: an unknown format version is refused', () => {
  const text = info().replace('formatVersion,1', 'formatVersion,2');
  const r = get('checkBackup_')({ 'backup-info.csv': text, 'flights.csv': flightsFile() }, get('SCHEMA_VERSION'));
  assert.ok(r.errors.some((e) => /format version 2/.test(e)));
});

test('check: a file with a different number of rows than the info says is refused', () => {
  const short = get('backupFileText_')(['id', 'date'], [[1, '2026-03-01']]);
  const r = get('checkBackup_')({ 'backup-info.csv': info(), 'flights.csv': short }, get('SCHEMA_VERSION'));
  assert.ok(r.errors.some((e) => /flights\.csv has 1 rows, but the backup says 2/.test(e)));
});

test('check: a damaged file is named', () => {
  const r = get('checkBackup_')({ 'backup-info.csv': info(), 'flights.csv': 'id,date\n1,"2026' }, get('SCHEMA_VERSION'));
  assert.ok(r.errors.some((e) => /flights\.csv is damaged/.test(e)));
});

const flightColumns = () => [{ key: 'id', type: 'id' }, { key: 'date', type: 'date' }, { key: 'registration', type: 'text' }, { key: 'dayLandings', type: 'count' }];

test('table: columns are found by key, in any order, with unknown and missing keys listed', () => {
  const text = BOM + 'registration,id,futureColumn,date\r\nC-GAAA,1,x,2026-03-01\r\n,2,,2026-03-02\r\n';
  const t = plain(get('backupTableParse_')(text, flightColumns()));
  assert.deepStrictEqual(t.keys, ['id', 'date', 'registration', 'dayLandings']);
  assert.deepStrictEqual(t.rows, [[1, get('daySerial_')(2026, 3, 1), 'C-GAAA', ''], [2, get('daySerial_')(2026, 3, 2), '', '']]);
  assert.deepStrictEqual(t.unknown, ['futureColumn']);
  assert.deepStrictEqual(t.missing, ['dayLandings']);
});

test('table: a bad value names the row and the column', () => {
  const text = 'id,date\r\n1,2026-03-01\r\n2,tomorrow\r\n';
  assert.throws(() => get('backupTableParse_')(text, flightColumns()), /Row 3, column "date": "tomorrow" is not a date/);
});

test('table: a short row and a file with only a header are fine', () => {
  const t = plain(get('backupTableParse_')('id,date,registration\r\n5\r\n', flightColumns()));
  assert.deepStrictEqual(t.rows, [[5, '', '', '']]);
  assert.deepStrictEqual(plain(get('backupTableParse_')('id,date\r\n', flightColumns()).rows), []);
});

test('restore: only into an empty logbook, and the message says what is in the way and what to do', () => {
  const blocker = get('restoreBlocker_');
  assert.strictEqual(blocker({ flights: 0, aircraft: 0, pilot: 0 }), '');
  assert.strictEqual(blocker({}), '');
  const message = blocker({ flights: 12, aircraft: 0, pilot: 3 });
  assert.match(message, /flights, pilot/);
  assert.match(message, /empty logbook/);
  assert.match(message, /Purge/);
});

const parseFiles = (assembled) => Object.fromEntries(assembled.files.map((f) => [f.name, f.text]));

test('parse: a backup comes back as the values that went in', () => {
  const cols = get('backupColumns_')('flights');
  const row = cols.map((c) => (c.key === 'date' ? '2026-03-01' : c.key === 'registration' ? 'C-GAAA' : ''));
  const assembled = get('backupAssemble_')({
    schemaVersion: get('SCHEMA_VERSION'), created: 'x', spreadsheetName: 'x',
    tables: { flights: [row, cols.map(() => '')] },
    pilotSections: { addresses: [['2026-01-01', '1 Example Street', 'Vancouver', 'BC', 'V1V 1V1', 'Canada', '', '', '', '']] },
    keyValues: { pilot: [['surname', 'Example'], ['dateOfBirth', '1990-05-17']], 'costs-inputs': [['displayCurrency', 'CAD'], ['from', '2026-01-01']], 'summary-previous': [['Total flight time', 12.5]], settings: [['a', 'b']] },
  });
  const r = plain(get('backupParse_')(parseFiles(assembled), get('SCHEMA_VERSION')));
  assert.deepStrictEqual(r.errors, []);
  assert.strictEqual(r.tables.flights.rows.length, 1);
  const keys = r.tables.flights.keys;
  assert.strictEqual(r.tables.flights.rows[0][keys.indexOf('date')], get('daySerial_')(2026, 3, 1));
  assert.strictEqual(r.tables.flights.rows[0][keys.indexOf('registration')], 'C-GAAA');
  assert.strictEqual(r.sections.addresses[0][1], '1 Example Street');
  assert.deepStrictEqual(r.keyValues.pilot, [['surname', 'Example'], ['dateOfBirth', get('daySerial_')(1990, 5, 17)]]);
  assert.deepStrictEqual(r.keyValues['costs-inputs'], [['displayCurrency', 'CAD'], ['from', get('daySerial_')(2026, 1, 1)]]);
  assert.deepStrictEqual(r.keyValues['summary-previous'], [['Total flight time', 12.5]]);
  assert.deepStrictEqual(r.keyValues.settings, [['a', 'b']]);
});

test('parse: nothing is read when a check fails, and a bad cell names its file, row and column', () => {
  const bad = plain(get('backupParse_')({ 'flights.csv': 'id' }, get('SCHEMA_VERSION')));
  assert.ok(bad.errors.length && Object.keys(bad.tables).length === 0);
  const cols = get('backupColumns_')('flights');
  const files = parseFiles(get('backupAssemble_')({ schemaVersion: get('SCHEMA_VERSION'), created: 'x', spreadsheetName: 'x', tables: { flights: [cols.map((c) => (c.key === 'date' ? '2026-03-01' : ''))] } }));
  files['flights.csv'] = files['flights.csv'].replace('2026-03-01', 'soon');
  const r = plain(get('backupParse_')(files, get('SCHEMA_VERSION')));
  assert.ok(r.errors.some((e) => /^flights\.csv: Row 2, column "date": "soon" is not a date/.test(e)));
});

test('parse: columns this version does not know are listed as skipped', () => {
  const files = parseFiles(get('backupAssemble_')({ schemaVersion: get('SCHEMA_VERSION'), created: 'x', spreadsheetName: 'x' }));
  files['airports.csv'] = 'ident,futureColumn\r\n';
  files['backup-info.csv'] = get('backupInfoText_')({ schemaVersion: get('SCHEMA_VERSION'), created: 'x', spreadsheetName: 'x', counts: {} });
  const r = plain(get('backupParse_')(files, get('SCHEMA_VERSION')));
  assert.ok(r.skipped.some((s) => /airports\.csv: futureColumn/.test(s)));
});

test('zip names: folders from a re-zipped backup are ignored, junk files are not part of it', () => {
  const key = get('backupFileKey_');
  assert.strictEqual(key('flights.csv'), 'flights.csv');
  assert.strictEqual(key('Logbook backup/flights.csv'), 'flights.csv');
  assert.strictEqual(key('__MACOSX/Logbook backup/._flights.csv'), '');
  assert.strictEqual(key('Logbook backup/'), '');
  assert.strictEqual(key('.DS_Store'), '');
});

test('names: manual and automatic backups have their own file names, with the logbook\'s name', () => {
  const parts = { year: 2026, month: 3, day: 7, hour: 9, minute: 5 };
  const name = get('backupFileName_');
  assert.strictEqual(name(false, parts, 'My logbook'), 'Logbook backup 2026-03-07 0905 (My logbook).zip');
  assert.strictEqual(name(true, parts, 'My logbook'), 'Logbook automatic backup 2026-03-07 0905 (My logbook).zip');
  assert.strictEqual(name(true, parts), 'Logbook automatic backup 2026-03-07 0905.zip', 'no name: no brackets');
  assert.strictEqual(name(true, parts, '   '), 'Logbook automatic backup 2026-03-07 0905.zip', 'a blank name counts as no name');
  assert.strictEqual(name(true, parts, 'a/b: c (d)\n e'), 'Logbook automatic backup 2026-03-07 0905 (a b c d e).zip', 'characters Drive dislikes, brackets and line breaks become spaces');
  const long = get('backupNamePart_')('x'.repeat(100));
  assert.strictEqual(long.length, 60);
  const emoji = get('backupNamePart_')('x'.repeat(59) + '\u{1F6E9}\u{FE0F} more');
  assert.strictEqual(Array.from(emoji).length, 60, 'cut by characters');
  assert.ok(!/[\uD800-\uDBFF]$/.test(emoji), 'never ends in half an emoji');
});

test('description: it names the spreadsheet, and only our descriptions give an ID back', () => {
  assert.strictEqual(get('backupDescription_')('abc123'), 'ca-pilot-logbook backup of spreadsheet abc123');
  assert.strictEqual(get('backupDescriptionId_')(get('backupDescription_')('abc123')), 'abc123');
  ['', undefined, null, 'My own note', 'backup of spreadsheet abc123'].forEach((d) => assert.strictEqual(get('backupDescriptionId_')(d), '', String(d)));
});

test('names: the date key of an automatic backup, with or without the logbook name', () => {
  const key = get('automaticBackupKey_');
  assert.strictEqual(key('Logbook automatic backup 2026-03-07 0905.zip'), '2026-03-07 0905');
  assert.strictEqual(key('Logbook automatic backup 2026-03-07 0905 (My logbook).zip'), '2026-03-07 0905');
  ['Logbook backup 2026-03-07 0905.zip', 'Logbook automatic backup 2026-03-07.zip', 'Logbook automatic backup 2026-03-07 0905.zip.bak', 'notes.txt', ''].forEach((n) => assert.strictEqual(key(n), '', n));
});

// Files as the pruning sees them: a name and a description (the real ones also carry the Drive file).
const own = 'sheet-own';
const mine = (name) => ({ name, description: get('backupDescription_')(own) });
const auto = (n, who) => `Logbook automatic backup 2026-01-${String(n).padStart(2, '0')} 0300${who ? ` (${who})` : ''}.zip`;
const del = (files, keep, id = own) => [...get('automaticBackupsToDelete_')(files, id, keep)].map((f) => f.name);

test('retention: only the oldest automatic backups of this logbook beyond the limit are deleted', () => {
  const files = [1, 2, 3, 4, 5].map((n) => mine(auto(n, 'My logbook')));
  assert.deepStrictEqual(del(files, 3), [auto(2, 'My logbook'), auto(1, 'My logbook')]);
  assert.deepStrictEqual(del(files, 5), []);
  assert.deepStrictEqual(del(files, 10), []);
  assert.deepStrictEqual(del([...files].reverse(), 3), [auto(2, 'My logbook'), auto(1, 'My logbook')], 'the order of the list does not matter');
  assert.strictEqual(get('BACKUP_KEEP_AUTOMATIC'), 10);
});

test('retention: the newest is found by the date in the name, also when the logbook names differ (a renamed sheet)', () => {
  const files = [mine(auto(1, 'Old name')), mine(auto(2, 'Old name')), mine(auto(3, 'New name')), mine(auto(4))];
  assert.deepStrictEqual(del(files, 2), [auto(2, 'Old name'), auto(1, 'Old name')]);
});

test('retention: another logbook\'s backups, backups without a description, manual backups and other files are never deleted', () => {
  const foreign = { name: auto(1, 'Other'), description: get('backupDescription_')('sheet-other') };
  const old = { name: auto(2), description: '' };
  const noDescription = { name: auto(3), description: undefined };
  const manual = { name: 'Logbook backup 2025-01-01 0300.zip', description: get('backupDescription_')(own) };
  const others = ['My logbook backup 2025-01-01 0300', 'notes.txt', 'Logbook automatic backup 2026-01-01.zip', 'Logbook automatic backup 2026-01-01 0300.zip.bak']
    .map((name) => ({ name, description: get('backupDescription_')(own) }));
  const safe = [foreign, old, noDescription, manual, ...others];
  assert.deepStrictEqual(del(safe, 0), [], 'nothing of this logbook in the list: nothing to delete');
  const withOwn = safe.concat([mine(auto(10)), mine(auto(11)), mine(auto(12))]);
  assert.deepStrictEqual(del(withOwn, 1), [auto(11), auto(10)], 'only this logbook\'s own automatic backups are pruned');
});

test('retention: without a logbook ID nothing is deleted, and files with the same name are told apart', () => {
  const files = [mine(auto(1)), mine(auto(2)), mine(auto(3))];
  assert.deepStrictEqual(del(files, 0, ''), []);
  assert.deepStrictEqual([...get('automaticBackupsToDelete_')(files, undefined, 0)], []);
  const twins = [mine(auto(1)), { name: auto(1), description: get('backupDescription_')('sheet-other') }, mine(auto(2))];
  const deleted = [...get('automaticBackupsToDelete_')(twins, own, 1)];
  assert.strictEqual(deleted.length, 1);
  assert.strictEqual(deleted[0], twins[0], 'the entry itself comes back, so the other file with the same name stays');
});

test('backup.js defines functions and constants only (nothing runs at load time)', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'Backup.js'), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => /^\S/.test(l) && !/^(function|const|\}|\/\/)/.test(l));
  assert.deepStrictEqual(code, []);
});
