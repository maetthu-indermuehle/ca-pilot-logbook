/**
 * Logbook > Developer > Purge all entries.
 *
 * Empties every entry so the logbook is ready for an import (or a fresh
 * start): flights, aircraft, aircraft types, airports, operators, checkouts,
 * expenses, certifications, the Pilot tab and the previous logbook totals in
 * Summary. The structure stays: tabs, headers, formulas, dropdowns,
 * protection. So do the Settings, the Print Settings, the Costs inputs and the
 * Lists tab.
 *
 * A backup copy of the whole spreadsheet is saved first, and you have to type
 * PURGE to confirm. The setup runs again afterwards, so dropdowns that the
 * typing script had narrowed are reset.
 */
function purgeEntries() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const answer = ui.prompt(
    'Purge all entries?',
    'This deletes ALL entries in "' + ss.getName() + '": flights, aircraft, aircraft types, airports, operators, ' +
    'checkouts, expenses, certifications, the Pilot tab (including personal details) and the previous logbook totals.\n\n' +
    'Kept: the structure, the Settings, the Print Settings, the Costs inputs and the Lists.\n' +
    'A backup copy is saved first, in the "' + BACKUP_FOLDER_NAME + '" folder next to this spreadsheet.\n\n' +
    'Type PURGE to continue.',
    ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK || answer.getResponseText().trim() !== 'PURGE') {
    ui.alert('Nothing was deleted.');
    return;
  }
  const result = purgeEntries_(ss, { backup: true });
  ui.alert('Purge done', result.log.join('\n'), ui.ButtonSet.OK);
}

/** Keys of the columns of a table that hold entries (not the calculated columns). */
function entryColumnKeys_(table) {
  return TABLES[table].columns
    .filter(function (c) { return c.type !== 'calc'; })
    .map(function (c) { return c.key; });
}

/**
 * Empties all entries. Returns { log, rows }: the lines for the popup, and the
 * number of rows that held entries per tab. `options.backup` saves a copy first;
 * `options.setup: false` skips the setup run at the end.
 */
function purgeEntries_(ss, options) {
  const log = [];
  const rows = {};
  if (options.backup) backupCopy_(ss, 'before purge', log);

  // Table tabs: the entry columns, found by their tags, from row 2 down.
  Object.keys(TABLES).forEach(function (table) {
    const sheet = findTab_(ss, table);
    if (!sheet) return;
    const map = findColumns_(sheet);
    const lastRow = sheet.getMaxRows();
    if (lastRow < 2) return;
    const columns = entryColumnKeys_(table)
      .filter(function (k) { return map[k]; })
      .map(function (k) { return map[k]; })
      .sort(function (a, b) { return a - b; });
    const data = sheet.getRange(2, 1, lastRow - 1, sheet.getMaxColumns()).getValues();
    rows[table] = data.filter(function (row) {
      return columns.some(function (c) { return row[c - 1] !== ''; });
    }).length;
    const ranges = columns.map(function (c) { return columnLetter_(c) + '2:' + columnLetter_(c) + lastRow; });
    if (ranges.length) sheet.getRangeList(ranges).clearContent();
  });

  // Pilot tab: the values of the fields and the data rows of the sections (labels and headers stay).
  let pilot = 0;
  PILOT_FIELDS.map(function (f) { return f.key; }).concat(PILOT_SECTIONS.map(function (s) { return s.key; })).forEach(function (key) {
    const range = ss.getRangeByName(PILOT_RANGE_PREFIX + key);
    if (!range) return;
    pilot += range.getValues().reduce(function (n, row) { return n + row.filter(function (v) { return v !== ''; }).length; }, 0);
    range.clearContent();
  });
  rows.pilot = pilot;

  // Summary: the previous logbook totals (row 3, next to its label).
  const summary = findTab_(ss, 'summary');
  if (summary) summary.getRange(3, 2, 1, dashboardTotals_().length).clearContent();

  // The memory of what the typing script added once (for example the single-engine land
  // class rating): forget it, so the next private pilot licence gets its row again.
  const offered = fileMeta_(ss, AUTO_ADDED_META_KEY);
  if (offered) offered.remove();

  // Dropdowns the typing script had narrowed to one type go back to the full lists.
  // (The self-test skips this: the setup is tested on its own, and it takes minutes.)
  if (options.setup !== false) runSetup_(ss, { backup: false });

  Object.keys(rows).forEach(function (table) {
    if (rows[table]) log.push(tabByKey_(table).name + ': ' + rows[table] + (table === 'pilot' ? ' values' : ' rows') + ' deleted.');
  });
  if (log.filter(function (l) { return l.indexOf('deleted') !== -1; }).length === 0) log.push('There were no entries.');
  log.push('The structure, Settings, Print Settings, Costs inputs and Lists were kept.');
  return { log: log, rows: rows };
}
