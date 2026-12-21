/**
 * Backup and restore, the pure part: the CSV format, how a cell is written
 * and read back, the list of files in a backup, the checks before a restore
 * and the rule for which automatic backups to delete. No Google services, so
 * everything here is tested with Node (tests/backup.test.js). Reading and
 * writing the sheet, Drive, the ZIP and the dialogs come later and call these
 * functions. The plan and the decisions are in GitHub issue 14.
 *
 * A backup is a ZIP with one CSV per table. The header row of a table file
 * holds the column KEYS of Schema.js, not the header texts, so a restore finds
 * its columns even when a header text is renamed. Dates are written as
 * YYYY-MM-DD and read back as day numbers (see Status.js). Numbers are written
 * with a dot. Everything is UTF-8 with a byte order mark, so Excel shows
 * accents correctly.
 *
 * This file only defines functions and plain constants; nothing runs at load time.
 */

/** Version of the backup format. A restore refuses a format it doesn't know. */
const BACKUP_FORMAT_VERSION = 1;
/** The file with the format version, the structure version, the date and the row counts. */
const BACKUP_INFO_FILE = 'backup-info.csv';
/** The byte order mark Excel uses to recognise UTF-8. */
const BACKUP_BOM = '﻿';
/** How many automatic backups are kept. */
const BACKUP_KEEP_AUTOMATIC = 10;

/** The files that hold key and value rows (not a table with columns). Each has the header "key,value". */
const BACKUP_KEY_VALUE_FILES = ['pilot', 'settings', 'print-settings', 'costs-inputs', 'summary-previous', 'script-memory'];
/** The [key, value] files that keep rows with an empty value: a blank there differs from the template's default. */
const BACKUP_KEEP_BLANK_FILES = ['settings', 'print-settings', 'costs-inputs'];
/** Settings that are never valid blank: a blank from a backup leaves the template's value. */
const RESTORE_NEVER_BLANK_SETTINGS = ['mainCurrency'];
/** The two Pilot sections: the file name (without .csv) and the key in PILOT_SECTIONS. */
const BACKUP_PILOT_SECTION_FILES = { 'pilot-addresses': 'addresses', 'pilot-logbooks': 'logbooks' };

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/** One field as CSV text: in quotes when it has a comma, a quote or a line break (RFC 4180). */
function csvField_(text) {
  const s = String(text);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/**
 * Rows of text to CSV text. Lines end with CRLF, like RFC 4180 and Excel.
 * `rows` is an array of arrays of strings (use encodeCell_ first).
 */
function csvStringify_(rows) {
  return rows.map(function (row) { return row.map(csvField_).join(',') + '\r\n'; }).join('');
}

/**
 * CSV text to rows of text. Understands quotes, doubled quotes, commas and
 * line breaks inside quotes, CRLF, LF and CR, and a leading byte order mark.
 * A blank line is skipped. Throws an Error with a plain message for a quote
 * that never closes.
 *
 * @param {string} text
 * @return {string[][]}
 */
function csvParse_(text) {
  const s = text.charAt(0) === BACKUP_BOM ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let started = false; // true once anything was read for the current row
  for (let i = 0; i < s.length; i++) {
    const c = s.charAt(i);
    if (inQuotes) {
      if (c === '"') {
        if (s.charAt(i + 1) === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += c;
      continue;
    }
    if (c === '"' && field === '') { inQuotes = true; started = true; continue; }
    if (c === ',') { row.push(field); field = ''; started = true; continue; }
    if (c === '\r' || c === '\n') {
      if (c === '\r' && s.charAt(i + 1) === '\n') i++;
      if (started || field !== '') { row.push(field); rows.push(row); }
      row = []; field = ''; started = false;
      continue;
    }
    field += c;
    started = true;
  }
  if (inQuotes) throw new Error('The file has a quote that is never closed. It looks damaged.');
  if (started || field !== '') { row.push(field); rows.push(row); }
  return rows;
}

// ---------------------------------------------------------------------------
// Cells
// ---------------------------------------------------------------------------

/**
 * A cell value as CSV text. Empty is ''. A number is written the way
 * JavaScript writes it, which reads back as the same number. A boolean is
 * TRUE or FALSE. Text is kept as it is. Dates must be turned into
 * "YYYY-MM-DD" text by the caller first (the sheet code does).
 */
function encodeCell_(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value);
}

/**
 * The column types written and read as numbers. 'id' is a number when it
 * looks like one, because IDs are plain numbers in the sheet.
 */
const BACKUP_NUMBER_TYPES_ = ['count', 'hours', 'money', 'number', 'rate', 'days'];

/**
 * CSV text back to a cell value, by the type of the column (Schema.js):
 * a date becomes a day number, a number type becomes a number, an id a number
 * when it looks like one, anything else stays text. Empty text is ''.
 * Throws an Error with a plain message when the text doesn't fit the type.
 *
 * @param {string} text
 * @param {string} type The column's `type` in Schema.js.
 * @return {string|number}
 */
function decodeCell_(text, type) {
  if (text === '') return '';
  if (type === 'date') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!m) throw new Error('"' + text + '" is not a date (YYYY-MM-DD).');
    const serial = daySerial_(Number(m[1]), Number(m[2]), Number(m[3]));
    if (dayText_(serial) !== text) throw new Error('"' + text + '" is not a real date.');
    return serial;
  }
  if (BACKUP_NUMBER_TYPES_.indexOf(type) !== -1 || type === 'id') {
    const n = Number(text);
    if (text.trim() !== '' && isFinite(n)) return n;
    if (type === 'id') return text;
    throw new Error('"' + text + '" is not a number.');
  }
  return text;
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

/** "aircraftTypes" to "aircraft-types": the file name of a table (without .csv). */
function backupTableFile_(tableKey) {
  return tableKey.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); });
}

