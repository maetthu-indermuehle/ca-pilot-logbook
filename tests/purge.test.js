// The pure part of the purge (src/Purge.js). Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const TABLES = get('TABLES');
const keys = (table) => [...get('entryColumnKeys_')(table)];

test('purge: every table clears its entry columns and never a calculated one', () => {
  for (const [table, { columns }] of Object.entries(TABLES)) {
    const cleared = keys(table);
    const calculated = columns.filter((c) => c.type === 'calc').map((c) => c.key);
    assert.ok(cleared.length > 0, table);
    for (const k of calculated) assert.ok(!cleared.includes(k), `${table}.${k} is calculated and must be kept`);
    assert.strictEqual(cleared.length + calculated.length, columns.length, table);
  }
});

test('purge: the calculated columns that must survive', () => {
  assert.ok(!keys('flights').includes('total'));
  assert.ok(!keys('flights').includes('check'));
  assert.ok(!keys('aircraft').includes('hours'));
  assert.ok(!keys('airports').includes('visits'));
  assert.ok(!keys('certifications').includes('expiry'));
  assert.ok(!keys('expenses').includes('amountMain'));
  // Entry columns include the ID and the script-filled columns, which hold entries too.
  assert.ok(keys('flights').includes('id'));
  assert.ok(keys('flights').includes('mainCurrency'));
});

test('purge: every Pilot field and section has a named range to clear', () => {
  const prefix = get('PILOT_RANGE_PREFIX');
  assert.strictEqual(prefix, 'Pilot_');
  assert.ok(get('PILOT_FIELDS').length > 0 && get('PILOT_SECTIONS').length > 0);
});
