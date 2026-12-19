/**
 * Setup, part 4: the table tabs (Flights, Aircraft, Aircraft Types, Airports,
 * Operators, Checkouts, Expenses, Certifications). Finding and tagging the
 * columns (pass 1), then headers, formats, dropdowns, validation, widths,
 * protection and the Check highlight (pass 2).
 *
 * The setup is slow because every call to Google takes a moment, so
 * neighbouring columns that get the same treatment are written with one call
 * (see columnRuns_).
 */

// ---------------------------------------------------------------------------
// Table tabs (Flights, Aircraft, Aircraft Types, Airports, ...)
// ---------------------------------------------------------------------------

/** Returns { columnKey: columnNumber } for all tagged columns of a tab. */
function findColumns_(sheet) {
  const map = {};
  sheet.createDeveloperMetadataFinder()
    .withKey(COLUMN_META_KEY)
    .withLocationType(SpreadsheetApp.DeveloperMetadataLocationType.COLUMN)
    .find()
    .forEach(function (md) {
      map[md.getValue()] = md.getLocation().getColumn().getColumn();
    });
  return map;
}

/** Tags a whole column with a column key. */
function tagColumn_(sheet, column, key) {
  const letter = columnLetter_(column);
  sheet.getRange(letter + ':' + letter)
    .addDeveloperMetadata(COLUMN_META_KEY, key, SpreadsheetApp.DeveloperMetadataVisibility.DOCUMENT);
}

/**
 * Makes sure every defined column of a table exists and is tagged. A missing
 * column is inserted right after the previous defined column. Returns the
 * column map.
 */
function ensureColumns_(sheet, table, fresh, log, savedMap) {
  const columns = TABLES[table].columns;
  const name = tabByKey_(table).name;
  // Searching the tags is slow. If the saved positions still match the header row (the same
  // check the typing script makes), they are as good as the tags.
  if (!fresh && savedMap) {
    const headers = sheet.getRange(1, 1, 1, sheet.getMaxColumns()).getValues()[0];
    const matches = columns.every(function (c) { return savedMap[c.key] && headers[savedMap[c.key] - 1] === c.header; });
    if (matches) return savedMap;
  }
  if (fresh) {
    sizeFreshColumns_(sheet, columns.length);
    columns.forEach(function (c, i) { tagColumn_(sheet, i + 1, c.key); });
    log.push(name + ': ' + columns.length + ' columns created.');
    return findColumns_(sheet);
  }

  let map = findColumns_(sheet);
  let previous = 0;
  columns.forEach(function (c) {
    if (map[c.key]) {
      previous = map[c.key];
      return;
    }
    if (previous === 0) sheet.insertColumnBefore(1);
    else sheet.insertColumnAfter(previous);
    const position = previous + 1;
    tagColumn_(sheet, position, c.key);
    map = findColumns_(sheet);
    previous = position;
    log.push(name + ': column "' + c.header + '" added.');
  });
  return map;
}

/** Number formats per column type (and per `format` of calculated columns). */
const NUMBER_FORMATS = {
  id: '0000',
  date: 'yyyy-mm-dd',
  text: '@',
  list: '@',
  script: '@',
  hours: '0.0',
  count: '0',
  number: '0.0',
  money: '#,##0.00',
  rate: '0.000000',
};

/** Default column widths per column type. */
const DEFAULT_WIDTHS = { hours: 52, count: 48, number: 52, money: 70, rate: 70, calc: 90, text: 100 };

/**
 * Splits column items (sorted by position) into runs of neighbouring columns
 * for which `same(previous, next)` holds, so a run can be written with one
 * call instead of one call per column.
 */
function columnRuns_(items, same) {
  const runs = [];
  items.forEach(function (item) {
    const run = runs[runs.length - 1];
    const previous = run && run[run.length - 1];
    if (previous && item.column === previous.column + 1 && same(previous, item)) run.push(item);
    else runs.push([item]);
  });
  return runs;
}

/** Which kind of validation a column gets; columns with the same key can share one call. */
function validationKey_(c) {
  if (c.type === 'date') return 'date';
  if (c.type === 'list') return 'list:' + c.list + ':' + !!c.strict;
  if (c.suggest) return 'suggest:' + c.suggest.tab + '.' + c.suggest.column;
  if (validationFormula_(c.type, 'A')) return 'formula:' + c.type;
  return 'none';
}

/**
 * Applies headers, formulas, formats, dropdowns, widths and protection to one
 * table tab. Neighbouring columns are written together: the setup is slow
 * (every call to Google takes a moment), so the number of calls matters.
 */
