/**
 * PDF printout: the logic, with no Google calls and no drawing, so it can be
 * tested in Node (tests/print.test.js). Choosing and numbering the entries,
 * totals, number and date formats, placeholders, the order of the sheets and
 * the print instructions. The format of the pages is in PrintFormats.js, the
 * drawing in PrintDraw.js and the sheet and Drive part in Print.js.
 *
 * Plan and decisions: docs/developer/print.md and print-implementation.md.
 *
 * Conventions: dates are 'YYYY-MM-DD' text, so they compare as text. An
 * entry is { row, date, values } where `values` maps Flights keys to cell
 * values. Lengths are in points (1/72 inch) unless the name says mm.
 *
 * This file only defines functions and plain constants; nothing runs at load time.
 */

/** Millimetres to points. */
const PRINT_MM = 72 / 25.4;

/** The English month abbreviations of the date format "DD MMM YYYY". */
const PRINT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Characters outside ASCII and Latin-1 that the standard PDF fonts (WinAnsi
 * encoding) can show. U+0080 to U+009F are mostly unassigned in WinAnsi, so
 * only these are allowed from there.
 */
const WIN_ANSI_EXTRA = '\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178';

/** Letters without an accent form that still have a plain look-alike. */
const PRINT_LOOKALIKES = { 'Ł': 'L', 'ł': 'l', 'Đ': 'D', 'đ': 'd', 'ı': 'i', 'Ħ': 'H', 'ħ': 'h' };

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

/**
 * Turns the values of the Print Settings tab into a settings object, with
 * defaults for anything missing, empty or outside its range. The input maps
 * each PRINT_SETTINGS key to its cell value, with dates already as
 * 'YYYY-MM-DD' text (or '').
 *
 * Empty title lines, meta lines and notes stay empty on purpose (an empty
 * line is a gap); the title and the file name fall back to their defaults.
 *
 * @param {Object<string, *>} raw Values by key, for example { rowsPerPage: 22 }.
 * @return {Object} Settings with typed values and margins in points.
 */
function printConfig_(raw) {
  const given = raw || {};
  const defaults = {};
  PRINT_SETTINGS.forEach(function (s) { defaults[s.key] = s.value; });
  const present = function (k) { return given[k] !== undefined && given[k] !== null; };
  const str = function (k) { return present(k) ? String(given[k]).trim() : String(defaults[k]); };
  const strOrDefault = function (k) { return str(k) === '' ? String(defaults[k]) : str(k); };
  const number = function (k, integer) {
    const row = PRINT_SETTINGS.filter(function (s) { return s.key === k; })[0];
    const v = given[k];
    const ok = typeof v === 'number' && isFinite(v) && v >= row.min && v <= row.max && (!integer || v === Math.floor(v));
    return ok ? v : defaults[k];
  };
  const yes = function (k) { return str(k).toLowerCase() === 'yes'; };
  const isoDate = function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(str(k)) ? str(k) : ''; };
  const oneOf = function (k, values) {
    const found = values.filter(function (v) { return v.toLowerCase() === str(k).toLowerCase(); })[0];
    return found || defaults[k];
  };

  const lines = [];
  for (let i = 1; i <= 10; i++) lines.push(present('titleLine' + i) ? String(given['titleLine' + i]).trim() : defaults['titleLine' + i]);
  while (lines.length && lines[lines.length - 1] === '') lines.pop();

  return {
    dateFrom: isoDate('dateFrom'),
    dateTo: isoDate('dateTo'),
    includeNoFlightTime: yes('includeNoFlightTime'),
    frontPages: { 'Title page': 'title', 'Records pages': 'records', 'Records pages and title page': 'both', 'None': 'none' }[oneOf('frontPages', ['Title page', 'Records pages', 'Records pages and title page', 'None'])],
    rowsPerPage: number('rowsPerPage', true),
    firstPageNumber: number('firstPageNumber', true),
    marginSide: number('marginSide') * PRINT_MM,
    marginTop: number('marginTopBottom') * PRINT_MM,
    marginBottom: number('marginTopBottom') * PRINT_MM,
    marginBinding: number('marginBinding') * PRINT_MM,
    printer: oneOf('printer', ['Duplex', 'By hand']) === 'Duplex' ? 'duplex' : 'manual',
    backOrder: oneOf('backOrder', ['Reverse', 'Same']) === 'Reverse' ? 'reverse' : 'same',
    rotateBacks: yes('rotateBacks'),
    title: strOrDefault('title'),
    dateFormat: oneOf('dateFormat', ['YYYY-MM-DD', 'DD.MM.YYYY', 'MM/DD/YYYY', 'DD MMM YYYY']),
    titleLines: lines,
    titleNotes: present('titleNotes') ? String(given.titleNotes).replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '') : '',
    metaLines: [1, 2, 3].map(function (i) { return present('metaLine' + i) ? String(given['metaLine' + i]).trim() : defaults['metaLine' + i]; }),
    fileName: strOrDefault('fileName'),
  };
}

