#!/usr/bin/env node
// Writes a sample backup (made-up data only) for the current release into
// tests/fixtures/backups/<MAJOR.MINOR>/, as the unzipped CSV files.
// Run it when you release a new MAJOR.MINOR version (see "Releasing" in the developer guide):
//   node scripts/make-backup-fixture.js
// tests/backup-compat.test.js then checks that every later release still restores it.
const fs = require('node:fs');
const path = require('node:path');
const { loadAppsScript } = require('../tests/load');

const get = loadAppsScript();
const version = get('LOGBOOK_VERSION');
const [major, minor] = version.split('.');
const dir = path.join(__dirname, '..', 'tests', 'fixtures', 'backups', major + '.' + minor);

// Rows by column key: any key the schema has, the rest stays empty.
const rowsOf = (tableKey, objects) => objects.map((o) => get('backupColumns_')(tableKey).map((c) => (c.key in o ? o[c.key] : '')));
const snapshot = {
  schemaVersion: get('SCHEMA_VERSION'),
  logbookVersion: version,
  created: get('LOGBOOK_RELEASE_DATE') + ' 12:00',
  spreadsheetName: 'Example logbook',
  tables: {
    flights: rowsOf('flights', [
      { id: 1, date: '2026-03-01', registration: 'C-GAAA', aircraftType: 'C172', from: 'CYVR', to: 'CYVR', remarks: 'Circuits, 3 landings' },
      { id: 2, date: '2026-03-08', registration: 'C-GAAA', aircraftType: 'C172', from: 'CYVR', to: 'CYPK', remarks: 'Zürich "test" line\nsecond line' },
    ]),
    aircraft: rowsOf('aircraft', [{ registration: 'C-GAAA', aircraftType: 'C172', aircraftClass: 'Single-engine land', operator: 'Example Flying Club' }]),
    aircraftTypes: rowsOf('aircraftTypes', [{ typeDesignator: 'C172' }]),
    airports: rowsOf('airports', [{ identifier: 'CYVR' }, { identifier: 'CYPK' }]),
    operators: rowsOf('operators', [{ operator: 'Example Flying Club' }]),
  },
  pilotSections: {
    addresses: [['2026-01-01', '1 Example Street', 'Vancouver', 'BC', 'V1V 1V1', 'Canada', '', '', '', '']],
    logbooks: [],
  },
  keyValues: {
    pilot: [['surname', 'Example'], ['givenNames', 'Sample'], ['dateOfBirth', '1990-05-17']],
    settings: [['mainCurrency', 'CAD'], ['homeAirport', 'CYVR']],
    'costs-inputs': [['displayCurrency', 'CAD']],
    'summary-previous': [['Total flight time', 12.5]],
  },
};
const assembled = get('backupAssemble_')(snapshot);
fs.mkdirSync(dir, { recursive: true });
assembled.files.forEach((f) => fs.writeFileSync(path.join(dir, f.name), f.text));
console.log('Wrote ' + assembled.files.length + ' files to ' + path.relative(process.cwd(), dir));
