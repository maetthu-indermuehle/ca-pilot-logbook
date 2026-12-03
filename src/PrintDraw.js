/**
 * PDF printout: drawing, with pdf-lib (src/vendor/pdf-lib.min.js). Ported from
 * the old Python/reportlab engine, which draws at exact coordinates; its
 * numbers carry over. Everything here is driven by the print format
 * (PrintFormats.js) and the pages worked out by PrintLogic.js; no Google
 * calls, so it also runs in Node (tests/print-draw.test.js).
 *
 * Coordinates are in points (1/72 inch) from the bottom-left corner of the
 * page, y growing upwards. Names ending in `_` are private, like everywhere
 * in this project. PDFLib is the global that pdf-lib's file defines; it is
 * only used inside functions, so load order doesn't matter.
 *
 * Fonts are the standard Helvetica and Helvetica-Bold: `fonts` is
 * { regular, bold }, embedded once per document by the caller. They only have
 * Western European characters, so every text goes through pdfSafeText_ first.
 */

const PRINT_COLORS = {
  blueDark: '#2F4E86', // header text, strip, grand total
  blueLight: '#DCE5F3', // header fill, "to date" row
  blueFaint: '#F1F5FB', // table headers on the records pages
  text: '#555555', // small labels
  strike: '#8C8C8C', // line through an empty row
  grey: '#9A9A9A', // dash for an empty total
  black: '#000000',
};

// ---------------------------------------------------------------------------
// Basic drawing
// ---------------------------------------------------------------------------

function printColor_(hex) {
  const n = parseInt(hex.slice(1), 16);
  return PDFLib.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255);
}

/** Draws text with its baseline starting at (x, y); `rotate` turns it counter-clockwise (degrees) around that point. */
function drawText_(page, text, x, y, font, size, color, rotate) {
  const options = { x: x, y: y, size: size, font: font, color: printColor_(color || PRINT_COLORS.black) };
  if (rotate) options.rotate = PDFLib.degrees(rotate);
  page.drawText(pdfSafeText_(text), options);
}

function drawLine_(page, x0, y0, x1, y1, width, color) {
  page.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: width, color: printColor_(color || PRINT_COLORS.black) });
}

/** A rectangle with an optional fill and an optional border. */
function drawRect_(page, x, y, width, height, fill, border, borderWidth) {
  const options = { x: x, y: y, width: width, height: height };
  if (fill) options.color = printColor_(fill);
  if (border) { options.borderColor = printColor_(border); options.borderWidth = borderWidth; }
  page.drawRectangle(options);
}

/** Width of a text in a font and size. */
function textWidth_(font, text, size) {
  return font.widthOfTextAtSize(pdfSafeText_(text), size);
}

/** The largest size, from `size` down to `minSize` in steps of 0.25, at which the text fits `maxWidth`. */
function fitSize_(font, text, size, maxWidth, minSize) {
  const min = minSize || 5;
  while (size > min && textWidth_(font, text, size) > maxWidth) size -= 0.25;
  return size;
}

/**
 * Text inside a cell of width `w` starting at `x`: shrunk down to a minimum
 * size to fit, and cut with "..." when it still doesn't.
 *
 * @param {string} align 'l', 'c' or 'r'.
 */
function drawFitted_(page, text, x, y, w, font, size, align, color) {
  if (!text) return;
  let t = pdfSafeText_(text);
  const pad = 2;
  const s = fitSize_(font, t, size, w - 2 * pad);
  while (textWidth_(font, t, s) > w - 2 * pad && t.length > 1) {
    t = t.length > 2 ? t.slice(0, -2) + '…' : t.slice(0, -1);
  }
  const tw = textWidth_(font, t, s);
  const tx = align === 'l' ? x + pad : align === 'r' ? x + w - pad - tw : x + (w - tw) / 2;
  drawText_(page, t, tx, y, font, s, color);
}

/**
 * A label turned 90 degrees, at the bottom of a cell of height h and centred on
 * x = cx. A label too long for one line wraps onto two at the most balanced space.
 */