/**
 * Problems in the settings that stop a printout, in plain words. Empty when
 * everything is fine.
 *
 * @param {Object} cfg From printConfig_.
 * @return {string[]}
 */
function printConfigProblems_(cfg) {
  const problems = [];
  if (cfg.dateFrom && cfg.dateTo && cfg.dateFrom > cfg.dateTo) {
    problems.push('Date from (' + cfg.dateFrom + ') is after Date to (' + cfg.dateTo + '). Change them in the Print Settings tab.');
  }
  return problems;
}

/**
 * What to tell the pilot when the printout has no flights, in plain words and
 * with what to change.
 *
 * @param {Object} cfg From printConfig_.
 * @param {number} total Entries that pass the flight time filter (selectEntries_ `total`).
 * @return {string}
 */
function printNoFlightsMessage_(cfg, total) {
  if (!total) {
    return cfg.includeNoFlightTime
      ? 'There are no flights in the Flights tab, so there is nothing to print.'
      : 'There are no flights with flight time in the Flights tab, so there is nothing to print. ' +
        'Rows without flight time are only printed when "Include entries without flight time" in the Print Settings tab is Yes.';
  }
  return 'There are no flights between ' + (cfg.dateFrom || 'the first flight') + ' and ' + (cfg.dateTo || 'the last flight') +
    '. Change Date from and Date to in the Print Settings tab.';
}

// ---------------------------------------------------------------------------
// Entries, pages and totals
// ---------------------------------------------------------------------------

/** A cell value as a number: numbers count, anything else (empty, text) is 0. */
function printNumber_(value) {
  return typeof value === 'number' && isFinite(value) ? value : 0;
}

/**
 * Chooses the entries to print: only entries with flight time (unless
 * `includeNoFlightTime`), in date order (same date: sheet order), split into
 * those before the printed range and those in it. Totals only ever cover
 * entries that pass the same filter, so a printed page total always equals the
 * sum of the rows on that page.
 *
 * @param {{row: number, date: string, values: Object}[]} entries Entries with a date.
 * @param {Object} cfg From printConfig_.
 * @return {{before: Object[], inRange: Object[], total: number}} `total` is how many
 *     entries pass the flight time filter, whatever the range.
 */
function selectEntries_(entries, cfg) {
  const chosen = entries
    .filter(function (e) { return cfg.includeNoFlightTime || printNumber_(e.values.total) > 0; })
    .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.row - b.row; });
  return {
    total: chosen.length,
    before: cfg.dateFrom ? chosen.filter(function (e) { return e.date < cfg.dateFrom; }) : [],
    inRange: chosen.filter(function (e) {
      return (!cfg.dateFrom || e.date >= cfg.dateFrom) && (!cfg.dateTo || e.date <= cfg.dateTo);
    }),
  };
}

/**
 * Every Flights key a number column of the format sums (both pages).
 *
 * @param {Object} format From printFormat_.
 * @return {string[]}
 */
function printSumKeys_(format) {
  const keys = [];
  format.pages.forEach(function (page) {
    page.columns.forEach(function (c) {
      if (c.kind === 'num') c.keys.forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    });
  });
  return keys;
}

