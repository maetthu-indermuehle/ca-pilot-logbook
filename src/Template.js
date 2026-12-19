/**
 * The blank template (docs/developer/template.md).
 *
 * A release updates the template in place: the code is pushed, and the setup
 * runs in the template. The release workflow on GitHub runs it from outside
 * with the Apps Script API (`clasp run setupFromApi`), so there is no popup.
 * Afterwards the template check makes sure the template is still blank and on
 * the new version. The owner can also run Logbook > Set up / upgrade sheet in
 * the template by hand: the popup then shows the same check.
 */

/** The template's spreadsheet ID, taken from its link on the About tab. */
function templateSpreadsheetId_() {
  return ABOUT_TEMPLATE_URL.split('/d/')[1].split('/')[0];
}

/** True when the spreadsheet is the template (a copy has an ID of its own). */
function isTemplate_(ss) {
  return ss.getId() === templateSpreadsheetId_();
}

/**
 * Runs the setup in the template, without a popup, and checks the result.
 * Called by the release workflow with `clasp run setupFromApi`. Returns what
 * the workflow prints: { ok, release, structureVersion, seconds, problems,
 * log, slowest }. `ok` is false when the template check found a problem.
 */
function setupFromApi() {
  const ss = SpreadsheetApp.openById(templateSpreadsheetId_());
  const started = Date.now();
  // No backup: the template has no flights, and a backup would add a file next to it.
  const result = runSetup_(ss, { backup: false });
  const problems = templateProblems_(ss);
  return {
    ok: problems.length === 0,
    release: LOGBOOK_VERSION,
    structureVersion: SCHEMA_VERSION,
    seconds: Math.round((Date.now() - started) / 1000),
    problems: problems,
    log: result.log,
    slowest: result.timings.slice().sort(function (x, y) { return y.seconds - x.seconds; }).slice(0, 12),
  };
}

/** The template check on a spreadsheet: a list of problems, empty when it is a blank logbook on this release. */
function templateProblems_(ss) {
  return templateProblemsFrom_(templateSnapshot_(ss));
}

/**
 * What the template check needs to know, read from the spreadsheet:
 * { structureVersion, release, tabs: [key or null per tab, in order],
 * entries: { tab key: rows or values with entries }, settings: { named range: value },
 * autoAdded, protections: [description] }.
 */
function templateSnapshot_(ss) {
  const known = tabMap_(ss);
  const keyOf = {};
  Object.keys(known).forEach(function (key) { keyOf[known[key].getSheetId()] = key; });

  const entries = {};
  Object.keys(TABLES).forEach(function (table) {
    const sheet = known[table];
    if (!sheet || sheet.getMaxRows() < 2) return;
    const map = findColumns_(sheet);
    const columns = entryColumnKeys_(table).filter(function (k) { return map[k]; }).map(function (k) { return map[k]; });
    const data = sheet.getRange(2, 1, sheet.getMaxRows() - 1, sheet.getMaxColumns()).getValues();
    entries[table] = data.filter(function (row) {
      return columns.some(function (c) { return row[c - 1] !== ''; });
    }).length;
  });
  let pilot = 0;
  PILOT_FIELDS.map(function (f) { return f.key; }).concat(PILOT_SECTIONS.map(function (s) { return s.key; })).forEach(function (key) {
    const range = ss.getRangeByName(PILOT_RANGE_PREFIX + key);
    if (!range) return;
    pilot += range.getValues().reduce(function (n, row) { return n + row.filter(function (v) { return v !== ''; }).length; }, 0);
  });
  entries.pilot = pilot;
  if (known.summary) {
    entries.summary = known.summary.getRange(3, 2, 1, dashboardTotals_().length).getValues()[0]
      .filter(function (v) { return v !== ''; }).length;
  }

  const settings = {};
  SETTINGS.forEach(function (s) { settings['Settings_' + s.key] = valueOfNamedRange_(ss, 'Settings_' + s.key); });
  PRINT_SETTINGS.forEach(function (s) { settings[PRINT_RANGE_PREFIX + s.key] = valueOfNamedRange_(ss, PRINT_RANGE_PREFIX + s.key); });

  const protections = [];
  ss.getSheets().forEach(function (sheet) {
    [SpreadsheetApp.ProtectionType.SHEET, SpreadsheetApp.ProtectionType.RANGE].forEach(function (type) {
      sheet.getProtections(type).forEach(function (p) { protections.push(p.getDescription()); });
    });
  });

  return {
    structureVersion: readFileMeta_(ss, VERSION_META_KEY),
    release: readFileMeta_(ss, LOGBOOK_VERSION_META_KEY),
    tabs: ss.getSheets().map(function (sheet) { return keyOf[sheet.getSheetId()] || null; }),
    tabNames: ss.getSheets().map(function (sheet) { return sheet.getName(); }),
    entries: entries,
    settings: settings,
    autoAdded: readFileMeta_(ss, AUTO_ADDED_META_KEY) !== null,
    protections: protections,
  };
}