function drawRotated_(page, text, cx, y0, h, font) {
  let lines = [pdfSafeText_(text)];
  let size = 6.2;
  if (textWidth_(font, lines[0], size) > h - 6 && lines[0].indexOf(' ') > 0) {
    const words = lines[0].split(' ');
    let best = null;
    for (let k = 1; k < words.length; k++) {
      const a = words.slice(0, k).join(' ');
      const b = words.slice(k).join(' ');
      const widest = Math.max(textWidth_(font, a, 5.6), textWidth_(font, b, 5.6));
      if (!best || widest < best.widest) best = { widest: widest, lines: [a, b] };
    }
    lines = best.lines;
    size = 5.6;
  }
  const fitted = Math.min.apply(null, [size].concat(lines.map(function (t) { return fitSize_(font, t, size, h - 6, 4.5); })));
  const lineHeight = fitted + 1.2;
  lines.forEach(function (t, k) {
    const x = cx + fitted * 0.35 + (k - (lines.length - 1) / 2) * lineHeight;
    drawText_(page, t, x, y0 + 4, font, fitted, PRINT_COLORS.black, 90);
  });
}

/** A centred label that wraps onto as many lines as it needs, for the text column headers. */
function drawWrapped_(page, text, x, y, w, h, font) {
  const words = pdfSafeText_(text).replace(/,/g, ', ').split(/\s+/).filter(String);
  if (!words.length) return;
  const longest = words.reduce(function (a, b) { return textWidth_(font, b, 6) > textWidth_(font, a, 6) ? b : a; });
  const size = fitSize_(font, longest, 6, w - 5, 4.5);
  const lines = wrapText_(words.join(' '), function (t) { return textWidth_(font, t, size); }, w - 4);
  const lineHeight = size + 1.4;
  const top = y + h / 2 + lineHeight * lines.length / 2 - size * 0.8;
  lines.forEach(function (line, i) {
    drawText_(page, line, x + (w - textWidth_(font, line, size)) / 2, top - i * lineHeight, font, size);
  });
}

// ---------------------------------------------------------------------------
// The parts of a logbook page
// ---------------------------------------------------------------------------

/** The line above the table: the page and its side on the left, the dates on the right. */
function drawPageStrip_(page, fonts, x0, x1, y, leftText, rightText) {
  drawText_(page, leftText, x0, y, fonts.bold, 7.5, PRINT_COLORS.blueDark);
  drawText_(page, rightText, x1 - textWidth_(fonts.regular, rightText, 7), y, fonts.regular, 7, PRINT_COLORS.blueDark);
}

/**
 * The header: fill, the labels of the text columns, the group titles, the
 * second-row titles (Day, Night) and the rotated labels of the number
 * columns, then the lines. Inner lines of a group start below its title.
 *
 * @param {number[]} xs Left edges of the columns, plus the right edge of the last.
 * @param {number} top Top edge of the header.
 */
function drawHeader_(page, fonts, columns, groups, xs, top, height) {
  const tier1 = 13; // group titles
  const tier2 = 11; // Day, Night
  const bottom = top - height;
  drawRect_(page, xs[0], bottom, xs[xs.length - 1] - xs[0], height, PRINT_COLORS.blueLight);

  const grouped = {};
  groups.forEach(function (g) { for (let i = g.from; i < g.from + g.count; i++) grouped[i] = true; });
  columns.forEach(function (c, i) {
    const w = xs[i + 1] - xs[i];
    if (c.kind === 'text') drawWrapped_(page, c.label, xs[i], bottom, w, height, fonts.bold);
    else if (!grouped[i]) drawRotated_(page, c.label, xs[i] + w / 2, bottom, height, fonts.bold);
  });

  const centre = function (text, a, b, size, font) { return (a + b - textWidth_(font, text, size)) / 2; };
  groups.forEach(function (g) {
    const a = xs[g.from];
    const b = xs[g.from + g.count];
    const titleSize = fitSize_(fonts.bold, g.title, 6.8, b - a - 4, 4);
    drawText_(page, g.title, centre(g.title, a, b, titleSize, fonts.bold), top - tier1 + 3.4, fonts.bold, titleSize, PRINT_COLORS.blueDark);
    drawLine_(page, a, top - tier1, b, top - tier1, 0.5);
    if (g.sub) {
      g.sub.forEach(function (s) {
        const sa = xs[s.from];
        const sb = xs[s.from + s.count];
        drawText_(page, s.title, centre(s.title, sa, sb, 6.2, fonts.bold), top - tier1 - tier2 + 3.4, fonts.bold, 6.2);
        drawLine_(page, sa, top - tier1 - tier2, sb, top - tier1 - tier2, 0.5);
        for (let k = s.from; k < s.from + s.count; k++) {
          drawRotated_(page, columns[k].label, (xs[k] + xs[k + 1]) / 2, bottom, height - tier1 - tier2, fonts.bold);
        }
      });
    } else {
      for (let k = g.from; k < g.from + g.count; k++) {
        drawRotated_(page, columns[k].label, (xs[k] + xs[k + 1]) / 2, bottom, height - tier1, fonts.bold);
      }
    }
  });

  // Vertical lines run the full height, except inside a group (below its title) or a second-row group (below Day, Night).
  const tops = xs.map(function () { return top; });
  groups.forEach(function (g) {
    for (let i = g.from + 1; i < g.from + g.count; i++) tops[i] = top - tier1;
    (g.sub || []).forEach(function (s) {
      for (let i = s.from + 1; i < s.from + s.count; i++) tops[i] = top - tier1 - tier2;
    });
  });
  xs.forEach(function (x, i) { drawLine_(page, x, bottom, x, tops[i], 0.5); });
  drawLine_(page, xs[0], top, xs[xs.length - 1], top, 0.9);
  drawLine_(page, xs[0], bottom, xs[xs.length - 1], bottom, 0.9);
}