/** Sums the given keys over a list of entries. */
function printTotals_(entries, keys) {
  const sums = {};
  keys.forEach(function (k) { sums[k] = 0; });
  entries.forEach(function (e) {
    keys.forEach(function (k) { sums[k] += printNumber_(e.values[k]); });
  });
  return sums;
}

/**
 * Splits the entries of the printed range into logbook pages and works out
 * the totals of each: the page total, forwarded (everything before this page)
 * and to date. Forwarded on the first page is the sum of the entries before
 * the printed range plus the totals of an earlier logbook (`previous`), so the
 * last "to date" is the real running total.
 *
 * @param {Object[]} before Entries before the range (from selectEntries_).
 * @param {Object[]} inRange Entries in the range.
 * @param {Object} cfg From printConfig_.
 * @param {Object} format From printFormat_.
 * @param {Object<string, number>=} previous Totals of an earlier logbook by key
 *     (from previousForwarded_), added to forwarded on the first page.
 * @return {{number: number, entries: Object[], pageTotal: Object, forwarded: Object, toDate: Object, firstDate: string, lastDate: string}[]}
 */
function paginate_(before, inRange, cfg, format, previous) {
  const keys = printSumKeys_(format);
  let forwarded = printTotals_(before, keys);
  Object.keys(previous || {}).forEach(function (k) { if (k in forwarded) forwarded[k] += previous[k]; });
  const pages = [];
  for (let start = 0; start < inRange.length; start += cfg.rowsPerPage) {
    const chunk = inRange.slice(start, start + cfg.rowsPerPage);
    const pageTotal = printTotals_(chunk, keys);
    const toDate = {};
    keys.forEach(function (k) { toDate[k] = forwarded[k] + pageTotal[k]; });
    pages.push({
      number: cfg.firstPageNumber + pages.length,
      entries: chunk,
      pageTotal: pageTotal,
      forwarded: forwarded,
      toDate: toDate,
      firstDate: chunk[0].date,
      lastDate: chunk[chunk.length - 1].date,
    });
    forwarded = toDate;
  }
  return pages;
}

/**
 * The totals of an earlier logbook (the Summary tab's "Previous logbook
 * totals" row) that can be printed. The Summary columns are the Dashboard
 * totals, and only those that are exactly one Flights column map to a print
 * column (total flight time, IMC, hood, simulator, the four take-off and
 * landing counts, ground training). The others, such as PIC over single- and
 * multi-engine, can't be split back into print columns and are left out.
 *
 * @param {{keys: string[], count: boolean=}[]} dashboardTotals From dashboardTotals_().
 * @param {*[]} values The row's values, in the same order.
 * @return {Object<string, number>} Totals by Flights key.
 */
function previousForwarded_(dashboardTotals, values) {
  const out = {};
  dashboardTotals.forEach(function (total, i) {
    if (total.count || total.keys.length !== 1) return;
    const v = printNumber_(values[i]);
    if (v) out[total.keys[0]] = (out[total.keys[0]] || 0) + v;
  });
  return out;
}

/** The sum of a column's keys in a map of values by key (used for number columns, also in the totals rows). */
function printColumnTotal_(column, values) {
  return column.keys.reduce(function (sum, k) { return sum + printNumber_(values[k]); }, 0);
}

/**
 * The text of one cell of an entry row: the column's own `value` function
 * when it has one (date, Remarks with Via), the formatted sum for a number
 * column (blank for zero), otherwise the Flights value as text.
 */
function printCellText_(column, entry) {
  if (column.value) return String(column.value(entry));
  if (column.kind === 'num') return fmtValue_(printColumnTotal_(column, entry.values), column.format);
  const v = entry.values[column.keys[0]];
  return v === undefined || v === null ? '' : String(v);
}

/** A value in a row: blank for zero, one decimal for hours, whole for counts. */
function fmtValue_(value, format) {
  if (Math.abs(value) < 1e-9) return '';
  return format === 'int' ? value.toFixed(0) : value.toFixed(1);
}

