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
 * spreadsheet. Returns { file, folder, where, counts }: the Drive file, its folder, where it is,
 * and the number of rows per file name. `automatic` only changes the file name.
 */
function exportBackup_(ss, automatic, readSnapshot) {
  const zone = ss.getSpreadsheetTimeZone();
  const now = new Date();
  // `readSnapshot` lets the self-test hand in what it has already read (reading the sheet is the slow part).
  const snapshot = Object.assign({}, readSnapshot || backupSnapshot_(ss));
  snapshot.created = Utilities.formatDate(now, zone, 'yyyy-MM-dd HH:mm');
  const assembled = backupAssemble_(snapshot);
  const blobs = assembled.files.map(function (f) { return Utilities.newBlob(f.text, 'text/csv', f.name); });
  const name = backupFileName_(automatic, {
    year: Utilities.formatDate(now, zone, 'yyyy'), month: Number(Utilities.formatDate(now, zone, 'MM')), day: Number(Utilities.formatDate(now, zone, 'dd')),
    hour: Number(Utilities.formatDate(now, zone, 'HH')), minute: Number(Utilities.formatDate(now, zone, 'mm')),
  }, ss.getName());
  const zip = Utilities.zip(blobs, name);
  const target = folderNextTo_(DriveApp.getFileById(ss.getId()), BACKUP_FOLDER_NAME);
  const file = target.folder.createFile(zip);
  // The description says which logbook made the file; the pruning deletes only files with its own spreadsheet's ID.
  file.setDescription(backupDescription_(ss.getId()));
  return { file: file, folder: target.folder, where: target.where, counts: assembled.counts };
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
    logbookVersion: LOGBOOK_VERSION,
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

// ---------------------------------------------------------------------------
// Restore
// ---------------------------------------------------------------------------

/** Logbook > Backup > Restore from backup...: a dialog with a file picker. */
function restoreBackup() {
  const ui = SpreadsheetApp.getUi();
  const html = '<div style="font:13px Arial">' +
    '<p>Choose a backup file (the ZIP made by <b>Export backup now</b>). Restore only works into an <b>empty</b> logbook: ' +
    'a fresh copy of the template, or one you purged. The Settings, Print Settings and Costs inputs are replaced by the backup\'s values.</p>' +
    '<p>Download the ZIP from Drive first if it is not on this computer. The restore can take a few minutes. Keep this window open until it says it is done.</p>' +
    '<p><input type="file" id="file" accept=".zip,application/zip"></p>' +
    '<p><button id="go" onclick="start()">Restore</button></p>' +
    '<div id="out" style="white-space:pre-wrap"></div>' +
    '<script>' +
    'function show(lines, bad) { var out = document.getElementById("out"); out.style.color = bad ? "#a00" : "#000"; out.textContent = lines.join("\\n"); document.getElementById("go").disabled = false; }' +
    'function start() {' +
    '  var f = document.getElementById("file").files[0];' +
    '  if (!f) { show(["Choose a file first."], true); return; }' +
    '  document.getElementById("go").disabled = true;' +
    '  document.getElementById("out").style.color = "#000";' +
    '  document.getElementById("out").textContent = "Restoring... please wait.";' +
    '  var reader = new FileReader();' +
    '  reader.onload = function () {' +
    '    var bytes = new Uint8Array(reader.result), binary = "";' +
    '    for (var i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));' +
    '    google.script.run.withSuccessHandler(function (r) { show(r.lines, !r.ok); })' +
    '      .withFailureHandler(function (e) { show(["The restore stopped: " + e.message, "Nothing more was changed after this point. Run Logbook > Set up / upgrade sheet, then check the tabs."], true); })' +
    '      .restoreBackupUpload(btoa(binary));' +
    '  };' +
    '  reader.onerror = function () { show(["The file could not be read."], true); };' +
    '  reader.readAsArrayBuffer(f);' +
    '}' +
    '</script></div>';
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(560).setHeight(420), 'Restore from backup');
}

/**
 * Called by the restore dialog with the ZIP as base64 text. Checks everything
 * first (nothing is written until the whole backup has been read and the
 * logbook is known to be empty), then writes, then runs the setup.
 * Returns { ok, lines } for the dialog.
 */
