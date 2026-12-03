// Tests of the records pages' layout (src/PrintRecordsLayout.js): where blocks
// go on pages, and the summary pages. Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const layout = get('layoutRecords_');
const L = get('RECORDS_LAYOUT');
const plain = (x) => JSON.parse(JSON.stringify(x));

/** A block for the layout: the layout only reads what the measure returns. */
const block = (name, head, units, options) => Object.assign({ name, m: { head, units, foot: 0, splittable: true } }, options);
const measure = (b) => b.m;
const place = (blocks, height) => plain(layout(blocks, height, measure));

test('layout: no blocks, no pages', () => {
  assert.deepStrictEqual(place([], 500), []);
});

test('layout: blocks that fit share a page, with a gap between them', () => {
  const pages = place([block('a', 20, [10, 10]), block('b', 20, [30])], 500);
  assert.strictEqual(pages.length, 1);
  assert.deepStrictEqual(pages[0].items.map((i) => [i.block, i.from, i.to, i.y, i.height]), [[0, 0, 2, 0, 40], [1, 0, 1, 40 + L.gap, 50]]);
  assert.strictEqual(pages[0].overflow, false);
});

test('layout: a block that does not fit moves to the next page, and is not split when it cannot be', () => {
  const whole = { name: 'whole', m: { head: 20, units: [200], foot: 0, splittable: false } };
  const pages = place([block('a', 20, [250]), whole], 400);
  assert.deepStrictEqual(pages.map((p) => p.items.map((i) => i.block)), [[0], [1]]);
  // The same block, even when part of it would fit.
  const split = place([block('a', 20, [100]), { name: 'whole', m: { head: 20, units: [100, 100, 100], foot: 0, splittable: false } }], 400);
  assert.deepStrictEqual(split.map((p) => p.items.map((i) => [i.block, i.from, i.to])), [[[0, 0, 1]], [[1, 0, 1]]]);
});

test('layout: a table continues on the next page, with its header repeated, over two and three pages', () => {
  const rows = (n) => Array.from({ length: n }, () => 20);
  // Head 40, rows of 20: 10 rows fill 240, so a page of 240 holds 10 rows.
  const two = place([block('t', 40, rows(15))], 240);
  assert.deepStrictEqual(two.map((p) => p.items.map((i) => [i.from, i.to, i.continued, i.last])), [[[0, 10, false, false]], [[10, 15, true, true]]]);
  assert.strictEqual(two[1].items[0].height, 40 + 5 * 20);
  const three = place([block('t', 40, rows(25))], 240);
  assert.deepStrictEqual(three.map((p) => p.items.map((i) => [i.from, i.to])), [[[0, 10]], [[10, 20]], [[20, 25]]]);
  // The next block starts under the end of the table.
  const next = place([block('t', 40, rows(15)), block('u', 20, [20])], 240);
  assert.deepStrictEqual(next[1].items.map((i) => [i.block, i.y]), [[0, 0], [1, 140 + L.gap]]);
});

test('layout: a title bar never ends a page alone', () => {
  // Page of 100: the first block fills 70; the second needs 30 for its head and 20 for a row, so it moves.
  const pages = place([block('a', 20, [50]), block('b', 30, [20, 20])], 100);
  assert.deepStrictEqual(pages.map((p) => p.items.map((i) => [i.block, i.from, i.to])), [[[0, 0, 1]], [[1, 0, 2]]]);
  // A table starts on the first page when at least one row fits with its head.
  const start = place([block('a', 20, [20]), block('b', 30, [20, 20, 20])], 100);
  assert.deepStrictEqual(start.map((p) => p.items.map((i) => [i.block, i.from, i.to])), [[[0, 0, 1], [1, 0, 1]], [[1, 1, 3]]]);
});

test('layout: a block to keep together moves whole to the next page, unless it is taller than a page', () => {
  const keep = (name, head, units) => ({ name, m: { head, units, foot: 0, splittable: true, keep: true } });
  const pages = place([block('a', 20, [60]), keep('k', 20, [30, 30, 30])], 190); // 80 + gap + 110 does not fit in 190, 110 fits alone
  assert.deepStrictEqual(pages.map((p) => p.items.map((i) => [i.block, i.from, i.to])), [[[0, 0, 1]], [[1, 0, 3]]]);
  // Without the flag it would have started on the first page.
  assert.strictEqual(place([block('a', 20, [60]), block('k', 20, [30, 30, 30])], 190)[0].items.length, 2);
  // Taller than a page: split as usual.
  const tall = place([keep('k', 20, [100, 100, 100])], 250);
  assert.deepStrictEqual(tall.map((p) => p.items.map((i) => [i.from, i.to])), [[[0, 2]], [[2, 3]]]);
  // On an empty page it just starts there.
  assert.strictEqual(place([keep('k', 20, [30, 30])], 200).length, 1);
});