/** A value in a totals row: like fmtValue_ but zero is shown (the drawing code makes it a dash). */
function fmtTotal_(value, format) {
  return format === 'int' ? value.toFixed(0) : value.toFixed(1);
}

// ---------------------------------------------------------------------------
// Page measures
// ---------------------------------------------------------------------------

/** Width of the table on a page: the paper width minus both side margins and the binding margin. */
function printableWidth_(format, cfg) {
  return format.pageSize[0] - 2 * cfg.marginSide - cfg.marginBinding;
}

/**
 * Widths of a page's columns in points. Columns with a width keep it; the
 * columns without one share what is left equally (Remarks on the left page,
 * most columns on the right page).
 *
 * @param {Object[]} columns Columns of a format page.
 * @param {number} total Width to fill.
 * @return {number[]}
 */
function columnWidths_(columns, total) {
  const fixed = columns.reduce(function (sum, c) { return sum + (c.width || 0); }, 0);
  const flexible = columns.filter(function (c) { return !c.width; }).length;
  const share = flexible ? (total - fixed) / flexible : 0;
  return columns.map(function (c) { return c.width || share; });
}

/** Height of one entry row: what is left of the page after the other parts, shared by the rows, within limits. */
function rowHeight_(format, cfg) {
  const l = format.layout;
  const free = format.pageSize[1] - cfg.marginTop - cfg.marginBottom - l.stripHeight - l.headerHeight - 3 * l.totalsRowHeight - l.certHeight;
  return Math.max(l.minRowHeight, Math.min(l.maxRowHeight, free / cfg.rowsPerPage));
}

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** The text of the Remarks cell: "Via CYCW CYPK. 23 XC", with either part left out when empty. */
function remarksWithVia_(via, remarks) {
  const v = String(via === undefined || via === null ? '' : via).replace(/\s+/g, ' ').trim();
  const r = String(remarks === undefined || remarks === null ? '' : remarks).trim();
  if (v && r) return 'Via ' + v + '. ' + r;
  return v ? 'Via ' + v : r;
}

/** True when the standard PDF fonts can show the character. */
function isWinAnsi_(ch) {
  const c = ch.charCodeAt(0);
  return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.indexOf(ch) >= 0;
}

/**
 * Text the standard PDF fonts can show. They only have the Western European
 * characters, so any other character becomes its plain look-alike (the accent
 * dropped, or Ł as L) and, if there is none, a question mark. Tabs and line
 * breaks become spaces; split the title page notes into lines before calling.
 *
 * @param {*} text
 * @return {string}
 */
function pdfSafeText_(text) {
  let out = '';
  for (const ch of String(text === undefined || text === null ? '' : text)) {
    if (ch.charCodeAt(0) < 0x20) { out += ' '; continue; }
    if (isWinAnsi_(ch)) { out += ch; continue; }
    const plain = PRINT_LOOKALIKES[ch] || ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
    out += plain !== '' && Array.from(plain).every(isWinAnsi_) ? plain : '?';
  }
  return out;
}

/** Replaces {name} in a template by the context value; unknown names stay as they are. */
function expand_(template, context) {
  return String(template).replace(/\{([A-Za-z_]+)\}/g, function (whole, name) {
    return Object.prototype.hasOwnProperty.call(context, name) ? String(context[name]) : whole;
  });
}

/**
 * A date in one of the Print Settings date formats.
 *
 * @param {string} iso 'YYYY-MM-DD'.
 * @param {string} format YYYY-MM-DD, DD.MM.YYYY, MM/DD/YYYY or DD MMM YYYY.
 * @return {string} The date, or the input unchanged when it isn't a date.
 */
function formatDate_(iso, format) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  switch (format) {
    case 'DD.MM.YYYY': return m[3] + '.' + m[2] + '.' + m[1];
    case 'MM/DD/YYYY': return m[2] + '/' + m[3] + '/' + m[1];
    case 'DD MMM YYYY': return m[3] + ' ' + PRINT_MONTHS[Number(m[2]) - 1] + ' ' + m[1];
    default: return iso;
  }
}

