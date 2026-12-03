// Keeps docs/user/manual.md in step with the schema. Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const manual = fs.readFileSync(path.join(__dirname, '..', 'docs', 'user', 'manual.md'), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
const columns = plain(get('FLIGHT_COLUMNS'));
const letter = get('columnLetter_');

test('manual: the Flights column table lists every column, in order, with its letter', () => {
  const start = manual.indexOf('<!-- flights-columns:start -->');
  const end = manual.indexOf('<!-- flights-columns:end -->');
  assert.ok(start > 0 && end > start, 'markers missing');
  const rows = manual.slice(start, end).split('\n')
    .filter((l) => /^\| [A-Z]{1,2} \|/.test(l))
    .map((l) => l.split('|').map((c) => c.trim()).slice(1, -1));
  assert.deepStrictEqual(rows.map((r) => [r[0], r[1]]), columns.map((c, i) => [letter(i + 1), c.header]));
  // Calculated columns are marked as such, and only they.
  rows.forEach((r, i) => {
    const calculated = columns[i].type === 'calc';
    assert.strictEqual(r[4] === 'Calculated', calculated, `${r[1]}: "Filled by" must say Calculated exactly for calculated columns`);
    assert.ok(r[2].length > 5, `${r[1]}: description missing`);
  });
});

test('manual: the list of calculated columns matches the schema', () => {
  const m = manual.match(/<!-- calculated-columns: (.+?) -->/);
  assert.ok(m, 'marker missing');
  const listed = m[1].split(',').map((s) => s.trim());
  assert.deepStrictEqual(listed, columns.filter((c) => c.type === 'calc').map((c) => c.header));
});

test('manual: every Check message is described', () => {
  const ref = (tab, key) => {
    const index = get('TABLES')[tab].columns.findIndex((c) => c.key === key);
    const l = letter(index + 1);
    return `'${tab}'!${l}2:${l}`;
  };
  const check = get('tableFormulas_')('flights', ref, 'Settings_mainCurrency').check;
  const messages = [...check.matchAll(/,"([A-Z][^"]*\.) ",""\)/g)].map((m) => m[1]);
  assert.ok(messages.length >= 7, `found ${messages.length} messages`);
  for (const message of messages) assert.ok(manual.includes(message), `manual misses the Check message: ${message}`);
});

test('manual: dropdown values and settings keys named in the manual exist', () => {
  const lists = get('LISTS');
  const valuesOf = (key) => lists.find((l) => l.key === key).values;
  for (const v of valuesOf('rules').concat(valuesOf('rentalTypes'), valuesOf('aircraftClasses'))) {
    assert.ok(manual.includes(v), `manual does not mention the list value ${v}`);
  }
  for (const key of ['mainCurrency', 'defaultPilot', 'homeAirport']) {
    assert.ok(get('SETTINGS').some((s) => s.key === key), key);
    assert.ok(manual.includes('`' + key + '`'), `manual does not mention the setting ${key}`);
  }
});

test('manual: no em dashes and no personal details', () => {
  assert.ok(!manual.includes('—'), 'em dash');
  // Personal details have no place in the manual: no email addresses and no phone numbers.
  assert.ok(!/[\w.+-]+@[\w-]+\.[\w.-]+/.test(manual), 'email address');
  assert.ok(!/\b\d{3}[ -]\d{3}[ -]\d{4}\b/.test(manual), 'phone number');
});
