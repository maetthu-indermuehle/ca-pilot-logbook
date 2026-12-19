/**
 * Builds or upgrades the sheet structure from the definitions in Schema.js.
 * This file holds the entry points and the shared helpers; the work is split
 * over SetupTables.js (the table tabs), SetupPilot.js (the Pilot tab),
 * SetupPages.js (Lists, Settings, Summary, Costs, Dashboard) and
 * Migrations.js (upgrades of existing data).
 *
 * Rules (see CLAUDE.md and docs/developer/sheet-setup.md):
 * - Safe to run again at any time. It adds what is missing and re-applies
 *   headers, formats, dropdowns, validation and protection.
 * - It never deletes a tab, column or row that holds data, never changes
 *   cells you typed, and leaves columns it does not know alone.
 * - Before changing a sheet that already has flights, it saves a backup copy
 *   of the whole spreadsheet to a "Logbook backups" subfolder next to it.
 *
 * It runs in two passes, because the tabs refer to each other: first every
 * tab and column is created and tagged, then headers, formats, dropdowns and
 * formulas are applied.
 */
function setupSheet() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const started = Date.now();
  const result = runSetup_(ss, { backup: true });
  const seconds = Math.round((Date.now() - started) / 1000);

  // Structure versions up to 4 kept the layout in the script's document
  // properties. It now lives in the file (see Layout below).
  PropertiesService.getDocumentProperties().deleteProperty('layout');
  PropertiesService.getDocumentProperties().deleteProperty('schemaVersion');

  // The About tab is the first thing to read, with the disclaimer.
  ss.setActiveSheet(result.sheets.about);
  const changes = result.log.length ? result.log.join('\n') : 'Nothing to add. Formats, dropdowns and protection were re-applied.';
  const slowest = result.timings.slice().sort(function (x, y) { return y.seconds - x.seconds; }).slice(0, 12)
    .map(function (t) { return '  ' + t.label + ': ' + t.seconds + ' s'; }).join('\n');
  const timeText = '\n\nTook ' + seconds + ' seconds. The slowest parts:\n' + slowest;
  // In the template itself, also check that it is still blank (see Template.js).
  const templateText = isTemplate_(ss) ? '\n\n' + templateCheckText_(templateProblems_(ss)) : '';
  ui.alert('Logbook setup (release ' + LOGBOOK_VERSION + ', structure version ' + SCHEMA_VERSION + ')', changes + templateText + timeText, ui.ButtonSet.OK);
}

/**
 * The setup itself, for any spreadsheet and without the popup (the self-test
 * runs it on a throwaway spreadsheet). Returns { log, sheets }.
 */
