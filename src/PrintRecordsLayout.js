/**
 * PDF printout, phase 2: where the records go on the pages. Puts the blocks
 * of PrintRecords.js on single pages one after the other, and the rows of the
 * yearly summary on summary spreads. No Google calls and no drawing: text is
 * measured through a function the caller passes in, so this is tested in Node
 * (tests/print-records-layout.test.js). Drawing is PrintDraw.js. Plan:
 * docs/developer/print-records.md.
 *
 * Heights are in points (1/72 inch). A page is filled from the top; between
 * two blocks on a page there is a gap.
 *
 * This file only defines functions and plain constants; nothing runs at load time.
 */

/** The measures of the records pages. The drawing code uses the same numbers. */
const RECORDS_LAYOUT = {
  gap: 10, // between two blocks
  titleBar: 15, // the blue bar with the title of a block
  afterTitle: 4, // below the bar
  tableHeader: 24, // the header row of a table (labels may wrap onto two lines)
  rowHeight: 15, // a record row
  emptyRowHeight: 19, // an empty row, with room to write in
  fieldRow: 22, // a label and value pair; two pairs per row
  noteHeight: 16, // the note under the personal information fields
  boxLead: 12, // the sentence at the top of a sign-off box
  boxFill: 22, // the line for the permit or licence in a flight review box
  boxLine: 17, // a label and value line in a sign-off box
  boxSignature: 24, // the signature line
  boxPadding: 8,
  boxesPerRow: 2,
  listRow: 13, // one item of a list
  textSize: 9, // font size of a text block
  textLine: 11, // line height of a text block
  paragraphGap: 4,
  indent: 16, // indent of a paragraph with indent 1
  referenceLine: 13, // the reference line under the title of a text block
  creditLine: 13, // the source line under a text block
  keepTableRows: 14, // a table with this many rows or fewer (empty rows included) is not split over two pages
};

// ---------------------------------------------------------------------------
// Measuring
// ---------------------------------------------------------------------------

/** The height of one sign-off box: the sentence, the permit or licence line (flight review only), the lines and the signature. */
function recordsBoxHeight_(box) {
  const L = RECORDS_LAYOUT;
  return L.boxPadding + L.boxLead + (box.fill === null ? 0 : L.boxFill) + box.lines.length * L.boxLine + L.boxSignature;
}

/**
 * Returns a function that measures a block: how much of a page it needs. The
 * result is { head, units, foot, splittable, keep }: the title bar (and a table's
 * header row, and a text block's reference line) that is repeated when the
 * block continues on the next page; the heights of the units that can be
 * placed one after the other (table rows, paragraphs); and the source line
 * after the last unit. A block that can't be split (fields, sign-off boxes, a
 * list) is one unit. `keep` says a splittable block should move to the next
 * page whole when it doesn't fit where it is, as long as it fits on a page by
 * itself: the reference texts and the small tables.
 *
 * @param {function(string): number} widthOf Width of a text at the text size (RECORDS_LAYOUT.textSize).
 * @param {number} width The width of the blocks.
 * @return {function(Object): {head: number, units: number[], foot: number, splittable: boolean, keep: boolean}}
 */
function recordsMeasure_(widthOf, width) {
  const L = RECORDS_LAYOUT;
  const bar = L.titleBar + L.afterTitle;
  return function (block) {
    switch (block.kind) {
      case 'fields': {
        const rows = Math.ceil(block.fields.length / 2);
        return { head: bar, units: [rows * L.fieldRow + (block.note ? L.noteHeight : 0)], foot: 0, splittable: false, keep: false };
      }
      case 'table': {
        const units = block.rows.map(function () { return L.rowHeight; });
        for (let i = 0; i < block.emptyRows; i++) units.push(L.emptyRowHeight);
        return { head: bar + L.tableHeader, units: units, foot: 0, splittable: true, keep: units.length <= L.keepTableRows };
      }
      case 'signoff': {
        const rows = Math.ceil(block.boxes.length / L.boxesPerRow);
        const tallest = block.boxes.reduce(function (max, b) { return Math.max(max, recordsBoxHeight_(b)); }, 0);
        return { head: bar, units: [rows * (tallest + L.boxPadding)], foot: 0, splittable: false, keep: false };
      }
      case 'list': {
        return { head: bar, units: [Math.ceil(block.items.length / block.columns) * L.listRow], foot: 0, splittable: false, keep: false };
      }
      case 'text': {
        const units = block.paragraphs.map(function (p) {
          const lines = wrapText_(p.text, widthOf, width - p.indent * L.indent).length;
          return lines * L.textLine + L.paragraphGap;
        });
        return { head: bar + (block.reference ? L.referenceLine : 0), units: units, foot: block.credit ? L.creditLine : 0, splittable: true, keep: true };
      }
      default:
        throw new Error('Unknown block kind: ' + block.kind);
    }
  };
}

/**
 * The widths of a table block's columns: the weights, scaled to fill the width.
 *
 * @param {{weight: number}[]} columns
 * @param {number} width
 * @return {number[]}
 */
function recordsColumnWidths_(columns, width) {
  const total = columns.reduce(function (sum, c) { return sum + c.weight; }, 0);
  return columns.map(function (c) { return width * c.weight / total; });
}

/** The height available for blocks on a records page: the page minus the top and bottom margins and the page strip. */
function recordsPageHeight_(format, cfg) {
  return format.pageSize[1] - cfg.marginTop - cfg.marginBottom - format.layout.stripHeight;
}