test('layout: the source line stays with the last unit', () => {
  const text = { name: 'text', m: { head: 20, units: [30, 30, 30], foot: 15, splittable: true } };
  // 20 + 90 = 110 fits in 115, but with the source line (125) it does not: the last paragraph moves with the line.
  const pages = place([text], 115);
  assert.deepStrictEqual(pages.map((p) => p.items.map((i) => [i.from, i.to, i.last, i.height])), [[[0, 2, false, 80]], [[2, 3, true, 65]]]);
  // It fits whole: one page, the line included.
  assert.deepStrictEqual(place([text], 125)[0].items.map((i) => [i.from, i.to, i.height]), [[0, 3, 125]]);
});

test('layout: a block with no rows is just its head; a block taller than a page is alone on an overflowing page', () => {
  const empty = place([block('a', 20, []), block('b', 20, [])], 100);
  assert.deepStrictEqual(empty.map((p) => p.items.map((i) => [i.block, i.from, i.to, i.last])), [[[0, 0, 0, true], [1, 0, 0, true]]]);
  const tall = place([block('a', 20, [10]), { name: 'x', m: { head: 20, units: [300], foot: 0, splittable: false } }, block('c', 20, [10])], 100);
  assert.deepStrictEqual(tall.map((p) => [p.items.map((i) => i.block), p.overflow]), [[[0], false], [[1], true], [[2], false]]);
});

test('layout: for any blocks, everything is placed once, in order, and fits', () => {
  let seed = 12345; // a small deterministic random generator
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 300; round++) {
    const pageHeight = 150 + random(400);
    const blocks = Array.from({ length: 1 + random(8) }, (_, i) => {
      const n = random(14);
      const splittable = random(3) > 0;
      return { name: 'b' + i, m: { head: 10 + random(40), units: Array.from({ length: n }, () => 5 + random(50)), foot: random(2) ? random(20) : 0, splittable, keep: random(2) === 0 } };
    });
    const pages = layout(blocks, pageHeight, measure);
    const where = `round ${round}, page ${pageHeight}`;
    const seen = blocks.map(() => []);
    let previous = -1;
    pages.forEach((page, p) => {
      assert.ok(page.items.length > 0, `${where}: empty page`);
      let bottom = -1;
      for (const item of page.items) {
        assert.ok(item.block >= previous, `${where}: order`);
        previous = item.block;
        seen[item.block].push(item);
        assert.ok(item.y >= bottom, `${where}: items overlap`);
        bottom = item.y + item.height;
        if (!page.overflow) assert.ok(bottom <= pageHeight + 1e-9, `${where}: page ${p} is too full (${bottom})`);
      }
    });
    blocks.forEach((b, i) => {
      const units = b.m.splittable ? b.m.units.length : 1;
      const items = seen[i];
      const whole = b.m.head + b.m.units.reduce((a, c) => a + c, 0) + b.m.foot;
      if (b.m.keep && whole <= pageHeight) assert.strictEqual(items.length, 1, `${where}: a block to keep together was split`);
      assert.ok(items.length > 0, `${where}: block ${i} missing`);
      assert.strictEqual(items[0].from, 0, where);
      items.forEach((item, k) => {
        if (k > 0) assert.strictEqual(item.from, items[k - 1].to, `${where}: units skipped or repeated`);
        assert.strictEqual(item.continued, k > 0, where);
        assert.strictEqual(item.last, k === items.length - 1, where);
        if (units > 0) assert.ok(item.to > item.from, `${where}: a part without a unit`);
      });
      assert.strictEqual(items[items.length - 1].to, units, where);
    });
  }
});

// ---------------------------------------------------------------------------
// With the real blocks and measures
// ---------------------------------------------------------------------------

const format = get('printFormat_')('ca');
const cfg = (raw) => get('printConfig_')(raw || {});
const widthOf = (text) => text.length * 4.4; // about Helvetica 9 pt

function recordsWith(extra) {
  return Object.assign({
    pilot: { surname: 'Pilot', givenNames: 'Ann' },
    addresses: [{ effectiveDate: '2026-03-01', address: '2 New Street', city: 'Newtown', province: 'BC', postalCode: 'V2B 2B2', country: 'Canada', cellPhone: '604 555 0133', email: 'a@example.com' }],
    logbooks: [], certifications: [], aircraftTypes: [],
  }, extra);
}

function planFor(records, raw) {
  const c = cfg(raw);
  return get('recordsPlan_')({ records, cfg: c, format, allEntries: [], previous: {} }, widthOf);
}

test('records layout: the usable page height', () => {
  const c = cfg();
  assert.ok(Math.abs(get('recordsPageHeight_')(format, c) - (612 - 2 * 8.5 * 72 / 25.4 - 14)) < 1e-9);
});

