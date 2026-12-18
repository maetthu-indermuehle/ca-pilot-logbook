/**
 * Logbook > Backup: reading the sheet for a backup, making the ZIP, saving it
 * in Drive and showing the result. The format, the cell rules and the checks
 * are in Backup.js (pure, tested with Node); this file only talks to Google.
 * The plan is in GitHub issue 14.
 */

/** Logbook > Backup > Export backup now. */
function exportBackup() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let result;
  try {
    result = exportBackup_(ss, false);
  } catch (err) {
    ui.alert('The backup could not be made', errorText_(err), ui.ButtonSet.OK);
    return;
  }
  const rows = Object.keys(result.counts).filter(function (f) { return result.counts[f] > 0; }).map(function (f) {
    return '<tr><td>' + printEscape_(f.replace(/\.csv$/, '')) + '</td><td style="text-align:right">' + result.counts[f] + '</td></tr>';
  }).join('');
  const html = '<div style="font:13px Arial">' +
    '<p><b>' + printEscape_(result.file.getName()) + '</b> is saved in "' + printEscape_(result.where) + '".</p>' +
    '<p><a href="https://drive.google.com/uc?export=download&id=' + printEscape_(result.file.getId()) + '" target="_blank">Download the backup</a> ' +
    'to keep a copy outside Google, or <a href="' + printEscape_(result.file.getUrl()) + '" target="_blank">open it in Drive</a>.</p>' +
    '<p>' + (rows ? 'Rows in the backup:</p><table cellpadding="2">' + rows + '</table>' : 'There are no entries yet, so the backup only holds the settings.</p>') +
    '<p style="color:#a00">The backup holds your personal details and your flights in plain text. Keep it somewhere private.</p>' +
    '</div>';
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(520).setHeight(420), 'Backup');
}

/**
 * Makes a backup ZIP and saves it in the "Logbook backups" folder next to the
 * spreadsheet. Returns { file, where, counts }: the Drive file, where it is,
 * and the number of rows per file name. `automatic` only changes the file name.
 */
function exportBackup_(ss, automatic) {
  const zone = ss.getSpreadsheetTimeZone();
  const now = new Date();
  const snapshot = backupSnapshot_(ss);
  snapshot.created = Utilities.formatDate(now, zone, 'yyyy-MM-dd HH:mm');
  const assembled = backupAssemble_(snapshot);
  const blobs = assembled.files.map(function (f) { return Utilities.newBlob(f.text, 'text/csv', f.name); });
  const name = backupFileName_(automatic, {
    year: Utilities.formatDate(now, zone, 'yyyy'), month: Number(Utilities.formatDate(now, zone, 'MM')), day: Number(Utilities.formatDate(now, zone, 'dd')),
    hour: Number(Utilities.formatDate(now, zone, 'HH')), minute: Number(Utilities.formatDate(now, zone, 'mm')),
  });
  const zip = Utilities.zip(blobs, name);
  const target = folderNextTo_(DriveApp.getFileById(ss.getId()), BACKUP_FOLDER_NAME);
  const file = target.folder.createFile(zip);
  return { file: file, where: target.where, counts: assembled.counts };
}

/**
 * Everything the backup holds, read from the sheet (see backupAssemble_ for
 * the shape). Dates become "YYYY-MM-DD" text in the spreadsheet's time zone.
 */
function backupSnapshot_(ss) {
  const zone = ss.getSpreadsheetTimeZone();
  const iso = function (value) {
    return value instanceof Date ? Utilities.formatDate(value, zone, 'yyyy-MM-dd') : value;
  };
  const snapshot = {
    schemaVersion: SCHEMA_VERSION,
    created: '',
    spreadsheetName: ss.getName(),
    tables: {},
    pilotSections: {},
    keyValues: {},
  };

  // Table tabs: the entry columns, found by their tags (header texts may have been renamed).
  backupTables_().forEach(function (t) {
    const sheet = findTab_(ss, t.key);
    snapshot.tables[t.key] = [];
    if (!sheet || sheet.getLastRow() < 2) return;
    const map = findColumns_(sheet);
    const columns = backupColumns_(t.key);
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getMaxColumns()).getValues();
    snapshot.tables[t.key] = data.map(function (row) {
      return columns.map(function (c) { return map[c.key] ? iso(row[map[c.key] - 1]) : ''; });
    });
  });

  // Pilot tab: the single fields and the two sections, by their named ranges.
  snapshot.keyValues.pilot = PILOT_FIELDS.map(function (f) {
    const range = ss.getRangeByName(PILOT_RANGE_PREFIX + f.key);
    return [f.key, range ? iso(range.getValue()) : ''];
  });
  PILOT_SECTIONS.forEach(function (section) {
    const range = ss.getRangeByName(PILOT_RANGE_PREFIX + section.key);
    snapshot.pilotSections[section.key] = range
      ? range.getValues().map(function (row) { return row.slice(0, section.columns.length).map(iso); })
      : [];
  });

  snapshot.keyValues.settings = backupReadSettings_(findTab_(ss, 'settings'), iso);
  snapshot.keyValues['print-settings'] = backupReadSettings_(findTab_(ss, 'printSettings'), iso);

  // Costs inputs (B3:B5). From and To are formulas until the pilot types a date; only a typed date is kept.
  const costs = findTab_(ss, 'costs');
  snapshot.keyValues['costs-inputs'] = [];
  if (costs) {
    const values = costs.getRange(3, 2, 3, 1).getValues();
    const formulas = costs.getRange(3, 2, 3, 1).getFormulas();
    ['displayCurrency', 'from', 'to'].forEach(function (key, i) {
      if (key !== 'displayCurrency' && formulas[i][0] !== '') return;
      snapshot.keyValues['costs-inputs'].push([key, iso(values[i][0])]);
    });
  }

  // The totals of a previous logbook (Summary row 3), by the label of the Dashboard total.
  const summary = findTab_(ss, 'summary');
  const totals = dashboardTotals_();
  snapshot.keyValues['summary-previous'] = [];
  if (summary) {
    const values = summary.getRange(3, 2, 1, totals.length).getValues()[0];
    snapshot.keyValues['summary-previous'] = totals.map(function (t, i) { return [t.label, values[i]]; });
  }

  // What the typing script added once (for example the single-engine land class rating).
  const offered = readFileMeta_(ss, AUTO_ADDED_META_KEY);
  snapshot.keyValues['script-memory'] = offered === null ? [] : [['autoAdded', offered]];
  return snapshot;
}

/** The rows [key, value] of a Settings-like tab (Key, Setting, Value in columns A to C). */
function backupReadSettings_(sheet, iso) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues()
    .filter(function (row) { return row[0] !== ''; })
    .map(function (row) { return [row[0], iso(row[2])]; });
}
