/**
 * PDF printout: the part that talks to Google. Reads the settings and the
 * flights from the spreadsheet, builds the PDF with the logic and drawing
 * code (PrintLogic.js, PrintFormats.js, PrintDraw.js), saves it in the
 * "Logbook printouts" folder next to the spreadsheet and shows a dialog.
 * Plan: docs/developer/print-implementation.md.
 */

/** Menu: builds the printout of the flights in the chosen range and shows where it is and how to print it. */
function printLogbook() {
  printRun_(function (data) { return buildPrintout_(data); }, function (data) { return printFileName_(data); });
}

/** Menu: builds a PDF of the records pages and the yearly summary alone, in the order of the printer setting. */
function printRecords() {
  printRun_(function (data) { return buildRecords_(data); }, function (data) { return safeFileName_('Logbook records pages ' + data.today); }, true, { records: true });
}

/** Menu: builds a two-sheet test PDF to find out how the printer feeds and flips the paper. */
function printFlipTest() {
  printRun_(function (data) { return buildFlipTest_(data); }, function (data) { return 'Logbook flip test ' + data.today + '.pdf'; }, true);
}

/** The PDF file name from the "PDF file name" setting, with its placeholders filled in. */
function printFileName_(data) {
  return safeFileName_(expand_(data.cfg.fileName, data.context));
}

/**
 * Reads the sheet, builds a PDF, saves it and shows the result. Problems are
 * shown in plain words and nothing is saved. The flip test needs the settings
 * (printer, margins) but no flights.
 *
 * @param {function(Object): Promise<{bytes: Uint8Array, sheets: number}>} build
 * @param {function(Object): string} fileName The PDF's file name, from the data.
 * @param {boolean=} noFlights True when no flights are needed.
 * @param {{records: boolean=}=} readOptions Passed to printReadSheet_ (`records: true` reads the records tabs).
 */
function printRun_(build, fileName, noFlights, readOptions) {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const started = Date.now();
  const stopped = function (err) {
    ui.alert('The printout stopped: ' + (err && err.message ? err.message : err) + '\n\nNothing was saved.');
  };
  let data;
  try {
    data = printReadSheet_(ss, readOptions);
  } catch (err) {
    stopped(err);
    return;
  }
  const problems = printConfigProblems_(data.cfg);
  if (problems.length) { ui.alert(problems.join('\n')); return; }
  if (!noFlights && !data.pages.length) { ui.alert(printNoFlightsMessage_(data.cfg, data.totalFlights)); return; }

  // pdf-lib is asynchronous. Apps Script runs the promise to the end before
  // the execution finishes, so the dialog is shown from inside it.
  build(data).then(function (result) {
    const saved = printSave_(ss, result.bytes, fileName(data));
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    const sheetsText = result.sheets + ' sheets (' + 2 * result.sheets + ' PDF pages)';
    let facts;
    if (readOptions && readOptions.records) {
      facts = result.counts.records + ' records pages and ' + result.counts.summary + ' summary page(s), ' + sheetsText;
    } else if (noFlights) {
      facts = '2 test sheets (' + 2 * result.sheets + ' PDF pages)';
    } else {
      const front = result.counts && result.counts.records ? result.counts.records + ' records pages and ' + result.counts.summary + ' summary page(s), ' : '';
      facts = front + data.entries.length + ' flights on ' + data.pages.length + ' logbook pages, ' + sheetsText;
    }
    const html = '<div style="font:13px Arial"><p><a href="' + printEscape_(saved.file.getUrl()) + '" target="_blank">' + printEscape_(saved.file.getName()) + '</a></p>' +
      '<p>Saved in "' + printEscape_(saved.where) + '". ' + printEscape_(facts) + ', made in ' + seconds + ' s.</p>' +
      '<p>' + printEscape_(printInstructions_(data.cfg, result.sheets)) + '</p></div>';
    ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(480).setHeight(280), 'Print logbook');
  }, stopped);
}

// ---------------------------------------------------------------------------
// Reading the sheet
// ---------------------------------------------------------------------------

