// Tests of how the self-test chooses its parts (src/SelfTest.js): the parts,
// their needs, the quick choices and the dialog's script. The parts themselves
// only run in Google. Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const parts = get('selfTestParts_')();
// Plain arrays: deepStrictEqual rejects arrays made inside the vm context.
const plan = (keys) => Array.from(get('selfTestPlan_')(keys), (p) => p.key);
const presetKeys = (preset) => Array.from(preset.keys);

test('self-test parts: unique keys, and every need is an earlier part', () => {
  const keys = parts.map((p) => p.key);
  assert.strictEqual(new Set(keys).size, keys.length);
  parts.forEach((p, i) => {
    assert.strictEqual(typeof p.run, 'function', p.key);
    assert.ok(p.estimate > 0, p.key);
    for (const need of p.needs) assert.ok(keys.indexOf(need) >= 0 && keys.indexOf(need) < i, `${p.key} needs ${need}, which must come earlier`);
  });
});

test('self-test plan: the chosen parts and what they need, in running order', () => {
  assert.deepStrictEqual(plan(['printFile']), ['setup', 'flights', 'records', 'printBuild', 'printFile']);
  assert.deepStrictEqual(plan(['printBuild']), ['setup', 'flights', 'records', 'printBuild']);
  assert.deepStrictEqual(plan(['rerun']), ['setup', 'flights', 'records', 'rerun']);
  assert.deepStrictEqual(plan(['flights']), ['setup', 'flights']);
  assert.deepStrictEqual(plan(['setup']), ['setup']);
  assert.deepStrictEqual(plan(['purge', 'dashboard']), ['setup', 'flights', 'records', 'dashboard', 'purge']); // list order, not the order chosen
  assert.deepStrictEqual(plan(['dashboard', 'dashboard']), ['setup', 'flights', 'records', 'dashboard']);
  assert.deepStrictEqual(plan([]), []);
  assert.deepStrictEqual(plan(undefined), []);
  assert.deepStrictEqual(plan(['nonsense']), []);
});

test('self-test presets: they exist, and Everything runs every part', () => {
  const presets = get('selfTestPresets_')();
  const keys = Array.from(parts, (p) => p.key);
  assert.strictEqual(presets[0].label, 'Everything (before a merge)');
  assert.deepStrictEqual(plan(presetKeys(presets[0])), keys);
  for (const preset of presets) {
    assert.ok(preset.keys.length > 0 && plan(presetKeys(preset)).length > 0, preset.label);
    for (const k of preset.keys) assert.ok(keys.includes(k), `${preset.label}: ${k}`);
  }
  // Every part can be reached from some quick choice.
  const reached = new Set(presets.flatMap((p) => plan(presetKeys(p))));
  assert.deepStrictEqual([...reached].sort(), [...keys].sort());
});

test('self-test menu: what the dialog is given', () => {
  const menu = get('selfTestMenu')();
  assert.deepStrictEqual(Array.from(menu.parts, (p) => p.key), Array.from(parts, (p) => p.key));
  assert.ok(menu.parts.every((p) => p.label && Array.isArray(p.needs) && p.estimate > 0));
  assert.ok(menu.presets.length >= 5);
});

test('self-test dialog: the script in the page compiles, and uses only functions the server has', () => {
  const html = get('SELF_TEST_HTML_');
  const script = /<script>([\s\S]*)<\/script>/.exec(html)[1];
  assert.doesNotThrow(() => new vm.Script(script));
  // google.script.run can only call public functions (no trailing underscore).
  const called = [...script.matchAll(/\)\.(\w+)\(/g)].map((m) => m[1]).concat([...script.matchAll(/\.(selfTest\w*)\(/g)].map((m) => m[1]));
  for (const name of new Set(called.filter((n) => /^selfTest/.test(n)))) {
    assert.strictEqual(typeof get(name), 'function', name);
    assert.ok(!name.endsWith('_'), name);
  }
});

test('no em dashes in the self-test', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  assert.ok(!fs.readFileSync(path.join(__dirname, '..', 'src', 'SelfTest.js'), 'utf8').includes('—'));
});

test('self-test folder: its name is recognised, other folders are not (the backup part prunes only in its own)', () => {
  const name = get('selfTestFolderName_')('2026-12-19 1530');
  assert.strictEqual(name, 'ca-pilot-logbook self-test folder 2026-12-19 1530');
  assert.strictEqual(get('isSelfTestFolderName_')(name), true);
  assert.strictEqual(get('isSelfTestFolderName_')('Logbook backups'), false);
  assert.strictEqual(get('isSelfTestFolderName_')('ca-pilot-logbook self-test 2026-12-19 1530'), false);
  assert.strictEqual(get('isSelfTestFolderName_')(''), false);
  assert.strictEqual(get('isSelfTestFolderName_')(undefined), false);
});
