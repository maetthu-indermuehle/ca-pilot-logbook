// The release version and its changelog (src/Schema.js, CHANGELOG.md). Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');

test('version: LOGBOOK_VERSION is MAJOR.MINOR.PATCH and the release date is a real date', () => {
  assert.match(get('LOGBOOK_VERSION'), /^\d+\.\d+\.\d+$/);
  const date = get('LOGBOOK_RELEASE_DATE');
  assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
  assert.strictEqual(new Date(date + 'T00:00:00Z').toISOString().slice(0, 10), date);
});

test('version: the top entry of CHANGELOG.md has the same version and date', () => {
  const m = /^## (\d+\.\d+\.\d+) \((\d{4}-\d{2}-\d{2})\)$/m.exec(changelog);
  assert.ok(m, 'CHANGELOG.md needs a first section like "## 0.9.0 (2026-12-18)"');
  assert.strictEqual(m[1], get('LOGBOOK_VERSION'));
  assert.strictEqual(m[2], get('LOGBOOK_RELEASE_DATE'));
});

test('version: every changelog section names a structure version, and the top one is the current one', () => {
  const sections = changelog.split(/^## /m).slice(1);
  assert.ok(sections.length > 0);
  sections.forEach((s) => assert.match(s, /Structure version: \d+\./, s.split('\n')[0]));
  assert.match(sections[0], new RegExp('Structure version: ' + get('SCHEMA_VERSION') + '\\.'));
});

test('version: the changelog has no em dashes', () => {
  assert.ok(changelog.indexOf(String.fromCharCode(8212)) === -1);
});

test('version: the setup saves the version it saw, under its own key', () => {
  assert.strictEqual(get('LOGBOOK_VERSION_META_KEY'), 'logbook.logbookVersion');
  assert.notStrictEqual(get('LOGBOOK_VERSION_META_KEY'), get('VERSION_META_KEY'));
});