/** The tables in a backup, in the order of TABLES: [{ key, file }]. */
function backupTables_() {
  return Object.keys(TABLES).map(function (key) { return { key: key, file: backupTableFile_(key) }; });
}

/**
 * Every file name of a backup, with .csv, info file first. A restore of an
 * older backup may lack some of these (see checkBackup_).
 */
function backupFileNames_() {
  return [BACKUP_INFO_FILE]
    .concat(backupTables_().map(function (t) { return t.file + '.csv'; }))
    .concat(Object.keys(BACKUP_PILOT_SECTION_FILES).map(function (f) { return f + '.csv'; }))
    .concat(BACKUP_KEY_VALUE_FILES.map(function (f) { return f + '.csv'; }));
}

/**
 * One backup file's text: the header row, then the rows, each cell through
 * encodeCell_, with the byte order mark in front.
 *
 * @param {string[]} header The column keys (or "key" and "value").
 * @param {Array<Array<*>>} rows
 * @return {string}
 */
function backupFileText_(header, rows) {
  return BACKUP_BOM + csvStringify_([header].concat(rows.map(function (r) { return r.map(encodeCell_); })));
}

/**
 * The rows that hold an entry: leaves out rows where every cell is empty.
 * `rows` are arrays of cell values.
 */
function nonEmptyRows_(rows) {
  return rows.filter(function (row) {
    return row.some(function (v) { return v !== '' && v !== null && v !== undefined; });
  });
}

/**
 * The text of the info file: key and value rows. `counts` is the number of
 * data rows per file name, for example { 'flights.csv': 120 }.
 *
 * @param {{schemaVersion: number, logbookVersion?: string, created: string, spreadsheetName: string, counts: Object<string, number>}} info
 *     `logbookVersion` is the release that made the backup (LOGBOOK_VERSION); left out when not given.
 * @return {string}
 */
function backupInfoText_(info) {
  const rows = [
    ['formatVersion', BACKUP_FORMAT_VERSION],
    ['structureVersion', info.schemaVersion],
    ['logbookVersion', info.logbookVersion || ''],
    ['created', info.created],
    ['spreadsheet', info.spreadsheetName],
  ];
  Object.keys(info.counts).forEach(function (file) { rows.push(['rows:' + file, info.counts[file]]); });
  return backupFileText_(['key', 'value'], rows);
}

/**
 * Reads the info file back.
 *
 * @param {string} text
 * @return {{formatVersion: number, structureVersion: number, logbookVersion: string, created: string, spreadsheet: string, counts: Object<string, number>}}
 *     A missing or bad number is NaN. `logbookVersion` is '' in backups made before it was added.
 */
