/**
 * Self-test: Logbook > Developer > Run self-test.
 *
 * Tests what Node can't: the setup on a real spreadsheet, what Google Sheets
 * calculates, the typing script and the Dashboard inputs. It works on a
 * throwaway spreadsheet, never on this spreadsheet itself. The throwaway
 * spreadsheet gets a folder of its own (next to this spreadsheet), so the
 * backups, printouts and copies the test makes never mix with real ones:
 *
 * 1. runs the setup on an empty spreadsheet;
 * 2. types test rows (by calling the typing script on them) and checks the
 *    results and the calculated columns;
 * 3. does the same for Aircraft, Checkouts, Certifications, Expenses and the
 *    Pilot tab;
 * 4. feeds the cell values through the Dashboard rules;
 * 5. moves a column, rebuilds an old structure (version 13), runs the setup
 *    again and checks that it followed the column, upgraded the old parts and
 *    changed no data;
 * 6. purges all entries.
 *
 * selfTestStart, selfTestPart and selfTestFinish have no trailing underscore
 * because the dialog calls them with google.script.run, which can't call
 * private functions.
 *
 * A small dialog starts each part separately, so each one is its own script
 * run with its own 6-minute limit, and shows how long each took. On success
 * the throwaway folder with the spreadsheet is deleted (moved to the trash).
 * On a failure it is kept, and the report links to it.
 *
 * Not covered: the LOGBOOK_STATUS cell itself (a custom function only works
 * in the spreadsheet its script belongs to), and how things look.
 */
function selfTest() {
  const html = HtmlService.createHtmlOutput(SELF_TEST_HTML_)
    .setWidth(600)
    .setHeight(640);
  SpreadsheetApp.getUi().showModalDialog(html, 'Logbook self-test');
}

/**
 * The parts of the self-test. The dialog starts each part separately, so
 * each one is its own script run with its own 6-minute limit. A function, so
 * nothing runs at load time.
 *
 * `needs` lists the parts that must have run before (they fill the throwaway
 * spreadsheet with the data this part works on); every need comes earlier in
 * the list, so running the wanted parts in list order is always valid.
 * `estimate` is about how many seconds the part takes, for the dialog; update
 * it when a report shows a big change.
 */
function selfTestParts_() {
  return [
    { key: 'setup', label: 'Setup on an empty spreadsheet', needs: [], estimate: 180, run: selfTestSetup_ },
    { key: 'flights', label: 'Flights and the typing script', needs: ['setup'], estimate: 65, run: selfTestFlights_ },
    { key: 'records', label: 'Aircraft, checkouts, certifications, expenses', needs: ['flights'], estimate: 30, run: selfTestRecords_ },
    { key: 'dashboard', label: 'Dashboard', needs: ['records'], estimate: 40, run: selfTestDashboard_ },
    { key: 'rerun', label: 'Setup again, and a moved column', needs: ['records'], estimate: 170, run: selfTestRerun_ },
    { key: 'printBuild', label: 'Printout: build', needs: ['records'], estimate: 60, run: selfTestPrintBuild_ },
    { key: 'printFile', label: 'Printout: saved file', needs: ['printBuild'], estimate: 2, run: selfTestPrintFile_ },
    { key: 'backup', label: 'Backup and restore', needs: ['records'], estimate: 60, run: selfTestBackup_ },
    { key: 'purge', label: 'Purge all entries', needs: ['records'], estimate: 200, run: selfTestPurge_ },
  ];
}

/**
 * The quick choices in the dialog: a name and the parts it is about (their
 * needs are added). Everything is the one to run before a merge.
 */
function selfTestPresets_() {
  return [
    { label: 'Everything (before a merge)', keys: selfTestParts_().map(function (p) { return p.key; }) },
    { label: 'Printout', keys: ['printFile'] },
    { label: 'Setup and upgrade', keys: ['rerun'] },
    { label: 'Typing script', keys: ['flights'] },
    { label: 'Records and Dashboard rules', keys: ['dashboard'] },
    { label: 'Backup and restore', keys: ['backup'] },
    { label: 'Purge', keys: ['purge'] },
  ];
}

/**
 * The parts to run for a choice: the chosen ones and everything they need,
 * in the order of selfTestParts_. Unknown keys are ignored.
 *
 * @param {string[]} keys Chosen part keys.
 * @return {Object[]} Parts, in running order.
 */
function selfTestPlan_(keys) {
  const parts = selfTestParts_();
  const byKey = {};
  parts.forEach(function (p) { byKey[p.key] = p; });
  const wanted = {};
  const add = function (key) {
    if (!byKey[key] || wanted[key]) return;
    wanted[key] = true;
    byKey[key].needs.forEach(add);
  };
  (keys || []).forEach(add);
  return parts.filter(function (p) { return wanted[p.key]; });
}

/** Called by the dialog: what can be chosen. */
function selfTestMenu() {
  return {
    parts: selfTestParts_().map(function (p) { return { key: p.key, label: p.label, needs: p.needs, estimate: p.estimate }; }),
    presets: selfTestPresets_(),
  };
}

/**
 * Called by the dialog: creates the throwaway spreadsheet for the chosen
 * parts (everything when none are given). Returns the state.
 */
function selfTestStart(keys) {
  const plan = selfTestPlan_(keys && keys.length ? keys : selfTestParts_().map(function (p) { return p.key; }));
  const zone = Session.getScriptTimeZone();
  const stamp = Utilities.formatDate(new Date(), zone, 'yyyy-MM-dd HHmm');
  const own = SpreadsheetApp.getActiveSpreadsheet();
  const ss = SpreadsheetApp.create('ca-pilot-logbook self-test ' + stamp);
  ss.setSpreadsheetTimeZone(zone);
  const place = selfTestPlace_(ss, own, stamp);
  return {
    where: place.where,
    folderId: place.folderId,
    id: ss.getId(),
    url: ss.getUrl(),
    zone: zone,
    ownLayout: own ? readFileMeta_(own, LAYOUT_META_KEY) : null,
    parts: plan.map(function (p) { return p.label; }),
    keys: plan.map(function (p) { return p.key; }),
    skipped: selfTestParts_().filter(function (p) { return !plan.some(function (q) { return q.key === p.key; }); }).map(function (p) { return p.label; }),
    passed: 0,
    failures: [],
    warnings: [],
    timings: [],
  };
}

/** The name of the throwaway folder of one self-test run. The guard in the backup part relies on the prefix. */
const SELF_TEST_FOLDER_PREFIX = 'ca-pilot-logbook self-test folder ';

function selfTestFolderName_(stamp) {
  return SELF_TEST_FOLDER_PREFIX + stamp;
}

/** True for the name of a throwaway folder made by selfTestFolderName_. */
function isSelfTestFolderName_(name) {
  return String(name).indexOf(SELF_TEST_FOLDER_PREFIX) === 0;
}

/**
 * Puts the throwaway spreadsheet into a new folder of its own, next to this
 * spreadsheet, so My Drive stays clean and, more important, everything the
 * test saves ("Logbook backups", "Logbook printouts", copies made by the
 * setup) lands in that folder and never beside a real logbook's files. The
 * folder is made in My Drive if the folder of this spreadsheet can't be used
 * (for example a folder shared without edit rights). Returns
 * { where, folderId }: the name of the folder it was made in, and its id.
 */
function selfTestPlace_(ss, own, stamp) {
  const name = selfTestFolderName_(stamp);
  let parent = null;
  let where = 'My Drive';
  if (own) {
    try {
      const parents = DriveApp.getFileById(own.getId()).getParents();
      if (parents.hasNext()) {
        parent = parents.next();
        where = parent.getName();
      }
    } catch (e) {
      parent = null;
    }
  }
  let folder;
  try {
    folder = parent ? parent.createFolder(name) : DriveApp.createFolder(name);
  } catch (e) {
    folder = DriveApp.createFolder(name);
    where = 'My Drive (this spreadsheet\'s folder could not be used)';
  }
  DriveApp.getFileById(ss.getId()).moveTo(folder);
  return { where: where, folderId: folder.getId() };
}

/**
 * True when `folder` (for example "Logbook backups") sits inside the
 * throwaway folder of this self-test run: the throwaway spreadsheet's own
 * parent, which must be a folder made by selfTestFolderName_. The backup
 * part checks this before it prunes, so it can never delete real backups.
 */
function selfTestOwnsFolder_(ss, folder) {
  const own = DriveApp.getFileById(ss.getId()).getParents();
  if (!own.hasNext()) return false;
  const home = own.next();
  if (!isSelfTestFolderName_(home.getName())) return false;
  const up = folder.getParents();
  while (up.hasNext()) {
    if (up.next().getId() === home.getId()) return true;
  }
  return false;
}

/** Called by the dialog: runs one part. Returns the state with its results. */
function selfTestPart(state, index) {
  const part = selfTestParts_().filter(function (p) { return p.key === state.keys[index]; })[0];
  const t = checks_(state);
  const env = selfTestEnv_(SpreadsheetApp.openById(state.id), state.zone, t);
  const started = Date.now();
  try {
    part.run(env, t);
  } catch (err) {
    t.fail(part.label + ': unexpected error', err && err.stack ? err.stack : String(err));
  }
  if (env.typing.count) {
    t.timings.push({
      label: '  of which: typing script, ' + env.typing.count + ' edits, ' +
        (Math.round(env.typing.ms / env.typing.count / 100) / 10) + ' s each on average',
      seconds: Math.round(env.typing.ms / 1000),
    });
  }
  t.timings.push({ label: part.label, seconds: Math.round((Date.now() - started) / 1000) });
  return t.state();
}

/**
 * Called by the dialog at the end, also after a part failed to finish.
 * Deletes the throwaway spreadsheet and its folder on success. Returns the report text.
 */
function selfTestFinish(state, error) {
  const t = checks_(state);
  if (error) t.fail('A part did not finish', error);
  const own = SpreadsheetApp.getActiveSpreadsheet();
  if (own) t.equal('This spreadsheet\'s own layout is untouched', readFileMeta_(own, LAYOUT_META_KEY), state.ownLayout);

  let where;
  if (t.failures.length === 0) {
    DriveApp.getFileById(state.id).setTrashed(true);
    if (state.folderId) DriveApp.getFolderById(state.folderId).setTrashed(true);
    where = 'The throwaway spreadsheet and its folder were moved to the trash.';
  } else {
    where = 'The throwaway spreadsheet and its folder were kept for checking, in "' + state.where + '":\n' + state.url;
  }
  const lines = [t.passed + ' passed, ' + t.failures.length + ' failed, ' + t.warnings.length + ' warnings.'];
  if (state.skipped && state.skipped.length) lines.push('PARTIAL RUN. Not run: ' + state.skipped.join('; ') + '. Run "Everything" before a merge.');
  if (t.failures.length) lines.push('', 'Failed:');
  t.failures.forEach(function (f) { lines.push('- ' + f); });
  if (t.warnings.length) lines.push('', 'Warnings:');
  t.warnings.forEach(function (w) { lines.push('- ' + w); });
  lines.push('', 'Time:');
  t.timings.forEach(function (x) { lines.push('- ' + x.label + ': ' + x.seconds + ' s'); });
  lines.push('', where);
  const report = lines.join('\n');
  console.log(report);
  return report;
}

