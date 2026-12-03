// Tests of the printout logic (src/PrintLogic.js, src/PrintFormats.js).
// All flights here are made up. Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const printFormat = get('printFormat_');
const printConfig = get('printConfig_');
const selectEntries = get('selectEntries_');
const paginate = get('paginate_');
const bookSides = get('bookSides_');
const orderSides = get('orderSides_');
const pdfSafeText = get('pdfSafeText_');
const FLIGHT_COLUMNS = get('FLIGHT_COLUMNS');

const format = printFormat('ca');
const plain = (x) => JSON.parse(JSON.stringify(x));

/** n made-up entries, one per day from 2026-01-01, 1.0 hour each (SE PIC), one landing. */
function makeEntries(n, extra) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const day = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    out.push({ row: i + 2, date: day, values: Object.assign({ total: 1, seDayPic: 1, dayLandings: 1, dayTakeoffs: 1 }, extra) });
  }
  return out;
}

const cfg = (raw) => printConfig(raw || {});

test('settings: defaults when nothing is given', () => {
  const c = cfg();
  assert.strictEqual(c.rowsPerPage, 22);
  assert.strictEqual(c.printer, 'duplex');
  assert.strictEqual(c.backOrder, 'reverse');
  assert.strictEqual(c.rotateBacks, false);
  assert.strictEqual(c.includeNoFlightTime, false);
  assert.strictEqual(c.dateFrom, '');
  assert.ok(Math.abs(c.marginSide - 10 * 72 / 25.4) < 1e-9);
  assert.ok(Math.abs(c.marginTop - 8.5 * 72 / 25.4) < 1e-9);
  assert.strictEqual(c.titleLines.length, 10);
  assert.deepStrictEqual(plain(c.metaLines), ['Pilot: {pilot}', 'Licence no.: {licence}', '']);
  assert.strictEqual(c.fileName, 'Logbook printout {from} to {to} at {print_date}');
});

test('settings: values outside their range or of the wrong kind fall back to the default', () => {
  const c = cfg({ rowsPerPage: 5, firstPageNumber: 2.5, marginSide: 'wide', printer: 'nonsense', dateFrom: 'yesterday', dateFormat: 'DD/MM' });
  assert.strictEqual(c.rowsPerPage, 22);
  assert.strictEqual(c.firstPageNumber, 1);
  assert.ok(c.marginSide > 28 && c.marginSide < 29);
  assert.strictEqual(c.printer, 'duplex');
  assert.strictEqual(c.dateFrom, '');
  assert.strictEqual(c.dateFormat, 'YYYY-MM-DD');
});

test('settings: choices, lines and notes', () => {
  const c = cfg({
    printer: 'By hand', backOrder: 'Same', rotateBacks: 'Yes', includeNoFlightTime: 'Yes', rowsPerPage: 30,
    titleLine1: 'A', titleLine2: '', titleLine3: 'C', titleLine4: '', titleLine5: '', titleLine6: '', titleLine7: '', titleLine8: '', titleLine9: '', titleLine10: '',
    titleNotes: '\r\nline one\r\n\r\nline two\n', title: '', fileName: '  ',
  });
  assert.strictEqual(c.printer, 'manual');
  assert.strictEqual(c.backOrder, 'same');
  assert.strictEqual(c.rotateBacks, true);
  assert.strictEqual(c.includeNoFlightTime, true);
  assert.strictEqual(c.rowsPerPage, 30);
  assert.deepStrictEqual(plain(c.titleLines), ['A', '', 'C']); // empty lines at the end are left out, one in the middle stays
  assert.strictEqual(c.titleNotes, 'line one\n\nline two');
  assert.strictEqual(c.title, 'LOGBOOK PRINTOUT');
  assert.strictEqual(c.fileName, 'Logbook printout {from} to {to} at {print_date}');
});