/**
 * Reads everything a printout needs and works out the pages: settings,
 * flights, the pilot's name, the licence number and the previous logbook
 * totals. Dates become 'YYYY-MM-DD' text here, so the logic compares text.
 *
 * The records (Pilot, Certifications and Aircraft Types tabs) are only read
 * when the printout needs them: the "Pages in front of the flight pages"
 * setting says records pages, or `options.records` is set.
 *
 * @param {Spreadsheet} ss
 * @param {{records: boolean=}=} options
 * @return {{cfg: Object, format: Object, entries: Object[], allEntries: Object[], pages: Object[], metaLines: string[], context: Object, today: string, totalFlights: number, records: Object=, previous: Object}}
 */
function printReadSheet_(ss, options) {
  const zone = ss.getSpreadsheetTimeZone();
  const iso = function (value) {
    return value instanceof Date ? Utilities.formatDate(value, zone, 'yyyy-MM-dd') : value;
  };
  const today = Utilities.formatDate(new Date(), zone, 'yyyy-MM-dd');

  const cfg = printConfig_(printReadSettings_(ss, iso));
  const flights = printReadFlights_(ss, iso);
  const format = printFormat_('ca', { headers: flights.headers });
  const selected = selectEntries_(flights.entries, cfg);
  const previous = previousForwarded_(dashboardTotals_(), printReadPreviousTotals_(ss));
  const pages = paginate_(selected.before, selected.inRange, cfg, format, previous);
  const info = {
    pilot: printReadPilotName_(ss),
    licence: printReadLicence_(ss),
    spreadsheet: ss.getName(),
  };
  const context = pages.length ? printContext_(cfg, info, selected.inRange, pages, today) : {};
  const wantsRecords = (options && options.records) || cfg.frontPages === 'records' || cfg.frontPages === 'both';
  return {
    cfg: cfg, format: format, entries: selected.inRange, allEntries: flights.entries, pages: pages, today: today, context: context,
    totalFlights: selected.total, previous: previous,
    records: wantsRecords ? printReadRecords_(ss, iso) : undefined,
    metaLines: cfg.metaLines.map(function (line) { return expand_(line, context); }),
  };
}

/** The Print Settings values by key, in one read (the key is in the hidden column A, the value in C). */
function printReadSettings_(ss, iso) {
  const values = {};
  const sheet = findTab_(ss, 'printSettings');
  if (!sheet || sheet.getLastRow() < 2) return values;
  sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues().forEach(function (row) {
    if (row[0] !== '') values[row[0]] = iso(row[2]);
  });
  return values;
}