/** The dialog: lets you choose what to test, starts the parts one after another and shows the report. */
const SELF_TEST_HTML_ = [
  '<!DOCTYPE html><html><head><base target="_top"><style>',
  'body{font-family:Arial,sans-serif;font-size:13px;margin:12px;color:#202124}',
  'li{margin:4px 0}.run{color:#1a73e8}.ok{color:#188038}.bad{color:#d93025}.note{color:#5f6368}',
  'button{margin:2px 4px 2px 0;padding:6px 10px;font-size:13px;cursor:pointer}',
  '#choices{list-style:none;padding-left:0}#choices label{cursor:pointer}',
  'pre{white-space:pre-wrap;background:#f1f3f4;padding:8px;max-height:300px;overflow:auto}',
  '</style></head><body>',
  '<div id="menu"><p><b>What do you want to test?</b> A button starts at once. Or tick parts yourself: the parts they need are ticked for you.</p>',
  '<div id="presets"></div><ul id="choices"></ul>',
  '<p id="summary" class="note"></p><button id="go">Run the ticked parts</button></div>',
  '<div id="status" hidden></div><ol id="parts"></ol><p id="skipped" class="note" hidden></p><pre id="report" hidden></pre>',
  '<script>',
  'var menu, explicit = {}, state, items = [];',
  'function el(id){return document.getElementById(id);}',
  'function fail(e){ var msg = (e && e.message) ? e.message : String(e);',
  '  if (!state) { el("status").hidden = false; el("status").textContent = "Could not start: " + msg; return; }',
  '  google.script.run.withSuccessHandler(done).withFailureHandler(function(e2){ el("status").textContent = "Error: " + msg; })',
  '    .selfTestFinish(state, msg); }',
  'function done(report){ el("status").textContent = "Done."; var r = el("report"); r.hidden = false; r.textContent = report; }',
  'function run(i){',
  '  if (i >= state.parts.length) { el("status").textContent = "Finishing..."; google.script.run.withSuccessHandler(done).withFailureHandler(fail).selfTestFinish(state, ""); return; }',
  '  items[i].className = "run"; items[i].textContent = state.parts[i] + ": running...";',
  '  google.script.run.withSuccessHandler(function(s){',
  '    var before = state.failures.length; state = s;',
  '    var x = s.timings[s.timings.length - 1];',
  '    var failed = s.failures.length - before;',
  '    items[i].className = failed ? "bad" : "ok";',
  '    items[i].textContent = s.parts[i] + ": " + (failed ? failed + " failed" : "ok") + " (" + x.seconds + " s)";',
  '    run(i + 1);',
  '  }).withFailureHandler(function(e){ items[i].className = "bad"; items[i].textContent = state.parts[i] + ": stopped"; fail(e); }).selfTestPart(state, i);',
  '}',
  'function byKey(k){ for (var i = 0; i < menu.parts.length; i++) if (menu.parts[i].key === k) return menu.parts[i]; }',
  'function closure(keys){ var on = {}; function add(k){ if (on[k] || !byKey(k)) return; on[k] = true; byKey(k).needs.forEach(add); } keys.forEach(add); return on; }',
  'function chosen(){ return Object.keys(explicit).filter(function(k){ return explicit[k]; }); }',
  'function minutes(sec){ return sec < 90 ? "under 2 min" : "about " + Math.round(sec / 60) + " min"; }',
  'function render(){',
  '  var on = closure(chosen()), total = 0, count = 0, ul = el("choices"); ul.innerHTML = "";',
  '  menu.parts.forEach(function(p){',
  '    var li = document.createElement("li"), label = document.createElement("label"), box = document.createElement("input");',
  '    box.type = "checkbox"; box.checked = !!on[p.key]; box.disabled = !!on[p.key] && !explicit[p.key];',
  '    box.onchange = function(){ explicit[p.key] = box.checked; render(); };',
  '    label.appendChild(box); label.appendChild(document.createTextNode(" " + p.label + " (" + minutes(p.estimate) + ")" + (box.disabled ? " - needed" : "")));',
  '    li.appendChild(label); ul.appendChild(li);',
  '    if (on[p.key]) { total += p.estimate; count++; }',
  '  });',
  '  el("summary").textContent = count ? count + " parts, " + minutes(total) + "." : "Nothing ticked.";',
  '  el("go").disabled = !count;',
  '}',
  'function start(keys){',
  '  el("menu").hidden = true; el("status").hidden = false; el("status").textContent = "Creating the throwaway spreadsheet...";',
  '  google.script.run.withSuccessHandler(function(s){',
  '    state = s; el("status").textContent = "Running. Each part takes up to a few minutes.";',
  '    s.parts.forEach(function(p){ var li = document.createElement("li"); li.textContent = p; el("parts").appendChild(li); items.push(li); });',
  '    if (s.skipped.length) { var n = el("skipped"); n.hidden = false; n.textContent = "Not run (a partial run): " + s.skipped.join("; ") + "."; }',
  '    run(0);',
  '  }).withFailureHandler(fail).selfTestStart(keys);',
  '}',
  'el("go").onclick = function(){ start(chosen()); };',
  'google.script.run.withSuccessHandler(function(m){',
  '  menu = m;',
  '  m.presets.forEach(function(p){ var b = document.createElement("button"); b.textContent = p.label; b.onclick = function(){ start(p.keys); }; el("presets").appendChild(b); });',
  '  render();',
  '}).withFailureHandler(fail).selfTestMenu();',
  '</script></body></html>',
].join('\n');

// ---------------------------------------------------------------------------
// Checks and helpers
// ---------------------------------------------------------------------------

/** Collects passes, failures, warnings and timings, continuing from `state`. */
function checks_(state) {
  const t = {
    passed: state.passed,
    failures: state.failures.slice(),
    warnings: state.warnings.slice(),
    timings: state.timings.slice(),
  };
  t.ok = function (name, condition, detail) {
    if (condition) t.passed++;
    else t.failures.push(name + (detail !== undefined ? ' (' + detail + ')' : ''));
  };
  t.equal = function (name, actual, expected) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    t.ok(name, a === e, 'got ' + a + ', expected ' + e);
  };
  t.fail = function (name, detail) { t.ok(name, false, detail); };
  t.warn = function (message) { t.warnings.push(message); };
  // Times a step inside a part, for example one setup run.
  t.time = function (label, fn) {
    const started = Date.now();
    const result = fn();
    t.timings.push({ label: label, seconds: Math.round((Date.now() - started) / 1000) });
    return result;
  };
  // A setup run, with its own steps listed below it (slowest first).
  t.setup = function (label, ss) {
    const result = t.time(label, function () { return runSetup_(ss, { backup: false }); });
    result.log.filter(function (l) { return /temporary Google error/.test(l); })
      .forEach(function (l) { t.warn('Setup: ' + l); });
    result.timings.slice().sort(function (a, b) { return b.seconds - a.seconds; })
      .forEach(function (x) { t.timings.push({ label: '      ' + x.label, seconds: x.seconds }); });
    return result;
  };
  t.state = function () {
    const out = {};
    Object.keys(state).forEach(function (k) { out[k] = state[k]; });
    out.passed = t.passed;
    out.failures = t.failures;
    out.warnings = t.warnings;
    out.timings = t.timings;
    return out;
  };
  return t;
}

/** Access to the throwaway spreadsheet by tab and column key. */
function selfTestEnv_(ss, zone, t) {
  const env = { ss: ss, zone: zone, notices: [], typing: { count: 0, ms: 0 } };
  // Tabs and column maps are looked up once (searching the tags is slow).
  // reset() forgets them, after a setup run or a moved column.
  let sheets = {};
  let maps = {};
  env.reset = function () { sheets = {}; maps = {}; };
  env.sheet = function (table) {
    if (!sheets[table]) sheets[table] = findTab_(ss, table);
    return sheets[table];
  };
  env.map = function (table) {
    if (!maps[table]) maps[table] = findColumns_(env.sheet(table));
    return maps[table];
  };
  env.date = function (y, m, d) { return new Date(y, m - 1, d); };
  env.text = function (date) { return Utilities.formatDate(date, zone, 'yyyy-MM-dd'); };
  env.write = function (table, row, values) {
    const sheet = env.sheet(table);
    const map = env.map(table);
    Object.keys(values).forEach(function (k) { sheet.getRange(row, map[k]).setValue(values[k]); });
  };
  // Calls the typing script, as if the cells had been typed. Without keys,
  // the whole row counts as edited.
  env.type = function (table, row, values, keys) {
    env.write(table, row, values);
    const sheet = env.sheet(table);
    const map = env.map(table);
    const columns = (keys || Object.keys(values)).map(function (k) { return map[k]; });
    const first = keys ? Math.min.apply(null, columns) : 1;
    const last = keys ? Math.max.apply(null, columns) : sheet.getMaxColumns();
    const started = Date.now();
    handleEdit_(ss, sheet.getRange(row, first, 1, last - first + 1), function (m) { env.notices.push(m); });
    env.typing.count++;
    env.typing.ms += Date.now() - started;
  };
  env.value = function (table, row, key) { return env.sheet(table).getRange(row, env.map(table)[key]).getValue(); };
  env.display = function (table, row, key) { return env.sheet(table).getRange(row, env.map(table)[key]).getDisplayValue(); };
  // Row number of the first row whose `key` column equals `value` (in capitals), or 0.
  env.find = function (table, key, value) {
    const sheet = env.sheet(table);
    const column = env.map(table)[key];
    const values = sheet.getRange(2, column, sheet.getMaxRows() - 1, 1).getValues();
    for (let i = 0; i < values.length; i++) {
      if (String(values[i][0]).toUpperCase() === String(value).toUpperCase()) return i + 2;
    }
    return 0;
  };
  env.count = function (table, key) {
    const sheet = env.sheet(table);
    const column = env.map(table)[key];
    return sheet.getRange(2, column, sheet.getMaxRows() - 1, 1).getValues()
      .filter(function (r) { return r[0] !== ''; }).length;
  };
  env.recalc = function () { SpreadsheetApp.flush(); };
  return env;
}

// ---------------------------------------------------------------------------
// 1. Setup on an empty spreadsheet
// ---------------------------------------------------------------------------