test('settings: Date from after Date to is a problem, in plain words', () => {
  const problems = get('printConfigProblems_');
  assert.deepStrictEqual(plain(problems(cfg({ dateFrom: '2026-02-01', dateTo: '2026-01-01' }))).length, 1);
  assert.match(problems(cfg({ dateFrom: '2026-02-01', dateTo: '2026-01-01' }))[0], /Date from .* is after Date to/);
  assert.deepStrictEqual(plain(problems(cfg({ dateFrom: '2026-01-01', dateTo: '2026-01-01' }))), []);
  assert.deepStrictEqual(plain(problems(cfg({ dateFrom: '2026-01-01' }))), []);
});

test('format: every key exists in the Flights columns', () => {
  const known = new Set(FLIGHT_COLUMNS.map((c) => c.key));
  for (const page of format.pages) {
    for (const column of page.columns) {
      for (const k of column.keys) assert.ok(known.has(k), `${page.side}.${column.id}: unknown Flights key ${k}`);
    }
  }
});

test('format: groups and columns fit together', () => {
  for (const page of format.pages) {
    const ids = page.columns.map((c) => c.id);
    for (const g of page.groups) {
      assert.ok(g.from >= 0 && g.from + g.count <= page.columns.length, `${page.side}: ${g.title} outside the columns`);
      if (g.sub) {
        assert.strictEqual(g.sub.reduce((n, s) => n + s.count, 0), g.count, `${g.title}: subgroups don't add up`);
        assert.strictEqual(g.sub[0].from, g.from);
      }
      for (let i = g.from; i < g.from + g.count; i++) assert.strictEqual(page.columns[i].kind, 'num', `${g.title}: column ${i} is not a number column`);
    }
    assert.strictEqual(new Set(ids).size, ids.length, `${page.side}: column ids must be unique`);
  }
  // Take-offs and landings: all four counts, in the order day take-offs, day landings, night take-offs, night landings.
  const right = format.pages[1].columns.map((c) => c.id);
  const at = right.indexOf('dayTakeoffs');
  assert.deepStrictEqual(plain(right.slice(at, at + 4)), ['dayTakeoffs', 'dayLandings', 'nightTakeoffs', 'nightLandings']);
  // Flight rules is printed on the left page.
  assert.ok(format.pages[0].columns.some((c) => c.keys[0] === 'rules'));
});

test('format: the spare column labels follow the Flights headers', () => {
  const custom = printFormat('ca', { headers: { spare1: 'Float', spare3: 'Glider' } });
  const labels = custom.pages[1].columns.filter((c) => /^spare/.test(c.id)).map((c) => c.label);
  assert.deepStrictEqual(plain(labels), ['Float', 'Spare 2', 'Glider']);
});

test('format: strong lines are the group edges and the first number column', () => {
  assert.deepStrictEqual(plain(format.pages[0].strongLines), [9, 10, 13]); // the outer edges are always strong and not listed
  assert.deepStrictEqual(plain(format.pages[1].strongLines), [1, 4, 7, 10, 13, 15, 17, 22]);
});

test('format: column widths add up to the printable width on both pages', () => {
  const widths = get('columnWidths_');
  const c = cfg({ marginBinding: 5 });
  const total = get('printableWidth_')(format, c);
  for (const page of format.pages) {
    const w = widths(page.columns, total);
    assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - total) < 1e-9, `${page.side} page`);
    assert.ok(w.every((x) => x > 15), `${page.side} page has a column that is too narrow`);
  }
  // Left page: only Remarks is flexible.
  assert.deepStrictEqual(plain(format.pages[0].columns.filter((c) => !c.width).map((c) => c.id)), ['remarks']);
});

test('format: the rows fit on the page for 10 to 40 rows', () => {
  const rowHeight = get('rowHeight_');
  const l = format.layout;
  for (const rows of [10, 22, 40]) {
    const c = cfg({ rowsPerPage: rows });
    const h = rowHeight(format, c);
    assert.ok(h >= l.minRowHeight && h <= l.maxRowHeight);
  }
  assert.ok(rowHeight(format, cfg({ rowsPerPage: 22 })) >= 15, 'default rows are at least 15 points high');
});