function runSetup_(ss, options) {
  namedRangeCache_ = null;
  protectionPool_ = null;
  setupProfile_ = {};
  const log = [];
  // How long each step took, in seconds (shown by the self-test).
  const timings = [];
  const step = function (label, fn) {
    const started = Date.now();
    // Every step can safely be run again, so a temporary Google error only costs a repeat.
    const result = retry_(fn, function (message) {
      log.push('A temporary Google error repeated the step "' + label + '" (' + message.slice(0, 80) + ').');
    });
    timings.push({ label: label, seconds: Math.round((Date.now() - started) / 100) / 10 });
    return result;
  };

  if (options.backup) step('backup', function () { backupIfNeeded_(ss, log); });
  step('tag visibility', function () { documentVisibility_(ss); });

  // Pass 1: tabs and table columns exist and are tagged.
  const sheets = {};
  const fresh = {};
  step('tabs', function () {
    const known = tabMap_(ss);
    BUILD_ORDER.forEach(function (key) {
      const result = ensureTab_(ss, tabByKey_(key), log, known);
      sheets[key] = result.sheet;
      fresh[key] = result.fresh;
    });
  });
  const maps = {};
  // The saved layout is trusted for a table when its header row still matches: searching the tags is slow.
  const saved = loadLayout_(ss);
  Object.keys(TABLES).forEach(function (key) {
    maps[key] = step('columns ' + key, function () {
      return ensureColumns_(sheets[key], key, fresh[key], log, saved && saved.columns ? saved.columns[key] : null);
    });
  });

  // Pass 2: content, formats, dropdowns, formulas, protection.
  step('lists', function () { buildLists_(ss, sheets.lists, fresh.lists, log); });
  step('settings', function () { buildSettings_(ss, sheets.settings, fresh.settings, log); });
  step('print settings', function () { buildPrintSettings_(ss, sheets.printSettings, fresh.printSettings, log); });
  step('pilot', function () { buildPilot_(ss, sheets.pilot, fresh.pilot, log); });
  const ref = function (tab, key) {
    const letter = columnLetter_(maps[tab][key]);
    return quoteSheetName_(sheets[tab].getName()) + '!' + letter + '2:' + letter;
  };
  // Migrations that must run before the formulas are written (typed values would block them).
  step('migrate', function () {
    migrateTotalColumn_(sheets.flights, maps.flights, fresh.flights, log);
  });
  Object.keys(TABLES).forEach(function (key) {
    step('apply ' + key, function () { applyTable_(ss, key, sheets, maps, ref); });
  });
  // Migrations that write into dropdown columns run after the dropdowns are renewed: a
  // dropdown keeps the cells of its list from when it was made, so before that it would
  // still reject list values added since (for example the kind "Language proficiency").
  step('migrate rows', function () {
    migrateLanguageProficiency_(ss, sheets, maps, log);
  });
  step('summary', function () { buildSummary_(sheets, fresh.summary, ref); });
  step('costs', function () { buildCosts_(ss, sheets, fresh.costs); });
  step('about', function () { buildAbout_(sheets, fresh.about); });
  step('licence', function () { buildLicence_(sheets, fresh.licence); });
  step('charts', function () { buildCharts_(ss, sheets, fresh.charts); });
  step('dashboard', function () { buildDashboard_(sheets, fresh.dashboard, ref); });

  step('protection cleanup', function () { removeStaleProtections_(); });

  step('layout and tab order', function () {
    saveLayout_(ss, sheets, maps);
    orderTabs_(ss, sheets);
    removeEmptyDefaultSheet_(ss, log);
    writeFileMeta_(ss, VERSION_META_KEY, String(SCHEMA_VERSION));
    writeFileMeta_(ss, LOGBOOK_VERSION_META_KEY, LOGBOOK_VERSION);
  });
  // What the steps spent their time on, for the self-test report (the biggest first).
  Object.keys(setupProfile_).sort(function (x, y) { return setupProfile_[y] - setupProfile_[x]; }).forEach(function (label) {
    timings.push({ label: 'inside the steps, ' + label, seconds: Math.round(setupProfile_[label] * 10) / 10 });
  });
  setupProfile_ = null;
  return { log: log, sheets: sheets, timings: timings };
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------

/** The TABS entry of a tab key, for example tabByKey_('flights').name is "Flights". */
function tabByKey_(key) {
  return TABS.filter(function (t) { return t.key === key; })[0];
}

/** Sheet name for use in a formula: 'Aircraft Types' (always quoted). */
function quoteSheetName_(name) {
  return "'" + name.replace(/'/g, "''") + "'";
}

/**
 * A whole tab from row 1 as a formula reference, for example 'Flights'!A1:BH.
 * Custom functions get tabs this way, header row included.
 */
function wholeTabRef_(sheet) {
  return quoteSheetName_(sheet.getName()) + '!A1:' + columnLetter_(sheet.getMaxColumns());
}

/** All tagged tabs at once, as { key: sheet }: one search instead of one per tab. */
function tabMap_(ss) {
  const map = {};
  ss.createDeveloperMetadataFinder()
    .withKey(TAB_META_KEY)
    .withLocationType(SpreadsheetApp.DeveloperMetadataLocationType.SHEET)
    .find()
    .forEach(function (m) { map[m.getValue()] = m.getLocation().getSheet(); });
  return map;
}

/** Finds a tab by its key tag. Returns null if there is none. */
function findTab_(ss, key) {
  const found = ss.createDeveloperMetadataFinder()
    .withKey(TAB_META_KEY)
    .withValue(key)
    .withLocationType(SpreadsheetApp.DeveloperMetadataLocationType.SHEET)
    .find();
  return found.length ? found[0].getLocation().getSheet() : null;
}

/**
 * Returns the tab for a key. Uses the tagged tab, or an untagged tab with the
 * same name, or creates a new one. `fresh` is true only for a new tab.
 */
function ensureTab_(ss, tab, log, known) {
  let sheet = known ? known[tab.key] : findTab_(ss, tab.key);
  if (sheet) return { sheet: sheet, fresh: false };

  sheet = ss.getSheetByName(tab.name);
  let fresh = false;
  if (sheet) {
    log.push('Tab "' + tab.name + '": existing tab taken over.');
  } else {
    sheet = ss.insertSheet(tab.name);
    fresh = true;
    log.push('Tab "' + tab.name + '": created.');
  }
  sheet.addDeveloperMetadata(TAB_META_KEY, tab.key, SpreadsheetApp.DeveloperMetadataVisibility.DOCUMENT);
  return { sheet: sheet, fresh: fresh };
}

/** Puts the logbook tabs in the order of TABS (moving only tabs out of place). Other tabs end up after them. */
function orderTabs_(ss, sheets) {
  let position = 1;
  TABS.forEach(function (tab) {
    const sheet = sheets[tab.key];
    if (!sheet) return;
    if (sheet.getIndex() !== position) {
      ss.setActiveSheet(sheet);
      ss.moveActiveSheet(position);
    }
    position++;
  });
}

/** Deletes the empty "Sheet1" that every new spreadsheet starts with. */
function removeEmptyDefaultSheet_(ss, log) {
  const sheet = ss.getSheetByName('Sheet1');
  if (!sheet || ss.getSheets().length < 2) return;
  if (sheet.getDeveloperMetadata().length) return;
  if (sheet.getLastRow() > 0 || sheet.getLastColumn() > 0) return;
  ss.deleteSheet(sheet);
  log.push('Tab "Sheet1": empty, removed.');
}

/** Sets the number of columns of a tab the script just created. */
function sizeFreshColumns_(sheet, count) {
  const max = sheet.getMaxColumns();
  if (max < count) sheet.insertColumnsAfter(max, count - max);
  if (max > count) sheet.deleteColumns(count + 1, max - count);
}

// ---------------------------------------------------------------------------
// Layout: saved tab and column positions for the typing script
// ---------------------------------------------------------------------------

/**
 * Saves { tabs: { key: sheetId }, columns: { table: { column: number } } } in
 * the spreadsheet file, so the typing script doesn't have to search the tags
 * on every edit. It checks the saved positions itself (see OnEdit.js).
 */
function saveLayout_(ss, sheets, maps) {
  const tabs = {};
  Object.keys(sheets).forEach(function (key) { tabs[key] = sheets[key].getSheetId(); });
  writeFileMeta_(ss, LAYOUT_META_KEY, JSON.stringify({ tabs: tabs, columns: maps }));
}

/** The saved layout of a spreadsheet, or null before the first setup. */
function loadLayout_(ss) {
  const raw = readFileMeta_(ss, LAYOUT_META_KEY);
  return raw ? JSON.parse(raw) : null;
}

/** Developer metadata on the spreadsheet itself (not on a tab or column). */
function fileMeta_(ss, key) {
  return ss.createDeveloperMetadataFinder()
    .withKey(key)
    .withLocationType(SpreadsheetApp.DeveloperMetadataLocationType.SPREADSHEET)
    .find()[0] || null;
}

/** The value of a file-level tag, or null. */
function readFileMeta_(ss, key) {
  const m = fileMeta_(ss, key);
  return m ? m.getValue() : null;
}

/** Sets a file-level tag, creating it if needed. */
function writeFileMeta_(ss, key, value) {
  const m = fileMeta_(ss, key);
  if (m) m.setValue(value);
  else ss.addDeveloperMetadata(key, value, SpreadsheetApp.DeveloperMetadataVisibility.DOCUMENT);
}

/**
 * Makes the tab and column tags visible to any script of the document, not
 * only to this script project. A copy of the spreadsheet (a backup, or
 * File > Make a copy) gets its own copy of the script, which would otherwise
 * not see the tags and would add every column again.
 */
function documentVisibility_(ss) {
  const project = SpreadsheetApp.DeveloperMetadataVisibility.PROJECT;
  [TAB_META_KEY, COLUMN_META_KEY].forEach(function (key) {
    ss.createDeveloperMetadataFinder().withKey(key).find().forEach(function (m) {
      if (m.getVisibility() === project) m.setVisibility(SpreadsheetApp.DeveloperMetadataVisibility.DOCUMENT);
    });
  });
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/**
 * Named ranges of the spreadsheet by name. Fetching the list is slow, so it
 * is read once per setup run (runSetup_ clears it first).
 */
let namedRangeCache_ = null;

/** Creates a named range, or moves an existing one to the new range. */
function setNamedRange_(ss, name, range) {
  const load = function () {
    namedRangeCache_ = {};
    ss.getNamedRanges().forEach(function (n) { namedRangeCache_[n.getName()] = n; });
  };
  if (!namedRangeCache_) load();
  if (namedRangeCache_[name] === true) load(); // created earlier in this run
  const existing = namedRangeCache_[name];
  if (existing) {
    existing.setRange(range);
  } else {
    ss.setNamedRange(name, range);
    namedRangeCache_[name] = true;
  }
}

/**
 * The setup's own protections (their description starts with PROTECTION_PREFIX), as they were
 * when each tab's builder started: { sheetId: [{ protection, type, description, range, kept }] }.
 * A builder calls removeOwnProtections_ first, then protectWithWarning_ or
 * protectSheetWithWarning_ for every protection it wants. One that already exists with the
 * same description, range and warning is kept as it is (creating a protection is slow), and
 * removeStaleProtections_ removes the ones nobody asked for at the end of the run.
 */
let protectionPool_ = null;

/** Time spent in parts of the steps, in seconds, by label; the self-test shows it. Null when nobody looks. */
let setupProfile_ = null;

/** Runs `fn` and adds its time to `label` in setupProfile_ (when a run keeps one). */
function profiled_(label, fn) {
  if (!setupProfile_) return fn();
  const started = Date.now();
  try {
    return fn();
  } finally {
    setupProfile_[label] = (setupProfile_[label] || 0) + (Date.now() - started) / 1000;
  }
}

/**
 * Starts the protections of a tab: reads the ones this script made earlier. Nothing is removed
 * here (see protectionPool_). Calling it again for the same tab, for example when a step is
 * repeated after a temporary Google error, reads them again.
 */
function removeOwnProtections_(sheet) {
  profiled_('protection: read', function () {
    if (!protectionPool_) protectionPool_ = {};
    const entries = [];
    [SpreadsheetApp.ProtectionType.RANGE, SpreadsheetApp.ProtectionType.SHEET].forEach(function (type) {
      sheet.getProtections(type).forEach(function (p) {
        const description = p.getDescription();
        if (description.indexOf(PROTECTION_PREFIX) !== 0) return;
        entries.push({
          protection: p,
          type: type,
          description: description,
          range: type === SpreadsheetApp.ProtectionType.RANGE ? p.getRange().getA1Notation() : '',
          warningOnly: p.isWarningOnly(),
          kept: false,
        });
      });
    });
    protectionPool_[sheet.getSheetId()] = entries;
  });
}

/** Marks an existing protection that matches as kept, and says whether there was one. */
function keepProtection_(sheet, type, description, range) {
  const entries = (protectionPool_ && protectionPool_[sheet.getSheetId()]) || [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (!e.kept && e.type === type && e.description === description && e.range === range && e.warningOnly) {
      e.kept = true;
      return true;
    }
  }
  return false;
}

/** Protects a range with a warning only: editing is possible after a confirmation. */
function protectWithWarning_(range, label) {
  profiled_('protection: keep or create', function () {
    const description = PROTECTION_PREFIX + label;
    if (keepProtection_(range.getSheet(), SpreadsheetApp.ProtectionType.RANGE, description, range.getA1Notation())) return;
    range.protect().setWarningOnly(true).setDescription(description);
  });
}

/** Protects a whole tab with a warning only. */
function protectSheetWithWarning_(sheet, label) {
  profiled_('protection: keep or create', function () {
    const description = PROTECTION_PREFIX + label;
    if (keepProtection_(sheet, SpreadsheetApp.ProtectionType.SHEET, description, '')) return;
    sheet.protect().setWarningOnly(true).setDescription(description);
  });
}

/** At the end of the run: removes the setup's protections that no builder asked for again. */
function removeStaleProtections_() {
  profiled_('protection: remove', function () {
    Object.keys(protectionPool_ || {}).forEach(function (id) {
      protectionPool_[id].forEach(function (e) { if (!e.kept) e.protection.remove(); });
    });
    protectionPool_ = null;
  });
}

/** Header colours of the tabs that are not tables (the table columns use COLUMN_GROUPS). */
const HEADER_COLORS = { blue: '#c9daf8', grey: '#d9d9d9' };

/** Formats a header row. */
function styleHeaderRow_(range, color) {
  range
    .setFontWeight('bold')
    .setBackground(color)
    .setWrap(true)
    .setVerticalAlignment('middle')
    .setHorizontalAlignment('center');
}

// ---------------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------------

/** Copies the whole spreadsheet to the backup folder if Flights has any flight. */
function backupIfNeeded_(ss, log) {
  const flights = findTab_(ss, 'flights');
  if (!flights || flights.getMaxRows() < 2) return;
  const dateColumn = findColumns_(flights).date;
  if (!dateColumn) return;
  const dates = flights.getRange(2, dateColumn, flights.getMaxRows() - 1, 1).getValues();
  const hasFlights = dates.some(function (row) { return row[0] !== ''; });
  if (!hasFlights) return;

  backupCopy_(ss, 'backup', log);
}

/** Saves a copy of the whole spreadsheet to the backup folder, named "<name> <label> <date time>". */
function backupCopy_(ss, label, log) {
  const file = DriveApp.getFileById(ss.getId());
  const target = folderNextTo_(file, BACKUP_FOLDER_NAME);
  const stamp = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HHmm');
  const name = ss.getName() + ' ' + label + ' ' + stamp;
  file.makeCopy(name, target.folder);
  log.push('Backup: "' + name + '" saved in "' + target.where + '".');
}

/**
 * Returns a subfolder with the given name next to the file (created when
 * missing), as { folder, where }. Used for the backups and the printouts.
 * Falls back to My Drive if the file's folder can't be used (for example a
 * folder shared with you without edit rights).
 */
function folderNextTo_(file, folderName) {
  const findOrCreate = function (parent) {
    const existing = parent.getFoldersByName(folderName);
    return existing.hasNext() ? existing.next() : parent.createFolder(folderName);
  };
  const parents = file.getParents();
  if (parents.hasNext()) {
    const parent = parents.next();
    try {
      return { folder: findOrCreate(parent), where: parent.getName() + ' / ' + folderName };
    } catch (e) {
      // No edit rights on the spreadsheet's folder: use My Drive instead.
    }
  }
  return { folder: findOrCreate(DriveApp.getRootFolder()), where: 'My Drive / ' + folderName + ' (the spreadsheet\'s own folder could not be used)' };
}
