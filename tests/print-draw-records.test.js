// Tests of drawing the records pages and the summary (src/PrintDrawRecords.js)
// with the bundled pdf-lib, from made-up records. Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript({ pdfLib: true });
const PDFLib = get('PDFLib');
const format = get('printFormat_')('ca');
const plain = (x) => JSON.parse(JSON.stringify(x));

function records(extra) {
  return Object.assign({
    pilot: { surname: 'Pilot', givenNames: 'Ann' },
    addresses: [{ effectiveDate: '2026-03-01', address: '2 New Street', city: 'Newtown', province: 'BC', postalCode: 'V2B 2B2', country: 'Canada', homePhone: '604 555 0111', businessPhone: '604 555 0122', cellPhone: '604 555 0133', email: 'a@example.com' }],
    logbooks: [{ logbookNumber: '1', fromDate: '2025-01-01', toDate: '' }],
    certifications: [
      { kind: 'Licence', type: 'Private pilot licence', category: 'Aeroplane', date: '2026-01-10', number: 'L-1', issuedBy: 'Canada' },
      { kind: 'Flight review', type: 'Private pilot licence', date: '2026-05-05', person: 'I. Instructor', personLicence: 'I-9' },
      { kind: 'PSTAR', date: '2025-12-12' },
      { kind: 'Recurrent training', date: '2026-05-05', option: '(a) Flight review', description: 'With the review' },
    ],
    aircraftTypes: [{ typeDesignator: 'C152', makeModel: 'Cessna 152', engines: '1 piston', weightGroup: 'A', checkoutBy: 'I. Instructor', checkoutLicence: 'I-9', checkoutDate: '2026-05-01' }],
  }, extra);
}

/** The data a printout is built from, with records. */
function makeData(raw, extra) {
  const cfg = get('printConfig_')(raw || {});
  const entries = [];
  for (let i = 0; i < 30; i++) entries.push({ row: i + 2, date: new Date(Date.UTC(2025, 9, 3 + i * 9)).toISOString().slice(0, 10), values: { total: 1.1, seDayPic: 1.1, dayLandings: 1, dayTakeoffs: 1, imc: i === 3 ? 0.3 : 0 } });
  const { before, inRange } = get('selectEntries_')(entries, cfg);
  const pages = get('paginate_')(before, inRange, cfg, format, {});
  const context = get('printContext_')(cfg, { pilot: 'Ann Pilot', licence: '', spreadsheet: 'Test' }, inRange, pages, '2026-12-01');
  return Object.assign({ cfg, format, pages, context, metaLines: [], records: records(), allEntries: entries, previous: { total: 5 } }, extra);
}

const pageCount = async (result) => (await PDFLib.PDFDocument.load(result.bytes)).getPageCount();

test('summary format: the number columns and groups of the flight pages, with one wide year column', () => {
  const summary = get('summaryFormat_')(format);
  const [left, right] = summary.pages;
  assert.strictEqual(left.columns[0].id, 'year');
  assert.strictEqual(left.columns.length, 1 + 7); // total flight time and the six single-engine columns
  assert.strictEqual(right.columns.length, 28); // year and the 27 number columns
  for (const page of summary.pages) {
    assert.ok(page.columns.slice(1).every((c) => c.kind === 'num' && c.width === null));
    for (const g of page.groups) {
      assert.ok(g.from >= 1 && g.from + g.count <= page.columns.length, g.title);
      assert.ok(page.columns.slice(g.from, g.from + g.count).every((c) => c.kind === 'num'));
      if (g.sub) assert.strictEqual(g.sub.reduce((n, s) => n + s.count, 0), g.count);
    }
  }
  assert.deepStrictEqual(plain(left.groups[0]), { title: 'SINGLE-ENGINE', from: 2, count: 6, sub: [{ title: 'DAY', from: 2, count: 3 }, { title: 'NIGHT', from: 5, count: 3 }] });
  assert.deepStrictEqual(plain(left.strongLines), [1, 2, 5]);
  // It sums the same keys as the logbook pages, so the totals agree.
  const keys = (f) => Array.from(get('printSumKeys_')(f)).sort();
  assert.deepStrictEqual(keys(summary), keys(format));
});

test('records: table column widths fill the width in proportion to the weights', () => {
  const widths = Array.from(get('recordsColumnWidths_')([{ weight: 1 }, { weight: 3 }], 400));
  assert.deepStrictEqual(widths, [100, 300]);
});