/**
 * The grid of entry rows. Lines at the group edges and the outer edges are strong.
 *
 * @param {number[]} strong Indexes of the strong vertical lines (the outer ones are always strong).
 * @return {number} The bottom edge of the grid.
 */
function drawGrid_(page, xs, top, rows, rowHeight, strong) {
  const bottom = top - rows * rowHeight;
  for (let r = 0; r <= rows; r++) drawLine_(page, xs[0], top - r * rowHeight, xs[xs.length - 1], top - r * rowHeight, 0.35);
  xs.forEach(function (x, i) {
    const heavy = i === 0 || i === xs.length - 1 || strong.indexOf(i) >= 0;
    drawLine_(page, x, top, x, bottom, heavy ? 0.9 : 0.35);
  });
  return bottom;
}

/** The entries, one per row; rows without an entry get a grey line through them. */
function drawRows_(page, fonts, columns, xs, top, rowHeight, entries, rows) {
  for (let r = 0; r < rows; r++) {
    const rowBottom = top - (r + 1) * rowHeight;
    const middle = rowBottom + rowHeight / 2;
    const entry = entries[r];
    if (!entry) {
      drawLine_(page, xs[0] + 3, middle, xs[xs.length - 1] - 3, middle, 1.0, PRINT_COLORS.strike);
      continue;
    }
    columns.forEach(function (c, i) {
      drawFitted_(page, printCellText_(c, entry), xs[i], middle - 2.6, xs[i + 1] - xs[i], fonts.regular, 7.6, c.kind === 'num' ? 'c' : c.align);
    });
  }
}

/**
 * The three totals rows under the grid (page total, forwarded, to date), from
 * the first number column to the right edge, with their labels right-aligned
 * in the cell of the label column. An empty total is a grey dash; the last
 * row is bold on a blue fill.
 *
 * @param {{label: string, values: Object}[]} totalsRows Labels and totals by key.
 * @param {number} labelFrom Column index where the label cell starts.
 * @param {number} labelTo Column index where it ends (the first number column).
 */
function drawTotals_(page, fonts, columns, xs, top, rowHeight, totalsRows, labelFrom, labelTo, labelSize) {
  const first = labelTo;
  const right = xs[xs.length - 1];
  totalsRows.forEach(function (row, r) {
    const y1 = top - r * rowHeight;
    const y0 = y1 - rowHeight;
    const last = r === totalsRows.length - 1;
    if (last) drawRect_(page, xs[first], y0, right - xs[first], rowHeight, PRINT_COLORS.blueLight);
    drawLine_(page, xs[first], y0, right, y0, 0.4);
    const baseline = y0 + rowHeight / 2 - 2.4;
    columns.forEach(function (c, i) {
      if (c.kind !== 'num') return;
      const v = printColumnTotal_(c, row.values);
      const empty = Math.abs(v) < 1e-9;
      drawFitted_(page, empty ? '-' : fmtTotal_(v, c.format), xs[i], baseline, xs[i + 1] - xs[i], last ? fonts.bold : fonts.regular, 7.4, 'c', empty ? PRINT_COLORS.grey : PRINT_COLORS.black);
    });
    drawFitted_(page, row.label, xs[labelFrom], baseline, xs[labelTo] - xs[labelFrom] - 1, fonts.bold, labelSize, 'r');
  });
  const bottom = top - totalsRows.length * rowHeight;
  for (let i = first; i < xs.length; i++) drawLine_(page, xs[i], top, xs[i], bottom, 0.4);
  drawRect_(page, xs[first], bottom, right - xs[first], top - bottom, null, PRINT_COLORS.black, 0.9);
}