/** Flights with a date as { row, date, values }, and the current header text by key (for the spare columns). */
function printReadFlights_(ss, iso) {
  const sheet = findTab_(ss, 'flights');
  const map = findColumns_(sheet);
  const entries = [];
  const headers = {};
  if (sheet.getLastRow() < 1) return { entries: entries, headers: headers };
  const all = sheet.getRange(1, 1, sheet.getLastRow(), sheet.getMaxColumns()).getValues();
  ['spare1', 'spare2', 'spare3'].forEach(function (key) {
    if (map[key] && String(all[0][map[key] - 1]).trim()) headers[key] = String(all[0][map[key] - 1]).trim();
  });
  all.slice(1).forEach(function (row, i) {
    const date = iso(row[map.date - 1]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return; // no date, or something that isn't one
    const values = {};
    Object.keys(map).forEach(function (key) { values[key] = row[map[key] - 1]; });
    entries.push({ row: i + 2, date: date, values: values });
  });
  return { entries: entries, headers: headers };
}

/**
 * The records of the pilot for the records pages: the name, the address and
 * logbook history, the certifications and the aircraft types, as text with
 * dates as 'YYYY-MM-DD'. Only the columns the printout uses are read: not the
 * notes, the scan links, the calculated columns, the medical category or the
 * date of birth, and medical rows are skipped (decision 4 in print-records.md).
 *
 * @return {{pilot: Object, addresses: Object[], logbooks: Object[], certifications: Object[], aircraftTypes: Object[]}}
 */
function printReadRecords_(ss, iso) {
  const cell = function (value) {
    const v = iso(value);
    return v === undefined || v === null ? '' : String(v).trim();
  };
  const field = function (key) {
    const range = ss.getRangeByName(PILOT_RANGE_PREFIX + key);
    return range ? cell(range.getValue()) : '';
  };
  // A Pilot section: its data rows as objects by column key; rows with nothing in them are left out.
  const section = function (key) {
    const range = ss.getRangeByName(PILOT_RANGE_PREFIX + key);
    const columns = PILOT_SECTIONS.filter(function (s) { return s.key === key; })[0].columns;
    if (!range) return [];
    return range.getValues().map(function (row) {
      const out = {};
      columns.forEach(function (c, i) { if (c.key !== 'notes') out[c.key] = cell(row[i]); });
      return out;
    }).filter(function (o) { return Object.keys(o).some(function (k) { return o[k] !== ''; }); });
  };
  const certificationKeys = ['kind', 'type', 'category', 'class', 'date', 'number', 'issuedBy', 'person', 'personLicence', 'option', 'level', 'description'];
  const certifications = printReadTable_(ss, 'certifications', certificationKeys, cell)
    .filter(function (c) { return c.kind !== CERT_KIND_MEDICAL; });
  return {
    pilot: { surname: field('surname'), givenNames: field('givenNames') },
    addresses: section('addresses'),
    logbooks: section('logbooks'),
    certifications: certifications,
    aircraftTypes: printReadTable_(ss, 'aircraftTypes', ['typeDesignator', 'makeModel', 'engines', 'weightGroup', 'checkoutBy', 'checkoutLicence', 'checkoutDate'], cell),
  };
}

/** The rows of a table tab as objects with the given column keys; rows with none of them filled in are left out. */
function printReadTable_(ss, tabKey, keys, cell) {
  const sheet = findTab_(ss, tabKey);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const map = findColumns_(sheet);
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getMaxColumns()).getValues().map(function (row) {
    const out = {};
    keys.forEach(function (k) { out[k] = map[k] ? cell(row[map[k] - 1]) : ''; });
    return out;
  }).filter(function (o) { return keys.some(function (k) { return o[k] !== ''; }); });
}

/** The "Previous logbook totals" row of the Summary tab, in the order of the Dashboard totals. */
function printReadPreviousTotals_(ss) {
  const summary = findTab_(ss, 'summary');
  if (!summary) return [];
  return summary.getRange(3, 2, 1, dashboardTotals_().length).getValues()[0];
}

/** Given names and surname from the Pilot tab. Empty when not filled in. */
function printReadPilotName_(ss) {
  const value = function (key) {
    const range = ss.getRangeByName(PILOT_RANGE_PREFIX + key);
    return range ? String(range.getValue()).trim() : '';
  };
  return (value('givenNames') + ' ' + value('surname')).trim();
}

/** The number of the latest licence in the Certifications tab (kind "Licence" with a number), or ''. */
function printReadLicence_(ss) {
  const sheet = findTab_(ss, 'certifications');
  if (!sheet || sheet.getLastRow() < 2) return '';
  const map = findColumns_(sheet);
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getMaxColumns()).getValues();
  let best = null;
  rows.forEach(function (row) {
    if (row[map.kind - 1] !== 'Licence' || String(row[map.number - 1]).trim() === '') return;
    const time = row[map.date - 1] instanceof Date ? row[map.date - 1].getTime() : 0;
    if (!best || time >= best.time) best = { time: time, number: String(row[map.number - 1]).trim() };
  });
  return best ? best.number : '';
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

/**
 * Saves PDF bytes in the "Logbook printouts" folder next to the spreadsheet
 * (created when missing; My Drive when that folder can't be used).
 *
 * @return {{file: File, where: string}} The saved file and the folder's path, for the dialog.
 */
function printSave_(ss, bytes, name) {
  // Drive wants signed bytes.
  const signed = new Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) signed[i] = bytes[i] > 127 ? bytes[i] - 256 : bytes[i];
  const target = folderNextTo_(DriveApp.getFileById(ss.getId()), PRINT_FOLDER_NAME);
  return { file: target.folder.createFile(Utilities.newBlob(signed, 'application/pdf', name)), where: target.where };
}

/** Text for an HTML dialog. */
function printEscape_(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