function restoreBackupUpload(base64) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let files;
  try {
    files = backupUnzip_(base64);
  } catch (err) {
    return { ok: false, lines: ['This is not a ZIP file the restore can read: ' + errorText_(err)] };
  }
  const parsed = backupParse_(files, SCHEMA_VERSION);
  if (parsed.errors.length) return { ok: false, lines: ['Nothing was restored.'].concat(parsed.errors) };

  const blocker = restoreBlocker_(restoreEntryCounts_(ss));
  if (blocker) return { ok: false, lines: ['Nothing was restored.', blocker] };

  const made = parsed.info.logbookVersion
    ? 'logbook release ' + parsed.info.logbookVersion + ', structure ' + parsed.info.structureVersion
    : 'structure ' + parsed.info.structureVersion + ', before release numbers';
  const lines = ['The backup "' + parsed.info.spreadsheet + '" from ' + parsed.info.created + ' (' + made + ') was read.',
    'This logbook is release ' + LOGBOOK_VERSION + ', structure ' + SCHEMA_VERSION + '.'];
  try {
    restoreWrite_(ss, parsed, lines);
  } catch (err) {
    lines.unshift('The restore stopped part way: ' + errorText_(err), 'Run Logbook > Developer > Purge all entries..., then try again.');
    return { ok: false, lines: lines };
  }
  try {
    runSetup_(ss, { backup: false });
    lines.push('The setup ran: dropdowns, Dashboard and Charts are rebuilt, and an older backup was brought up to date.');
  } catch (err) {
    lines.push('The data is restored, but the setup stopped: ' + errorText_(err), 'Run Logbook > Set up / upgrade sheet.');
    return { ok: false, lines: lines };
  }
  parsed.warnings.forEach(function (w) { lines.push('Note: ' + w); });
  if (parsed.skipped.length) lines.push('Skipped, because this version does not know them: ' + parsed.skipped.join(', ') + '.');
  lines.push('Done. Close this window and reload the spreadsheet.');
  return { ok: true, lines: lines };
}

/** The files of a backup ZIP (base64 text) as { name: text }. Folders and junk files are ignored. */
function backupUnzip_(base64) {
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), 'application/zip', 'backup.zip');
  const files = {};
  Utilities.unzip(blob).forEach(function (b) {
    const name = backupFileKey_(b.getName());
    if (name) files[name] = b.getDataAsString('UTF-8');
  });
  return files;
}

/**
 * How many entries each place holds, counted the way the purge counts them:
 * a table key per table, 'pilot' for the Pilot tab and 'summary' for the
 * previous totals. Used to refuse a restore into a logbook that has entries.
 */
function restoreEntryCounts_(ss, readSnapshot) {
  const snapshot = readSnapshot || backupSnapshot_(ss);
  const counts = {};
  Object.keys(snapshot.tables).forEach(function (k) { counts[k] = nonEmptyRows_(snapshot.tables[k]).length; });
  counts.pilot = snapshot.keyValues.pilot.filter(function (r) { return r[1] !== ''; }).length +
    Object.keys(snapshot.pilotSections).reduce(function (n, k) { return n + nonEmptyRows_(snapshot.pilotSections[k]).length; }, 0);
  counts.summary = snapshot.keyValues['summary-previous'].filter(function (r) { return r[1] !== ''; }).length;
  return counts;
}

/**
 * Writes a parsed backup (see backupParse_) into the empty logbook. Script
 * writes do not run the typing script, so nothing is recomputed or renamed.
 * Adds a line per part to `lines`.
 */
