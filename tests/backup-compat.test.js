// Old backups must keep restoring. The rule (developer guide, section 13): a release that is
// not a new MAJOR version never breaks restoring a backup made by an earlier release of the
// same MAJOR version. Every MAJOR.MINOR release adds a sample backup in tests/fixtures/backups/
// (node scripts/make-backup-fixture.js); this test restores all of them with the current code.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const plain = (x) => JSON.parse(JSON.stringify(x));
const root = path.join(__dirname, 'fixtures', 'backups');
const currentMajor = get('LOGBOOK_VERSION').split('.')[0];
const dirs = fs.readdirSync(root).filter((d) => fs.statSync(path.join(root, d)).isDirectory());
// The 0.x test releases count as part of 1.x: real logbooks have backups from 0.10.x, so every 1.x
// release keeps restoring them (developer guide, rules for contributors).
const majorOf = (d) => (d.split('.')[0] === '0' ? '1' : d.split('.')[0]);
const sameMajor = dirs.filter((d) => majorOf(d) === majorOf(currentMajor + '.0'));
const filesOf = (dir) => Object.fromEntries(fs.readdirSync(path.join(root, dir)).map((f) => [f, fs.readFileSync(path.join(root, dir, f), 'utf8')]));

test('compat: there is a sample backup for the current MAJOR.MINOR release', () => {
  const [major, minor] = get('LOGBOOK_VERSION').split('.');
  assert.ok(dirs.includes(major + '.' + minor),
    'Run "node scripts/make-backup-fixture.js" for release ' + get('LOGBOOK_VERSION') + ' and commit tests/fixtures/backups/' + major + '.' + minor);
});

for (const dir of sameMajor) {
  test('compat: the sample backup of release ' + dir + ' restores with the current code, with no errors and no lost entries', () => {
    const files = filesOf(dir);
    const info = plain(get('backupInfoParse_')(files['backup-info.csv']));
    assert.ok(info.structureVersion <= get('SCHEMA_VERSION'), 'a fixture is never newer than the code');
    const parsed = plain(get('backupParse_')(files, get('SCHEMA_VERSION')));
    assert.deepStrictEqual(parsed.errors, []);
    // Every row the backup says it has is read, and no column of it is skipped as unknown.
    for (const [file, count] of Object.entries(info.counts)) {
      const key = file.replace(/\.csv$/, '');
      const table = get('backupTables_')().find((t) => t.file === key);
      const got = table ? parsed.tables[table.key].rows.length
        : (parsed.sections[get('BACKUP_PILOT_SECTION_FILES')[key]] || parsed.keyValues[key] || []).length;
      assert.strictEqual(got, count, file + ' lost rows');
    }
    assert.deepStrictEqual(parsed.skipped, [], 'a column of an old backup is no longer known: keep it readable (an alias) or make it a new MAJOR version');
  });
}

for (const dir of sameMajor) {
  test('compat: the sample backup of release ' + dir + ' is refused when a file with rows is taken out of it', () => {
    const files = filesOf(dir);
    const info = plain(get('backupInfoParse_')(files['backup-info.csv']));
    for (const file of Object.keys(info.counts).filter((f) => info.counts[f] > 0)) {
      const partial = Object.assign({}, files);
      delete partial[file];
      const r = plain(get('checkBackup_')(partial, get('SCHEMA_VERSION')));
      assert.ok(r.errors.some((e) => e.indexOf('no ' + file + ',') >= 0), dir + ' without ' + file + ' must be an error');
    }
  });
}

test('compat: the sample backup has entries (a fixture of empty files would prove nothing)', () => {
  for (const dir of sameMajor) {
    const info = plain(get('backupInfoParse_')(filesOf(dir)['backup-info.csv']));
    assert.ok(info.counts['flights.csv'] >= 2 && info.counts['aircraft.csv'] >= 1 && info.counts['airports.csv'] >= 1, dir);
  }
});