/** The file name for a printout: characters Drive and the computer don't allow become "-"; ends in .pdf. */
function safeFileName_(name) {
  const cleaned = String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().replace(/\.pdf$/i, '').trim();
  return (cleaned || 'Logbook printout') + '.pdf';
}

/**
 * The values of the placeholders for the title page, the meta box and the
 * file name.
 *
 * @param {Object} cfg From printConfig_.
 * @param {{pilot: string, licence: string, spreadsheet: string}} info From the sheet.
 * @param {Object[]} inRange Entries in the printed range.
 * @param {Object[]} pages From paginate_.
 * @param {string} today 'YYYY-MM-DD'.
 * @return {Object<string, string|number>} By placeholder name, without the braces.
 */
function printContext_(cfg, info, inRange, pages, today) {
  const show = function (iso) { return formatDate_(iso, cfg.dateFormat); };
  const hours = pages.reduce(function (sum, p) { return sum + p.pageTotal.total; }, 0);
  return {
    pilot: info.pilot,
    licence: info.licence || '______________',
    from: show(cfg.dateFrom || inRange[0].date),
    to: show(cfg.dateTo || inRange[inRange.length - 1].date),
    print_date: show(today),
    entries: inRange.length,
    pages: pages.length,
    first_page: cfg.firstPageNumber,
    last_page: cfg.firstPageNumber + pages.length - 1,
    hours_range: hours.toFixed(1) + ' h',
    forwarded: pages[0].forwarded.total.toFixed(1) + ' h',
    total: pages[pages.length - 1].toDate.total.toFixed(1) + ' h',
    filter: cfg.includeNoFlightTime ? 'entries with and without flight time' : 'entries with flight time only',
    spreadsheet: info.spreadsheet,
  };
}

/**
 * Wraps text into lines that fit a width. Line breaks in the text stay; an
 * empty line stays an empty line. A word longer than the width gets its own line.
 *
 * @param {string} text
 * @param {function(string): number} widthOf Width of a text in points, at the font size used.
 * @param {number} maxWidth
 * @return {string[]}
 */
function wrapText_(text, widthOf, maxWidth) {
  const out = [];
  String(text).split('\n').forEach(function (paragraph) {
    if (!paragraph.trim()) { out.push(''); return; }
    let current = '';
    paragraph.split(' ').forEach(function (word) {
      const trial = current ? current + ' ' + word : word;
      if (widthOf(trial) <= maxWidth) {
        current = trial;
      } else {
        if (current) out.push(current);
        current = word;
      }
    });
    out.push(current);
  });
  return out;
}

// ---------------------------------------------------------------------------
// The book: sheets, sides and their order
// ---------------------------------------------------------------------------

/**
 * The sections of a printout, in order: 'title' (the title page), 'records'
 * (the records pages, single sides), 'summary' (the yearly summary, a spread
 * like a logbook page) and 'flights' (the logbook pages, spreads).
 *
 * @param {Object} cfg From printConfig_ (`frontPages`).
 * @param {string} mode 'full' for the whole printout, 'records' for the records pages alone.
 * @return {string[]}
 */
function printSections_(cfg, mode) {
  if (mode === 'records') return ['records', 'summary'];
  switch (cfg.frontPages) {
    case 'records': return ['records', 'summary', 'flights'];
    case 'both': return ['title', 'records', 'summary', 'flights'];
    case 'none': return ['flights'];
    default: return ['title', 'flights'];
  }
}