function selfTestSetup_(env, t) {
  const ss = env.ss;
  t.setup('  of which: setup run', ss);
  // A freshly set up spreadsheet is exactly what the template must be.
  t.equal('Setup: a new logbook passes the template check', templateProblems_(ss), []);

  const built = TABS.filter(function (tab) { return tab.build; });
  t.ok('Setup: every planned tab exists', built.every(function (tab) { return findTab_(ss, tab.key); }));
  t.equal('Setup: tab order',
    ss.getSheets().map(function (s) { return s.getName(); }).slice(0, built.length),
    built.map(function (tab) { return tab.name; }));
  const licence = findTab_(ss, 'licence');
  const licenceText = licence.getRange(1, 2, licence.getMaxRows(), 1).getValues().map(function (r) { return String(r[0]); }).join('\n');
  t.equal('Setup: the Licence tab is the last tab', ss.getSheets()[ss.getSheets().length - 1].getName(), 'Licence');
  t.ok('Setup: the Licence tab holds the licence text and the pdf-lib notice',
    licenceText.indexOf(LICENCE_TEXT[0]) !== -1 && licenceText.indexOf('Permission is hereby granted') !== -1 && licenceText.indexOf('pdf-lib 1.17.1') !== -1 &&
    licenceText.indexOf(LICENCE_THIRD_PARTY[0].text[0]) !== -1);
  t.ok('Setup: the Licence tab is protected with a warning', licence.getProtections(SpreadsheetApp.ProtectionType.SHEET).some(function (p) {
    return p.getDescription() === PROTECTION_PREFIX + 'licence' && p.isWarningOnly();
  }));
  t.ok('Setup: empty Sheet1 removed', !ss.getSheets().some(function (s) { return /^(Sheet|Tabelle|Feuille)1$/.test(s.getName()); }));

  Object.keys(TABLES).forEach(function (table) {
    const map = env.map(table);
    const missing = TABLES[table].columns.filter(function (c) { return !map[c.key]; }).map(function (c) { return c.key; });
    t.equal('Setup: ' + table + ' has every column', missing, []);
    t.equal('Setup: ' + table + ' has no extra columns', env.sheet(table).getMaxColumns(), TABLES[table].columns.length);
  });

  ['Settings_mainCurrency', 'Settings_homeAirport', 'Settings_workingRating', 'List_currencies', 'List_liveRates', 'Pilot_dateOfBirth', 'Pilot_addresses']
    .forEach(function (name) { t.ok('Setup: named range ' + name, ss.getRangeByName(name)); });
  const layout = loadLayout_(ss);
  t.ok('Setup: layout saved in the file', layout && layout.tabs.flights && layout.columns.flights.date);
  PILOT_SECTIONS.forEach(function (section) {
    const range = ss.getRangeByName(PILOT_RANGE_PREFIX + section.key);
    t.ok('Setup: Pilot section "' + section.title + '" has room for entries', range && range.getNumRows() >= PILOT_SECTION_ROWS,
      range ? range.getNumRows() + ' rows' : 'no range');
    t.equal('Setup: Pilot section "' + section.title + '" columns', range ? range.getNumColumns() : 0, section.columns.length);
  });
  t.equal('Setup: structure version saved', readFileMeta_(ss, VERSION_META_KEY), String(SCHEMA_VERSION));
  t.equal('Setup: release version saved', readFileMeta_(ss, LOGBOOK_VERSION_META_KEY), LOGBOOK_VERSION);
  t.equal('Setup: main currency default', ss.getRangeByName('Settings_mainCurrency').getValue(), 'CAD');
  t.equal('Setup: Costs display currency defaults to the main currency', env.sheet('costs').getRange(3, 2).getValue(), 'CAD');
  t.equal('Setup: no rating selected by default', ss.getRangeByName('Settings_workingRating').getValue(), 'None');
  t.equal('Setup: Print Settings rows per page default', ss.getRangeByName('Print_rowsPerPage').getValue(), 22);
  t.equal('Setup: Print Settings pages in front of the flight pages default', ss.getRangeByName('Print_frontPages').getValue(), 'Title page');
  t.equal('Setup: Print Settings printer default', ss.getRangeByName('Print_printer').getValue(), 'Duplex');
  t.equal('Setup: Print Settings title line 1 stays text', ss.getRangeByName('Print_titleLine1').getValue(), 'Pilot: {pilot}');
  t.equal('Setup: every Print Settings row has its named range',
    PRINT_SETTINGS.filter(function (r) { return !ss.getRangeByName(PRINT_RANGE_PREFIX + r.key); }).map(function (r) { return r.key; }), []);
}

// ---------------------------------------------------------------------------
// 2a. Flights and the typing script
// ---------------------------------------------------------------------------

function selfTestFlights_(env, t) {
  const ss = env.ss;
  ss.getRangeByName('Settings_homeAirport').setValue('CYVR');

  // A new flight: lower case, Via with commas, a cost.
  env.type('flights', 2, {
    date: env.date(2026, 6, 1), registration: 'c-gtst', aircraftType: 'c172', via: 'cyhc, cypk',
    remarks: 'Self-test', seDayPic: 1.5, dayTakeoffs: 3, dayLandings: 3, rentalCost: 150,
  });
  t.equal('Flights: new row gets ID 1', env.value('flights', 2, 'id'), 1);
  t.equal('Flights: PIC default', env.value('flights', 2, 'pic'), 'SELF');
  t.equal('Flights: From from the home airport', env.value('flights', 2, 'from'), 'CYVR');
  t.equal('Flights: To from the home airport', env.value('flights', 2, 'to'), 'CYVR');
  t.equal('Flights: Rules default', env.value('flights', 2, 'rules'), 'VFR');
  t.equal('Flights: registration in capitals', env.value('flights', 2, 'registration'), 'C-GTST');
  t.equal('Flights: type in capitals', env.value('flights', 2, 'aircraftType'), 'C172');
  t.equal('Flights: Via normalised', env.value('flights', 2, 'via'), 'CYHC CYPK');
  t.equal('Flights: currency set', env.value('flights', 2, 'currency'), 'CAD');
  t.equal('Flights: main currency frozen', env.value('flights', 2, 'mainCurrency'), 'CAD');
  t.equal('Flights: rate 1 for the main currency', env.value('flights', 2, 'rate'), 1);
  t.ok('Aircraft: registration added', env.find('aircraft', 'registration', 'C-GTST'));
  t.equal('Aircraft: type passed on', env.value('aircraft', env.find('aircraft', 'registration', 'C-GTST'), 'aircraftType'), 'C172');
  t.ok('Aircraft Types: type added', env.find('aircraftTypes', 'typeDesignator', 'C172'));
  ['CYVR', 'CYHC', 'CYPK'].forEach(function (id) {
    t.ok('Airports: ' + id + ' added', env.find('airports', 'identifier', id));
  });

  // A second flight without a type: filled in from Aircraft. Times don't add up.
  env.type('flights', 3, { date: env.date(2026, 7, 1), registration: 'C-GTST', seDayPic: 1.0, dayTakeoffs: 2, dayLandings: 2 });
  t.equal('Flights: second row gets ID 2', env.value('flights', 3, 'id'), 2);
  t.equal('Flights: type filled in from Aircraft', env.value('flights', 3, 'aircraftType'), 'C172');

  // A flight in the future.
  const future = new Date();
  future.setDate(future.getDate() + 30);
  env.type('flights', 4, { date: future, registration: 'C-GTST', seDayPic: 1, dayTakeoffs: 1, dayLandings: 1 });

  // Type and registration follow each other. A second aircraft of another type:
  env.type('aircraft', 3, { registration: 'c-goth', aircraftType: 'c152' });
  env.type('flights', 11, { date: env.date(2026, 1, 6), aircraftType: 'c152' });
  const listOf = function (row) {
    const rule = env.sheet('flights').getRange(row, env.map('flights').registration).getDataValidation();
    return rule && rule.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST ? rule.getCriteriaValues()[0] : null;
  };
  t.equal('Dropdown: registrations of the chosen type only', listOf(11), ['C-GOTH']);
  env.type('flights', 11, { registration: 'C-GTST' }, ['registration']);
  t.equal('Registration typed: the type follows (replaced)', env.value('flights', 11, 'aircraftType'), 'C172');
  t.ok('Registration typed: a note says the type changed', env.notices.some(function (n) { return /Type changed to C172/.test(n); }), env.notices.join(' | '));
  t.equal('Dropdown: follows the new type', listOf(11), ['C-GTST']);
  // Clearing only the type brings it back from the registration; clearing both starts the row over.
  env.type('flights', 11, { aircraftType: '' }, ['aircraftType']);
  t.equal('Type cleared, registration kept: the type comes back', env.value('flights', 11, 'aircraftType'), 'C172');
  env.type('flights', 11, { registration: '', aircraftType: '' }, ['registration', 'aircraftType']);
  t.equal('Dropdown: without a type all registrations again', listOf(11), null);
  env.sheet('flights').getRange(11, 1, 1, env.sheet('flights').getMaxColumns()).clearContent();

  // An empty row is left alone.
  env.type('flights', 10, { notes: '' });
  t.equal('Flights: empty row gets no ID', env.value('flights', 10, 'id'), '');

  env.recalc();
  t.equal('Check: a good row is empty', env.display('flights', 2, 'check'), '');
  t.equal('Total: calculated from the time columns', [env.value('flights', 2, 'total'), env.value('flights', 3, 'total')], [1.5, 1]);
  t.equal('Check: a row with only times is fine', env.display('flights', 3, 'check'), '');
  t.ok('Check: date in the future', /Date in the future/.test(env.display('flights', 4, 'check')), env.display('flights', 4, 'check'));
  // PIC is the default pilot but only dual time is logged (a row written and cleared again).
  env.write('flights', 9, { date: env.date(2026, 1, 5), pic: 'SELF', seDayDual: 1, dayTakeoffs: 1, dayLandings: 1 });
  env.recalc();
  t.ok('Check: named as PIC but only dual time', /named as PIC but only dual time/.test(env.display('flights', 9, 'check')), env.display('flights', 9, 'check'));
  env.write('flights', 9, { pic: 'SOMEONE ELSE' });
  env.recalc();
  t.equal('Check: another PIC with dual time is fine', env.display('flights', 9, 'check'), '');
  env.sheet('flights').getRange(9, 1, 1, env.sheet('flights').getMaxColumns()).clearContent();
  env.recalc();
  t.equal('Total cost', env.value('flights', 2, 'costTotal'), 150);
  t.equal('Total cost (main)', env.value('flights', 2, 'costTotalMain'), 150);

  const aircraftRow = env.find('aircraft', 'registration', 'C-GTST');
  t.equal('Aircraft: flights counted', env.value('aircraft', aircraftRow, 'flights'), 3);
  t.equal('Aircraft: hours summed', env.value('aircraft', aircraftRow, 'hours'), 3.5);
  t.equal('Aircraft: first flown', env.display('aircraft', aircraftRow, 'firstFlown'), '2026-06-01');
  t.equal('Airports: visits via Via', env.value('airports', env.find('airports', 'identifier', 'CYHC'), 'visits'), 1);
  t.equal('Airports: visits via From and To', env.value('airports', env.find('airports', 'identifier', 'CYVR'), 'visits'), 3);

  // Changing the currency looks up today's rate (GOOGLEFINANCE may need a moment).
  Utilities.sleep(3000);
  env.recalc();
  env.notices = [];
  env.type('flights', 2, { currency: 'USD' }, ['currency']);
  const rate = env.value('flights', 2, 'rate');
  if (typeof rate === 'number' && rate > 0 && rate !== 1) {
    t.ok('Flights: USD rate looked up', true);
    env.recalc();
    t.ok('Total cost (main) uses the rate', Math.abs(env.value('flights', 2, 'costTotalMain') - 150 * rate) < 0.001);
  } else if (env.notices.some(function (n) { return /No exchange rate/.test(n); })) {
    t.warn('GOOGLEFINANCE had no USD rate yet in the new spreadsheet, so the rate lookup was not checked. The "type the rate" message did appear.');
  } else {
    t.fail('Flights: USD rate looked up', 'rate ' + JSON.stringify(rate));
  }
}

// ---------------------------------------------------------------------------
// 2b. Aircraft, Checkouts, Operators, Certifications, Expenses, Pilot
// ---------------------------------------------------------------------------

