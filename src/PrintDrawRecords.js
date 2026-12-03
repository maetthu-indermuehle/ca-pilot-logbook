/**
 * PDF printout, phase 2: drawing the records pages and the yearly summary
 * with pdf-lib. The blocks come from PrintRecords.js, their places on the
 * pages from PrintRecordsLayout.js, and the helpers (text, lines, fitting) from
 * PrintDraw.js. The measures are the constants of RECORDS_LAYOUT, which the
 * layout used to decide what fits, so a block is drawn exactly as high as it
 * was measured. No Google calls. Plan: docs/developer/print-records.md.
 *
 * Coordinates are in points from the bottom-left corner of the page. A chunk
 * of a block (a block, or the part of a long table that fits on this page) is
 * drawn from its top edge down.
 */

/** Width of a text at the records text size, for measuring and wrapping text blocks. */
function recordsWidthOf_(fonts) {
  return function (text) { return textWidth_(fonts.regular, text, RECORDS_LAYOUT.textSize); };
}

// ---------------------------------------------------------------------------
// The blocks
// ---------------------------------------------------------------------------

/** The title bar of a block. Returns the y below it, where the body starts. */
function drawBlockTitle_(page, fonts, x, top, width, title, continued) {
  const L = RECORDS_LAYOUT;
  drawRect_(page, x, top - L.titleBar, width, L.titleBar, PRINT_COLORS.blueLight, PRINT_COLORS.black, 0.9);
  drawFitted_(page, continued ? title + '  (continued)' : title, x + 2, top - L.titleBar + 4.6, width - 4, fonts.bold, 8.5, 'l', PRINT_COLORS.blueDark);
  return top - L.titleBar - L.afterTitle;
}

/** Label and value pairs in two columns, each value on a line with its label under it, like a form. */
function drawFieldsChunk_(page, fonts, x, y, width, block) {
  const L = RECORDS_LAYOUT;
  const half = width / 2;
  block.fields.forEach(function (field, i) {
    const column = i % 2;
    const top = y - Math.floor(i / 2) * L.fieldRow;
    const left = x + column * half + (column ? 12 : 0);
    const w = half - 12;
    drawFitted_(page, field.value, left, top - 12, w, fonts.regular, 9, 'l');
    drawLine_(page, left + 2, top - 14, left + w, top - 14, 0.5);
    drawText_(page, field.label, left + 2, top - 21, fonts.regular, 6.2, PRINT_COLORS.text);
  });
  if (block.note) {
    const noteTop = y - Math.ceil(block.fields.length / 2) * L.fieldRow;
    drawText_(page, block.note, x + 2, noteTop - 11, fonts.regular, 7.2, PRINT_COLORS.text);
  }
}

/**
 * The part of a table block from unit `from` to `to`: a header row, then the
 * records, then the empty rows (units after the records), in a grid.
 */
function drawTableChunk_(page, fonts, x, y, width, block, item) {
  const L = RECORDS_LAYOUT;
  const xs = [x];
  recordsColumnWidths_(block.columns, width).forEach(function (w) { xs.push(xs[xs.length - 1] + w); });
  const top = y;
  drawRect_(page, x, top - L.tableHeader, width, L.tableHeader, PRINT_COLORS.blueFaint);
  block.columns.forEach(function (c, i) {
    drawWrapped_(page, c.label, xs[i], top - L.tableHeader, xs[i + 1] - xs[i], L.tableHeader, fonts.bold);
  });
  let rowTop = top - L.tableHeader;
  for (let u = item.from; u < item.to; u++) {
    const record = u < block.rows.length;
    const h = record ? L.rowHeight : L.emptyRowHeight;
    drawLine_(page, x, rowTop, x + width, rowTop, 0.4);
    if (record) {
      block.rows[u].forEach(function (text, i) {
        drawFitted_(page, text, xs[i], rowTop - h / 2 - 2.6, xs[i + 1] - xs[i], fonts.regular, 7.6, block.columns[i].align);
      });
    }
    rowTop -= h;
  }
  xs.forEach(function (cx, i) {
    const heavy = i === 0 || i === xs.length - 1;
    drawLine_(page, cx, top, cx, rowTop, heavy ? 0.9 : 0.4);
  });
  drawLine_(page, x, top, x + width, top, 0.9);
  drawLine_(page, x, rowTop, x + width, rowTop, 0.9);
}

/**
 * The boxes of a sign-off block, two to a row: the sentence, the permit or
 * licence line (flight review), the lines with what is recorded (or empty to
 * write in) and the signature line. A recorded box shows "Signed on paper" on
 * its signature line.
 */