test('records layout: nothing recorded still fills a few pages, and nothing overflows', () => {
  const plan = planFor(recordsWith({}));
  assert.ok(plan.pages.length >= 2 && plan.pages.length <= 6, plan.pages.length + ' pages');
  assert.ok(plan.pages.every((p) => !p.overflow));
  assert.strictEqual(plan.counts.records, plan.pages.length);
  // The first block, the personal information, is first on page 1.
  assert.deepStrictEqual([plan.pages[0].items[0].block, plan.pages[0].items[0].y], [0, 0]);
});

test('records layout: many records split the tables over pages, and every record is placed once', () => {
  const certifications = [];
  for (let i = 0; i < 70; i++) certifications.push({ kind: 'Rating', type: 'Rating ' + i, category: 'Aeroplane', date: '2026-01-01' });
  const aircraftTypes = Array.from({ length: 45 }, (_, i) => ({ typeDesignator: 'T' + i, makeModel: 'Model ' + i }));
  const plan = planFor(recordsWith({ certifications, aircraftTypes }));
  assert.ok(plan.pages.every((p) => !p.overflow));
  const index = (title) => plan.blocks.findIndex((b) => b.title === title);
  for (const [title, records] of [['Ratings Record', 70], ['Aircraft Flown Record', 45]]) {
    const items = plan.pages.flatMap((p) => p.items).filter((i) => i.block === index(title));
    assert.ok(items.length >= 2, `${title} is split`);
    assert.strictEqual(items[items.length - 1].to, records + 2, `${title}: every row and the two empty rows`);
    assert.ok(items.slice(1).every((i) => i.continued));
  }
  // The unsplittable blocks are whole.
  for (const title of ['Personal Information', 'Air Exercises: Fixed Wings', 'Recency Requirements: Flight Review, CAR 401.05 (1)(b)']) {
    const items = plan.pages.flatMap((p) => p.items).filter((i) => i.block === index(title));
    assert.deepStrictEqual([items.length, items[0].from, items[0].to], [1, 0, 1], title);
  }
});

test('records layout: more rows per page and a smaller margin do not change the rules', () => {
  const a = planFor(recordsWith({}), { marginTopBottom: 0, marginSide: 0 });
  const b = planFor(recordsWith({}), { marginTopBottom: 40 });
  assert.ok(a.pages.length <= b.pages.length);
  assert.ok([a, b].every((plan) => plan.pages.every((p) => !p.overflow)));
});

test('records layout: the reference texts fit on a page each', () => {
  const plan = planFor(recordsWith({}));
  const text = (title) => plan.pages.flatMap((p) => p.items).filter((i) => i.block === plan.blocks.findIndex((b) => b.title === title));
  assert.strictEqual(text('Personal Logs: CARs 401.08').length, 1);
  assert.strictEqual(text('Air Time and Flight Time').length, 1);
});

test('summary pages: previous totals, the years and the grand total, rows per page rows to a page', () => {
  const entries = (n) => Array.from({ length: n }, (_, i) => ({ row: i + 2, date: (2000 + i) + '-06-01', values: { total: 1 } }));
  const pagesFor = (years, rowsPerPage) => get('summaryPages_')(get('summaryRows_')(entries(years), {}, format), cfg({ rowsPerPage }));
  const three = plain(pagesFor(3, 22));
  assert.strictEqual(three.length, 1);
  assert.deepStrictEqual(three[0].rows.map((r) => r.kind), ['previous', 'year', 'year', 'year', 'grand']);
  assert.strictEqual(three[0].number, 1);
  // 21 years: 23 rows, so two pages; the grand total is on the last one.
  const many = plain(pagesFor(21, 22));
  assert.deepStrictEqual(many.map((p) => p.rows.length), [22, 1]);
  assert.strictEqual(many[1].rows[0].kind, 'grand');
  assert.deepStrictEqual(many.map((p) => p.number), [1, 2]);
  // No flights at all: the previous totals and the grand total.
  assert.deepStrictEqual(plain(get('summaryPages_')(get('summaryRows_')([], {}, format), cfg())[0].rows.map((r) => r.kind)), ['previous', 'grand']);
});

test('records plan: the counts the book needs', () => {
  const plan = planFor(recordsWith({}));
  assert.deepStrictEqual(plain(plan.counts), { records: plan.pages.length, summary: 1 });
  const sheets = get('bookSides_')(2, get('printSections_')(cfg({ frontPages: 'Records pages' }), 'full'), plan.counts);
  const kinds = sheets.flatMap((s) => [s.front.kind, s.back.kind]);
  assert.strictEqual(kinds.filter((k) => k === 'records').length, plan.pages.length);
  assert.strictEqual(kinds.filter((k) => k === 'summaryLeft').length, 1);
  assert.strictEqual(kinds.filter((k) => k === 'left').length, 2);
});

test('no em dashes in the layout code', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  assert.ok(!fs.readFileSync(path.join(__dirname, '..', 'src', 'PrintRecordsLayout.js'), 'utf8').includes('—'));
});