function selfTestRecords_(env, t) {
  const ss = env.ss;
  ss.getRangeByName('Pilot_dateOfBirth').setValue(env.date(1990, 5, 1));

  const aircraftRow = env.find('aircraft', 'registration', 'C-GTST');
  env.type('aircraft', aircraftRow, { operator: 'Test Flying Club', aircraftClass: 'Single-engine land' });
  t.ok('Operators: operator from Aircraft added', env.find('operators', 'operator', 'Test Flying Club'));
  t.equal('Operators: name keeps its capitals', env.value('operators', env.find('operators', 'operator', 'Test Flying Club'), 'operator'), 'Test Flying Club');

  env.type('checkouts', 2, { operator: 'test flying club', aircraftType: 'c152', checkoutDate: env.date(2026, 5, 1), checkedOutBy: 'Test Instructor' });
  t.equal('Checkouts: type in capitals', env.value('checkouts', 2, 'aircraftType'), 'C152');
  t.equal('Operators: same name in other capitals is not added twice', env.count('operators', 'operator'), 1);
  const typeRow = env.find('aircraftTypes', 'typeDesignator', 'C152');
  t.ok('Aircraft Types: type from Checkouts added', typeRow);
  t.equal('Aircraft Types: checkout date copied', env.display('aircraftTypes', typeRow, 'checkoutDate'), '2026-05-01');
  t.equal('Aircraft Types: check pilot copied', env.value('aircraftTypes', typeRow, 'checkoutBy'), 'Test Instructor');

  // A second checkout of the same type does not overwrite the first.
  env.type('checkouts', 3, { operator: 'Other Club', aircraftType: 'C152', checkoutDate: env.date(2026, 8, 1), checkedOutBy: 'Someone Else' });
  t.equal('Aircraft Types: first checkout wins', env.value('aircraftTypes', typeRow, 'checkoutBy'), 'Test Instructor');

  const opRow = env.find('operators', 'operator', 'Test Flying Club');
  env.write('operators', opRow, { currencyDays: 60, warningDays: 14 });

  // Typed, so the typing script adds the single-engine land class rating row (row 3), once.
  env.type('certifications', 2, { kind: 'Licence', type: 'Private pilot licence', category: 'Aeroplane', date: env.date(2025, 6, 1), number: 'PPL-TEST', person: 'Test Examiner' });
  t.equal('Certifications: class rating row added', env.value('certifications', 3, 'kind'), 'Rating');
  t.equal('Certifications: class rating type', env.value('certifications', 3, 'type'), 'Aircraft class rating');
  t.equal('Certifications: class rating class', env.value('certifications', 3, 'class'), 'Single-engine land');
  t.equal('Certifications: class rating category', env.value('certifications', 3, 'category'), 'Aeroplane');
  t.equal('Certifications: class rating date copied', env.display('certifications', 3, 'date'), '2025-06-01');
  t.equal('Certifications: class rating number and examiner copied', [env.value('certifications', 3, 'number'), env.value('certifications', 3, 'person')], ['PPL-TEST', 'Test Examiner']);
  // Deleting it and editing the licence again does not bring it back.
  env.sheet('certifications').getRange(3, 1, 1, env.sheet('certifications').getMaxColumns()).clearContent();
  env.type('certifications', 2, { notes: 'edited' });
  t.equal('Certifications: a deleted class rating row does not come back', env.value('certifications', 3, 'kind'), '');
  env.write('certifications', 2, { notes: '' });
  env.write('certifications', 4, { kind: CERT_KIND_MEDICAL, date: env.date(2026, 3, 14) });
  env.recalc();
  t.equal('Certifications: medical without a category', env.display('certifications', 4, 'check'), 'Medical category missing.');
  env.write('certifications', 4, { medicalCategory: 'Category 3' });
  // Three months ago, so the Dashboard's recurrent training line stays Current whenever this runs
  // (only a completed training counts, not the licence's issue date: code review of 1.0.0, finding 2).
  const recent = new Date();
  recent.setMonth(recent.getMonth() - 3);
  env.write('certifications', 5, { kind: CERT_KIND_RECURRENT, date: recent });
  env.write('certifications', 7, { kind: 'Language proficiency', type: 'French', level: 'Operational', issuedBy: 'Switzerland', date: env.date(2025, 9, 1) });
  env.write('certifications', 8, { kind: 'Radio certificate', type: 'Radio operator certificate', date: env.date(2025, 9, 2) });
  env.recalc();
  t.equal('Certifications: medical expiry (under 40, 60 months)', env.display('certifications', 4, 'expiry'), '2031-03-31');
  t.equal('Certifications: good row has no check message', env.display('certifications', 2, 'check'), '');
  t.equal('Certifications: a language proficiency and a radio certificate row are fine', [env.display('certifications', 7, 'check'), env.display('certifications', 8, 'check')], ['', '']);
  t.equal('Certifications: recurrent training without option', env.display('certifications', 5, 'check'), 'Option missing.');

  ss.getRangeByName('Pilot_dateOfBirth').clearContent();
  env.recalc();
  t.ok('Certifications: date of birth missing', /Date of birth missing/.test(env.display('certifications', 4, 'check')));
  ss.getRangeByName('Pilot_dateOfBirth').setValue(env.date(1990, 5, 1));
  env.write('certifications', 4, { printedExpiry: env.date(2027, 3, 31) });
  env.recalc();
  t.equal('Certifications: printed expiry wins', env.display('certifications', 4, 'expiry'), '2027-03-31');
  env.write('certifications', 4, { printedExpiry: '' });

  // Pilot tab: filling in the last entry row of a section adds an empty row below it.
  const addresses = ss.getRangeByName('Pilot_addresses');
  const rowsBefore = addresses.getNumRows();
  const nextTop = ss.getRangeByName('Pilot_logbooks').getRow();
  const lastRow = addresses.getRow() + rowsBefore - 1;
  const pilotSheet = env.sheet('pilot');
  pilotSheet.getRange(lastRow, addresses.getColumn() + 1).setValue('1 Test Street');
  handleEdit_(ss, pilotSheet.getRange(lastRow, addresses.getColumn() + 1), function () {});
  const after = ss.getRangeByName('Pilot_addresses');
  t.equal('Pilot: a new empty row appears below the filled last row', after.getNumRows(), rowsBefore + 1);
  t.equal('Pilot: the new row is empty', pilotSheet.getRange(lastRow + 1, 2, 1, after.getNumColumns()).isBlank(), true);
  t.equal('Pilot: the new row has the same format', pilotSheet.getRange(lastRow + 1, 2).getNumberFormat(), pilotSheet.getRange(lastRow, 2).getNumberFormat());
  t.equal('Pilot: the next section moved down by one row', ss.getRangeByName('Pilot_logbooks').getRow(), nextTop + 1);
  // Editing a row that is not the last one adds nothing.
  pilotSheet.getRange(lastRow, addresses.getColumn() + 2).setValue('Testville');
  handleEdit_(ss, pilotSheet.getRange(lastRow, addresses.getColumn() + 2), function () {});
  t.equal('Pilot: no row is added for an edit above the last row', ss.getRangeByName('Pilot_addresses').getNumRows(), rowsBefore + 1);

  env.type('expenses', 2, { date: env.date(2026, 4, 2), category: 'Gear', description: 'Self-test headset', amount: 99 });
  env.recalc();
  t.equal('Expenses: new row gets ID 1', env.value('expenses', 2, 'id'), 1);
  t.equal('Expenses: currency set', env.value('expenses', 2, 'currency'), 'CAD');
  t.equal('Expenses: rate 1', env.value('expenses', 2, 'rate'), 1);
  t.equal('Expenses: amount (main)', env.value('expenses', 2, 'amountMain'), 99);
}

// ---------------------------------------------------------------------------
// 3. Dashboard
// ---------------------------------------------------------------------------