/** The value of a one-cell named range, or undefined when the range is missing. */
function valueOfNamedRange_(ss, name) {
  const range = ss.getRangeByName(name);
  return range ? range.getValue() : undefined;
}

/** The template check itself (pure, tested in Node): the problems found in a snapshot. */
function templateProblemsFrom_(snap) {
  const problems = [];
  if (snap.release !== LOGBOOK_VERSION) {
    problems.push('The file says release ' + snap.release + ', the script is release ' + LOGBOOK_VERSION + '.');
  }
  if (snap.structureVersion !== String(SCHEMA_VERSION)) {
    problems.push('The file says structure version ' + snap.structureVersion + ', the script has ' + SCHEMA_VERSION + '.');
  }

  const expected = TABS.map(function (tab) { return tab.key; });
  if (snap.tabs.join(',') !== expected.join(',')) {
    const extra = snap.tabs.map(function (key, i) { return key ? null : snap.tabNames[i]; }).filter(Boolean);
    problems.push('The tabs are not exactly the logbook tabs in their order' +
      (extra.length ? ' (tabs that do not belong to the logbook: ' + extra.join(', ') + ')' : '') + '.');
  }

  Object.keys(snap.entries).forEach(function (key) {
    const n = snap.entries[key];
    if (n) problems.push(tabByKey_(key).name + ' is not empty (' + n + (key === 'pilot' || key === 'summary' ? ' values' : ' rows') + ').');
  });

  const defaults = [];
  SETTINGS.forEach(function (s) { defaults.push({ name: 'Settings_' + s.key, tab: 'Settings', setting: s }); });
  PRINT_SETTINGS.forEach(function (s) { defaults.push({ name: PRINT_RANGE_PREFIX + s.key, tab: 'Print Settings', setting: s }); });
  defaults.forEach(function (d) {
    const value = snap.settings[d.name];
    if (value === undefined) {
      problems.push(d.tab + ': "' + d.setting.label + '" is missing.');
    } else if (String(value) !== String(d.setting.value)) {
      problems.push(d.tab + ': "' + d.setting.label + '" is "' + value + '", not the default "' + d.setting.value + '".');
    }
  });

  if (snap.autoAdded) problems.push('The typing script remembers rows it added: the template was used for entries.');

  const seen = {};
  snap.protections.forEach(function (description) {
    if (description.indexOf(PROTECTION_PREFIX) !== 0) {
      problems.push('A protection not made by the setup: "' + description + '".');
    } else if (seen[description]) {
      problems.push('The protection "' + description + '" exists twice.');
    }
    seen[description] = true;
  });
  return problems;
}

/** The lines of the template check for the setup popup in the template. */
function templateCheckText_(problems) {
  if (!problems.length) return 'Template check: blank, and on release ' + LOGBOOK_VERSION + '. OK.';
  return 'Template check: ' + problems.length + ' problem' + (problems.length === 1 ? '' : 's') + '.\n' +
    problems.map(function (p) { return '  ' + p; }).join('\n');
}