function backupInfoParse_(text) {
  const info = { formatVersion: NaN, structureVersion: NaN, logbookVersion: '', created: '', spreadsheet: '', counts: {} };
  csvParse_(text).slice(1).forEach(function (row) {
    const key = row[0];
    const value = row.length > 1 ? row[1] : '';
    if (key === 'formatVersion') info.formatVersion = Number(value);
    else if (key === 'structureVersion') info.structureVersion = Number(value);
    else if (key === 'logbookVersion') info.logbookVersion = value;
    else if (key === 'created') info.created = value;
    else if (key === 'spreadsheet') info.spreadsheet = value;
    else if (key.indexOf('rows:') === 0) info.counts[key.slice(5)] = Number(value);
  });
  return info;
}

/**
 * A table file read back, matched to the columns this version knows.
 * `known` lists what a header can map to; the result has the rows as arrays in
 * the order of the known columns, with '' where the file has no such column.
 * Unknown header keys are listed, so the popup can say they were skipped.
 *
 * @param {string} text The CSV text.
 * @param {{key: string, type: string}[]} columns The columns of the table to restore into.
 * @return {{keys: string[], rows: Array<Array<string|number>>, unknown: string[], missing: string[]}}
 *     `keys` is the keys of `columns` (the order of the row cells); `missing` are known keys the file doesn't have.
 */
function backupTableParse_(text, columns) {
  const parsed = csvParse_(text);
  const header = parsed.length ? parsed[0] : [];
  const index = {};
  header.forEach(function (k, i) { index[k] = i; });
  const known = {};
  columns.forEach(function (c) { known[c.key] = true; });
  const unknown = header.filter(function (k) { return !known[k]; });
  const missing = columns.filter(function (c) { return index[c.key] === undefined; }).map(function (c) { return c.key; });
  const rows = parsed.slice(1).map(function (row, r) {
    return columns.map(function (c) {
      const i = index[c.key];
      const cell = i === undefined || i >= row.length ? '' : row[i];
      try {
        return decodeCell_(cell, c.type);
      } catch (err) {
        throw new Error('Row ' + (r + 2) + ', column "' + c.key + '": ' + err.message);
      }
    });
  });
  return { keys: columns.map(function (c) { return c.key; }), rows: rows, unknown: unknown, missing: missing };
}

/** The columns of a table that a backup holds: the entry columns (the same list Purge empties), as { key, type }. */
function backupColumns_(tableKey) {
  return TABLES[tableKey].columns
    .filter(function (c) { return c.type !== 'calc'; })
    .map(function (c) { return { key: c.key, type: c.type }; });
}

// ---------------------------------------------------------------------------
// Assembling a backup
// ---------------------------------------------------------------------------

/**
 * All the files of a backup, from what the sheet code has read. Tables and
 * sections have only rows with an entry in them (rows where every cell is
 * empty are dropped here). A part that is missing from `snapshot` is an empty
 * file, so every backup has the same file list.
 *
 * @param {{
 *   schemaVersion: number, logbookVersion?: string, created: string, spreadsheetName: string,
 *   tables: Object<string, Array<Array<*>>>,
 *   pilotSections: Object<string, Array<Array<*>>>,
 *   keyValues: Object<string, Array<Array<*>>>
 * }} snapshot `tables` has the cell values per table key, in the column order of
 *     backupColumns_ (dates already as "YYYY-MM-DD" text). `pilotSections` has the
 *     same per Pilot section key, in the column order of PILOT_SECTIONS.
 *     `keyValues` has [key, value] rows per file name without .csv ('pilot', 'settings' ...).
 * @return {{files: {name: string, text: string}[], counts: Object<string, number>}}
 *     `counts` is the number of data rows per file name with .csv, as in the info file.
 */