function selfTestDashboard_(env, t) {
  const ss = env.ss;
  const dashboard = env.sheet('dashboard');
  env.recalc();

  const labels = dashboard.getRange(4, 1, dashboardTotals_().length, 2).getValues();
  const total = function (label) {
    const row = labels.filter(function (r) { return r[0] === label; })[0];
    return row ? row[1] : null;
  };
  t.equal('Dashboard: total flight time', total('Total flight time'), 3.5);
  t.equal('Dashboard: PIC', total('PIC'), 3.5);
  t.equal('Dashboard: flights', total('Flights'), 3);
  t.equal('Dashboard: day landings', total('Landings by day'), 6);
  t.ok('Dashboard: rating progress formula in D4', /^=LOGBOOK_NIGHT_RATING\(.*Settings_workingRating\)$/.test(dashboard.getRange(4, 4).getFormula()),
    dashboard.getRange(4, 4).getFormula());
  t.ok('Dashboard: status formula in D15', /^=LOGBOOK_STATUS\(/.test(dashboard.getRange(15, 4).getFormula()),
    dashboard.getRange(15, 4).getFormula());

  // The values the custom function would get, through the same code.
  const whole = function (table) { return env.sheet(table).getDataRange().getValues(); };
  const settings = env.sheet('settings').getRange(2, 1, env.sheet('settings').getMaxRows() - 1, 3).getValues();
  const toDay = function (v) { return cellDay_(v, env.zone); };
  const input = statusInput_({
    flights: whole('flights'), aircraft: whole('aircraft'), certifications: whole('certifications'),
    operators: whole('operators'), checkouts: whole('checkouts'),
  }, settings, toDay(ss.getRangeByName('Pilot_dateOfBirth').getValue()), toDay(new Date()), toDay);
  const lines = statusLines_(input);
  const line = function (item) { return lines.filter(function (l) { return l.item.indexOf(item) === 0; })[0]; };

  t.equal('Dashboard input: flights read', input.flights.length, 3);
  const medical = line('Medical, private');
  t.ok('Dashboard: medical line', medical && medical.validUntil !== null && dayText_(medical.validUntil) === '2031-03-31',
    medical ? medical.status + ' ' + (medical.validUntil && dayText_(medical.validUntil)) : 'missing');
  t.ok('Dashboard: passengers line for the aircraft class', line('Passengers, day: Single-engine land'));
  const rental = line('Rental: Test Flying Club C152');
  t.ok('Dashboard: rental line', rental, lines.map(function (l) { return l.item; }).join(', '));
  t.ok('Dashboard: no rental line without currency days', !line('Rental: Other Club'));
  const recurrent = line('Recurrent training');
  t.ok('Dashboard: recurrent training line counts the training, with a date', recurrent && recurrent.validUntil !== null && recurrent.status !== STATUS_CHECK,
    recurrent ? recurrent.status + ' ' + recurrent.details : 'missing');
  t.ok('Dashboard: no "Check data" line', !lines.some(function (l) { return l.status === STATUS_CHECK; }),
    lines.filter(function (l) { return l.status === STATUS_CHECK; }).map(function (l) { return l.details; }).join(' '));

  selfTestSummary_(env, t, dashboard, total);
  selfTestRecent_(env, t, dashboard);
  selfTestCosts_(env, t, dashboard);
  selfTestNight_(env, t);
  selfTestCharts_(env, t, dashboard);
  selfTestAbout_(env, t, dashboard);
}

/**
 * The Charts tab and the Dashboard sparkline. A custom function only exists in
 * its own spreadsheet, so the data is not read from the sheet: the formulas
 * are checked as text, the three charts are counted, and the data is worked
 * out from the real cell values through the same code.
 */
function selfTestCharts_(env, t, dashboard) {
  const charts = env.sheet('charts');
  t.equal('Charts: three charts on the tab', charts.getCharts().length, 3);
  CHARTS_BLOCKS.forEach(function (b) {
    const formula = charts.getRange(CHARTS_FIRST_ROW, b.col).getFormula();
    t.ok('Charts: formula of the ' + b.key + ' block', formula.indexOf('=LOGBOOK_CHARTS("' + b.key + '"') === 0, formula);
    t.equal('Charts: headers of the ' + b.key + ' block', charts.getRange(CHARTS_FIRST_ROW - 1, b.col, 1, b.headers.length).getValues()[0], b.headers);
    if (b.note) {
      t.ok('Charts: note formula of the ' + b.key + ' block', charts.getRange(CHARTS_FIRST_ROW - 2, b.col).getFormula().indexOf('=LOGBOOK_CHARTS("' + b.note + '"') === 0);
    }
  });

  const labels = dashboard.getRange(1, 1, dashboard.getMaxRows(), 1).getValues().map(function (r) { return r[0]; });
  const top = labels.indexOf('Hours per month (12 months)') + 1;
  t.ok('Dashboard: sparkline block header', top > 0);
  t.ok('Dashboard: sparkline formula', top > 0 && dashboard.getRange(top + 1, 1).getFormula().indexOf('=SPARKLINE(') === 0,
    top > 0 ? dashboard.getRange(top + 1, 1).getFormula() : '');

  const whole = function (table) { return env.sheet(table).getDataRange().getValues(); };
  const toDay = function (v) { return cellDay_(v, env.zone); };
  const input = chartsInput_({
    flights: whole('flights'), aircraft: whole('aircraft'), certifications: whole('certifications'), expenses: whole('expenses'),
  }, env.ss.getRangeByName('List_currencies').getValues(), env.ss.getRangeByName('List_liveRates').getValues(), 'CAD', toDay);
  const today = toDay(new Date());
  const hours = chartsRows_('hours', input, today);
  const month = function (label) { return hours.filter(function (r) { return r[0] === label; })[0]; };
  // The flights are in 2026-06 (1.5 h) and 2026-07 (1.0 h); the months are only there while they are inside the last 24.
  if (month('2026-06')) t.equal('Charts: hours of 2026-06', month('2026-06')[1], 1.5);
  if (month('2026-07')) t.equal('Charts: hours of 2026-07', month('2026-07')[1], 1);
  t.equal('Charts: hours rows', hours.length, CHARTS_BLOCKS[0].rows);
  const passengers = chartsRows_('passengers', input, today);
  t.equal('Charts: passenger rows', passengers.length, CHARTS_BLOCKS[2].rows);
  t.equal('Charts: passenger class', chartsRows_('passengersNote', input, today)[0][0].indexOf('Aircraft class: Single-engine land'), 0);
}

/** The About tab with the disclaimer, and the reminder line on the Dashboard. */
function selfTestAbout_(env, t, dashboard) {
  const about = env.sheet('about');
  const texts = about.getRange(1, 2, about.getMaxRows(), 1).getValues().map(function (r) { return String(r[0]); });
  t.ok('About: disclaimer title', texts.some(function (x) { return x.indexOf('READ THIS FIRST') === 0; }));
  t.ok('About: the pilot is responsible', texts.some(function (x) { return x.indexOf('You, the pilot, alone are responsible') === 0; }));
  t.equal('About: the first tab', env.ss.getSheets()[0].getName(), 'About');
  // The cell is a custom function, which only works in the spreadsheet the script belongs to: check the formula it was given.
  const formulas = about.getRange(1, 2, about.getMaxRows(), 1).getFormulas().map(function (r) { return r[0]; })
    .filter(function (f) { return f.indexOf('=LOGBOOK_VERSION_INFO(') === 0; });
  t.equal('About: the version block is a formula with the versions the setup applied',
    formulas.map(function (f) { return f.replace(/"\d{4}-\d{2}-\d{2} \d{2}:\d{2}"/, '"<time>"'); }),
    ['=LOGBOOK_VERSION_INFO("' + LOGBOOK_VERSION + '", ' + SCHEMA_VERSION + ', "<time>", TODAY())']);
  t.ok('About: the version formula holds the time of the setup run', /"\d{4}-\d{2}-\d{2} \d{2}:\d{2}"/.test(formulas[0] || ''), formulas[0]);
  t.equal('About: reminder line on the Dashboard', dashboard.getRange('A2').getValue(), ABOUT_DASHBOARD_LINE);
}

/** Summary tab, previous logbook totals, and the Dashboard totals that follow them. */
function selfTestSummary_(env, t, dashboard, total) {
  const summary = env.sheet('summary');
  const columns = dashboardTotals_().length + 1;
  t.equal('Summary: headers', summary.getRange(1, 1, 1, 3).getValues()[0], ['Period', 'Total flight time', 'PIC']);
  t.equal('Summary: Total row', summary.getRange(2, 2).getValue(), 3.5);
  t.equal('Summary: flights counted', summary.getRange(2, dashboardTotals_().findIndex(function (x) { return x.label === 'Flights'; }) + 2).getValue(), 3);

  // The year rows: one per year with flights, hours grouped by year (the third flight may be in the next year).
  const years = {};
  const flightsSheet = env.sheet('flights');
  const dateColumn = env.map('flights').date;
  const totalColumn = env.map('flights').total;
  flightsSheet.getRange(2, 1, flightsSheet.getMaxRows() - 1, flightsSheet.getMaxColumns()).getValues().forEach(function (row) {
    const d = row[dateColumn - 1];
    if (!(d instanceof Date)) return;
    const y = d.getFullYear();
    years[y] = (years[y] || 0) + (Number(row[totalColumn - 1]) || 0);
  });
  const expectedYears = Object.keys(years).map(Number).sort();
  const listed = summary.getRange(4, 1, expectedYears.length, 1).getValues().map(function (r) { return r[0]; });
  t.equal('Summary: years listed, oldest first', listed, expectedYears);
  t.equal('Summary: hours of the first year', summary.getRange(4, 2).getValue(), years[expectedYears[0]]);
  t.equal('Summary: no row after the last year', summary.getRange(4 + expectedYears.length, 1).getValue(), '');

  // Previous logbook totals count in the Total row and the Dashboard, not in the year rows.
  summary.getRange(3, 2).setValue(10);
  env.recalc();
  t.equal('Summary: Total includes the previous totals', summary.getRange(2, 2).getValue(), 13.5);
  t.equal('Summary: year rows do not', summary.getRange(4, 2).getValue(), years[expectedYears[0]]);
  t.equal('Dashboard: total flight time includes the previous totals', dashboard.getRange(4, 2).getValue(), 13.5);
  summary.getRange(3, 2).clearContent();
  env.recalc();
  t.equal('Dashboard: total back without them', dashboard.getRange(4, 2).getValue(), 3.5);
}

/** Recent activity block of the Dashboard. */
function selfTestRecent_(env, t, dashboard) {
  const top = 4 + dashboardTotals_().length + 1;
  const block = dashboard.getRange(top, 1, 12, 2).getValues();
  t.equal('Recent activity: header', block[0][0], 'Recent activity');
  const value = function (label) {
    const row = block.filter(function (r) { return r[0] === label; })[0];
    return row ? row[1] : null;
  };
  const last = value('Last flight');
  t.ok('Recent activity: last flight is 2026-07-01 (a flight in the future does not count)',
    last instanceof Date && env.text(last) === '2026-07-01', String(last));
  t.equal('Recent activity: aircraft', value('Aircraft'), 'C-GTST');

  const today = new Date();
  const days = Math.round((Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - Date.UTC(2026, 6, 1)) / 86400000);
  t.ok('Recent activity: days since', Math.abs(value('Days since') - days) <= 1, value('Days since') + ' vs ' + days);

  // Expected from the flights: 2026-06-01 1.5 h, 2026-07-01 1.0 h, both with 3 and 2 landings.
  const within = function (date, n) { return (today - date) / 86400000 < n && date <= today; };
  const flights = [[new Date(2026, 5, 1), 1.5, 3], [new Date(2026, 6, 1), 1.0, 2]];
  const hours = function (n) { return flights.filter(function (f) { return within(f[0], n); }).reduce(function (s, f) { return s + f[1]; }, 0); };
  const landings = function (n) { return flights.filter(function (f) { return within(f[0], n); }).reduce(function (s, f) { return s + f[2]; }, 0); };
  [30, 90, 365].forEach(function (n) {
    t.equal('Recent activity: hours, last ' + n + ' days', value('Hours, last ' + n + ' days'), hours(n));
    t.equal('Recent activity: landings, last ' + n + ' days', value('Landings, last ' + n + ' days'), landings(n));
  });
  const year = today.getFullYear();
  const inYear = function (y) { return flights.filter(function (f) { return f[0].getFullYear() === y; }).reduce(function (s, f) { return s + f[1]; }, 0); };
  t.equal('Recent activity: hours this year', value('Hours this year'), inYear(year));
  t.equal('Recent activity: hours last year', value('Hours last year'), inYear(year - 1));
}

/** Costs tab and the Dashboard cost block: the formulas, and the rules through real cell values. */
function selfTestCosts_(env, t, dashboard) {
  const costs = env.sheet('costs');
  COSTS_BLOCKS.forEach(function (b) {
    t.ok('Costs: formula of the ' + b.key + ' block', costs.getRange(COSTS_FIRST_ROW, b.col).getFormula().indexOf('=LOGBOOK_COSTS("' + b.key + '"') === 0,
      costs.getRange(COSTS_FIRST_ROW, b.col).getFormula());
  });
  const labels = dashboard.getRange(1, 1, dashboard.getMaxRows(), 1).getValues().map(function (r) { return r[0]; });
  const top = labels.indexOf('Costs') + 1;
  t.ok('Dashboard: cost block header', top > 0);
  t.ok('Dashboard: cost block formula', top > 0 && dashboard.getRange(top + 1, 1).getFormula().indexOf('=LOGBOOK_COSTS("dashboard"') === 0);

  // The rules on the real cell values (a custom function only exists in its own spreadsheet).
  const whole = function (table) { return env.sheet(table).getDataRange().getValues(); };
  const toDay = function (v) { return cellDay_(v, env.zone); };
  const input = costsInput_({ flights: whole('flights'), expenses: whole('expenses') },
    env.ss.getRangeByName('List_currencies').getValues(), env.ss.getRangeByName('List_liveRates').getValues(), 'CAD', 'CAD', toDay);
  const result = costsCompute_(input, daySerial_(2026, 1, 1), daySerial_(2026, 7, 31));
  const rate = env.value('flights', 2, 'rate');
  if (typeof rate !== 'number') {
    t.warn('The first flight has no exchange rate (no GOOGLEFINANCE rate yet), so the cost amounts were not checked.');
    return;
  }
  const sums = costsTotals_(result);
  t.equal('Costs: flight costs of the range', costsRound_(sums.flightCosts), costsRound_(150 * rate));
  t.equal('Costs: other expenses of the range', sums.otherExpenses, 99);
  t.equal('Costs: flight hours of the range', Math.round(sums.hours * 10) / 10, 2.5);
  t.equal('Costs: flights with a cost', sums.flightsWithCost, 1);
  t.equal('Costs: cost per flight hour', costsRound_(sums.perHour), costsRound_(150 * rate / 1.5));
  t.equal('Costs: all-in cost per flight hour', costsRound_(sums.allInPerHour), costsRound_((150 * rate + 99) / 2.5));
  const categories = costsBlock_('categories', result);
  t.equal('Costs: rental in the categories', categories[0], ['Rental', costsRound_(150 * rate)]);
  t.equal('Costs: gear in the categories', categories.filter(function (r) { return r[0] === 'Gear'; })[0], ['Gear', 99]);
  t.equal('Costs: one month with flights, one with the expense', costsBlock_('months', result).map(function (r) { return r[0]; }), ['2026-04', '2026-06', '2026-07']);
}

/** Night rating progress: the rules through real cell values, and the Dashboard block. */
function selfTestNight_(env, t) {
  // Two flights written straight into the cells (no IDs, so the later ID checks are not affected):
  // one before and one after the licence date (2025-06-01, written in the records part).
  env.write('flights', 6, { date: env.date(2025, 2, 1), seNightDual: 2, dayLandings: 0 });
  env.write('flights', 7, { date: env.date(2026, 3, 1), seNightDual: 1, xcNightDual: 0.5, hood: 0.4, nightTakeoffs: 2, nightLandings: 2 });
  env.recalc();

  const whole = function (table) { return env.sheet(table).getDataRange().getValues(); };
  const toDay = function (v) { return cellDay_(v, env.zone); };
  const input = nightRatingInput_({ flights: whole('flights'), certifications: whole('certifications') }, toDay(new Date()), toDay);
  const lines = nightRatingLines_(input);
  const line = function (item) { return lines.filter(function (l) { return l.item.indexOf(item) === 0; })[0]; };
  t.equal('Night rating: licence date found, earlier night time left out', line('Night flight time').done, 1);
  t.ok('Night rating: note about time before the licence', /2 h before the licence date \(2025-06-01\)/.test(line('Night flight time').details), line('Night flight time').details);
  t.equal('Night rating: dual cross-country', line('of which dual cross-country').done, 0.5);
  t.equal('Night rating: hood at night is night time, nothing left for instrument', line('Dual instrument').done, 0);
  t.equal('Night rating: qualifying flight missing', line('Qualifying').status, STATUS_MISSING);

  const none = ratingProgressLines_(input, 'None');
  t.equal('Rating progress: nothing selected shows one line', none.length, 1);
  t.equal('Rating progress: nothing selected is not applicable', none[0].status, STATUS_NA);
  t.equal('Rating progress: night rating selected shows the requirements', ratingProgressLines_(input, 'Night rating').length, 8);

  // A Flight test makes the qualifying line current. (The Dashboard cell itself can't be
  // checked here: a custom function only exists in the spreadsheet its script belongs to.)
  env.write('certifications', 6, { kind: 'Flight test', type: 'Night rating', date: env.date(2026, 6, 10) });
  env.recalc();
  const rows = nightRatingRows_(nightRatingLines_(
    nightRatingInput_({ flights: whole('flights'), certifications: whole('certifications') }, toDay(new Date()), toDay)));
  t.equal('Night rating rows: first line', rows[0].slice(0, 4), ['Night flight time', 'In progress', '1 h', '10 h']);
  const qualifying = rows.filter(function (r) { return r[0] === 'Qualifying flight'; })[0];
  t.ok('Night rating rows: qualifying flight is found', qualifying && (qualifying[1] === 'Current' || qualifying[1] === 'Expired'),
    qualifying ? qualifying[1] : 'missing');
}

// ---------------------------------------------------------------------------
// 4. Running the setup again
// ---------------------------------------------------------------------------

/** All cell values of the table tabs and the Pilot tab, as text. */
function selfTestSnapshot_(env) {
  const out = {};
  Object.keys(TABLES).concat(['pilot', 'settings', 'printSettings']).forEach(function (table) {
    out[table] = JSON.stringify(env.sheet(table).getDataRange().getDisplayValues());
  });
  return out;
}

/** The setup's protections on every tab: [{ sheet, type, description, range, warningOnly }]. */
function selfTestProtections_(ss) {
  const out = [];
  ss.getSheets().forEach(function (sheet) {
    [SpreadsheetApp.ProtectionType.RANGE, SpreadsheetApp.ProtectionType.SHEET].forEach(function (type) {
      sheet.getProtections(type).forEach(function (p) {
        if (p.getDescription().indexOf(PROTECTION_PREFIX) !== 0) return;
        out.push({
          sheet: sheet.getName(), type: String(type), description: p.getDescription(),
          range: type === SpreadsheetApp.ProtectionType.RANGE ? p.getRange().getA1Notation() : '', warningOnly: p.isWarningOnly(),
        });
      });
    });
  });
  return out;
}

function selfTestRerun_(env, t) {
  const ss = env.ss;
  env.recalc();

  // Move Remarks to the first column of Flights; the typing script and the setup must follow it.
  const flights = env.sheet('flights');
  const remarks = env.map('flights').remarks;
  flights.moveColumns(flights.getRange(1, remarks, flights.getMaxRows(), 1), 1);
  env.reset();
  t.equal('Moved column: Remarks is now first', env.map('flights').remarks, 1);

  // The typing script notices the move by itself (before any setup run).
  env.type('flights', 5, { date: env.date(2026, 8, 1), registration: 'c-gtst', remarks: 'after move', seDayPic: 1, dayLandings: 1, dayTakeoffs: 1 });
  t.equal('Moved column: typing script still works', env.value('flights', 5, 'registration'), 'C-GTST');
  t.equal('Moved column: next ID', env.value('flights', 5, 'id'), 4);
  t.equal('Moved column: remarks in the moved column', env.value('flights', 5, 'remarks'), 'after move');
  t.equal('Moved column: layout updated in the file', loadLayout_(ss).columns.flights.remarks, 1);

  // One more setup run, now with the moved column: it must follow the column and change nothing.
  env.recalc();
  // A changed Print Settings value must survive the setup run.
  ss.getRangeByName('Print_title').setValue('Changed by the self-test');
  const before = selfTestSnapshot_(env);
  // The last row with a Kind, counting the header. Earlier parts can leave
  // blank rows in between, so counting the filled cells is not enough.
  const kindCells = env.sheet('certifications').getRange(1, env.map('certifications').kind, env.sheet('certifications').getMaxRows(), 1).getValues();
  let certRows = 1;
  kindCells.forEach(function (r, i) { if (i > 0 && r[0] !== '') certRows = i + 1; });
  const certsBefore = env.sheet('certifications').getRange(1, 1, certRows, env.sheet('certifications').getMaxColumns()).getDisplayValues();
  const widths = {};
  Object.keys(TABLES).forEach(function (table) { widths[table] = env.sheet(table).getMaxColumns(); });

  // The same run also upgrades an old sheet: a language proficiency section in the Pilot tab
  // (before structure version 14), and a Kind dropdown made before "Language proficiency"
  // was a kind, which rejects it until the setup renews the dropdowns.
  selfTestOldLanguageSection_(env);

  const protectionsBefore = selfTestProtections_(ss);
  const log = t.setup('  of which: setup after the move', ss).log;
  env.reset();
  t.equal('Setup after the move: nothing added', log.filter(function (l) { return /created|added|taken over/.test(l); }), []);
  t.ok('Upgrade: language section moved (popup)', log.some(function (l) { return /language proficiency section moved/.test(l) && /1 entries/.test(l); }));
  env.recalc();
  const after = selfTestSnapshot_(env);
  Object.keys(before).forEach(function (table) {
    if (table !== 'certifications') t.ok('Setup after the move: ' + table + ' unchanged', before[table] === after[table]);
    if (widths[table]) t.equal('Setup after the move: ' + table + ' column count', env.sheet(table).getMaxColumns(), widths[table]);
  });
  // The setup keeps the protections that are still right and creates only the missing ones:
  // the same protections as before, none twice (Flights and Pilot may move with their columns).
  const protectionsAfter = selfTestProtections_(ss);
  const names = function (list) { return list.map(function (x) { return x.sheet + '|' + x.type + '|' + x.description; }).sort(); };
  t.equal('Setup after the move: the same protections, none twice', names(protectionsAfter), names(protectionsBefore));
  const fixed = function (list) {
    return list.filter(function (x) { return x.sheet !== 'Flights' && x.sheet !== 'Pilot'; })
      .map(function (x) { return x.sheet + '|' + x.description + '|' + x.range + '|' + x.warningOnly; }).sort();
  };
  t.equal('Setup after the move: protected ranges of the other tabs unchanged', fixed(protectionsAfter), fixed(protectionsBefore));
  const certsAfter = env.sheet('certifications').getRange(1, 1, certRows, env.sheet('certifications').getMaxColumns()).getDisplayValues();
  t.equal('Upgrade: earlier Certifications rows unchanged', JSON.stringify(certsAfter), JSON.stringify(certsBefore));
  const moved = env.find('certifications', 'type', 'German');
  t.equal('Upgrade: language row copied below the last certification', moved, certRows + 1);
  if (moved) {
    t.equal('Upgrade: copied language row', ['kind', 'type', 'level', 'person', 'personLicence'].map(function (k) { return env.value('certifications', moved, k); }),
      ['Language proficiency', 'German', 'Operational', 'Test Examiner', 'X-123']);
    t.equal('Upgrade: copied language date', env.text(env.value('certifications', moved, 'date')), '2024-03-01');
  }
  t.equal('Upgrade: old Pilot section removed', pilotMarkers_(env.sheet('pilot')).filter(function (m) { return /^#languages/.test(m); }), []);
  t.ok('Upgrade: old named range removed', !ss.getRangeByName(PILOT_RANGE_PREFIX + 'languages'));
  t.equal('Setup after the move: Print Settings value kept', ss.getRangeByName('Print_title').getValue(), 'Changed by the self-test');
  t.equal('Setup after the move: Remarks is still the first column', env.map('flights').remarks, 1);
  t.equal('Setup after the move: data kept', env.value('flights', 2, 'remarks'), 'Self-test');
}

/**
 * Puts the throwaway spreadsheet back into the shape of structure version 13
 * for the language proficiency: a "#languages" section at the bottom of the
 * Pilot tab with one row and its named range, and a strict Kind dropdown whose
 * list ends before "Language proficiency".
 */
function selfTestOldLanguageSection_(env) {
  const ss = env.ss;
  const pilot = env.sheet('pilot');
  const top = pilot.getMaxRows() + 1;
  pilot.insertRowsAfter(pilot.getMaxRows(), 3);
  // New rows copy the formatting of the row above, including its dropdowns and
  // date rules. The old section had none, so remove them before writing.
  pilot.getRange(top, 1, 3, pilot.getMaxColumns()).clearDataValidations();
  pilot.getRange(top, 1, 3, 1).setValues([['#languages'], ['#languages.columns'], ['']]);
  pilot.getRange(top, 2).setValue('Aviation language proficiency');
  pilot.getRange(top + 1, 2, 1, 5).setValues([['Language', 'Level', 'Examiner', 'Examiner licence no.', 'Date']]);
  pilot.getRange(top + 2, 2, 1, 5).setValues([['German', 'Operational', 'Test Examiner', 'X-123', env.date(2024, 3, 1)]]);
  ss.setNamedRange(PILOT_RANGE_PREFIX + 'languages', pilot.getRange(top + 2, 2, 1, 5));

  const kinds = ss.getRangeByName('List_certKinds');
  const values = kinds.getValues().map(function (r) { return r[0]; });
  const oldList = kinds.offset(0, 0, values.indexOf('Language proficiency'), 1);
  const certs = env.sheet('certifications');
  const kindColumn = env.map('certifications').kind;
  certs.getRange(2, kindColumn, certs.getMaxRows() - 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInRange(oldList, true).setAllowInvalid(false).build());
}

// ---------------------------------------------------------------------------
// 4b. The PDF printout
// ---------------------------------------------------------------------------

/** File-level tag where the build part leaves its result for the check part. */
const SELF_TEST_PRINT_META_KEY = 'logbook.selfTestPrint';

/**
 * Printout, part 1: reads the settings and the flights, checks the page and
 * total numbers, and starts building the PDF. pdf-lib works with promises, and
 * a part returns before they are done, so the result (the saved file and the
 * number of PDF pages read back) is left in a file-level tag, and the next
 * part checks it. Uses the flights the earlier parts entered.
 */
function selfTestPrintBuild_(env, t) {
  const ss = env.ss;
  ss.getRangeByName('Print_rowsPerPage').setValue(10);
  ss.getRangeByName('Print_printer').setValue('By hand');

  // Date from after Date to is refused in plain words, and dates are read as dates.
  ss.getRangeByName('Print_dateFrom').setValue(env.date(2026, 12, 1));
  ss.getRangeByName('Print_dateTo').setValue(env.date(2026, 1, 1));
  const refused = printReadSheet_(ss);
  t.equal('Printout: dates read from the settings', [refused.cfg.dateFrom, refused.cfg.dateTo], ['2026-12-01', '2026-01-01']);
  t.equal('Printout: Date from after Date to is a problem', printConfigProblems_(refused.cfg).length, 1);
  t.ok('Printout: no flights between the dates says what to change',
    /Change Date from and Date to/.test(printNoFlightsMessage_(refused.cfg, refused.totalFlights)));
  ss.getRangeByName('Print_dateFrom').clearContent();
  ss.getRangeByName('Print_dateTo').clearContent();

  const data = printReadSheet_(ss);
  t.ok('Printout: there are flights to print', data.pages.length > 0, data.pages.length + ' pages');
  t.equal('Printout: settings read from the sheet', [data.cfg.rowsPerPage, data.cfg.printer, data.cfg.backOrder], [10, 'manual', 'reverse']);
  t.ok('Printout: at most 10 flights on a page', data.pages.every(function (p) { return p.entries.length <= 10; }));

  // The grand total equals the total flight time of every flight in the Flights tab.
  const totals = env.sheet('flights').getRange(2, env.map('flights').total, env.sheet('flights').getMaxRows() - 1, 1).getValues();
  const sheetTotal = totals.reduce(function (sum, r) { return sum + (typeof r[0] === 'number' ? r[0] : 0); }, 0);
  const printed = data.pages.length ? data.pages[data.pages.length - 1].toDate.total : 0;
  t.ok('Printout: grand total equals the total flight time in Flights', Math.abs(printed - sheetTotal) < 1e-6, printed + ' vs ' + sheetTotal);

  // Records pages: the records are read from the tabs and made into blocks; the medical and the date of birth stay out.
  const withRecords = printReadSheet_(ss, { records: true });
  const blocks = recordsBlocks_(withRecords.records, withRecords.cfg);
  t.equal('Printout: the record blocks', blocks.length, 16);
  t.ok('Printout: no medical read', withRecords.records.certifications.every(function (c) { return c.kind !== CERT_KIND_MEDICAL; }));
  const certKinds = env.sheet('certifications').getRange(2, env.map('certifications').kind, env.sheet('certifications').getMaxRows() - 1, 1).getValues();
  const certsInSheet = certKinds.filter(function (r) { return r[0] !== '' && r[0] !== CERT_KIND_MEDICAL; }).length;
  const certsInBlocks = blocks.filter(function (b) { return b.origin === 'certifications'; }).reduce(function (n, b) { return n + b.recorded; }, 0);
  t.ok('Printout: there are certifications to check', certsInSheet > 0);
  t.equal('Printout: every certification but the medical is in a record block', certsInBlocks, certsInSheet);
  const birth = ss.getRangeByName(PILOT_RANGE_PREFIX + 'dateOfBirth').getValue();
  if (birth instanceof Date) {
    t.ok('Printout: the date of birth is not in the record blocks', JSON.stringify(blocks).indexOf(env.text(birth)) < 0);
  }
  const summary = summaryRows_(withRecords.allEntries, withRecords.previous, withRecords.format);
  t.ok('Printout: the summary grand total is the total flight time', Math.abs(summary.grand.values.total - sheetTotal) < 1e-6,
    summary.grand.values.total + ' vs ' + sheetTotal);

  const name = printFileName_(data);
  t.ok('Printout: file name from the setting', /^Logbook printout .*\.pdf$/.test(name), name);
  const expectedPages = 2 * (data.pages.length + 1);
  writeFileMeta_(ss, SELF_TEST_PRINT_META_KEY, JSON.stringify({ pending: true }));
  // The full printout is saved and read back; then the records pages alone and a printout with the records
  // in front are built and read back too (they are not saved).
  const withTitleAndRecords = Object.assign({}, withRecords, { cfg: Object.assign({}, withRecords.cfg, { frontPages: 'both' }) });
  const pagesOf = function (result) {
    return PDFLib.PDFDocument.load(result.bytes).then(function (pdf) { return { pdfPages: pdf.getPageCount(), sheets: result.sheets, counts: result.counts }; });
  };
  buildPrintout_(data).then(function (result) {
    const saved = printSave_(ss, result.bytes, name);
    return pagesOf(result).then(function (main) {
      return buildRecords_(withRecords).then(pagesOf).then(function (records) {
        return buildPrintout_(withTitleAndRecords).then(pagesOf).then(function (full) {
          writeFileMeta_(ss, SELF_TEST_PRINT_META_KEY, JSON.stringify({
            fileId: saved.file.getId(), name: saved.file.getName(), where: saved.where,
            pdfPages: main.pdfPages, expectedPages: expectedPages, sheets: main.sheets,
            records: records, full: full, flightPages: data.pages.length,
          }));
        });
      });
    });
  }).catch(function (err) {
    writeFileMeta_(ss, SELF_TEST_PRINT_META_KEY, JSON.stringify({ error: err && err.stack ? err.stack : String(err) }));
  });
}

/** Printout, part 2: checks what the build part left, and moves the PDF to the trash. */
function selfTestPrintFile_(env, t) {
  const ss = env.ss;
  const raw = readFileMeta_(ss, SELF_TEST_PRINT_META_KEY);
  const result = raw ? JSON.parse(raw) : {};
  if (result.error || result.pending || !result.fileId) {
    t.fail('Printout: the PDF was built and saved', result.error || (result.pending ? 'the build had not finished' : 'no result'));
    return;
  }
  t.equal('Printout: 2N + 2 PDF pages for N logbook pages', result.pdfPages, result.expectedPages);
  // The records pages alone, and a printout with the records and the title page in front.
  t.ok('Printout: the records pages were built', result.records && result.records.counts.records >= 4, JSON.stringify(result.records));
  if (result.records) {
    t.equal('Printout: records pages, two PDF pages to a sheet', result.records.pdfPages, 2 * result.records.sheets);
    t.equal('Printout: one yearly summary spread', result.records.counts.summary, 1);
    t.equal('Printout: with the records in front, two PDF pages to a sheet', result.full.pdfPages, 2 * result.full.sheets);
    t.ok('Printout: with the records in front there are more sheets than without', result.full.sheets > result.sheets, result.full.sheets + ' vs ' + result.sheets);
  }
  t.equal('Printout: sheets', result.sheets, result.expectedPages / 2);

  const file = DriveApp.getFileById(result.fileId);
  const folder = file.getParents().next();
  t.equal('Printout: saved in the printouts folder', folder.getName(), PRINT_FOLDER_NAME);
  const own = DriveApp.getFileById(ss.getId()).getParents();
  const next = folder.getParents();
  t.ok('Printout: the folder is next to the spreadsheet', own.hasNext() && next.hasNext() && own.next().getId() === next.next().getId());
  t.equal('Printout: file type', file.getMimeType(), 'application/pdf');
  file.setTrashed(true);
}

// ---------------------------------------------------------------------------
// 5. Backup and restore
// ---------------------------------------------------------------------------

function selfTestBackup_(env, t) {
  const ss = env.ss;
  // Text that must stay text: a leading "=" and a leading zero.
  const remarksColumn = env.map('flights').remarks;
  env.sheet('flights').getRange(2, remarksColumn).setValue('\'=not a formula');
  env.sheet('flights').getRange(3, remarksColumn).setValue('\'007, with a comma');
  ss.getRangeByName('Pilot_surname').setValue('Self-test');
  env.sheet('summary').getRange(3, 2).setValue(5);
  // Two addresses, so the restore below has to make room in a section that a new template has
  // only one row for (code review of 1.0.0, finding 4).
  const addressSection = PILOT_SECTIONS.filter(function (s) { return s.key === 'addresses'; })[0];
  const addressCount = function () { return nonEmptyRows_(ss.getRangeByName(PILOT_RANGE_PREFIX + 'addresses').getValues()).length; };
  const addressesNow = addressCount();
  if (addressesNow < 2) {
    pilotSectionRoom_(ss, addressSection, addressesNow + 3);
    const rows = ss.getRangeByName(PILOT_RANGE_PREFIX + 'addresses').getValues();
    const free = rows.map(function (r, i) { return r.join('') === '' ? i : -1; }).filter(function (i) { return i !== -1; });
    free.slice(0, 2 - addressesNow).forEach(function (i, k) {
      ss.getRangeByName(PILOT_RANGE_PREFIX + 'addresses').offset(i, 0, 1, 3)
        .setValues([[new Date(2015 + k, 0, 1), (k + 2) + ' Self-test Road', 'Testville']]);
    });
  }
  const addressesBacked = addressCount();
  // And a logbook history row, so the last section (which runs to the end of the tab) grows too.
  const logbooksRange = ss.getRangeByName(PILOT_RANGE_PREFIX + 'logbooks');
  if (!nonEmptyRows_(logbooksRange.getValues()).length) logbooksRange.offset(0, 0, 1, 2).setValues([['1', new Date(2010, 0, 1)]]);
  const logbooksBacked = nonEmptyRows_(ss.getRangeByName(PILOT_RANGE_PREFIX + 'logbooks').getValues()).length;
  t.ok('Backup: the logbook has two or more addresses to back up', addressesBacked >= 2, addressesBacked + ' addresses');
  // Settings the pilot cleared on purpose must come back blank, not as the template's default
  // (code review of 1.0.0, finding 10): a blank title line and no Costs date limits.
  ss.getRangeByName(PRINT_RANGE_PREFIX + 'titleLine1').setValue('');
  env.sheet('costs').getRange(4, 2, 2, 1).clearContent();
  const remarks = [env.sheet('flights').getRange(2, remarksColumn).getValue(), env.sheet('flights').getRange(3, remarksColumn).getValue()];

  // Empty rows are not backed up, so a gap between two entries closes up in a restore: compare without them.
  const compact = function (snapshot) {
    snapshot.created = '';
    Object.keys(snapshot.tables).forEach(function (k) { snapshot.tables[k] = nonEmptyRows_(snapshot.tables[k]); });
    Object.keys(snapshot.pilotSections).forEach(function (k) { snapshot.pilotSections[k] = nonEmptyRows_(snapshot.pilotSections[k]); });
    return snapshot;
  };
  const before = t.time('  of which: reading the sheet', function () { return compact(backupSnapshot_(ss)); });
  const beforeText = JSON.stringify(before);
  const flightRows = env.count('flights', 'date');
  t.ok('Backup: the logbook has entries to back up', flightRows > 0 && before.tables.aircraft.length > 0);
  t.ok('Backup: a logbook with entries is refused for a restore', restoreBlocker_(restoreEntryCounts_(ss, before)) !== '');

  // Export to Drive and read the ZIP back, like the dialog does.
  const result = t.time('  of which: export to Drive', function () { return exportBackup_(ss, true, before); });
  t.ok('Backup: the file is named like an automatic backup, with the logbook\'s name', automaticBackupKey_(result.file.getName()) !== '' && result.file.getName().indexOf(' (' + backupNamePart_(ss.getName()) + ').zip') !== -1, result.file.getName());
  t.equal('Backup: the file\'s description names this spreadsheet', backupDescriptionId_(result.file.getDescription()), ss.getId());
  t.equal('Backup: the info counts the flights', result.counts['flights.csv'], flightRows);
  const madeWith = backupInfoParse_(backupUnzip_(Utilities.base64Encode(result.file.getBlob().getBytes()))[BACKUP_INFO_FILE]);
  t.equal('Backup: the info names the release and the structure version', [madeWith.logbookVersion, madeWith.structureVersion], [LOGBOOK_VERSION, SCHEMA_VERSION]);
  const files = backupUnzip_(Utilities.base64Encode(result.file.getBlob().getBytes()));
  t.equal('Backup: the ZIP holds every file', Object.keys(files).sort(), backupFileNames_().sort());
  const parsed = backupParse_(files, SCHEMA_VERSION);
  t.equal('Backup: the ZIP passes the checks', parsed.errors, []);
  t.equal('Backup: the flights are all in it', parsed.tables.flights.rows.length, flightRows);

  // Pruning keeps manual backups and removes only automatic ones beyond the limit.
  // It only runs in the throwaway folder of this self-test: pruning a folder that
  // also holds a real logbook's backups would delete them (code review of 1.0.0, finding 1).
  const folder = result.folder;
  const isolated = selfTestOwnsFolder_(ss, folder);
  t.ok('Backup: the backup folder is inside the self-test\'s own folder (the pruning is skipped otherwise)', isolated, 'the pruning was skipped, so no real backup was touched');
  if (isolated) {
    const extra = [];
    const keep = 2;
    const ownDescription = backupDescription_(ss.getId());
    for (let i = 0; i < keep + 2; i++) {
      const own = folder.createFile('Logbook automatic backup 2001-01-' + String(i + 1).padStart(2, '0') + ' 0300 (self-test).zip', 'x');
      own.setDescription(ownDescription);
      extra.push(own);
    }
    const manual = folder.createFile('Logbook backup 2001-01-01 0300.zip', 'x');
    manual.setDescription(ownDescription);
    // Automatic backups the pruning must leave alone: another logbook's, and one without a description. The one without
    // a description is the oldest of all, so the pruning would delete it if it counted it as its own.
    const other = folder.createFile('Logbook automatic backup 2001-01-05 0300 (other logbook).zip', 'x');
    other.setDescription(backupDescription_('some-other-spreadsheet-id'));
    const old = folder.createFile('Logbook automatic backup 2000-12-31 0300.zip', 'x');
    t.time('  of which: prune', function () { backupPrune_(folder, ss.getId(), keep); });
    const left = [];
    const it = folder.getFiles();
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) left.push({ name: f.getName(), id: backupDescriptionId_(f.getDescription()) }); }
    const names = left.map(function (f) { return f.name; });
    t.equal('Backup: only the newest ' + keep + ' automatic backups of this logbook are kept',
      left.filter(function (f) { return f.id === ss.getId() && automaticBackupKey_(f.name) !== ''; }).length, keep);
    t.ok('Backup: the manual backup is kept', names.indexOf('Logbook backup 2001-01-01 0300.zip') !== -1);
    t.ok('Backup: the newest automatic backup is kept', names.indexOf(result.file.getName()) !== -1);
    t.ok('Backup: an automatic backup of another logbook is kept', names.indexOf('Logbook automatic backup 2001-01-05 0300 (other logbook).zip') !== -1);
    t.ok('Backup: an automatic backup without a description is kept', names.indexOf('Logbook automatic backup 2000-12-31 0300.zip') !== -1);
    extra.concat([manual, other, old]).forEach(function (f) { f.setTrashed(true); });
  }
  result.file.setTrashed(true);

  // Purge, restore, and compare everything the backup holds.
  purgeEntries_(ss, { backup: false, setup: false });
  env.reset();
  t.equal('Backup: after a purge the logbook counts as empty', restoreBlocker_(restoreEntryCounts_(ss)), '');
  // A new copy of the template has one entry row in the address history. Every Pilot section is
  // shrunk to one row, the smallest a section can be, so the restore has to make room in each.
  PILOT_SECTIONS.forEach(function (section) {
    const range = ss.getRangeByName(PILOT_RANGE_PREFIX + section.key);
    if (range && range.getNumRows() > 1) range.getSheet().deleteRows(range.getRow() + 1, range.getNumRows() - 1);
  });
  t.equal('Backup: the Pilot sections are down to one row',
    PILOT_SECTIONS.map(function (s) { return ss.getRangeByName(PILOT_RANGE_PREFIX + s.key).getNumRows(); }),
    PILOT_SECTIONS.map(function () { return 1; }));
  // A new copy of the template has the defaults there: put them back, so the restore has to clear them.
  ss.getRangeByName(PRINT_RANGE_PREFIX + 'titleLine1').setValue(PRINT_TITLE_LINES[0]);
  env.sheet('costs').getRange(4, 2).setFormula(COSTS_DEFAULT_FROM_FORMULA);
  env.sheet('costs').getRange(5, 2).setFormula(COSTS_DEFAULT_TO_FORMULA);
  const lines = [];
  t.time('  of which: restore', function () { restoreWrite_(ss, parsed, lines); });
  env.reset();
  const after = compact(backupSnapshot_(ss));
  t.ok('Backup: restoring gives back exactly what was backed up', JSON.stringify(after) === beforeText, selfTestBackupDiff_(before, after));
  t.equal('Backup: text that starts with "=" or "0" stays text',
    [env.sheet('flights').getRange(2, remarksColumn).getValue(), env.sheet('flights').getRange(3, remarksColumn).getValue()], remarks);
  t.equal('Backup: every logbook history row came back', nonEmptyRows_(ss.getRangeByName(PILOT_RANGE_PREFIX + 'logbooks').getValues()).length, logbooksBacked);
  t.equal('Backup: every address came back, with an empty row ready below', [addressCount(), ss.getRangeByName(PILOT_RANGE_PREFIX + 'addresses').getNumRows()], [addressesBacked, addressesBacked + 1]);
  t.equal('Backup: settings cleared on purpose come back blank (title line 1, Costs From and To)',
    [ss.getRangeByName(PRINT_RANGE_PREFIX + 'titleLine1').getValue()]
      .concat(env.sheet('costs').getRange(4, 2, 2, 1).getFormulas().map(function (r) { return r[0]; }))
      .concat(env.sheet('costs').getRange(4, 2, 2, 1).getValues().map(function (r) { return r[0]; })),
    ['', '', '', '', '']);
  t.ok('Backup: the restore lists the flights', lines.some(function (l) { return l.indexOf('Flights: ' + flightRows + ' rows restored') === 0; }), lines.join(' | '));
  env.recalc();
  t.ok('Backup: the restored logbook counts again', env.sheet('summary').getRange(2, 2).getValue() > 0);
}

/** The first few places where two backup snapshots differ, as text for the report. */
function selfTestBackupDiff_(a, b) {
  const out = [];
  const compare = function (label, x, y) {
    const jx = JSON.stringify(x);
    const jy = JSON.stringify(y);
    if (jx === jy) return;
    if (Array.isArray(x) && Array.isArray(y) && x.length === y.length) {
      for (let i = 0; i < x.length && out.length < 6; i++) compare(label + ' [' + i + ']', x[i], y[i]);
    } else {
      out.push(label + ': before ' + jx.slice(0, 120) + ', after ' + jy.slice(0, 120));
    }
  };
  ['tables', 'pilotSections', 'keyValues'].forEach(function (group) {
    Object.keys(a[group]).forEach(function (k) { if (out.length < 6) compare(group + '.' + k, a[group][k], b[group][k]); });
  });
  return out.join(' | ') || 'no difference found outside tables, sections and key-values';
}

// ---------------------------------------------------------------------------
// 6. Purge all entries
// ---------------------------------------------------------------------------

function selfTestPurge_(env, t) {
  const ss = env.ss;
  // Something in every kind of place the purge has to empty.
  ss.getRangeByName('Pilot_surname').setValue('Self-test');
  env.sheet('summary').getRange(3, 2).setValue(5);
  t.ok('Purge: there is something to purge', env.count('flights', 'date') > 0 && env.count('aircraft', 'registration') > 0 &&
    env.count('certifications', 'kind') > 0 && env.count('operators', 'operator') > 0 && env.count('expenses', 'date') > 0);
  t.ok('Purge: the typing script has remembered an added row', readFileMeta_(ss, AUTO_ADDED_META_KEY) !== null);
  const settingsBefore = JSON.stringify(env.sheet('settings').getDataRange().getValues());

  const result = t.time('  of which: purge', function () { return purgeEntries_(ss, { backup: false, setup: false }); });
  env.reset();
  t.ok('Purge: the popup lists what was deleted', result.log.some(function (l) { return /Flights: \d+ rows deleted/.test(l); }), result.log.join(' | '));

  // Every entry column of every table is empty, and the calculated columns still have their formulas.
  // One read of the values and one of the formulas per table (a call per column takes minutes).
  Object.keys(TABLES).forEach(function (table) {
    const sheet = env.sheet(table);
    const map = env.map(table);
    const data = sheet.getRange(2, 1, sheet.getMaxRows() - 1, sheet.getMaxColumns()).getValues();
    const filled = entryColumnKeys_(table).filter(function (k) {
      return data.some(function (r) { return r[map[k] - 1] !== ''; });
    });
    t.equal('Purge: ' + table + ' has no entries left', filled, []);
    const formulas = sheet.getRange(1, 1, 1, sheet.getMaxColumns()).getFormulas()[0];
    TABLES[table].columns.filter(function (c) { return c.type === 'calc'; }).forEach(function (c) {
      t.ok('Purge: ' + table + '.' + c.key + ' keeps its formula', formulas[map[c.key] - 1].indexOf('={"' + c.header + '"') === 0);
    });
  });
  t.equal('Purge: the Pilot tab is empty', ss.getRangeByName('Pilot_surname').getValue(), '');
  t.ok('Purge: the address entries are gone, including the added row', ss.getRangeByName('Pilot_addresses').isBlank());
  t.equal('Purge: the previous logbook totals are empty', env.sheet('summary').getRange(3, 2).getValue(), '');
  t.equal('Purge: the Settings are kept', JSON.stringify(env.sheet('settings').getDataRange().getValues()), settingsBefore);
  t.ok('Purge: the saved layout is kept', loadLayout_(ss) && loadLayout_(ss).columns.flights.date);
  t.equal('Purge: the typing script forgot what it added once', readFileMeta_(ss, AUTO_ADDED_META_KEY), null);
  env.recalc();
  t.equal('Purge: the Summary total is back to zero', env.sheet('summary').getRange(2, 2).getValue(), 0);

  // The logbook works again: a new private pilot licence gets its class rating row once more.
  env.type('certifications', 2, { kind: 'Licence', type: 'Private pilot licence', category: 'Aeroplane', date: env.date(2025, 6, 1) });
  t.equal('Purge: the class rating row is added again', env.value('certifications', 3, 'class'), 'Single-engine land');
  env.type('flights', 2, { date: env.date(2026, 8, 1), registration: 'c-gnew' });
  t.equal('Purge: a new flight starts again with ID 1', env.value('flights', 2, 'id'), 1);
}
