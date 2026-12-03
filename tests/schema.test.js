// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const TABLES = get('TABLES');
const LISTS = get('LISTS');

test('column letters', () => {
  const letter = get('columnLetter_');
  assert.deepStrictEqual([1, 26, 27, 52, 53, 702, 703].map(letter), ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']);
});

test('Flights has 60 columns', () => {
  assert.strictEqual(TABLES.flights.columns.length, 60);
});

test('every table tab is a planned tab that gets built', () => {
  const tabs = get('TABS');
  const order = get('BUILD_ORDER');
  for (const key of Object.keys(TABLES)) {
    assert.ok(tabs.some((t) => t.key === key && t.build), `${key} missing in TABS or not built`);
    assert.ok(order.includes(key), `${key} missing in BUILD_ORDER`);
  }
});

test('columns: unique keys and headers, known groups, types, lists and suggestions', () => {
  const groups = get('COLUMN_GROUPS');
  const types = ['id', 'date', 'text', 'list', 'hours', 'count', 'number', 'money', 'rate', 'script', 'calc'];
  for (const [table, { columns }] of Object.entries(TABLES)) {
    assert.strictEqual(new Set(columns.map((c) => c.key)).size, columns.length, `${table}: duplicate key`);
    assert.strictEqual(new Set(columns.map((c) => c.header)).size, columns.length, `${table}: duplicate header`);
    for (const c of columns) {
      assert.ok(groups[c.group], `${table}.${c.key}: unknown group`);
      assert.ok(types.includes(c.type), `${table}.${c.key}: unknown type`);
      if (c.type === 'list') assert.ok(LISTS.some((l) => l.key === c.list && l.values), `${table}.${c.key}: unknown list`);
      if (c.suggest) {
        assert.ok(TABLES[c.suggest.tab], `${table}.${c.key}: unknown suggestion tab`);
        assert.ok(TABLES[c.suggest.tab].columns.some((s) => s.key === c.suggest.column), `${table}.${c.key}: unknown suggestion column`);
      }
    }
  }
});

test('every calculated column has a formula with matching header and balanced brackets', () => {
  const letter = get('columnLetter_');
  const ref = (tab, key) => {
    const index = TABLES[tab].columns.findIndex((c) => c.key === key);
    assert.ok(index >= 0, `formula uses unknown column ${tab}.${key}`);
    const l = letter(index + 1);
    return `'${tab}'!${l}2:${l}`;
  };
  for (const [table, { columns }] of Object.entries(TABLES)) {
    const formulas = get('tableFormulas_')(table, ref, 'Settings_mainCurrency');
    for (const c of columns.filter((c) => c.type === 'calc')) {
      const f = formulas[c.key];
      assert.ok(f, `${table}.${c.key}: no formula`);
      assert.ok(f.startsWith(`={"${c.header}";`), `${table}.${c.key}: header text must match`);
      const count = (ch) => f.split(ch).length - 1;
      assert.strictEqual(count('('), count(')'), `${table}.${c.key}: unbalanced parentheses`);
      assert.strictEqual(count('{'), count('}'), `${table}.${c.key}: unbalanced braces`);
      assert.strictEqual(count('"') % 2, 0, `${table}.${c.key}: unbalanced quotes`);
    }
  }
});

test('validation formulas point at row 2 of their column', () => {
  const formula = get('validationFormula_');
  assert.strictEqual(formula('hours', 'L'), '=OR(ISBLANK(L2),AND(ISNUMBER(L2),L2>=0,L2<=24,MOD(ROUND(L2*10,6),1)=0))');
  assert.strictEqual(formula('count', 'AE'), '=OR(ISBLANK(AE2),AND(ISNUMBER(AE2),AE2>=0,AE2=INT(AE2)))');
  assert.strictEqual(formula('text', 'B'), null);
  // Pilot sections start lower down.
  assert.strictEqual(formula('count', 'C', 14), '=OR(ISBLANK(C14),AND(ISNUMBER(C14),C14>=0,C14=INT(C14)))');
});

test('Pilot tab: unique keys, known types and lists', () => {
  const fields = get('PILOT_FIELDS');
  const sections = get('PILOT_SECTIONS');
  const known = ['text', 'date', 'list'];
  assert.strictEqual(new Set(fields.map((f) => f.key)).size, fields.length);
  assert.strictEqual(new Set(sections.map((s) => s.key)).size, sections.length);
  // Field keys and section markers share column A, so they must not collide.
  for (const f of fields) assert.ok(!f.key.startsWith('#') && f.key !== '', f.key);
  for (const f of fields) assert.ok(known.includes(f.type), `field ${f.key}: unknown type`);
  for (const s of sections) {
    assert.strictEqual(new Set(s.columns.map((c) => c.key)).size, s.columns.length, `${s.key}: duplicate key`);
    for (const c of s.columns) {
      assert.ok(known.includes(c.type), `${s.key}.${c.key}: unknown type`);
      if (c.type === 'list') assert.ok(LISTS.some((l) => l.key === c.list && l.values), `${s.key}.${c.key}: unknown list`);
    }
  }
});

test('certification kinds used by formulas are in the list', () => {
  const kinds = LISTS.find((l) => l.key === 'certKinds').values;
  assert.ok(kinds.includes(get('CERT_KIND_MEDICAL')));
  assert.ok(kinds.includes(get('CERT_KIND_RECURRENT')));
  assert.strictEqual(LISTS.find((l) => l.key === 'recurrentOptions').values.length, 7);
});

test('settings and lists have unique keys; live rates follow a list', () => {
  const settings = get('SETTINGS');
  assert.strictEqual(new Set(settings.map((s) => s.key)).size, settings.length);
  assert.strictEqual(new Set(LISTS.map((l) => l.key)).size, LISTS.length);
  assert.strictEqual(LISTS.find((l) => l.key === 'airExercises').values.length, 30);
  for (const l of LISTS.filter((l) => l.ratesFor)) {
    assert.ok(LISTS.some((s) => s.key === l.ratesFor && s.values), `${l.key}: unknown list ${l.ratesFor}`);
  }
});

test('no file uses another file at load time (Apps Script loads files alphabetically)', () => {
  // Loading each file on its own, in a fresh context, must not throw.
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  const dir = path.join(__dirname, '..', 'src');
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    assert.doesNotThrow(() => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), vm.createContext({})), f);
  }
});