function restoreWrite_(ss, parsed, lines) {
  const text = function (value) {
    // A text that starts with "=" would become a formula; the apostrophe keeps it text.
    return typeof value === 'string' && value.charAt(0) === '=' ? '\'' + value : value;
  };

  // Room first, before any entry is written. A new template has one entry row in the address
  // history, so a backup with two addresses used to stop the restore half way, after the
  // tables were already written (code review of 1.0.0, finding 4). One empty row stays
  // below the entries, the way the typing script keeps one ready.
  PILOT_SECTIONS.forEach(function (section) {
    const rows = parsed.sections[section.key] || [];
    if (rows.length) pilotSectionRoom_(ss, section, rows.length + 1);
  });

  backupTables_().forEach(function (t) {
    const data = parsed.tables[t.key];
    if (!data || !data.rows.length) return;
    const sheet = findTab_(ss, t.key);
    if (!sheet) { lines.push('The tab for ' + t.key + ' is missing, so its ' + data.rows.length + ' rows were skipped.'); return; }
    const map = findColumns_(sheet);
    const need = data.rows.length + 1;
    if (sheet.getMaxRows() < need) sheet.insertRowsAfter(sheet.getMaxRows(), need - sheet.getMaxRows());
    // Columns that sit next to each other are written in one call (calculated columns in between are left alone).
    const present = data.keys.map(function (key, i) { return { col: map[key], i: i }; })
      .filter(function (c) { return c.col; })
      .sort(function (a, b) { return a.col - b.col; });
    const runs = [];
    present.forEach(function (c) {
      const last = runs[runs.length - 1];
      if (last && last[last.length - 1].col === c.col - 1) last.push(c); else runs.push([c]);
    });
    runs.forEach(function (run) {
      sheet.getRange(2, run[0].col, data.rows.length, run.length)
        .setValues(data.rows.map(function (r) { return run.map(function (c) { return text(r[c.i]); }); }));
    });
    lines.push(tabByKey_(t.key).name + ': ' + data.rows.length + ' rows restored.');
  });

  // Pilot tab: single fields, then the two sections.
  const pilot = parsed.keyValues.pilot || [];
  pilot.forEach(function (kv) {
    const range = ss.getRangeByName(PILOT_RANGE_PREFIX + kv[0]);
    if (range) range.setValue(text(kv[1]));
  });
  if (pilot.length) lines.push('Pilot: ' + pilot.length + ' details restored.');
  PILOT_SECTIONS.forEach(function (section) {
    const rows = parsed.sections[section.key] || [];
    if (!rows.length) return;
    const range = ss.getRangeByName(PILOT_RANGE_PREFIX + section.key);
    if (!range) { lines.push('The Pilot tab has no "' + section.title + '" block, so its rows were skipped.'); return; }
    if (rows.length > range.getNumRows()) throw new Error('"' + section.title + '" has ' + rows.length + ' rows, but the Pilot tab only has room for ' + range.getNumRows() + '.');
    range.offset(0, 0, rows.length, section.columns.length).setValues(rows.map(function (r) { return r.map(text); }));
    lines.push('Pilot, ' + section.title + ': ' + rows.length + ' rows restored.');
  });

  [['settings', 'settings'], ['print-settings', 'printSettings']].forEach(function (pair) {
    const kvs = parsed.keyValues[pair[0]] || [];
    if (!kvs.length) return;
    const sheet = findTab_(ss, pair[1]);
    if (!sheet || sheet.getLastRow() < 2) return;
    const range = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3);
    const keys = range.getValues().map(function (r) { return r[0]; });
    const column = sheet.getRange(2, 3, keys.length, 1);
    // Start from what is there (a formula stays a formula), then put in the backup's values.
    // A blank value from the backup is written too: the pilot cleared that setting on purpose.
    const formulas = column.getFormulas();
    const cells = column.getValues().map(function (r, i) { return [formulas[i][0] !== '' ? formulas[i][0] : r[0]]; });
    let done = 0;
    kvs.forEach(function (kv) {
      const row = keys.indexOf(kv[0]);
      if (row === -1) return;
      if (kv[1] === '' && RESTORE_NEVER_BLANK_SETTINGS.indexOf(kv[0]) !== -1) return;
      cells[row][0] = text(kv[1]);
      done++;
    });
    column.setValues(cells);
    lines.push(tabByKey_(pair[1]).name + ': ' + done + ' of ' + kvs.length + ' values restored.');
  });

  const costs = findTab_(ss, 'costs');
  const costRows = { displayCurrency: 3, from: 4, to: 5 };
  (parsed.keyValues['costs-inputs'] || []).forEach(function (kv) {
    if (costs && costRows[kv[0]]) costs.getRange(costRows[kv[0]], 2).setValue(kv[1]);
  });

  const summary = findTab_(ss, 'summary');
  const totals = dashboardTotals_();
  (parsed.keyValues['summary-previous'] || []).forEach(function (kv) {
    const i = totals.map(function (t) { return t.label; }).indexOf(kv[0]);
    if (summary && i !== -1) summary.getRange(3, 2 + i).setValue(kv[1]);
  });

  (parsed.keyValues['script-memory'] || []).forEach(function (kv) {
    if (kv[0] === 'autoAdded') writeFileMeta_(ss, AUTO_ADDED_META_KEY, kv[1]);
  });
}