test('entries: only flights with time, in date order, same date in sheet order', () => {
  const rows = [
    { row: 5, date: '2026-03-02', values: { total: 1 } },
    { row: 3, date: '2026-03-02', values: { total: 2 } },
    { row: 2, date: '2026-01-01', values: { total: 0.5 } },
    { row: 4, date: '2026-02-01', values: { total: 0 } }, // ground school
    { row: 6, date: '2026-02-15', values: { total: 'x' } },
  ];
  const off = selectEntries(rows, cfg());
  assert.deepStrictEqual(plain(off.inRange.map((e) => e.row)), [2, 3, 5]);
  assert.deepStrictEqual(plain(off.before), []);
  const on = selectEntries(rows, cfg({ includeNoFlightTime: 'Yes' }));
  assert.deepStrictEqual(plain(on.inRange.map((e) => e.row)), [2, 4, 6, 3, 5]);
});

test('entries: the range is inclusive and what is before it goes to forwarded', () => {
  const rows = makeEntries(10); // 2026-01-01 .. 2026-01-10
  const s = selectEntries(rows, cfg({ dateFrom: '2026-01-04', dateTo: '2026-01-08' }));
  assert.deepStrictEqual(plain(s.before.map((e) => e.date)), ['2026-01-01', '2026-01-02', '2026-01-03']);
  assert.deepStrictEqual(plain(s.inRange.map((e) => e.date)), ['2026-01-04', '2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08']);
});

test('entries: total counts what passes the filter, whatever the range', () => {
  const rows = makeEntries(10);
  rows.push({ row: 99, date: '2026-02-01', values: { total: 0 } });
  assert.strictEqual(selectEntries(rows, cfg({ dateFrom: '2026-01-04', dateTo: '2026-01-05' })).total, 10);
  assert.strictEqual(selectEntries(rows, cfg({ includeNoFlightTime: 'Yes' })).total, 11);
  assert.strictEqual(selectEntries([], cfg()).total, 0);
});

test('message when there is nothing to print says what to change', () => {
  const message = get('printNoFlightsMessage_');
  assert.match(message(cfg(), 0), /no flights with flight time.*Include entries without flight time/);
  assert.match(message(cfg({ includeNoFlightTime: 'Yes' }), 0), /no flights in the Flights tab/);
  assert.match(message(cfg({ dateFrom: '2026-02-01', dateTo: '2026-03-01' }), 5), /between 2026-02-01 and 2026-03-01.*Print Settings/);
  assert.match(message(cfg({ dateFrom: '2026-02-01' }), 5), /between 2026-02-01 and the last flight/);
});

test('pages: counts and totals for 0, 1, 22, 23 and 68 entries', () => {
  for (const [n, pages, lastRows] of [[0, 0, 0], [1, 1, 1], [22, 1, 22], [23, 2, 1], [68, 4, 2]]) {
    const c = cfg();
    const result = paginate([], makeEntries(n), c, format);
    assert.strictEqual(result.length, pages, `${n} entries`);
    if (!pages) continue;
    assert.strictEqual(result[pages - 1].entries.length, lastRows, `${n} entries`);
    assert.strictEqual(result[pages - 1].toDate.total, n, `${n} entries`);
    assert.strictEqual(result[0].forwarded.total, 0);
  }
});

test('pages: every page adds up and the next page carries on', () => {
  const entries = makeEntries(50, {});
  entries.forEach((e, i) => { e.values.total = 1 + (i % 3) / 10; e.values.seDayPic = e.values.total; e.values.dayLandings = i % 4; });
  const c = cfg({ firstPageNumber: 7, rowsPerPage: 10 });
  const result = paginate([], entries, c, format);
  assert.deepStrictEqual(plain(result.map((p) => p.number)), [7, 8, 9, 10, 11]);
  result.forEach((p, i) => {
    for (const key of ['total', 'seDayPic', 'dayLandings']) {
      const rows = p.entries.reduce((s, e) => s + e.values[key], 0);
      assert.ok(Math.abs(p.pageTotal[key] - rows) < 1e-9, `page ${i} ${key}: total is the sum of the rows`);
      assert.ok(Math.abs(p.toDate[key] - (p.forwarded[key] + p.pageTotal[key])) < 1e-9, `page ${i} ${key}: to date`);
      if (i > 0) assert.strictEqual(p.forwarded[key], result[i - 1].toDate[key], `page ${i} ${key}: forwarded`);
    }
  });
  assert.strictEqual(result[0].firstDate, entries[0].date);
  assert.strictEqual(result[4].lastDate, entries[49].date);
});