function drawSignoffChunk_(page, fonts, x, y, width, block) {
  const L = RECORDS_LAYOUT;
  const gap = 10;
  const boxWidth = (width - (L.boxesPerRow - 1) * gap) / L.boxesPerRow;
  const tallest = block.boxes.reduce(function (max, b) { return Math.max(max, recordsBoxHeight_(b)); }, 0);
  const labelsOf = function (box) { return box.lines.map(function (l) { return l.label; }).concat([box.signatureLabel]); };
  block.boxes.forEach(function (box, i) {
    const bx = x + (i % L.boxesPerRow) * (boxWidth + gap);
    const by = y - Math.floor(i / L.boxesPerRow) * (tallest + L.boxPadding);
    const left = bx + 8;
    const right = bx + boxWidth - 8;
    const labelWidth = Math.max.apply(null, labelsOf(box).map(function (l) { return textWidth_(fonts.regular, l, 7); })) + 6;
    drawRect_(page, bx, by - tallest, boxWidth, tallest, null, PRINT_COLORS.black, 0.9);
    let c = by - L.boxPadding / 2;
    drawFitted_(page, box.lead, bx + 4, c - 9, boxWidth - 8, fonts.regular, 7.5, 'l');
    c -= L.boxLead;
    if (box.fill !== null) {
      drawFitted_(page, box.fill, left - 2, c - 11, right - left + 2, fonts.regular, 8.5, 'l');
      drawLine_(page, left, c - 13, right, c - 13, 0.5);
      drawText_(page, box.tail, left, c - 20.5, fonts.regular, 6.2, PRINT_COLORS.text);
      c -= L.boxFill;
    }
    const field = function (label, value) {
      drawText_(page, label, left, c - 11, fonts.regular, 7, PRINT_COLORS.text);
      drawFitted_(page, value, left + labelWidth - 2, c - 11, right - left - labelWidth + 2, fonts.regular, 8.5, 'l');
      drawLine_(page, left + labelWidth, c - 13, right, c - 13, 0.5);
    };
    box.lines.forEach(function (line) { field(line.label, line.value); c -= L.boxLine; });
    drawText_(page, box.signatureLabel, left, c - 15, fonts.regular, 7, PRINT_COLORS.text);
    drawFitted_(page, box.signature, left + labelWidth - 2, c - 14.5, right - left - labelWidth + 2, fonts.regular, 8, 'l');
    drawLine_(page, left + labelWidth, c - 17, right, c - 17, 0.5);
  });
}

/** A short list in columns, filled column by column (1 to 15 on the left, 16 to 30 on the right). */
function drawListChunk_(page, fonts, x, y, width, block) {
  const L = RECORDS_LAYOUT;
  const rows = Math.ceil(block.items.length / block.columns);
  const columnWidth = width / block.columns;
  block.items.forEach(function (item, i) {
    drawFitted_(page, item, x + Math.floor(i / rows) * columnWidth, y - (i % rows + 1) * L.listRow + 3.5, columnWidth, fonts.regular, 8, 'l');
  });
}

/**
 * The paragraphs from `item.from` to `item.to` of a text block, wrapped to the
 * same width the layout measured them at, then the source line when this is
 * the last part. The reference line (if any) is drawn under the title on every part.
 */
function drawTextChunk_(page, fonts, x, y, width, block, item, widthOf) {
  const L = RECORDS_LAYOUT;
  let cy = y;
  if (block.reference) {
    drawText_(page, block.reference, x, cy - 9.5, fonts.bold, 7.5, PRINT_COLORS.blueDark);
    cy -= L.referenceLine;
  }
  for (let u = item.from; u < item.to; u++) {
    const paragraph = block.paragraphs[u];
    const left = x + paragraph.indent * L.indent;
    wrapText_(paragraph.text, widthOf, width - paragraph.indent * L.indent).forEach(function (line) {
      drawText_(page, line, left, cy - 8.5, fonts.regular, L.textSize);
      cy -= L.textLine;
    });
    cy -= L.paragraphGap;
  }
  if (item.last && block.credit) drawText_(page, block.credit, x, cy - 8.5, fonts.regular, 6.8, PRINT_COLORS.text);
}

// ---------------------------------------------------------------------------
// The pages
// ---------------------------------------------------------------------------

/**
 * Draws one records page: the page strip and the blocks the layout put on it.
 *
 * @param {Object} page The pdf-lib page.
 * @param {Object} format From printFormat_.
 * @param {Object} cfg From printConfig_.
 * @param {{blocks: Object[], pages: Object[]}} plan From recordsPlan_.
 * @param {number} pageIndex Index in plan.pages.
 * @param {string} face 'front' (binding margin on the left) or 'back' (on the right).
 * @param {string} name The pilot's name for the page strip, or ''.
 */
