// The demo backup for the flyer (scripts/make-demo-backup.js, docs/flyer/demo/) must restore
// with the current code, like a real backup: no errors, no lost rows, no unknown columns.
// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const plain = (x) => JSON.parse(JSON.stringify(x));
const zipFile = path.join(__dirname, '..', 'docs', 'flyer', 'demo', 'logbook-demo-backup.zip');

/** Reads the files of a ZIP with stored (uncompressed) entries, as the demo script writes it. */
function unzipStored(buf) {
  const files = {};
  let at = 0;
  while (buf.readUInt32LE(at) === 0x04034b50) {
    assert.strictEqual(buf.readUInt16LE(at + 8), 0, 'the demo ZIP is stored, not compressed');
    const size = buf.readUInt32LE(at + 18);
    const nameLength = buf.readUInt16LE(at + 26);
    const extraLength = buf.readUInt16LE(at + 28);
    const name = buf.toString('utf8', at + 30, at + 30 + nameLength);
    const start = at + 30 + nameLength + extraLength;
    files[name] = buf.toString('utf8', start, start + size);
    at = start + size;
  }
  return files;
}

test('demo backup: restores with the current code, with no errors and no lost entries', () => {
  const files = unzipStored(fs.readFileSync(zipFile));
  const info = plain(get('backupInfoParse_')(files['backup-info.csv']));
  assert.ok(info.counts['flights.csv'] >= 20, 'enough flights for the screenshots');
  const parsed = plain(get('backupParse_')(files, get('SCHEMA_VERSION')));
  assert.deepStrictEqual(parsed.errors, []);
  assert.deepStrictEqual(parsed.skipped, []);
  for (const [file, count] of Object.entries(info.counts)) {
    const key = file.replace(/\.csv$/, '');
    const table = get('backupTables_')().find((t) => t.file === key);
    const got = table ? parsed.tables[table.key].rows.length
      : (parsed.sections[get('BACKUP_PILOT_SECTION_FILES')[key]] || parsed.keyValues[key] || []).length;
    assert.strictEqual(got, count, file + ' lost rows');
  }
});

test('demo backup: is up to date with the generator (run node scripts/make-demo-backup.js after changing it)', () => {
  const files = unzipStored(fs.readFileSync(zipFile));
  const info = plain(get('backupInfoParse_')(files['backup-info.csv']));
  assert.strictEqual(info.structureVersion, get('SCHEMA_VERSION'), 'the demo backup has an older structure version: rebuild it');
});
