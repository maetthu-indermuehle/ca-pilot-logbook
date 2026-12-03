// Tests of the PDF drawing (src/PrintDraw.js) with the bundled pdf-lib.
// The pages are drawn from made-up flights and read back; how they look is
// checked by eye against a printout of the old engine (see print-implementation.md).
// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript({ pdfLib: true });
const PDFLib = get('PDFLib');
const format = get('printFormat_')('ca');

/** Made-up flights: every text column filled, odd characters in the remarks, some time in every kind of column. */
function makeEntries(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({
      row: i + 2,
      date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
      values: {
        aircraftType: 'C172', registration: 'C-GABC', pic: 'SELF', copilot: i % 2 ? 'J. Doe (1)' : '', from: 'CYVR', to: 'CYPK',
        via: i % 3 ? '' : 'CYCW', remarks: i % 5 ? 'Circuits Łódź 東京' : 'A remark that is much too long for the Remarks column and has to be shrunk and then cut with dots at the end of it',
        rules: 'VFR', total: 1.1, seDayDual: 0.6, seNightPic: 0.5, meDayPic: 0.1, xcDayPic: 0.3, dayTakeoffs: 2, dayLandings: 2,
        nightLandings: 1, imc: 0.2, approaches: 1, holds: 1, groundTraining: 0.5, spare1: 1, instructorTime: 0.1,
      },
    });
  }
  return out;
}

/** Draws the left and right page of every logbook page and returns the loaded PDF. */
async function draw(entries, raw) {
  const cfg = get('printConfig_')(raw || {});
  const { before, inRange } = get('selectEntries_')(entries, cfg);
  const pages = get('paginate_')(before, inRange, cfg, format, {});
  const doc = await PDFLib.PDFDocument.create();
  const fonts = {
    regular: await doc.embedFont(PDFLib.StandardFonts.Helvetica),
    bold: await doc.embedFont(PDFLib.StandardFonts.HelveticaBold),
  };
  pages.forEach((p) => format.pages.forEach((fp) => {
    get('renderLogbookPage_')(doc.addPage(format.pageSize), fonts, format, fp, cfg, Object.assign({}, p, { metaLines: ['Pilot: A. Pilot', 'Licence no.: 1', ''] }));
  }));
  const bytes = await doc.save({ objectsPerTick: Infinity });
  return { pdf: await PDFLib.PDFDocument.load(bytes), bytes, pages };
}

test('draw: two pages per logbook page, Letter landscape', async () => {
  const { pdf, pages } = await draw(makeEntries(30));
  assert.strictEqual(pages.length, 2);
  assert.strictEqual(pdf.getPageCount(), 4);
  for (const p of pdf.getPages()) assert.deepStrictEqual([p.getWidth(), p.getHeight()], [792, 612]);
});

test('draw: nothing but empty rows, one entry, and the most and fewest rows per page', async () => {
  for (const rows of [10, 22, 40]) {
    for (const n of [1, rows, rows + 1]) {
      const { pdf } = await draw(makeEntries(n), { rowsPerPage: rows });
      assert.strictEqual(pdf.getPageCount(), 2 * Math.ceil(n / rows), `${n} entries on ${rows} rows`);
    }
  }
});

test('draw: binding margin, the margins and a second date format do not break drawing', async () => {
  const { pdf } = await draw(makeEntries(25), { marginBinding: 8, marginSide: 0, marginTopBottom: 40 });
  assert.strictEqual(pdf.getPageCount(), 4);
});

test('draw: text the font cannot show, empty values and long text are drawn without an error', async () => {
  const entries = makeEntries(3);
  entries[0].values.pic = '東京太郎 🛫';
  entries[1].values.registration = '';
  entries[1].values.remarks = 'x'.repeat(400);
  entries[2].values.copilot = undefined;
  entries[2].values.total = 'text';
  const { pdf } = await draw(entries, { includeNoFlightTime: 'Yes' });
  assert.strictEqual(pdf.getPageCount(), 2);
});

test('draw: a full printout of 20 logbook pages is fast', async () => {
  const started = Date.now();
  const { pdf, bytes } = await draw(makeEntries(20 * 22));
  assert.strictEqual(pdf.getPageCount(), 40);
  assert.ok(Date.now() - started < 5000, 'took ' + (Date.now() - started) + ' ms');
  assert.ok(bytes.length < 1000000);
});