function renderRecordsPage_(page, fonts, format, cfg, plan, pageIndex, face, name) {
  const x = face === 'front' ? cfg.marginSide + cfg.marginBinding : cfg.marginSide;
  const width = printableWidth_(format, cfg);
  const yTop = format.pageSize[1] - cfg.marginTop;
  const widthOf = recordsWidthOf_(fonts);
  drawPageStrip_(page, fonts, x, x + width, yTop - 8, 'RECORDS   PAGE ' + (pageIndex + 1), name);
  const contentTop = yTop - format.layout.stripHeight;
  plan.pages[pageIndex].items.forEach(function (item) {
    const block = plan.blocks[item.block];
    const body = drawBlockTitle_(page, fonts, x, contentTop - item.y, width, block.title, item.continued);
    switch (block.kind) {
      case 'fields': drawFieldsChunk_(page, fonts, x, body, width, block); break;
      case 'table': drawTableChunk_(page, fonts, x, body, width, block, item); break;
      case 'signoff': drawSignoffChunk_(page, fonts, x, body, width, block); break;
      case 'list': drawListChunk_(page, fonts, x, body, width, block); break;
      case 'text': drawTextChunk_(page, fonts, x, body, width, block, item, widthOf); break;
      default: throw new Error('Unknown block kind: ' + block.kind);
    }
  });
}

/**
 * Draws one side of a yearly summary spread, like a logbook page: the header
 * of the flight pages, a grid, and one row per summary row (the previous
 * logbook totals, the years, and the grand total on a blue fill in the last
 * row). Unused rows are struck through.
 *
 * @param {Object} summaryPage One of plan.summaryPages.
 * @param {string} which 'left' or 'right'.
 */
function renderSummaryPage_(page, fonts, format, cfg, summaryPage, which) {
  const sformat = summaryFormat_(format);
  const formatPage = sformat.pages[which === 'left' ? 0 : 1];
  const layout = format.layout;
  const columns = formatPage.columns;
  const x0 = which === 'left' ? cfg.marginSide : cfg.marginSide + cfg.marginBinding;
  const xs = [x0];
  columnWidths_(columns, printableWidth_(format, cfg)).forEach(function (w) { xs.push(xs[xs.length - 1] + w); });
  const rowHeight = rowHeight_(format, cfg);
  const yTop = format.pageSize[1] - cfg.marginTop;

  drawPageStrip_(page, fonts, x0, xs[xs.length - 1], yTop - 8, 'SUMMARY   PAGE ' + summaryPage.number + '  -  ' + formatPage.stripLabel, 'All flights');
  const headerTop = yTop - layout.stripHeight;
  drawHeader_(page, fonts, columns, formatPage.groups, xs, headerTop, layout.headerHeight);
  const gridTop = headerTop - layout.headerHeight;
  // The grand total is in the last row of the grid, like the paper summary; the rows between are struck through.
  const slotOf = function (row, i) { return row.kind === 'grand' ? cfg.rowsPerPage - 1 : i; };
  const rowAt = {};
  summaryPage.rows.forEach(function (row, i) { rowAt[slotOf(row, i)] = row; });
  // The fills first, so the grid lines are drawn over them.
  Object.keys(rowAt).forEach(function (slot) {
    const row = rowAt[slot];
    const fill = row.kind === 'grand' ? PRINT_COLORS.blueLight : row.kind === 'previous' ? PRINT_COLORS.blueFaint : null;
    if (fill) drawRect_(page, xs[0], gridTop - (Number(slot) + 1) * rowHeight, xs[xs.length - 1] - xs[0], rowHeight, fill);
  });
  drawGrid_(page, xs, gridTop, cfg.rowsPerPage, rowHeight, formatPage.strongLines);

  for (let r = 0; r < cfg.rowsPerPage; r++) {
    const middle = gridTop - r * rowHeight - rowHeight / 2;
    const row = rowAt[r];
    if (!row) {
      drawLine_(page, xs[0] + 3, middle, xs[xs.length - 1] - 3, middle, 1.0, PRINT_COLORS.strike);
      continue;
    }
    const font = row.kind === 'year' ? fonts.regular : fonts.bold;
    columns.forEach(function (c, i) {
      const text = c.kind === 'num' ? fmtValue_(printColumnTotal_(c, row.values), c.format) : row.label;
      drawFitted_(page, text, xs[i], middle - 2.6, xs[i + 1] - xs[i], font, 7.6, c.kind === 'num' ? 'c' : 'l');
    });
  }
}