function applyTable_(ss, table, sheets, maps, ref) {
  const sheet = sheets[table];
  const map = maps[table];
  const formulas = tableFormulas_(table, ref, 'Settings_mainCurrency');
  const dataRows = sheet.getMaxRows() - 1;

  removeOwnProtections_(sheet);

  const items = TABLES[table].columns.map(function (c) {
    return { c: c, column: map[c.key], letter: columnLetter_(map[c.key]) };
  }).sort(function (a, b) { return a.column - b.column; });
  const any = function () { return true; };
  const group = function (x) { return COLUMN_GROUPS[x.c.group]; };

  // Headers: text, colour, note; calculated columns get their formula.
  profiled_('tables: headers', function () {
    columnRuns_(items, any).forEach(function (run) {
      const range = sheet.getRange(1, run[0].column, 1, run.length);
      range.setValues([run.map(function (x) { return x.c.header; })]);
      styleHeaderRow_(range, '#ffffff');
      range.setBackgrounds([run.map(function (x) { return group(x).color; })]);
      range.setFontStyles([run.map(function (x) { return group(x).printed ? 'normal' : 'italic'; })]);
      range.setNotes([run.map(function (x) { return x.c.note || ''; })]);
    });
  });
  profiled_('tables: formulas', function () {
    items.forEach(function (x) {
      if (x.c.type === 'calc') sheet.getRange(1, x.column).setFormula(formulas[x.c.key]);
    });
  });

  // Number formats: one call per format.
  profiled_('tables: number formats', function () {
    const byFormat = {};
    items.forEach(function (x) {
      const type = x.c.type === 'calc' ? (x.c.format || 'text') : x.c.type;
      const format = NUMBER_FORMATS[type] || '@';
      (byFormat[format] = byFormat[format] || []).push(x.letter + '2:' + x.letter + (dataRows + 1));
    });
    Object.keys(byFormat).forEach(function (format) {
      sheet.getRangeList(byFormat[format]).setNumberFormat(format);
    });
  });

  // Validation: neighbouring columns with the same kind share one range. A
  // formula written for the first column adjusts itself for the others.
  profiled_('tables: validation', function () {
    const none = [];
    items.forEach(function (x) {
      if (validationKey_(x.c) === 'none') none.push(x.letter + '2:' + x.letter + (dataRows + 1));
    });
    if (none.length) sheet.getRangeList(none).clearDataValidations();
    const validated = items.filter(function (x) { return validationKey_(x.c) !== 'none'; });
    columnRuns_(validated, function (a, b) { return validationKey_(a.c) === validationKey_(b.c); }).forEach(function (run) {
      const rule = columnValidation_(ss, run[0].c, run[0].letter, 2, sheets, maps);
      sheet.getRange(2, run[0].column, dataRows, run.length).setDataValidation(rule);
    });
  });

  // Widths: neighbouring columns with the same width.
  profiled_('tables: widths', function () {
    const widthOf = function (x) { return x.c.width || DEFAULT_WIDTHS[x.c.type] || 80; };
    columnRuns_(items, function (a, b) { return widthOf(a) === widthOf(b); }).forEach(function (run) {
      sheet.setColumnWidths(run[0].column, run.length, widthOf(run[0]));
    });
  });

  // Protection for columns the script fills.
  items.forEach(function (x) {
    if (x.c.type === 'id' || x.c.type === 'calc' || x.c.type === 'script') {
      protectWithWarning_(sheet.getRange(2, x.column, dataRows, 1), table + '.' + x.c.key);
    }
  });

  profiled_('tables: row height, frozen rows, Check highlight', function () {
    sheet.setRowHeight(1, 42);
    sheet.setFrozenRows(1);
    sheet.setFrozenColumns(TABLES[table].frozenColumns);
    if (map.check) applyCheckHighlight_(sheet, map.check, dataRows);
  });
}

/**
 * Returns the data validation for one column, or null for none. `firstRow` is
 * the first data row (2 in table tabs). `sheets` and `maps` are only needed
 * for columns with suggestions.
 */
function columnValidation_(ss, column, letter, firstRow, sheets, maps) {
  if (column.type === 'date') {
    return SpreadsheetApp.newDataValidation()
      .requireDate()
      .setAllowInvalid(false)
      .setHelpText(validationHelpText_('date'))
      .build();
  }
  if (column.type === 'list') {
    return SpreadsheetApp.newDataValidation()
      .requireValueInRange(ss.getRangeByName('List_' + column.list), true)
      .setAllowInvalid(!column.strict)
      .build();
  }
  if (column.suggest) {
    const source = sheets[column.suggest.tab];
    const sourceColumn = maps[column.suggest.tab][column.suggest.column];
    return SpreadsheetApp.newDataValidation()
      .requireValueInRange(source.getRange(2, sourceColumn, source.getMaxRows() - 1, 1), true)
      .setAllowInvalid(true)
      .build();
  }
  const formula = validationFormula_(column.type, letter, firstRow);
  if (!formula) return null;
  return SpreadsheetApp.newDataValidation()
    .requireFormulaSatisfied(formula)
    .setAllowInvalid(false)
    .setHelpText(validationHelpText_(column.type))
    .build();
}

/**
 * Highlights Check cells that show a problem. The rule carries the marker
 * N("logbook") so a re-run can replace it without touching other rules.
 */
function applyCheckHighlight_(sheet, checkColumn, dataRows) {
  const marker = 'N("logbook")';
  const kept = sheet.getConditionalFormatRules().filter(function (rule) {
    const condition = rule.getBooleanCondition();
    if (!condition) return true;
    return !condition.getCriteriaValues().some(function (v) {
      return String(v).indexOf(marker) !== -1;
    });
  });
  const letter = columnLetter_(checkColumn);
  const rule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND(LEN(' + letter + '2)>0,' + marker + '=0)')
    .setBackground('#f4cccc')
    .setRanges([sheet.getRange(2, checkColumn, dataRows, 1)])
    .build();
  sheet.setConditionalFormatRules(kept.concat([rule]));
}