/**
 * Arranges the pages of the printout on sheets of paper. A sheet has a front
 * and a back. Opened like a book, the back of sheet k is the left page and the
 * front of sheet k+1 the right page of a spread. The sides are first put in
 * reading order (front of sheet 1, back of sheet 1, front of sheet 2, ...):
 * a spread (a logbook page, a summary page) is a left side followed by a right
 * side, and the left side must land on a back, so a blank side is inserted
 * where it doesn't. The title page and the records pages are single sides and
 * follow each other. The last sheet is completed with a blank back.
 *
 * With the title page, sheet 1's front is the title, so N logbook pages need
 * N+1 sheets (2N+2 sides). Without it, the first front is blank when the
 * first section is a spread.
 *
 * @param {number} pageCount Number of logbook pages (spreads).
 * @param {string[]=} sections What is printed, in order (see printSections_).
 *     The default is the title page and the logbook pages.
 * @param {{records: number=, summary: number=}=} counts Number of records
 *     sides and of summary pages (spreads); 0 when missing.
 * @return {{front: Object, back: Object}[]} Sheets. A side is { kind: 'title' },
 *     { kind: 'left' | 'right', page: i } for a logbook page,
 *     { kind: 'summaryLeft' | 'summaryRight', page: i }, { kind: 'records', page: i }
 *     or { kind: 'blank' }.
 */
function bookSides_(pageCount, sections, counts) {
  const n = counts || {};
  const sequence = [];
  const spreads = function (leftKind, rightKind, count) {
    for (let i = 0; i < count; i++) {
      if (sequence.length % 2 === 0) sequence.push({ kind: 'blank' });
      sequence.push({ kind: leftKind, page: i });
      sequence.push({ kind: rightKind, page: i });
    }
  };
  (sections || ['title', 'flights']).forEach(function (section) {
    if (section === 'title') {
      sequence.push({ kind: 'title' });
    } else if (section === 'records') {
      for (let i = 0; i < (n.records || 0); i++) sequence.push({ kind: 'records', page: i });
    } else if (section === 'summary') {
      spreads('summaryLeft', 'summaryRight', n.summary || 0);
    } else if (section === 'flights') {
      spreads('left', 'right', pageCount);
    }
  });
  if (sequence.length % 2) sequence.push({ kind: 'blank' });
  const sheets = [];
  for (let i = 0; i < sequence.length; i += 2) sheets.push({ front: sequence[i], back: sequence[i + 1] });
  return sheets;
}

/**
 * The sides in the order of the PDF pages. A duplex printer prints
 * front 1, back 1, front 2, back 2, ... By hand, all fronts come first and
 * then all backs, in reverse order when `backOrder` is 'reverse', each turned
 * upside down when `rotateBacks` is set.
 *
 * @param {{front: Object, back: Object}[]} sheets From bookSides_.
 * @param {Object} cfg From printConfig_.
 * @return {{side: Object, rotate: boolean, face: string}[]} `face` is 'front' or
 *     'back': the binding margin is on the left of a front and on the right of a back.
 */
function orderSides_(sheets, cfg) {
  if (cfg.printer === 'duplex') {
    const sides = [];
    sheets.forEach(function (s) {
      sides.push({ side: s.front, rotate: false, face: 'front' });
      sides.push({ side: s.back, rotate: false, face: 'back' });
    });
    return sides;
  }
  const fronts = sheets.map(function (s) { return { side: s.front, rotate: false, face: 'front' }; });
  const backs = sheets.map(function (s) { return { side: s.back, rotate: cfg.rotateBacks, face: 'back' }; });
  if (cfg.backOrder === 'reverse') backs.reverse();
  return fronts.concat(backs);
}

/**
 * How to print the PDF, in plain words, with the page ranges.
 *
 * @param {Object} cfg From printConfig_.
 * @param {number} sheetCount Number of sheets (from bookSides_).
 * @return {string}
 */
function printInstructions_(cfg, sheetCount) {
  if (cfg.printer === 'duplex') {
    return 'Print the whole PDF two-sided on Letter paper at 100% (actual size), with the flip on the short edge. ' +
      'If the backs come out upside down, choose the long edge.';
  }
  const order = cfg.backOrder === 'reverse' ? 'in reverse order' : 'in the same order';
  return 'Print by hand in two runs. 1) Print pages 1 to ' + sheetCount + ' (the fronts). ' +
    '2) Put the stack back into the input tray so the blank sides are printed (for a printer that delivers face down: ' +
    'straight from the output tray, unchanged). 3) Print pages ' + (sheetCount + 1) + ' to ' + (2 * sheetCount) + ' (the backs, ' + order + ').';
}