// ---------------------------------------------------------------------------
// Automatic backups
// ---------------------------------------------------------------------------

const AUTOMATIC_BACKUP_HANDLER_ = 'automaticBackup';
const AUTOMATIC_BACKUP_PROPERTY_ = 'automaticBackup';

/** 'off', 'weekly' or 'monthly': a trigger must exist for it to count (a copy of the sheet has none). */
function automaticBackupChoice_() {
  const has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === AUTOMATIC_BACKUP_HANDLER_; });
  if (!has) return 'off';
  const saved = PropertiesService.getDocumentProperties().getProperty(AUTOMATIC_BACKUP_PROPERTY_);
  return saved === 'monthly' ? 'monthly' : 'weekly';
}

/** Logbook > Backup > Automatic backups...: choose Off, Weekly or Monthly. */
function automaticBackups() {
  const current = automaticBackupChoice_();
  const radio = function (value, label) {
    return '<p><label><input type="radio" name="c" value="' + value + '"' + (current === value ? ' checked' : '') + '> ' + label + '</label></p>';
  };
  const html = '<div style="font:13px Arial">' +
    '<p>The logbook saves a backup ZIP in the "' + printEscape_(BACKUP_FOLDER_NAME) + '" folder by itself, at night. ' +
    'The newest ' + BACKUP_KEEP_AUTOMATIC + ' automatic backups of this logbook are kept; older ones are moved to the Drive bin. Backups you make with Export backup now, backups of other logbooks and backups made before version 1.0.1 are never deleted.</p>' +
    radio('off', 'Off') + radio('weekly', 'Weekly (Mondays)') + radio('monthly', 'Monthly (the 1st)') +
    '<p><button id="go" onclick="save()">Save</button></p><div id="out" style="white-space:pre-wrap"></div>' +
    '<p style="color:#555">A copy of this spreadsheet does not copy the schedule: turn it on again in the copy. ' +
    'The first time, Google asks for one more permission (to run when you are not there).</p>' +
    '<script>function save() {' +
    ' var c = document.querySelector("input[name=c]:checked").value; var out = document.getElementById("out");' +
    ' document.getElementById("go").disabled = true; out.textContent = "Saving...";' +
    ' google.script.run.withSuccessHandler(function (t) { out.textContent = t; document.getElementById("go").disabled = false; })' +
    '  .withFailureHandler(function (e) { out.textContent = "Not saved: " + e.message; document.getElementById("go").disabled = false; })' +
    '  .setAutomaticBackup(c); }</script></div>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(480).setHeight(400), 'Automatic backups');
}

/** Called by the dialog. Replaces any existing schedule and returns the text to show. */
function setAutomaticBackup(choice) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === AUTOMATIC_BACKUP_HANDLER_) ScriptApp.deleteTrigger(t);
  });
  const props = PropertiesService.getDocumentProperties();
  if (choice === 'weekly') {
    ScriptApp.newTrigger(AUTOMATIC_BACKUP_HANDLER_).timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(3).create();
  } else if (choice === 'monthly') {
    ScriptApp.newTrigger(AUTOMATIC_BACKUP_HANDLER_).timeBased().onMonthDay(1).atHour(3).create();
  } else {
    props.deleteProperty(AUTOMATIC_BACKUP_PROPERTY_);
    return 'Automatic backups are off.';
  }
  props.setProperty(AUTOMATIC_BACKUP_PROPERTY_, choice);
  return 'Saved: ' + choice + ' backups, around 3 a.m. (spreadsheet time zone).';
}

/** Run by the schedule: makes an automatic backup, then deletes the oldest ones of this logbook beyond the limit. */
function automaticBackup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const result = exportBackup_(ss, true);
  backupPrune_(result.folder, ss.getId());
}

/**
 * Moves the oldest automatic backups of the logbook with this spreadsheet ID
 * to the bin (see automaticBackupsToDelete_). Files of other logbooks, files
 * without our description and files made by hand are never touched.
 */
function backupPrune_(folder, ownId, keep) {
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    const name = f.getName();
    // Only automatic backup names can be pruned, so only they need the (slower) description.
    if (automaticBackupKey_(name) !== '') files.push({ name: name, description: f.getDescription(), file: f });
  }
  automaticBackupsToDelete_(files, ownId, keep).forEach(function (x) { x.file.setTrashed(true); });
}