test('column runs: neighbouring columns are grouped for batch calls', () => {
  const runs = get('columnRuns_');
  const items = [1, 2, 3, 5, 6].map((column) => ({ column, w: column < 3 ? 10 : 20 }));
  const columns = (r) => JSON.parse(JSON.stringify(r.map((run) => run.map((x) => x.column))));
  assert.deepStrictEqual(columns(runs(items, () => true)), [[1, 2, 3], [5, 6]]);
  assert.deepStrictEqual(columns(runs(items, (a, b) => a.w === b.w)), [[1, 2], [3], [5, 6]]);
});

test('validation keys: every column type maps to one kind', () => {
  const key = get('validationKey_');
  for (const { columns } of Object.values(TABLES)) {
    for (const c of columns) {
      const k = key(c);
      // A column gets a validation exactly when columnValidation_ would build one.
      const expected = c.type === 'date' || c.type === 'list' || c.suggest || get('validationFormula_')(c.type, 'A');
      assert.strictEqual(k !== 'none', !!expected, `${c.key}: ${k}`);
    }
  }
});

test('Summary and recent activity formulas: all columns, balanced brackets', () => {
  const letter = get('columnLetter_');
  const ref = (tab, key) => {
    const index = TABLES[tab].columns.findIndex((c) => c.key === key);
    assert.ok(index >= 0, `unknown column ${tab}.${key}`);
    const l = letter(index + 1);
    return `'${tab}'!${l}2:${l}`;
  };
  const totals = get('dashboardTotals_')();
  for (const t of totals) {
    for (const k of t.keys) assert.ok(TABLES.flights.columns.some((c) => c.key === k), `totals: unknown column ${k}`);
  }
  const letters = totals.map((t, i) => letter(2 + i));
  const f = get('summaryFormulas_')(ref, totals, letters, 40);
  assert.strictEqual(f.totals.length, totals.length);
  assert.strictEqual(f.perYear.length, totals.length);
  const balanced = (text, what) => {
    const count = (ch) => text.split(ch).length - 1;
    assert.strictEqual(count('('), count(')'), `${what}: parentheses`);
    assert.strictEqual(count('"') % 2, 0, `${what}: quotes`);
  };
  [f.years].concat(f.totals, f.perYear).forEach((text, i) => balanced(text, `summary formula ${i}`));
  assert.match(f.totals[0], /\+N\(B3\)$/);
  assert.match(f.perYear[0], /^=MAP\(\$A\$4:\$A\$43,/);

  const rows = get('recentActivityRows_')(ref, 25);
  assert.strictEqual(rows.length, 11);
  rows.forEach((r) => balanced(r.formula, `recent activity: ${r.label}`));
  assert.match(rows[1].formula, /B25/);
});

test('Certifications: category, class and medical category are dropdowns', () => {
  const columns = TABLES.certifications.columns;
  for (const [key, list] of [['category', 'certCategories'], ['class', 'aircraftClasses'], ['medicalCategory', 'medicalCategories']]) {
    const c = columns.find((x) => x.key === key);
    assert.ok(c, key);
    assert.strictEqual(c.type, 'list');
    assert.strictEqual(c.list, list);
  }
  assert.ok(!columns.some((x) => x.key === 'categoryClass'));
});

test('Flight test is a certification kind', () => {
  assert.ok(LISTS.find((l) => l.key === 'certKinds').values.includes('Flight test'));
});

test('Flights Check: the PIC-with-only-dual-time message uses the default pilot setting', () => {
  const letter = get('columnLetter_');
  const ref = (tab, key) => {
    const index = TABLES[tab].columns.findIndex((c) => c.key === key);
    const l = letter(index + 1);
    return `'${tab}'!${l}2:${l}`;
  };
  const f = get('tableFormulas_')('flights', ref, 'Settings_mainCurrency').check;
  assert.match(f, /Settings_defaultPilot/);
  assert.match(f, /You are named as PIC but only dual time is logged\./);
  assert.ok(get('SETTINGS').some((s) => s.key === 'defaultPilot'));
});

test('Flights: Total is calculated as the sum of the 12 single- and multi-engine time columns', () => {
  const letter = get('columnLetter_');
  const ref = (tab, key) => {
    const index = TABLES[tab].columns.findIndex((c) => c.key === key);
    const l = letter(index + 1);
    return `'${tab}'!${l}2:${l}`;
  };
  const f = get('tableFormulas_')('flights', ref, 'Settings_mainCurrency');
  assert.strictEqual(TABLES.flights.columns.find((c) => c.key === 'total').type, 'calc');
  // 12 ranges: se/me x day/night x dual/pic/copilot.
  assert.strictEqual((f.total.match(/'flights'![A-Z]+2:[A-Z]+/g) || []).length, 12);
  const keys = [];
  for (const e of ['se', 'me']) for (const p of ['Day', 'Night']) for (const r of ['Dual', 'Pic', 'Copilot']) keys.push(e + p + r);
  for (const k of keys) assert.ok(f.total.includes(ref('flights', k)), k);
  assert.ok(!f.check.includes('SE and ME times do not add up'));
  assert.match(f.check, /No flight time\./);
});

test('Pilot: address history has a country after the postal code', () => {
  const addresses = get('PILOT_SECTIONS').find((s) => s.key === 'addresses');
  const keys = addresses.columns.map((c) => c.key);
  assert.strictEqual(keys[keys.indexOf('postalCode') + 1], 'country');
  assert.strictEqual(addresses.columns.find((c) => c.key === 'country').header, 'Country');
  // The migration looks for "Home phone" in the column where Country is now (column G = index 5).
  assert.strictEqual(addresses.columns[5].header, 'Country');
  assert.strictEqual(addresses.columns[6].header, 'Home phone');
});

test('Pilot sections start with a single entry row', () => {
  assert.strictEqual(get('PILOT_SECTION_ROWS'), 1);
});

test('Pilot: the end of a section is the row before the next marker', () => {
  const end = get('pilotSectionEnd_');
  // Rows: 1 title, 2 header, 3-8 entries and spacer, 9 next title.
  const markers = ['#a', '#a.columns', '', '', '', '', '', '', '#b', '#b.columns', '', ''];
  assert.strictEqual(end(markers, 2, 12), 8);
  assert.strictEqual(end(markers, 10, 12), 12);
  // Older layout: the next title right below one entry row.
  assert.strictEqual(end(['#a', '#a.columns', '', '#b'], 2, 20), 3);
});

test('Print Settings: unique keys, existing lists, number rows inside their range', () => {
  const rows = get('PRINT_SETTINGS');
  assert.strictEqual(new Set(rows.map((r) => r.key)).size, rows.length);
  const settingKeys = get('SETTINGS').map((s) => s.key);
  for (const r of rows) {
    assert.ok(!settingKeys.includes(r.key), `${r.key} is also a Settings key`);
    if (r.list) {
      const list = LISTS.find((l) => l.key === r.list);
      assert.ok(list && list.values.includes(r.value), `${r.key}: default "${r.value}" is not in the list ${r.list}`);
    }
    if (r.type === 'number') {
      assert.ok(r.min < r.max && r.value >= r.min && r.value <= r.max, `${r.key}: default outside ${r.min} to ${r.max}`);
    }
  }
  assert.strictEqual(rows.filter((r) => /^titleLine\d+$/.test(r.key)).length, 10);
  const tab = get('TABS').find((t) => t.key === 'printSettings');
  assert.ok(tab.build && get('BUILD_ORDER').includes('printSettings'));
});