// ---------------------------------------------------------------------------
// A whole logbook page
// ---------------------------------------------------------------------------

/**
 * Draws one side of a logbook page: the left page (flight details and
 * single-engine times, with the certification line, the signature box and the
 * grand total) or the right page (the other times and counts, with the meta
 * box under the totals).
 *
 * @param {Object} page The pdf-lib page.
 * @param {{regular: Object, bold: Object}} fonts
 * @param {Object} format From printFormat_.
 * @param {Object} formatPage One of format.pages.
 * @param {Object} cfg From printConfig_.
 * @param {Object} data One page from paginate_, plus `metaLines`: the meta
 *     box lines with their placeholders already filled in.
 */
function renderLogbookPage_(page, fonts, format, formatPage, cfg, data) {
  const isLeft = formatPage.side === 'left';
  const layout = format.layout;
  const columns = formatPage.columns;
  // The binding margin is on the right edge of a left page and on the left edge of a right page.
  const x0 = isLeft ? cfg.marginSide : cfg.marginSide + cfg.marginBinding;
  const xs = [x0];
  columnWidths_(columns, printableWidth_(format, cfg)).forEach(function (w) { xs.push(xs[xs.length - 1] + w); });
  const rowHeight = rowHeight_(format, cfg);
  const yTop = format.pageSize[1] - cfg.marginTop;

  drawPageStrip_(page, fonts, x0, xs[xs.length - 1], yTop - 8,
    'LOGBOOK   PAGE ' + data.number + '  -  ' + formatPage.stripLabel, data.firstDate + ' to ' + data.lastDate);

  const headerTop = yTop - layout.stripHeight;
  drawHeader_(page, fonts, columns, formatPage.groups, xs, headerTop, layout.headerHeight);
  const gridTop = headerTop - layout.headerHeight;
  const gridBottom = drawGrid_(page, xs, gridTop, cfg.rowsPerPage, rowHeight, formatPage.strongLines);
  drawRows_(page, fonts, columns, xs, gridTop, rowHeight, data.entries, cfg.rowsPerPage);

  const columnIndex = function (id) { return columns.findIndex(function (c) { return c.id === id; }); };
  const firstNumber = columns.findIndex(function (c) { return c.kind === 'num'; });
  const labelFrom = columnIndex(formatPage.totalsLabel.column);
  const totalsRows = [data.pageTotal, data.forwarded, data.toDate].map(function (values, i) {
    return { label: formatPage.totalLabels[i], values: values };
  });
  const th = layout.totalsRowHeight;
  drawTotals_(page, fonts, columns, xs, gridBottom, th, totalsRows, labelFrom, firstNumber, formatPage.totalsLabel.size);

  if (isLeft) drawCertification_(page, fonts, xs, labelFrom, firstNumber, gridBottom, th, data.toDate.total);
  else drawMetaBox_(page, fonts, x0, gridBottom - 3 * th - 8, 3 * th, data.metaLines);
}

/**
 * Under the left page's text columns: the certification line with the
 * signature and date lines, and next to it the grand total (the flight time
 * to date). The signature box ends where the Remarks column starts; the grand
 * total box covers the cells down to the first number column.
 */