test('side order: every side says whether it is a front or a back', () => {
  const sheets = get('bookSides_')(2);
  const duplex = get('orderSides_')(sheets, get('printConfig_')({}));
  assert.deepStrictEqual(Array.from(duplex, (s) => s.face), ['front', 'back', 'front', 'back', 'front', 'back']);
  const byHand = get('orderSides_')(sheets, get('printConfig_')({ printer: 'By hand' }));
  assert.deepStrictEqual(Array.from(byHand, (s) => s.face), ['front', 'front', 'front', 'back', 'back', 'back']);
});

test('records pages alone: the pages and the summary, laid out and drawn', async () => {
  const data = makeData({});
  const result = await get('buildRecords_')(data);
  const plan = get('recordsPlan_')(data, (t) => t.length * 4.4);
  assert.ok(result.counts.records >= 4 && result.counts.summary === 1);
  assert.strictEqual(await pageCount(result), 2 * result.sheets);
  // The same sides as the book rule says, so the page count follows the counts.
  const expectedSheets = get('bookSides_')(0, ['records', 'summary'], plan.counts).length;
  assert.ok(Math.abs(result.sheets - expectedSheets) <= 1, `${result.sheets} sheets, expected about ${expectedSheets}`);
});

test('a full printout with the pages in front of the flight pages', async () => {
  const counts = {};
  for (const setting of ['Title page', 'Records pages', 'Records pages and title page', 'None']) {
    const data = makeData({ frontPages: setting });
    const result = await get('buildPrintout_')(data);
    counts[setting] = await pageCount(result);
    assert.strictEqual(counts[setting], 2 * result.sheets, setting);
  }
  // The records take more sides than the title page; with both, one more side than without the title page.
  assert.ok(counts['Records pages'] > counts['Title page']);
  assert.ok(counts['Records pages and title page'] >= counts['Records pages']);
  assert.ok(counts['None'] <= counts['Title page']);
  // Flight pages only: 2 logbook pages (30 flights on 22 rows) and the blank sides.
  assert.strictEqual(counts['None'], 2 * (get('bookSides_')(2, ['flights']).length));
});

test('records pages by hand: the backs are turned, and the face decides the binding side', async () => {
  const data = makeData({ printer: 'By hand', rotateBacks: 'Yes', marginBinding: 8 });
  const result = await get('buildRecords_')(data);
  const angles = Array.from((await PDFLib.PDFDocument.load(result.bytes)).getPages(), (p) => p.getRotation().angle);
  assert.deepStrictEqual(angles.slice(0, result.sheets), Array(result.sheets).fill(0));
  assert.deepStrictEqual(angles.slice(result.sheets), Array(result.sheets).fill(180));
});

test('records pages with many records, odd text and nothing recorded draw without an error', async () => {
  const certifications = [];
  for (let i = 0; i < 70; i++) certifications.push({ kind: 'Rating', type: 'Rating Łódź 東京 ' + i, category: 'Aeroplane', date: '2026-01-01' });
  const many = records({
    certifications,
    aircraftTypes: Array.from({ length: 45 }, (_, i) => ({ typeDesignator: 'T' + i, makeModel: 'M'.repeat(80) })),
    pilot: { surname: '東京', givenNames: '' },
  });
  for (const r of [many, {}, records({ certifications: [], aircraftTypes: [], addresses: [], logbooks: [] })]) {
    const result = await get('buildRecords_')(makeData({}, { records: r }));
    assert.strictEqual(await pageCount(result), 2 * result.sheets);
  }
});

test('records pages: a long summary goes over several spreads, and a clear error when the records were not read', async () => {
  const entries = Array.from({ length: 30 }, (_, i) => ({ row: i + 2, date: (1990 + i) + '-06-01', values: { total: 1 } }));
  const many = await get('buildRecords_')(makeData({}, { allEntries: entries }));
  assert.strictEqual(many.counts.summary, 2); // 30 years and the two rows around them: 32 rows on 22 per page
  await assert.rejects(() => get('buildRecords_')(makeData({}, { records: undefined })), /records were not read/);
  await assert.rejects(() => get('buildPrintout_')(makeData({ frontPages: 'Records pages' }, { records: undefined })), /records were not read/);
  // The title page alone needs no records.
  assert.strictEqual(await pageCount(await get('buildPrintout_')(makeData({}, { records: undefined }))), 6);
});

test('pilot name for the page strip', () => {
  const name = get('recordsPilotName_');
  assert.strictEqual(name({ pilot: { givenNames: 'Ann', surname: 'Pilot' } }), 'Ann Pilot');
  assert.strictEqual(name({ pilot: { givenNames: '', surname: 'Pilot' } }), 'Pilot');
  assert.strictEqual(name({}), '');
  assert.strictEqual(name(undefined), '');
});

test('no em dashes in the records drawing', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  assert.ok(!fs.readFileSync(path.join(__dirname, '..', 'src', 'PrintDrawRecords.js'), 'utf8').includes('—'));
});