test('pages: forwarded on the first page holds the earlier flights and the previous logbook', () => {
  const rows = makeEntries(10);
  const c = cfg({ dateFrom: '2026-01-04' });
  const { before, inRange } = selectEntries(rows, c);
  const plainResult = paginate(before, inRange, c, format);
  assert.strictEqual(plainResult[0].forwarded.total, 3);
  assert.strictEqual(plainResult[plainResult.length - 1].toDate.total, 10);
  const withPrevious = paginate(before, inRange, c, format, { total: 100, imc: 2.5, notAColumn: 9 });
  assert.strictEqual(withPrevious[0].forwarded.total, 103);
  assert.strictEqual(withPrevious[0].forwarded.imc, 2.5);
  assert.strictEqual(withPrevious[0].forwarded.notAColumn, undefined);
  assert.strictEqual(withPrevious[withPrevious.length - 1].toDate.total, 110);
});

test('previous logbook totals: only Dashboard totals that are one Flights column count', () => {
  const totals = get('dashboardTotals_')();
  const values = totals.map((t, i) => i + 1);
  const previous = get('previousForwarded_')(totals, values);
  const keys = Object.keys(previous).sort();
  assert.deepStrictEqual(keys, ['dayLandings', 'dayTakeoffs', 'groundTraining', 'hood', 'imc', 'nightLandings', 'nightTakeoffs', 'sim', 'total']);
  // The 'Flights' count (also key 'total') must not be added to the total flight time.
  const index = (label) => totals.findIndex((t) => t.label === label);
  assert.strictEqual(previous.total, index('Total flight time') + 1);
  assert.deepStrictEqual(plain(get('previousForwarded_')(totals, [])), {});
});

test('number formats', () => {
  const v = get('fmtValue_'), t = get('fmtTotal_');
  assert.strictEqual(v(0, 'time'), '');
  assert.strictEqual(v(1.25 + 0.05, 'time'), '1.3');
  assert.strictEqual(v(2, 'int'), '2');
  assert.strictEqual(v(0.30000000000000004, 'time'), '0.3');
  assert.strictEqual(t(0, 'time'), '0.0');
  assert.strictEqual(t(0, 'int'), '0');
  assert.strictEqual(t(65.34, 'time'), '65.3');
});

test('text: Via and remarks', () => {
  const r = get('remarksWithVia_');
  assert.strictEqual(r('CYCW CYPK', '23 XC'), 'Via CYCW CYPK. 23 XC');
  assert.strictEqual(r('  CYCW   CYPK ', ''), 'Via CYCW CYPK');
  assert.strictEqual(r('', '23 XC'), '23 XC');
  assert.strictEqual(r(undefined, undefined), '');
});

test('text: characters the standard fonts cannot show', () => {
  assert.strictEqual(pdfSafeText('Montréal Zürich'), 'Montréal Zürich');
  // The o with an accent is in the font and stays; the L with a stroke and the z with an accent are not.
  assert.strictEqual(pdfSafeText('Łódź'), 'Lódz');
  assert.strictEqual(pdfSafeText('東京'), '??');
  assert.strictEqual(pdfSafeText('António ő'), 'António o');
  assert.strictEqual(pdfSafeText('a\tb\nc'), 'a b c');
  assert.strictEqual(pdfSafeText('€5 – ok “quoted”'), '€5 – ok “quoted”');
  assert.strictEqual(pdfSafeText('🛫'), '?'); // one question mark per character, not per half
  assert.strictEqual(pdfSafeText(null), '');
});