function drawCertification_(page, fonts, xs, remarksIndex, firstNumber, gridBottom, rowHeight, grandTotal) {
  const x0 = xs[0];
  const boxHeight = 3 * rowHeight;
  const boxBottom = gridBottom - boxHeight;
  const signatureEnd = xs[remarksIndex];
  drawRect_(page, x0, boxBottom, signatureEnd - x0, boxHeight, null, PRINT_COLORS.black, 0.9);
  drawText_(page, 'ALL TIMES AND ENTRIES ON THIS PAGE ARE CERTIFIED CORRECT', x0 + 5, gridBottom - 11, fonts.bold, 6.6, PRINT_COLORS.blueDark);
  const lineY = boxBottom + 9;
  drawText_(page, 'Signature of pilot', x0 + 5, lineY + 1.5, fonts.regular, 6.8);
  drawLine_(page, x0 + 62, lineY, x0 + 215, lineY, 0.6);
  drawText_(page, 'Date', x0 + 225, lineY + 1.5, fonts.regular, 6.8);
  drawLine_(page, x0 + 242, lineY, signatureEnd - 8, lineY, 0.6);

  const gx0 = signatureEnd;
  const gx1 = xs[firstNumber];
  const labelWidth = 78;
  drawRect_(page, gx0, boxBottom, gx1 - gx0, boxHeight, null, PRINT_COLORS.black, 0.9);
  drawRect_(page, gx0, boxBottom, labelWidth, boxHeight, PRINT_COLORS.blueLight);
  const value = fmtTotal_(grandTotal, 'time');
  [['GRAND TOTAL', 17], [value, 35]].forEach(function (item) {
    drawText_(page, item[0], gx0 + (labelWidth - textWidth_(fonts.bold, item[0], 9.5)) / 2, gridBottom - item[1], fonts.bold, 9.5, PRINT_COLORS.blueDark);
  });
  drawLine_(page, gx0 + labelWidth, gridBottom, gx0 + labelWidth, boxBottom, 0.9);
}

/** The box under the right page's totals with up to three free text lines (name, licence number, ...). */
function drawMetaBox_(page, fonts, x0, top, height, lines) {
  drawRect_(page, x0, top - height, 324, height, null, PRINT_COLORS.black, 0.9);
  let y = top - 11.5;
  lines.filter(function (line) { return String(line).trim(); }).slice(0, 3).forEach(function (line) {
    drawText_(page, line, x0 + 5, y, fonts.regular, 7.8);
    y -= 13.5;
  });
}

// ---------------------------------------------------------------------------
// Title page, blank page, flip test
// ---------------------------------------------------------------------------

/**
 * The title page, printed on the first front, where the paper logbook has no
 * page yet: a frame, the title, the lines (a "Label: value" line is set in two
 * columns) and a box with the free notes under them.
 *
 * @param {Object} format From printFormat_.
 * @param {Object} cfg From printConfig_.
 * @param {Object} context The placeholder values from printContext_.
 */
function renderTitle_(page, fonts, format, cfg, context) {
  const width = format.pageSize[0];
  const height = format.pageSize[1];
  const centre = width / 2;
  drawRect_(page, cfg.marginSide, cfg.marginBottom, width - 2 * cfg.marginSide, height - cfg.marginTop - cfg.marginBottom, null, PRINT_COLORS.black, 0.9);

  const titleY = height * 0.80;
  const title = expand_(cfg.title, context);
  drawText_(page, title, centre - textWidth_(fonts.bold, title, 28) / 2, titleY, fonts.bold, 28, PRINT_COLORS.blueDark);
  drawLine_(page, centre - 170, titleY - 16, centre + 170, titleY - 16, 1.2, PRINT_COLORS.blueDark);

  let y = titleY - 56;
  const labelEnd = centre - 40;
  cfg.titleLines.forEach(function (raw) {
    const line = expand_(raw, context);
    if (!line.trim()) { y -= 10; return; }
    const split = line.indexOf(': ');
    if (split >= 0) {
      const label = line.slice(0, split) + ':';
      drawText_(page, label, labelEnd - textWidth_(fonts.bold, label, 12), y, fonts.bold, 12, PRINT_COLORS.blueDark);
      drawText_(page, line.slice(split + 2), labelEnd + 10, y, fonts.regular, 12);
    } else {
      drawText_(page, line, centre - textWidth_(fonts.regular, line, 12) / 2, y, fonts.regular, 12);
    }
    y -= 20;
  });

  const notes = expand_(cfg.titleNotes, context).replace(/^\n+|\n+$/g, '');
  if (notes.trim()) drawTitleNotes_(page, fonts, format, cfg, notes, y - 6);
}

/**
 * The box with the free notes on the title page, from `top` down. The text
 * gets smaller (down to 8 pt) before it is cut, and a cut text ends in " ...".
 */
