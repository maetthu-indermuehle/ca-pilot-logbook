// The template check (src/Template.js): the release workflow and the setup popup in the
// template use it to make sure the template is blank and on the new release. Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const TABS = get('TABS');
const SETTINGS = get('SETTINGS');
const PRINT_SETTINGS = get('PRINT_SETTINGS');
const prefix = get('PROTECTION_PREFIX');
// Arrays from the Apps Script context have their own prototype: copy them for deepStrictEqual.
const problemsFrom = (snap) => [...get('templateProblemsFrom_')(snap)];

/** A snapshot of a blank logbook on this release: what a fresh setup produces. */
function blank() {
  const settings = {};
  SETTINGS.forEach((s) => { settings['Settings_' + s.key] = s.value; });
  PRINT_SETTINGS.forEach((s) => { settings[get('PRINT_RANGE_PREFIX') + s.key] = s.value; });
  return {
    structureVersion: String(get('SCHEMA_VERSION')),
    release: get('LOGBOOK_VERSION'),
    tabs: TABS.map((t) => t.key),
    tabNames: TABS.map((t) => t.name),
    entries: { flights: 0, aircraft: 0, aircraftTypes: 0, airports: 0, operators: 0, checkouts: 0, expenses: 0, certifications: 0, pilot: 0, summary: 0 },
    settings,
    autoAdded: false,
    protections: [prefix + 'about', prefix + 'flights.id', prefix + 'lists'],
  };
}

test('a blank logbook on this release passes', () => {
  assert.deepStrictEqual(problemsFrom(blank()), []);
});

test('the template ID comes from the template link, and only the template is the template', () => {
  const id = get('templateSpreadsheetId_')();
  assert.match(get('ABOUT_TEMPLATE_URL'), new RegExp('/d/' + id + '/copy$'));
  assert.strictEqual(get('isTemplate_')({ getId: () => id }), true);
  assert.strictEqual(get('isTemplate_')({ getId: () => 'a-copy' }), false);
});

test('an old release or structure version in the file is a problem', () => {
  const snap = blank();
  snap.release = '0.0.1';
  snap.structureVersion = '1';
  const problems = problemsFrom(snap);
  assert.strictEqual(problems.length, 2);
  assert.match(problems[0], /release 0\.0\.1/);
  assert.match(problems[1], /structure version 1/);
});

test('entries in a table, on the Pilot tab or in the Summary are problems', () => {
  const snap = blank();
  snap.entries.flights = 3;
  snap.entries.pilot = 2;
  snap.entries.summary = 1;
  assert.deepStrictEqual(problemsFrom(snap), [
    'Flights is not empty (3 rows).',
    'Pilot is not empty (2 values).',
    'Summary is not empty (1 values).',
  ]);
});

test('tabs out of order, missing or extra are a problem, naming the extra tabs', () => {
  const swapped = blank();
  [swapped.tabs[1], swapped.tabs[2]] = [swapped.tabs[2], swapped.tabs[1]];
  assert.strictEqual(problemsFrom(swapped).length, 1);

  const extra = blank();
  extra.tabs.push(null);
  extra.tabNames.push('Sheet1');
  assert.match(problemsFrom(extra)[0], /do not belong to the logbook: Sheet1/);

  const missing = blank();
  missing.tabs.pop();
  missing.tabNames.pop();
  assert.strictEqual(problemsFrom(missing).length, 1);
});

test('a changed or missing setting is a problem; numbers read back from the sheet still match', () => {
  const snap = blank();
  snap.settings.Settings_homeAirport = 'CYVR';
  snap.settings.Settings_warnMedical = '60'; // a number cell read as text is the same value
  delete snap.settings.Print_dateFrom;
  assert.deepStrictEqual(problemsFrom(snap), [
    'Settings: "Home airport" is "CYVR", not the default "".',
    'Print Settings: "Date from" is missing.',
  ]);
});

test('the memory of the typing script is a problem: the template was used', () => {
  const snap = blank();
  snap.autoAdded = true;
  assert.strictEqual(problemsFrom(snap).length, 1);
});

test('a protection twice, or one the setup did not make, is a problem', () => {
  const snap = blank();
  snap.protections.push(prefix + 'about', 'my own lock');
  assert.deepStrictEqual(problemsFrom(snap), [
    'The protection "' + prefix + 'about" exists twice.',
    'A protection not made by the setup: "my own lock".',
  ]);
});

test('the popup text says OK, or lists the problems', () => {
  const text = get('templateCheckText_');
  assert.match(text([]), /^Template check: blank, and on release .+\. OK\.$/);
  assert.strictEqual(text(['A.', 'B.']), 'Template check: 2 problems.\n  A.\n  B.');
  assert.strictEqual(text(['A.']), 'Template check: 1 problem.\n  A.');
});