test('text: every character kept is one the PDF encoder accepts', () => {
  // The standard fonts' WinAnsi: no controls, 0x20-0x7E, 0xA0-0xFF and 27 extra characters.
  const text = pdfSafeText;
  for (let c = 0x20; c < 0x2200; c++) {
    const out = text(String.fromCharCode(c));
    for (const ch of out) {
      const code = ch.charCodeAt(0);
      const ok = (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || get('WIN_ANSI_EXTRA').includes(ch);
      assert.ok(ok, `U+${c.toString(16)} became U+${code.toString(16)}`);
    }
  }
});

test('text: placeholders', () => {
  const e = get('expand_');
  assert.strictEqual(e('Pilot: {pilot}, {entries} entries', { pilot: 'A. Pilot', entries: 4 }), 'Pilot: A. Pilot, 4 entries');
  assert.strictEqual(e('{unknown} {pilot}', { pilot: 'x' }), '{unknown} x');
  assert.strictEqual(e('{toString}', {}), '{toString}');
});

test('text: date formats', () => {
  const f = get('formatDate_');
  assert.strictEqual(f('2026-11-28', 'YYYY-MM-DD'), '2026-11-28');
  assert.strictEqual(f('2026-11-28', 'DD.MM.YYYY'), '28.11.2026');
  assert.strictEqual(f('2026-11-28', 'MM/DD/YYYY'), '11/28/2026');
  assert.strictEqual(f('2026-11-28', 'DD MMM YYYY'), '28 Nov 2026');
  assert.strictEqual(f('2026-01-05', 'DD MMM YYYY'), '05 Jan 2026');
  assert.strictEqual(f('not a date', 'DD.MM.YYYY'), 'not a date');
});

test('text: file names', () => {
  const s = get('safeFileName_');
  assert.strictEqual(s('Logbook printout 2026-01-01 to 2026-02-01'), 'Logbook printout 2026-01-01 to 2026-02-01.pdf');
  assert.strictEqual(s('a/b:c*d?"e"<f>|g'), 'a-b-c-d--e--f--g.pdf');
  assert.strictEqual(s('  '), 'Logbook printout.pdf');
  assert.strictEqual(s('already.PDF'), 'already.pdf');
});

test('text: wrapping keeps blank lines and puts a long word on its own line', () => {
  const wrap = get('wrapText_');
  const width = (t) => t.length * 10;
  assert.deepStrictEqual(plain(wrap('aa bb cc dd', width, 50)), ['aa bb', 'cc dd']);
  assert.deepStrictEqual(plain(wrap('one\n\ntwo', width, 100)), ['one', '', 'two']);
  assert.deepStrictEqual(plain(wrap('short enormousword end', width, 60)), ['short', 'enormousword', 'end']);
});

test('context: placeholder values of a printout', () => {
  const c = cfg({ dateFormat: 'DD MMM YYYY' });
  const entries = makeEntries(30);
  const pages = paginate([], entries, c, format);
  const ctx = get('printContext_')(c, { pilot: 'A. Pilot', licence: '', spreadsheet: 'My logbook' }, entries, pages, '2026-12-01');
  assert.strictEqual(ctx.from, '01 Jan 2026');
  assert.strictEqual(ctx.to, '30 Jan 2026');
  assert.strictEqual(ctx.print_date, '01 Dec 2026');
  assert.strictEqual(ctx.entries, 30);
  assert.strictEqual(ctx.pages, 2);
  assert.strictEqual(ctx.first_page, 1);
  assert.strictEqual(ctx.last_page, 2);
  assert.strictEqual(ctx.hours_range, '30.0 h');
  assert.strictEqual(ctx.forwarded, '0.0 h');
  assert.strictEqual(ctx.total, '30.0 h');
  assert.strictEqual(ctx.licence, '______________');
  assert.strictEqual(ctx.filter, 'entries with flight time only');
  const ranged = cfg({ dateFrom: '2025-12-15', dateTo: '2026-02-01' });
  assert.strictEqual(get('printContext_')(ranged, { pilot: '', licence: '1', spreadsheet: '' }, entries, pages, '2026-12-01').from, '2025-12-15');
});

const label = (side) => ({
  left: 'L' + (side.page + 1), right: 'R' + (side.page + 1), title: 'T', blank: '-',
  records: 'P' + (side.page + 1), summaryLeft: 'SL' + (side.page + 1), summaryRight: 'SR' + (side.page + 1),
}[side.kind]);

test('book: sheets for 1 and 4 logbook pages, with the title page', () => {
  for (const [pages, expected] of [
    [1, ['T L1', 'R1 -']],
    [4, ['T L1', 'R1 L2', 'R2 L3', 'R3 L4', 'R4 -']],
  ]) {
    const sheets = bookSides(pages);
    assert.deepStrictEqual(plain(sheets.map((s) => label(s.front) + ' ' + label(s.back))), expected);
    assert.strictEqual(sheets.length, pages + 1);
  }
});

test('book: without the title page the first front is blank and the left pages stay on the backs', () => {
  const sheets = bookSides(3, ['flights']);
  assert.deepStrictEqual(plain(sheets.map((s) => label(s.front) + ' ' + label(s.back))), ['- L1', 'R1 L2', 'R2 L3', 'R3 -']);
  // Facing pages: the back of sheet k and the front of sheet k+1 are the left and right page of one spread.
  sheets.slice(0, -1).forEach((s, k) => {
    assert.strictEqual(s.back.page, sheets[k + 1].front.page);
    assert.strictEqual(s.back.kind, 'left');
    assert.strictEqual(sheets[k + 1].front.kind, 'right');
  });
});

test('book: facing pages hold for any number of pages, with and without the title page', () => {
  for (const sections of [['title', 'flights'], ['flights']]) {
    for (let pages = 1; pages <= 9; pages++) {
      const sheets = bookSides(pages, sections);
      assert.strictEqual(sheets.length, pages + 1);
      sheets.forEach((s, k) => {
        assert.notStrictEqual(s.front.kind, 'left', 'a left page is never on a front');
        assert.notStrictEqual(s.back.kind, 'right', 'a right page is never on a back');
        if (s.back.kind === 'left') {
          assert.strictEqual(sheets[k + 1].front.kind, 'right');
          assert.strictEqual(sheets[k + 1].front.page, s.back.page);
        }
      });
      const all = sheets.flatMap((s) => [s.front, s.back]);
      assert.strictEqual(all.filter((x) => x.kind === 'left').length, pages);
      assert.strictEqual(all.filter((x) => x.kind === 'right').length, pages);
    }
  }
});

test('order: duplex, by hand with the backs reversed, and by hand with the backs in the same order', () => {
  const sheets = bookSides(4); // 5 sheets
  const show = (sides) => sides.map((s) => label(s.side) + (s.rotate ? '*' : '')).join(' ');
  assert.strictEqual(show(orderSides(sheets, cfg({ printer: 'Duplex' }))), 'T L1 R1 L2 R2 L3 R3 L4 R4 -');
  assert.strictEqual(show(orderSides(sheets, cfg({ printer: 'By hand', backOrder: 'Reverse' }))), 'T R1 R2 R3 R4 - L4 L3 L2 L1');
  assert.strictEqual(show(orderSides(sheets, cfg({ printer: 'By hand', backOrder: 'Same' }))), 'T R1 R2 R3 R4 L1 L2 L3 L4 -');
  assert.strictEqual(show(orderSides(sheets, cfg({ printer: 'By hand', backOrder: 'Reverse', rotateBacks: 'Yes' }))), 'T R1 R2 R3 R4 -* L4* L3* L2* L1*');
  for (const c of [cfg(), cfg({ printer: 'By hand' })]) assert.strictEqual(orderSides(sheets, c).length, 10); // 2N + 2 sides
});

test('settings: the pages in front of the flight pages', () => {
  assert.strictEqual(cfg().frontPages, 'title');
  assert.strictEqual(cfg({ frontPages: 'Records pages' }).frontPages, 'records');
  assert.strictEqual(cfg({ frontPages: 'Records pages and title page' }).frontPages, 'both');
  assert.strictEqual(cfg({ frontPages: 'None' }).frontPages, 'none');
  assert.strictEqual(cfg({ frontPages: 'nonsense' }).frontPages, 'title');
  assert.strictEqual(cfg({ frontPages: '' }).frontPages, 'title');
});

test('sections: what a printout is made of', () => {
  const sections = get('printSections_');
  const of = (frontPages, mode) => plain(sections(cfg({ frontPages }), mode));
  assert.deepStrictEqual(of('Title page'), ['title', 'flights']);
  assert.deepStrictEqual(of('Records pages'), ['records', 'summary', 'flights']);
  assert.deepStrictEqual(of('Records pages and title page'), ['title', 'records', 'summary', 'flights']);
  assert.deepStrictEqual(of('None'), ['flights']);
  // Stand alone: the same whatever the setting.
  for (const f of ['Title page', 'Records pages', 'Records pages and title page', 'None']) assert.deepStrictEqual(of(f, 'records'), ['records', 'summary']);
});

test('book: records pages are single sides, the summary is a spread', () => {
  const show = (sheets) => plain(sheets.map((s) => label(s.front) + ' ' + label(s.back)));
  // Records and summary alone: the summary's left page must land on a back.
  assert.deepStrictEqual(show(bookSides(0, ['records', 'summary'], { records: 3, summary: 1 })), ['P1 P2', 'P3 SL1', 'SR1 -']);
  assert.deepStrictEqual(show(bookSides(0, ['records', 'summary'], { records: 2, summary: 1 })), ['P1 P2', '- SL1', 'SR1 -']);
  // In front of the flight pages, with the title page too.
  assert.deepStrictEqual(show(bookSides(1, ['title', 'records', 'summary', 'flights'], { records: 2, summary: 1 })), ['T P1', 'P2 SL1', 'SR1 L1', 'R1 -']);
  assert.deepStrictEqual(show(bookSides(1, ['records', 'summary', 'flights'], { records: 2, summary: 1 })), ['P1 P2', '- SL1', 'SR1 L1', 'R1 -']); // L1 lands on a back, so no blank is needed before it
  // Before the records exist (counts 0) the sections that aren't there leave no trace.
  assert.deepStrictEqual(show(bookSides(2, ['records', 'summary', 'flights'], { records: 0, summary: 0 })), show(bookSides(2, ['flights'])));
  assert.deepStrictEqual(show(bookSides(2, ['title', 'records', 'summary', 'flights'], {})), show(bookSides(2)));
});

test('book: facing pages hold for every mix of sections and counts', () => {
  for (const sections of [['records', 'summary'], ['records', 'summary', 'flights'], ['title', 'records', 'summary', 'flights'], ['flights'], ['title']]) {
    for (const flights of [0, 1, 3]) {
      for (const records of [0, 1, 2, 5]) {
        for (const summary of [0, 1, 2]) {
          const sheets = bookSides(flights, sections, { records, summary });
          const all = sheets.flatMap((s) => [s.front, s.back]);
          const where = `${sections.join('+')}, ${flights} flight pages, ${records} records, ${summary} summary`;
          assert.strictEqual(all.length % 2, 0, where);
          sheets.forEach((s, k) => {
            assert.ok(!['left', 'summaryLeft'].includes(s.front.kind), `${where}: a left page on a front`);
            assert.ok(!['right', 'summaryRight'].includes(s.back.kind), `${where}: a right page on a back`);
            if (s.back.kind === 'left' || s.back.kind === 'summaryLeft') {
              const next = sheets[k + 1].front;
              assert.strictEqual(next.kind, s.back.kind === 'left' ? 'right' : 'summaryRight', where);
              assert.strictEqual(next.page, s.back.page, where);
            }
          });
          const count = (kind) => all.filter((x) => x.kind === kind).length;
          const has = (name) => sections.includes(name);
          assert.strictEqual(count('left'), has('flights') ? flights : 0, where);
          assert.strictEqual(count('records'), has('records') ? records : 0, where);
          assert.strictEqual(count('summaryRight'), has('summary') ? summary : 0, where);
        }
      }
    }
  }
});

test('instructions: the page ranges', () => {
  const i = get('printInstructions_');
  assert.match(i(cfg(), 5), /two-sided/);
  assert.match(i(cfg({ printer: 'By hand', backOrder: 'Reverse' }), 5), /pages 1 to 5.*pages 6 to 10 \(the backs, in reverse order\)/);
  assert.match(i(cfg({ printer: 'By hand', backOrder: 'Same' }), 5), /in the same order/);
});

test('no em dashes in the print code', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  for (const f of ['PrintFormats.js', 'PrintLogic.js']) {
    assert.ok(!fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8').includes('—'), f);
  }
});