function backupAssemble_(snapshot) {
  const files = [];
  const counts = {};
  const add = function (name, header, rows) {
    const kept = nonEmptyRows_(rows);
    counts[name] = kept.length;
    files.push({ name: name, text: backupFileText_(header, kept) });
  };
  backupTables_().forEach(function (t) {
    add(t.file + '.csv', backupColumns_(t.key).map(function (c) { return c.key; }), (snapshot.tables || {})[t.key] || []);
  });
  Object.keys(BACKUP_PILOT_SECTION_FILES).forEach(function (file) {
    const key = BACKUP_PILOT_SECTION_FILES[file];
    const section = PILOT_SECTIONS.filter(function (x) { return x.key === key; })[0];
    add(file + '.csv', section.columns.map(function (c) { return c.key; }), (snapshot.pilotSections || {})[key] || []);
  });
  BACKUP_KEY_VALUE_FILES.forEach(function (file) {
    // Settings keep their empty rows: a setting the pilot cleared on purpose (a blank title line,
    // no Costs date limits) must come back blank, not as the template's default. A row that is
    // missing means "not known when the backup was made" and keeps the default (code review of
    // 1.0.0, finding 10). In the other files an empty value is the same as no row.
    const keepBlank = BACKUP_KEEP_BLANK_FILES.indexOf(file) !== -1;
    const rows = ((snapshot.keyValues || {})[file] || []).filter(function (r) {
      if (r[1] === null || r[1] === undefined) return false;
      return keepBlank || r[1] !== '';
    });
    add(file + '.csv', ['key', 'value'], rows);
  });
  files.unshift({
    name: BACKUP_INFO_FILE,
    text: backupInfoText_({ schemaVersion: snapshot.schemaVersion, created: snapshot.created, spreadsheetName: snapshot.spreadsheetName, logbookVersion: snapshot.logbookVersion, counts: counts }),
  });
  return { files: files, counts: counts };
}

// ---------------------------------------------------------------------------
// Checks before a restore
// ---------------------------------------------------------------------------

/**
 * Checks a backup before anything is written. Returns the problems that stop
 * a restore (`errors`) and things worth telling the pilot (`warnings`), both
 * as plain sentences.
 *
 * @param {Object<string, string>} files File name (with .csv) to text.
 * @param {number} schemaVersion The structure version of this script (SCHEMA_VERSION).
 * @return {{errors: string[], warnings: string[], info: Object|null}}
 */
function checkBackup_(files, schemaVersion) {
  const errors = [];
  const warnings = [];
  if (!files[BACKUP_INFO_FILE]) {
    return { errors: ['This is not a logbook backup: the file ' + BACKUP_INFO_FILE + ' is missing.'], warnings: warnings, info: null };
  }
  let info;
  try {
    info = backupInfoParse_(files[BACKUP_INFO_FILE]);
  } catch (err) {
    return { errors: ['The info file of the backup is damaged: ' + err.message], warnings: warnings, info: null };
  }
  if (info.formatVersion !== BACKUP_FORMAT_VERSION) {
    errors.push('This backup has format version ' + (isNaN(info.formatVersion) ? 'unknown' : info.formatVersion) +
      ', and this logbook reads version ' + BACKUP_FORMAT_VERSION + '. Update the script, then try again.');
  }
  if (isNaN(info.structureVersion)) {
    errors.push('The backup does not say which structure version it was made with.');
  } else if (info.structureVersion > schemaVersion) {
    errors.push('This backup was made with a newer logbook (structure version ' + info.structureVersion +
      ', this one has ' + schemaVersion + '). Update the script first, then restore.');
  } else if (info.structureVersion < schemaVersion) {
    warnings.push('This backup is from an older version (structure ' + info.structureVersion + '). Columns added since stay empty, and the setup runs afterwards.');
  }
  backupFileNames_().forEach(function (name) {
    if (name === BACKUP_INFO_FILE) return;
    if (files[name] === undefined) {
      // The info file says how many rows each file had. A file that had rows and is gone
      // means the ZIP lost it (a partial extract, a hand-edited ZIP): restoring would quietly
      // drop those entries. A file with no rows, or one an older backup didn't list, is fine.
      // A damaged count (not a number) is treated as rows, the safe side.
      const n = info.counts[name];
      if (n !== undefined && n !== 0) {
        errors.push('The backup has no ' + name + ', but its info file says it held ' +
          (isNaN(n) ? 'rows' : n + (n === 1 ? ' row' : ' rows')) +
          '. The backup is incomplete. Use the original ZIP file, or an older backup.');
      } else {
        warnings.push('The backup has no ' + name + ', so that part stays empty.');
      }
      return;
    }
    if (info.counts[name] === undefined) return;
    let rows;
    try {
      rows = csvParse_(files[name]).length - 1;
    } catch (err) {
      errors.push(name + ' is damaged: ' + err.message);
      return;
    }
    if (rows !== info.counts[name]) {
      errors.push(name + ' has ' + Math.max(rows, 0) + ' rows, but the backup says ' + info.counts[name] + '. The backup is incomplete or was changed.');
    }
  });
  return { errors: errors, warnings: warnings, info: info };
}