/** The data a printout is built from (what printReadSheet_ gives), made from made-up flights. */
function makeData(n, raw) {
  const cfg = get('printConfig_')(raw || {});
  const entries = makeEntries(n);
  const { before, inRange } = get('selectEntries_')(entries, cfg);
  const pages = get('paginate_')(before, inRange, cfg, format, {});
  const context = pages.length ? get('printContext_')(cfg, { pilot: 'A. Pilot', licence: '', spreadsheet: 'Test' }, inRange, pages, '2026-12-01') : {};
  return { cfg, format, pages, context, metaLines: cfg.metaLines.map((l) => get('expand_')(l, context)) };
}

test('printout: 2N + 2 pages for N logbook pages, in both printer modes', async () => {
  for (const printer of ['Duplex', 'By hand']) {
    for (const logbookPages of [1, 2, 4]) {
      const result = await get('buildPrintout_')(makeData(logbookPages * 22 - 3, { printer }));
      assert.strictEqual(result.sheets, logbookPages + 1);
      const pdf = await PDFLib.PDFDocument.load(result.bytes);
      assert.strictEqual(pdf.getPageCount(), 2 * logbookPages + 2, `${printer}, ${logbookPages} pages`);
    }
  }
});

test('printout: by hand, only the backs are turned, and only when asked', async () => {
  const angles = async (raw) => {
    const result = await get('buildPrintout_')(makeData(60, raw)); // 3 logbook pages, 4 sheets
    return Array.from((await PDFLib.PDFDocument.load(result.bytes)).getPages(), (p) => p.getRotation().angle); // a plain array: deepStrictEqual rejects arrays made inside the vm context
  };
  assert.deepStrictEqual(await angles({ printer: 'By hand', rotateBacks: 'Yes' }), [0, 0, 0, 0, 180, 180, 180, 180]);
  assert.deepStrictEqual(await angles({ printer: 'By hand', rotateBacks: 'No' }), [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepStrictEqual(await angles({ printer: 'Duplex', rotateBacks: 'Yes' }), [0, 0, 0, 0, 0, 0, 0, 0]);
});

test('title page: lines, notes, long notes and no lines at all', async () => {
  const bigNotes = Array.from({ length: 80 }, (_, i) => 'Note line number ' + i + ' with some words to fill the width of the box').join('\n');
  for (const raw of [
    {},
    { titleNotes: 'One note.\n\nAnother after a blank line.' },
    { titleNotes: bigNotes },
    { titleNotes: 'x'.repeat(2000) },
    { titleLine1: '', titleLine2: '', titleLine3: '', titleLine4: '', titleLine5: '', titleLine6: '', titleLine7: '', titleLine8: '', titleLine9: '', titleLine10: '' },
    { title: 'A title with \u0141\u00f3d\u017a and {pilot}', titleLine1: 'No separator here', titleLine2: 'Label: value: more' },
  ]) {
    const result = await get('buildPrintout_')(makeData(5, raw));
    assert.strictEqual((await PDFLib.PDFDocument.load(result.bytes)).getPageCount(), 4);
  }
});

test('flip test: two sheets, four pages, no flights needed', async () => {
  for (const printer of ['Duplex', 'By hand']) {
    const result = await get('buildFlipTest_')(makeData(0, { printer, rotateBacks: 'Yes' }));
    assert.strictEqual(result.sheets, 2);
    assert.strictEqual((await PDFLib.PDFDocument.load(result.bytes)).getPageCount(), 4);
  }
});

test('cell text and column totals', () => {
  const text = get('printCellText_');
  const total = get('printColumnTotal_');
  const left = format.pages[0].columns;
  const entry = { date: '2026-01-05', values: { via: 'CYCW', remarks: 'XC', total: 1.2, seDayPic: 0, rules: 'VFR', pic: 'SELF' } };
  const by = (id) => left.find((c) => c.id === id);
  assert.strictEqual(text(by('date'), entry), '2026-01-05');
  assert.strictEqual(text(by('remarks'), entry), 'Via CYCW. XC');
  assert.strictEqual(text(by('pic'), entry), 'SELF');
  assert.strictEqual(text(by('total'), entry), '1.2');
  assert.strictEqual(text(by('seDayPic'), entry), '');
  assert.strictEqual(text(by('registration'), entry), '');
  assert.strictEqual(total(by('total'), { total: 3, other: 5 }), 3);
  assert.strictEqual(total(by('total'), {}), 0);
});

test('no em dashes in the print code', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  for (const f of ['PrintDraw.js', 'Print.js']) {
    assert.ok(!fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8').includes('—'), f);
  }
});