function drawTitleNotes_(page, fonts, format, cfg, notes, top) {
  const boxWidth = 460;
  const bottom = cfg.marginBottom + 16;
  let size = 10.5;
  let lead = 13.5;
  let lines = [];
  [[10.5, 13.5], [9, 11.5], [8, 10]].some(function (option) {
    size = option[0];
    lead = option[1];
    lines = wrapText_(notes, function (t) { return textWidth_(fonts.regular, t, size); }, boxWidth - 20);
    return top - 16 - lines.length * lead >= bottom;
  });
  const room = Math.max(1, Math.floor((top - 16 - bottom) / lead));
  if (lines.length > room) {
    lines = lines.slice(0, room);
    lines[lines.length - 1] = lines[lines.length - 1].replace(/\s+$/, '') + ' ...';
  }
  const height = lines.length * lead + 14;
  const left = format.pageSize[0] / 2 - boxWidth / 2;
  drawRect_(page, left, top - height, boxWidth, height, null, PRINT_COLORS.strike, 0.7);
  lines.forEach(function (line, i) {
    drawText_(page, line, left + 10, top - 7 - size - i * lead, fonts.regular, size);
  });
}

/** The last back side of the printout, and the first front when the title page is left out. */
function renderBlank_(page, fonts, format) {
  const text = 'INTENTIONALLY LEFT BLANK';
  drawText_(page, text, (format.pageSize[0] - textWidth_(fonts.regular, text, 11)) / 2, format.pageSize[1] / 2, fonts.regular, 11, PRINT_COLORS.strike);
}

/**
 * One side of the flip test: the sheet and face in big letters, an arrow to the
 * top of the page, and the margin frame, to find out how the printer feeds and
 * flips the paper. See printInstructions_ and the Print Settings notes.
 *
 * @param {string} sheet 'A' or 'B'.
 * @param {string} face 'FRONT' or 'BACK'.
 */
function renderFlipSide_(page, fonts, format, cfg, sheet, face) {
  const width = format.pageSize[0];
  const height = format.pageSize[1];
  const centred = function (text, y, font, size, color) {
    drawText_(page, text, (width - textWidth_(font, text, size)) / 2, y, font, size, color);
  };
  drawRect_(page, cfg.marginSide, cfg.marginBottom, width - 2 * cfg.marginSide, height - cfg.marginTop - cfg.marginBottom, null, PRINT_COLORS.black, 0.6);
  centred('SHEET ' + sheet + '  -  ' + face, height / 2 + 50, fonts.bold, 40, PRINT_COLORS.blueDark);
  centred('The arrow points to the TOP of the page.', height / 2 + 14, fonts.regular, 13);
  if (face === 'BACK') {
    centred('Turn the sheet like a book page (spine on the left): this text must be upright', height / 2 - 8, fonts.regular, 13);
    centred('and it must be on the back of the sheet that says SHEET ' + sheet + ' on the front.', height / 2 - 26, fonts.regular, 13);
  } else {
    centred('Check the black frame: no side of it may be cut off by the printer.', height / 2 - 8, fonts.regular, 13);
  }
  const x = width / 2;
  const top = height - cfg.marginTop;
  drawLine_(page, x, top - 70, x, top - 20, 3);
  drawLine_(page, x, top - 12, x - 12, top - 40, 3);
  drawLine_(page, x, top - 12, x + 12, top - 40, 3);
  centred('TOP', top - 88, fonts.bold, 11);
  drawText_(page, 'top-left', cfg.marginSide + 10, top - 24, fonts.bold, 14);
}

// ---------------------------------------------------------------------------
// The whole PDF
// ---------------------------------------------------------------------------

/**
 * Draws one side of the book into a new page of the document.
 *
 * @param {{side: Object, rotate: boolean, face: string}} item From orderSides_:
 *     the side (title, left, right, blank, records, summaryLeft, summaryRight or
 *     a flip test side), whether to turn the page upside down (backs printed by
 *     hand) and whether it is a front or a back.
 * @param {Object=} plan From recordsPlan_, for the records and summary sides.
 */