// ---------------------------------------------------------------------------
// Placing the blocks
// ---------------------------------------------------------------------------

/**
 * Places the blocks on pages, top down, in order. A block that does not fit
 * on the rest of a page moves to the next page, unless it can be split: a
 * table or a text then continues on the next page with its title (and a
 * table's header) repeated. Rules: a title bar never ends a page alone (at
 * least one unit follows it), a source line never stands alone (it stays with
 * the last unit), and the blocks that can't be split are never split. A block
 * taller than a page is put alone on a page, which is marked `overflow`. A
 * block with `keep` that fits on a page by itself is not split either: it
 * moves whole to the next page.
 *
 * @param {Object[]} blocks From recordsBlocks_.
 * @param {number} pageHeight From recordsPageHeight_.
 * @param {function(Object): Object} measure From recordsMeasure_ (or anything
 *     that returns { head, units, foot, splittable } for a block).
 * @return {{items: {block: number, from: number, to: number, continued: boolean, last: boolean, y: number, height: number}[], overflow: boolean}[]}
 *     Pages. An item is a block, or the part of it from unit `from` up to (not
 *     including) `to`, at distance `y` from the top of the content area.
 */
function layoutRecords_(blocks, pageHeight, measure) {
  const L = RECORDS_LAYOUT;
  const pages = [];
  let page = null;
  let y = 0;
  const startPage = function () {
    page = { items: [], overflow: false };
    pages.push(page);
    y = 0;
  };

  blocks.forEach(function (block, index) {
    const m = measure(block);
    // A block that can't be split is one unit.
    const units = m.splittable ? m.units : [m.units.reduce(function (a, b) { return a + b; }, 0)];
    const n = units.length;
    // The height of units from..to, with the head, and the source line when the block ends.
    const heightOf = function (from, to) {
      let h = m.head;
      for (let i = from; i < to; i++) h += units[i];
      return to === n ? h + m.foot : h;
    };
    // A block to keep together that doesn't fit on the rest of the page, but would on a page of its own, starts a new page.
    if (m.keep && page && page.items.length && y + L.gap + heightOf(0, n) > pageHeight && heightOf(0, n) <= pageHeight) startPage();
    let from = 0;
    for (;;) {
      const gap = page && page.items.length ? L.gap : 0;
      const fits = function (t) { return y + gap + heightOf(from, t) <= pageHeight; };
      // At least one unit goes here, as many more as fit. When even one does not fit on a page that
      // already has something on it, start a new page and try again.
      let to = n === 0 ? 0 : from + 1;
      if (page && page.items.length && !fits(to)) {
        startPage();
        continue;
      }
      if (!page) startPage();
      while (to < n && fits(to + 1)) to++;
      const top = page.items.length ? y + gap : 0;
      const height = heightOf(from, to);
      if (top + height > pageHeight) page.overflow = true; // taller than an empty page
      page.items.push({ block: index, from: from, to: to, continued: from > 0, last: to === n, y: top, height: height });
      y = top + height;
      from = to;
      if (from >= n) break;
      startPage();
    }
  });
  return pages;
}

// ---------------------------------------------------------------------------
// The yearly summary
// ---------------------------------------------------------------------------

/**
 * Splits the summary rows over summary spreads, `rowsPerPage` rows to a
 * spread (the same number as a logbook page): the previous logbook totals
 * first, then the years, then the grand total, which ends up on the last page.
 *
 * @param {{previous: Object, years: Object[], grand: Object}} summary From summaryRows_.
 * @param {Object} cfg From printConfig_ (`rowsPerPage`).
 * @return {{number: number, rows: {kind: string, label: string, values: Object}[]}[]} Pages, numbered from 1.
 */
function summaryPages_(summary, cfg) {
  const rows = [{ kind: 'previous', label: summary.previous.label, values: summary.previous.values }]
    .concat(summary.years.map(function (y) { return { kind: 'year', label: y.label, values: y.values }; }))
    .concat([{ kind: 'grand', label: summary.grand.label, values: summary.grand.values }]);
  const pages = [];
  for (let start = 0; start < rows.length; start += cfg.rowsPerPage) {
    pages.push({ number: pages.length + 1, rows: rows.slice(start, start + cfg.rowsPerPage) });
  }
  return pages;
}

/**
 * Everything the records pages need, worked out from what Print.js read: the
 * blocks and where they go, and the summary and its pages. `counts` is what
 * bookSides_ needs to arrange the sheets.
 *
 * @param {{records: Object, allEntries: Object[], previous: Object, format: Object, cfg: Object}} data From printReadSheet_.
 * @param {function(string): number} widthOf Width of a text at the records text size.
 * @return {{blocks: Object[], pages: Object[], summary: Object, summaryPages: Object[], counts: {records: number, summary: number}}}
 */
function recordsPlan_(data, widthOf) {
  const blocks = recordsBlocks_(data.records, data.cfg);
  const pages = layoutRecords_(blocks, recordsPageHeight_(data.format, data.cfg), recordsMeasure_(widthOf, printableWidth_(data.format, data.cfg)));
  const summary = summaryRows_(data.allEntries, data.previous, data.format);
  const summaryPages = summaryPages_(summary, data.cfg);
  return { blocks: blocks, pages: pages, summary: summary, summaryPages: summaryPages, counts: { records: pages.length, summary: summaryPages.length } };
}
