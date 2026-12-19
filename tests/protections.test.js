// The setup keeps protections that are still right and creates or removes only the difference
// (src/Setup.js: removeOwnProtections_, protectWithWarning_, protectSheetWithWarning_,
// removeStaleProtections_). Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
get("SpreadsheetApp = { ProtectionType: { RANGE: 'RANGE', SHEET: 'SHEET' } }");
const prefix = get('PROTECTION_PREFIX');

/** A fake tab with protections, and a log of what the setup created and removed. */
function fakeSheet(existing) {
  const log = { created: [], removed: [] };
  const protections = existing.map((e) => ({
    type: e.type || 'RANGE', description: e.description, a1: e.a1 || '', warningOnly: e.warningOnly !== false,
    getDescription() { return this.description; },
    getRange() { return { getA1Notation: () => this.a1 }; },
    isWarningOnly() { return this.warningOnly; },
    remove() { log.removed.push(this.description + '@' + this.a1); },
  }));
  const sheet = {
    getSheetId: () => 7,
    getProtections: (type) => protections.filter((p) => p.type === type),
    range(a1) {
      return {
        getSheet: () => sheet,
        getA1Notation: () => a1,
        protect() {
          const made = { description: '', warningOnly: false };
          log.created.push(made);
          made.a1 = a1;
          made.setWarningOnly = (v) => { made.warningOnly = v; return made; };
          made.setDescription = (d) => { made.description = d; return made; };
          return made;
        },
      };
    },
    protect() {
      const made = { description: '', warningOnly: false, a1: '(sheet)' };
      log.created.push(made);
      made.setWarningOnly = (v) => { made.warningOnly = v; return made; };
      made.setDescription = (d) => { made.description = d; return made; };
      return made;
    },
  };
  return { sheet, log };
}

const run = (setup, action) => {
  get('protectionPool_ = null');
  get('removeOwnProtections_')(setup.sheet);
  action(setup);
  get('removeStaleProtections_')();
};
const names = (log) => log.created.map((c) => c.description + '@' + c.a1);

test('protections: ones that already match are kept, nothing is created or removed', () => {
  const s = fakeSheet([{ description: prefix + 'flights.id', a1: 'A2:A1000' }, { description: prefix + 'about', type: 'SHEET' }]);
  run(s, (x) => {
    get('protectWithWarning_')(x.sheet.range('A2:A1000'), 'flights.id');
    get('protectSheetWithWarning_')(x.sheet, 'about');
  });
  assert.deepStrictEqual(names(s.log), []);
  assert.deepStrictEqual(s.log.removed, []);
});

test('protections: a missing one is created, with a warning only and the prefixed description', () => {
  const s = fakeSheet([]);
  run(s, (x) => get('protectWithWarning_')(x.sheet.range('B2:B10'), 'flights.total'));
  assert.deepStrictEqual(names(s.log), [prefix + 'flights.total@B2:B10']);
  assert.strictEqual(s.log.created[0].warningOnly, true);
});

test('protections: one with another range is replaced, one nobody asked for is removed', () => {
  const s = fakeSheet([
    { description: prefix + 'flights.id', a1: 'B2:B1000' },
    { description: prefix + 'flights.old', a1: 'C2:C1000' },
  ]);
  run(s, (x) => get('protectWithWarning_')(x.sheet.range('A2:A1000'), 'flights.id'));
  assert.deepStrictEqual(names(s.log), [prefix + 'flights.id@A2:A1000']);
  assert.deepStrictEqual(s.log.removed.sort(), [prefix + 'flights.id@B2:B1000', prefix + 'flights.old@C2:C1000'].sort());
});

test('protections: a duplicate is removed, and a protection that is not warning-only is replaced', () => {
  const s = fakeSheet([
    { description: prefix + 'a', a1: 'A1:A5' },
    { description: prefix + 'a', a1: 'A1:A5' },
    { description: prefix + 'b', a1: 'B1:B5', warningOnly: false },
  ]);
  run(s, (x) => {
    get('protectWithWarning_')(x.sheet.range('A1:A5'), 'a');
    get('protectWithWarning_')(x.sheet.range('B1:B5'), 'b');
  });
  assert.deepStrictEqual(names(s.log), [prefix + 'b@B1:B5']);
  assert.deepStrictEqual(s.log.removed.sort(), [prefix + 'a@A1:A5', prefix + 'b@B1:B5'].sort());
});

test('protections: protections that are not the setup\'s own are never touched', () => {
  const s = fakeSheet([{ description: 'my own lock', a1: 'A1:A5' }, { description: '', a1: 'B1:B5' }]);
  run(s, (x) => get('protectWithWarning_')(x.sheet.range('C1:C5'), 'x'));
  assert.deepStrictEqual(s.log.removed, []);
});

test('protections: a step that is repeated reads the protections again, so nothing is made twice', () => {
  const s = fakeSheet([]);
  get('protectionPool_ = null');
  get('removeOwnProtections_')(s.sheet);
  get('protectWithWarning_')(s.sheet.range('A1:A5'), 'a');
  assert.strictEqual(s.log.created.length, 1);
  // The same step again: the protection made a moment ago now exists on the tab.
  s.sheet.getProtections = (type) => (type === 'RANGE' ? [{
    getDescription: () => prefix + 'a', getRange: () => ({ getA1Notation: () => 'A1:A5' }), isWarningOnly: () => true, remove() { s.log.removed.push('x'); },
  }] : []);
  get('removeOwnProtections_')(s.sheet);
  get('protectWithWarning_')(s.sheet.range('A1:A5'), 'a');
  get('removeStaleProtections_')();
  assert.strictEqual(s.log.created.length, 1);
  assert.deepStrictEqual(s.log.removed, []);
});

test('profiled_ adds up the time of a label only while a run keeps a profile', () => {
  get('setupProfile_ = null');
  assert.strictEqual(get('profiled_')('x', () => 5), 5);
  get('setupProfile_ = {}');
  get('profiled_')('x', () => 1);
  get('profiled_')('x', () => 2);
  assert.deepStrictEqual(Object.keys(JSON.parse(JSON.stringify(get('setupProfile_')))), ['x']);
  get('setupProfile_ = null');
});