function drawSide_(doc, fonts, data, item, plan) {
  const side = item.side;
  const page = doc.addPage(data.format.pageSize);
  if (side.kind === 'title') {
    renderTitle_(page, fonts, data.format, data.cfg, data.context);
  } else if (side.kind === 'blank') {
    renderBlank_(page, fonts, data.format);
  } else if (side.kind === 'records') {
    renderRecordsPage_(page, fonts, data.format, data.cfg, plan, side.page, item.face, recordsPilotName_(data.records));
  } else if (side.kind === 'summaryLeft' || side.kind === 'summaryRight') {
    renderSummaryPage_(page, fonts, data.format, data.cfg, plan.summaryPages[side.page], side.kind === 'summaryLeft' ? 'left' : 'right');
  } else if (side.kind === 'flip') {
    renderFlipSide_(page, fonts, data.format, data.cfg, side.sheet, side.face);
  } else {
    const logbookPage = Object.assign({}, data.pages[side.page], { metaLines: data.metaLines });
    renderLogbookPage_(page, fonts, data.format, data.format.pages[side.kind === 'left' ? 0 : 1], data.cfg, logbookPage);
  }
  // A page with a turn of 180 degrees is shown and printed upside down.
  if (item.rotate) page.setRotation(PDFLib.degrees(180));
}

/** The pilot's name for the page strip of the records pages: given names and surname, or ''. */
function recordsPilotName_(records) {
  const pilot = (records && records.pilot) || {};
  return [pilot.givenNames, pilot.surname].map(function (x) { return x ? String(x).trim() : ''; }).filter(String).join(' ');
}

/** A new document with the two fonts the drawing uses. */
async function newPrintDocument_(title) {
  const doc = await PDFLib.PDFDocument.create();
  doc.setTitle(title);
  const fonts = {
    regular: await doc.embedFont(PDFLib.StandardFonts.Helvetica),
    bold: await doc.embedFont(PDFLib.StandardFonts.HelveticaBold),
  };
  return { doc: doc, fonts: fonts };
}

/**
 * Builds a PDF from the sections of a printout: arranges the sides on sheets,
 * puts them in the order of the printer setting and draws them. The records
 * pages are laid out first (they need the fonts to measure text), because the
 * book needs to know how many sides they take.
 *
 * @param {string[]} sections From printSections_.
 * @return {Promise<{bytes: Uint8Array, sheets: number, counts: Object}>}
 */
async function buildBook_(data, title, sections) {
  const made = await newPrintDocument_(title);
  const needsRecords = sections.indexOf('records') >= 0 || sections.indexOf('summary') >= 0;
  if (needsRecords && !data.records) throw new Error('The records were not read from the sheet.');
  const plan = needsRecords ? recordsPlan_(data, recordsWidthOf_(made.fonts)) : null;
  const counts = plan ? plan.counts : { records: 0, summary: 0 };
  const sheets = bookSides_(data.pages.length, sections, counts);
  orderSides_(sheets, data.cfg).forEach(function (item) { drawSide_(made.doc, made.fonts, data, item, plan); });
  // Infinity: never waits with setTimeout, which Apps Script doesn't have.
  return { bytes: await made.doc.save({ objectsPerTick: Infinity }), sheets: sheets.length, counts: counts };
}

/**
 * Builds the printout: the pages in front of the flight pages (the title page,
 * the records pages with the summary, both or none, by the setting), the
 * logbook pages as facing spreads and the blank last back, in the order of
 * the printer setting (see bookSides_ and orderSides_).
 *
 * @param {{format: Object, cfg: Object, pages: Object[], context: Object, metaLines: string[]}} data
 *     From printReadSheet_.
 * @return {Promise<{bytes: Uint8Array, sheets: number, counts: Object}>}
 */
function buildPrintout_(data) {
  return buildBook_(data, 'Logbook printout', printSections_(data.cfg, 'full'));
}

/** Builds a PDF of the records pages and the yearly summary alone (Logbook > Printing > Print records pages). */
function buildRecords_(data) {
  return buildBook_(data, 'Logbook records pages', printSections_(data.cfg, 'records'));
}

/**
 * Builds the flip test: two sheets (A and B) in the order of the printer
 * setting. Print it exactly like the real logbook, then read the paper.
 *
 * @return {Promise<{bytes: Uint8Array, sheets: number}>}
 */
async function buildFlipTest_(data) {
  const made = await newPrintDocument_('Logbook flip test');
  const sheets = ['A', 'B'].map(function (sheet) {
    return { front: { kind: 'flip', sheet: sheet, face: 'FRONT' }, back: { kind: 'flip', sheet: sheet, face: 'BACK' } };
  });
  orderSides_(sheets, data.cfg).forEach(function (item) { drawSide_(made.doc, made.fonts, data, item, null); });
  return { bytes: await made.doc.save({ objectsPerTick: Infinity }), sheets: sheets.length };
}