/**
 * Why a restore must not go on, or '' when the logbook is empty.
 *
 * @param {Object<string, number>} counts The number of entries per place, as the purge counts them
 *     (a table key, 'pilot', and so on). A count of 0 means nothing there.
 * @return {string}
 */
function restoreBlocker_(counts) {
  const filled = Object.keys(counts).filter(function (k) { return counts[k] > 0; });
  if (!filled.length) return '';
  return 'This logbook already has entries (' + filled.join(', ') + '). A restore only works into an empty logbook: ' +
    'make a new copy of the template, or use Logbook > Developer > Purge all entries... first (it saves a backup copy).';
}

/**
 * The file name inside a ZIP, without any folder in front, or '' for files
 * that are not part of the backup (Mac's __MACOSX folder, hidden "._" files,
 * folders). A pilot who zips the unpacked backup again on a Mac gets a folder
 * level, and that must still work.
 */
function backupFileKey_(path) {
  if (/(^|\/)__MACOSX\//.test(path)) return '';
  const name = String(path).split('/').pop();
  if (name === '' || name.indexOf('.') === 0) return '';
  return name;
}

/**
 * Reads a whole backup into values, before anything is written. Runs the
 * checks of checkBackup_ first, then reads every file and reports the first
 * problem in each file in plain words. Nothing here touches the sheet.
 *
 * @param {Object<string, string>} files File name (with .csv) to text.
 * @param {number} schemaVersion SCHEMA_VERSION of this script.
 * @return {{
 *   errors: string[], warnings: string[], info: Object|null,
 *   tables: Object<string, {keys: string[], rows: Array<Array<string|number>>}>,
 *   sections: Object<string, Array<Array<string|number>>>,
 *   keyValues: Object<string, Array<Array<string|number>>>,
 *   skipped: string[]
 * }} `tables` per table key, `sections` per Pilot section key (columns in the order of
 *     PILOT_SECTIONS), `keyValues` per file name without .csv as [key, value] rows with
 *     dates as day numbers where the key is a date. `skipped` lists columns the backup
 *     has that this version does not know. Only filled when `errors` is empty.
 */
function backupParse_(files, schemaVersion) {
  const checked = checkBackup_(files, schemaVersion);
  const result = { errors: checked.errors.slice(), warnings: checked.warnings.slice(), info: checked.info, tables: {}, sections: {}, keyValues: {}, skipped: [] };
  if (result.errors.length) return result;
  const fail = function (file, err) { result.errors.push(file + ': ' + err.message); };

  backupTables_().forEach(function (t) {
    const name = t.file + '.csv';
    if (files[name] === undefined) { result.tables[t.key] = { keys: [], rows: [] }; return; }
    try {
      const parsed = backupTableParse_(files[name], backupColumns_(t.key));
      result.tables[t.key] = { keys: parsed.keys, rows: nonEmptyRows_(parsed.rows) };
      parsed.unknown.forEach(function (k) { result.skipped.push(name + ': ' + k); });
    } catch (err) { fail(name, err); }
  });

  Object.keys(BACKUP_PILOT_SECTION_FILES).forEach(function (file) {
    const name = file + '.csv';
    const key = BACKUP_PILOT_SECTION_FILES[file];
    if (files[name] === undefined) { result.sections[key] = []; return; }
    const section = PILOT_SECTIONS.filter(function (x) { return x.key === key; })[0];
    try {
      const parsed = backupTableParse_(files[name], section.columns);
      result.sections[key] = nonEmptyRows_(parsed.rows);
      parsed.unknown.forEach(function (k) { result.skipped.push(name + ': ' + k); });
    } catch (err) { fail(name, err); }
  });

  // [key, value] files. A value is turned into a number or a day number only where the key says so.
  const typeOf = {
    pilot: PILOT_FIELDS.reduce(function (m, f) { m[f.key] = f.type; return m; }, {}),
    'costs-inputs': { from: 'date', to: 'date' },
  };
  BACKUP_KEY_VALUE_FILES.forEach(function (file) {
    const name = file + '.csv';
    if (files[name] === undefined) { result.keyValues[file] = []; return; }
    try {
      result.keyValues[file] = csvParse_(files[name]).slice(1).map(function (row) {
        const key = row[0];
        const text = row.length > 1 ? row[1] : '';
        let type = (typeOf[file] || {})[key];
        if (file === 'summary-previous') type = 'number';
        return [key, type ? decodeCell_(text, type) : text];
      });
    } catch (err) { fail(name, err); }
  });
  return result;
}

// ---------------------------------------------------------------------------
// Automatic backups
// ---------------------------------------------------------------------------

/**
 * The logbook's name as it appears in a backup file name: characters Drive
 * file names dislike become spaces, runs of spaces become one, and it is cut
 * to 60 characters. Empty when the spreadsheet has no usable name.
 */
function backupNamePart_(logbookName) {
  const text = String(logbookName === undefined || logbookName === null ? '' : logbookName)
    .replace(/[\\\/:*?"<>|()\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Cut by characters, not UTF-16 units, so an emoji is never split in half.
  return Array.from(text).slice(0, 60).join('').trim();
}

/**
 * Name of a backup file in Drive. `automatic` is for the ones the script makes
 * by itself. Parts: year, month, day, hour, minute. The logbook's name goes
 * at the end, in parentheses, so backups of two logbooks can be told apart.
 */
function backupFileName_(automatic, parts, logbookName) {
  const two = function (n) { return String(n).padStart(2, '0'); };
  const who = backupNamePart_(logbookName);
  return 'Logbook ' + (automatic ? 'automatic backup ' : 'backup ') +
    parts.year + '-' + two(parts.month) + '-' + two(parts.day) + ' ' + two(parts.hour) + two(parts.minute) +
    (who ? ' (' + who + ')' : '') + '.zip';
}

/** The start of the Drive description every backup file gets; the spreadsheet's ID follows. */
const BACKUP_DESCRIPTION_PREFIX = 'ca-pilot-logbook backup of spreadsheet ';

/** The Drive description of a backup file: it says which logbook (spreadsheet ID) made it. The pruning matches on it, so a renamed sheet or file still counts. */
function backupDescription_(spreadsheetId) {
  return BACKUP_DESCRIPTION_PREFIX + spreadsheetId;
}

/** The spreadsheet ID in a backup file's description; empty when the description is not one of ours (older backups have none). */
function backupDescriptionId_(description) {
  const text = String(description === undefined || description === null ? '' : description);
  return text.indexOf(BACKUP_DESCRIPTION_PREFIX) === 0 ? text.slice(BACKUP_DESCRIPTION_PREFIX.length).trim() : '';
}

/** "YYYY-MM-DD HHMM" from the name of an automatic backup (with or without the logbook's name), or '' for any other name. */
function automaticBackupKey_(name) {
  const m = /^Logbook automatic backup (\d{4}-\d{2}-\d{2} \d{4})( \(.*\))?\.zip$/.exec(String(name));
  return m ? m[1] : '';
}

/**
 * Which automatic backups to delete so only the newest `keep` of this logbook
 * stay. A file counts only when its name is an automatic backup name AND its
 * description names this logbook's spreadsheet (`ownId`). Everything else is
 * never listed: manual backups, the backups of another logbook in the same
 * folder, backups made before the description existed, renamed files, other
 * files. The newest is found by the date and time in the name, which sorts as
 * text. Returns the entries of `files` to delete (not names, so two files with
 * the same name are told apart).
 *
 * @param {{name: string, description: string}[]} files The files in the backup folder (other properties are passed through).
 * @param {string} ownId The ID of this logbook's spreadsheet.
 * @param {number=} keep Default BACKUP_KEEP_AUTOMATIC.
 * @return {object[]} The entries to delete.
 */
function automaticBackupsToDelete_(files, ownId, keep) {
  const n = keep === undefined ? BACKUP_KEEP_AUTOMATIC : keep;
  if (!ownId) return [];
  const own = files
    .filter(function (f) { return automaticBackupKey_(f.name) !== '' && backupDescriptionId_(f.description) === ownId; })
    .sort(function (a, b) {
      const ka = automaticBackupKey_(a.name);
      const kb = automaticBackupKey_(b.name);
      return ka < kb ? 1 : ka > kb ? -1 : 0;
    });
  return own.slice(n);
}
