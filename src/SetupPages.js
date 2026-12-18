/**
 * Setup, part 2: the tabs that are not tables. Lists, Settings, Summary,
 * Costs and Dashboard. Called by runSetup_ (Setup.js) in its second pass,
 * when every tab and column exists.
 *
 * Lists and Dashboard belong to the script and are rewritten on every run.
 * Settings, Summary and Costs have cells the user types into; those are only
 * written when the tab or the row is new.
 */

// ---------------------------------------------------------------------------
// Lists tab
// ---------------------------------------------------------------------------

/** Rewrites the Lists tab. It is managed by the script; manual changes are replaced. */
function buildLists_(ss, sheet, fresh, log) {
  const lengthOf = function (list) {
    if (list.values) return list.values.length;
    return LISTS.filter(function (l) { return l.key === list.ratesFor; })[0].values.length;
  };
  const count = LISTS.length;
  const longest = Math.max.apply(null, LISTS.map(lengthOf));
  if (fresh) sizeFreshColumns_(sheet, count);
  if (sheet.getMaxColumns() < count) sheet.insertColumnsAfter(sheet.getMaxColumns(), count - sheet.getMaxColumns());
  if (sheet.getMaxRows() < longest + 1) sheet.insertRowsAfter(sheet.getMaxRows(), longest + 1 - sheet.getMaxRows());

  removeOwnProtections_(sheet);
  sheet.getRange(1, 1, sheet.getMaxRows(), count).clearContent().setNumberFormat('@');

  LISTS.forEach(function (list, i) {
    const column = i + 1;
    sheet.getRange(1, column).setValue(list.header);
    const range = sheet.getRange(2, column, lengthOf(list), 1);
    if (list.ratesFor) {
      const source = columnLetter_(LISTS.map(function (l) { return l.key; }).indexOf(list.ratesFor) + 1);
      range.setNumberFormat('0.000000');
      range.setFormulas(range.getValues().map(function (_, r) {
        return [liveRateFormula_(source + (r + 2), 'Settings_mainCurrency')];
      }));
    } else {
      range.setValues(list.values.map(function (v) { return [v]; }));
    }
    setNamedRange_(ss, 'List_' + list.key, range);
    sheet.setColumnWidth(column, list.key === 'airExercises' ? 320 : 130);
  });
  styleHeaderRow_(sheet.getRange(1, 1, 1, count), HEADER_COLORS.grey);
  sheet.setFrozenRows(1);
  protectSheetWithWarning_(sheet, 'lists');
}

// ---------------------------------------------------------------------------
// Settings tab
// ---------------------------------------------------------------------------

/** Builds the Settings tab (see buildSettingsTab_). */
function buildSettings_(ss, sheet, fresh, log) {
  buildSettingsTab_(ss, sheet, fresh, log, SETTINGS, 'Settings_', 'Settings', 120);
}

/** Builds the Print Settings tab (see buildSettingsTab_). */
function buildPrintSettings_(ss, sheet, fresh, log) {
  buildSettingsTab_(ss, sheet, fresh, log, PRINT_SETTINGS, PRINT_RANGE_PREFIX, 'Print Settings', 300);
}

/**
 * Builds a settings tab: column A holds the setting key (hidden), B the
 * label, C the value, D the notes. Values are only written for new rows.
 * Each value cell gets a named range "<rangePrefix><key>". The value cell gets
 * a dropdown (`list`) or validation by `type`: days, date, number (min and
 * max) or text (multiline text wraps).
 *
 * @param {Object[]} rows SETTINGS or PRINT_SETTINGS.
 * @param {string} rangePrefix Prefix of the named ranges, for example 'Settings_'.
 * @param {string} tabLabel Name of the tab, used in the log and in the protection names.
 * @param {number} valueWidth Width of the value column in pixels.
 */
function buildSettingsTab_(ss, sheet, fresh, log, rows, rangePrefix, tabLabel, valueWidth) {
  if (fresh) sizeFreshColumns_(sheet, 4);

  sheet.getRange(1, 1, 1, 4).setValues([['Key', 'Setting', 'Value', 'Notes']]);
  styleHeaderRow_(sheet.getRange(1, 1, 1, 4), HEADER_COLORS.grey);

  const lastRow = Math.max(sheet.getLastRow(), 1);
  const keys = lastRow > 1
    ? sheet.getRange(2, 1, lastRow - 1, 1).getValues().map(function (r) { return r[0]; })
    : [];

  // Labels and notes are written in two calls for the whole tab (not two per setting). New rows
  // are added one by one first: the format has to be in place before a value is written, so
  // text such as "{pilot}" or "22" stays as typed.
  profiled_('settings tabs: rows, formats, validation', function () {
    const rowOf = {};
    rows.forEach(function (setting) {
      let row = keys.indexOf(setting.key) + 2;
      if (row < 2) {
        row = sheet.getLastRow() + 1;
        sheet.getRange(row, 1).setValue(setting.key);
        keys.push(setting.key);
        log.push(tabLabel + ': "' + setting.label + '" added (' + (setting.value === '' ? 'empty' : setting.value) + ').');
        settingValueFormat_(sheet.getRange(row, 3), setting);
        sheet.getRange(row, 3).setValue(setting.value);
      }
      rowOf[setting.key] = row;
    });
    const last = Math.max.apply(null, Object.keys(rowOf).map(function (k) { return rowOf[k]; }));
    const texts = sheet.getRange(2, 2, last - 1, 3).getValues();
    rows.forEach(function (setting) {
      const r = rowOf[setting.key] - 2;
      texts[r][0] = setting.label;
      texts[r][2] = setting.note;
    });
    // Column C (the values) is not touched: only B and D are written back.
    sheet.getRange(2, 2, last - 1, 1).setValues(texts.map(function (t) { return [t[0]]; }));
    sheet.getRange(2, 4, last - 1, 1).setValues(texts.map(function (t) { return [t[2]]; }));

    rows.forEach(function (setting) {
      const valueCell = sheet.getRange(rowOf[setting.key], 3);
      settingValueFormat_(valueCell, setting);
      const validation = settingValidation_(ss, setting);
      if (validation) valueCell.setDataValidation(validation);
      setNamedRange_(ss, rangePrefix + setting.key, valueCell);
    });
  });

  sheet.setColumnWidth(2, 300);
  sheet.setColumnWidth(3, valueWidth);
  sheet.setColumnWidth(4, 520);
  sheet.getRange(2, 4, sheet.getMaxRows() - 1, 1).setWrap(true);
  sheet.hideColumns(1);
  sheet.setFrozenRows(1);

  const protectionKey = tabLabel.toLowerCase().replace(/ /g, '');
  removeOwnProtections_(sheet);
  protectWithWarning_(sheet.getRange('A:B'), protectionKey + '.labels');
  protectWithWarning_(sheet.getRange('D:D'), protectionKey + '.notes');
}

/** Number format (and wrapping) of a setting's value cell: text stays text, dates show as yyyy-mm-dd. */
function settingValueFormat_(cell, setting) {
  if (setting.type === 'date') {
    cell.setNumberFormat(NUMBER_FORMATS.date);
  } else if (setting.type === 'days' || setting.type === 'number' || setting.list) {
    return;
  } else {
    cell.setNumberFormat('@');
    if (setting.type === 'multiline') cell.setWrap(true);
  }
}

/** The data validation of a setting's value cell, or null when it has none. */
function settingValidation_(ss, setting) {
  if (setting.list) {
    return SpreadsheetApp.newDataValidation()
      .requireValueInRange(ss.getRangeByName('List_' + setting.list), true)
      .setAllowInvalid(true)
      .build();
  }
  if (setting.type === 'days') {
    return SpreadsheetApp.newDataValidation()
      .requireNumberBetween(0, 3650)
      .setAllowInvalid(false)
      .setHelpText('A number of days, 0 or more.')
      .build();
  }
  if (setting.type === 'number') {
    return SpreadsheetApp.newDataValidation()
      .requireNumberBetween(setting.min, setting.max)
      .setAllowInvalid(false)
      .setHelpText('A number from ' + setting.min + ' to ' + setting.max + '.')
      .build();
  }
  if (setting.type === 'date') {
    return SpreadsheetApp.newDataValidation()
      .requireDate()
      .setAllowInvalid(false)
      .setHelpText(validationHelpText_('date'))
      .build();
  }
  return null;
}

// ---------------------------------------------------------------------------
// Summary tab
// ---------------------------------------------------------------------------

/**
 * Builds the Summary tab: row 1 headers, row 2 the Total (Flights plus the
 * previous logbook totals), row 3 the "Previous logbook totals" you type in
 * (never written by the script), from row 4 one row per year. The columns
 * are the Dashboard totals, so both use one definition.
 */
function buildSummary_(sheets, fresh, ref) {
  const sheet = sheets.summary;
  const totals = dashboardTotals_();
  const width = 1 + totals.length;
  const lastRow = 3 + SUMMARY_YEAR_ROWS;
  if (fresh) sizeFreshColumns_(sheet, width);
  else if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());
  if (sheet.getMaxRows() < lastRow) sheet.insertRowsAfter(sheet.getMaxRows(), lastRow - sheet.getMaxRows());

  removeOwnProtections_(sheet);
  const letters = totals.map(function (t, i) { return columnLetter_(2 + i); });
  const formulas = summaryFormulas_(ref, totals, letters, SUMMARY_YEAR_ROWS);

  sheet.getRange(1, 1, 1, width).setValues([['Period'].concat(totals.map(function (t) { return t.label; }))]);
  styleHeaderRow_(sheet.getRange(1, 1, 1, width), HEADER_COLORS.blue);
  sheet.getRange(2, 1).setValue('Total');
  sheet.getRange(3, 1).setValue('Previous logbook totals')
    .setNote('Type the totals of an earlier logbook here, one number per column. They count in the Total row and on the Dashboard, but not in the yearly rows, the status lines or the night rating progress. The setup never changes this row.');
  sheet.getRange(2, 1, 2, 1).setFontWeight('bold');
  sheet.getRange(2, 2, 1, totals.length).setFormulas([formulas.totals]).setFontWeight('bold');
  sheet.getRange(4, 1).setFormula(formulas.years);
  totals.forEach(function (t, i) { sheet.getRange(4, 2 + i).setFormula(formulas.perYear[i]); });

  // Formats: one call per format.
  const byFormat = { '0': ['A4:A' + lastRow] };
  totals.forEach(function (t, i) {
    const format = NUMBER_FORMATS[t.format];
    (byFormat[format] = byFormat[format] || []).push(letters[i] + '2:' + letters[i] + lastRow);
  });
  Object.keys(byFormat).forEach(function (format) {
    sheet.getRangeList(byFormat[format]).setNumberFormat(format);
  });

  sheet.setColumnWidth(1, 170);
  sheet.setColumnWidths(2, totals.length, 80);
  sheet.setRowHeight(1, 42);
  sheet.setFrozenRows(3);
  sheet.setFrozenColumns(1);
  // Protected: the header, the Total row, the labels and the year rows. Row 3 is yours.
  protectWithWarning_(sheet.getRange(1, 1, 2, width), 'summary.top');
  protectWithWarning_(sheet.getRange(3, 1), 'summary.label');
  protectWithWarning_(sheet.getRange(4, 1, SUMMARY_YEAR_ROWS, width), 'summary.years');
}

// ---------------------------------------------------------------------------
// Costs tab
// ---------------------------------------------------------------------------

/** The arguments LOGBOOK_COSTS gets from the tabs, as formula text (without the block name and dates). */
function costsFormulaInputs_(sheets) {
  return [wholeTabRef_(sheets.flights), wholeTabRef_(sheets.expenses), 'List_currencies', 'List_liveRates', 'Settings_mainCurrency'];
}

/**
 * Builds the Costs tab. The three inputs (display currency, from, to) in
 * B3:B5 are yours: defaults are written only when the tab is new. The
 * blocks below are rewritten on every run, side by side, each one filled
 * downward by one LOGBOOK_COSTS formula.
 */
function buildCosts_(ss, sheets, fresh) {
  const sheet = sheets.costs;
  const lastBlock = COSTS_BLOCKS[COSTS_BLOCKS.length - 1];
  const width = lastBlock.col + lastBlock.headers.length - 1;
  if (fresh) sizeFreshColumns_(sheet, width);
  else if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());

  removeOwnProtections_(sheet);
  sheet.getRange(1, 1).setValue('Costs').setFontWeight('bold').setFontSize(14);
  sheet.getRange(3, 1, 3, 1).setValues([['Display currency'], ['From'], ['To']]).setFontWeight('bold').setBackground(HEADER_COLORS.blue);
  if (fresh) {
    sheet.getRange(3, 2).setValue(String(ss.getRangeByName('Settings_mainCurrency').getValue()).trim().toUpperCase());
    sheet.getRange(4, 2).setFormula('=DATE(YEAR(TODAY()),1,1)');
    sheet.getRange(5, 2).setFormula('=DATE(YEAR(TODAY()),12,31)');
  }
  sheet.getRange(3, 2).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(ss.getRangeByName('List_currencies'), true).setAllowInvalid(true).build())
    .setNote('The currency all amounts on this tab and in the Dashboard cost block are shown in.');
  sheet.getRange(4, 2, 2, 1).setNumberFormat(NUMBER_FORMATS.date)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).setHelpText(validationHelpText_('date')).build());
  sheet.getRange(4, 2).setNote('First day of the range. Empty: from the start. The default is this year; type a date to change it.');
  sheet.getRange(5, 2).setNote('Last day of the range. Empty: up to the end. The default is this year; type a date to change it.');
  sheet.getRange(3, 3, 3, 1).setValues([
    ['Amounts in another currency than the one shown are converted with today\'s live rates, so they are approximate. An entry without an exchange rate is left out and counted under Totals.'],
    [''], [''],
  ]).setFontStyle('italic').setWrap(false);

  const inputs = costsFormulaInputs_(sheets).join(',');
  // Clear the block area, then write each block.
  sheet.getRange(7, 1, sheet.getMaxRows() - 6, width).clearContent();
  const formatRanges = {};
  const addFormat = function (format, a1) { (formatRanges[format] = formatRanges[format] || []).push(a1); };
  COSTS_BLOCKS.forEach(function (b) {
    const n = b.headers.length;
    sheet.getRange(7, b.col).setValue(b.title).setFontWeight('bold');
    sheet.getRange(8, b.col, 1, n).setValues([b.headers]);
    styleHeaderRow_(sheet.getRange(8, b.col, 1, n), HEADER_COLORS.blue);
    sheet.getRange(COSTS_FIRST_ROW, b.col).setFormula('=LOGBOOK_COSTS("' + b.key + '",' + inputs + ',$B$3,$B$4,$B$5,TODAY())');
    const lastRow = sheet.getMaxRows();
    b.formats.forEach(function (type, i) {
      const letter = columnLetter_(b.col + i);
      if (b.rowFormats) {
        b.rowFormats.forEach(function (rowType, r) {
          addFormat(i === 1 ? NUMBER_FORMATS[rowType] : '@', letter + (COSTS_FIRST_ROW + r));
        });
      } else {
        addFormat(NUMBER_FORMATS[type] || '@', letter + COSTS_FIRST_ROW + ':' + letter + lastRow);
      }
    });
    sheet.setColumnWidth(b.col, b.key === 'totals' ? 260 : b.key === 'categories' ? 130 : 95);
    if (n > 1) sheet.setColumnWidths(b.col + 1, n - 1, 85);
  });
  Object.keys(formatRanges).forEach(function (format) { sheet.getRangeList(formatRanges[format]).setNumberFormat(format); });
  // The empty column between two blocks is narrow.
  COSTS_BLOCKS.slice(0, -1).forEach(function (b) { sheet.setColumnWidth(b.col + b.headers.length, 24); });

  sheet.setFrozenRows(0);
  protectWithWarning_(sheet.getRange(1, 1), 'costs.title');
  protectWithWarning_(sheet.getRange(3, 1, 3, 1), 'costs.labels');
  protectWithWarning_(sheet.getRange(7, 1, sheet.getMaxRows() - 6, width), 'costs.blocks');
}

// ---------------------------------------------------------------------------
// About tab
// ---------------------------------------------------------------------------

/**
 * Rewrites the About tab (the first tab): what this is, the disclaimer in a red
 * box, how to start and where to read more. The text is in About.js. The tab
 * belongs to the script and is protected with a warning, like the Dashboard.
 */
function buildAbout_(sheets, fresh) {
  buildTextTab_(sheets.about, aboutRows_(SCHEMA_VERSION), 'about', fresh);
}

/**
 * Rewrites the Licence tab (the last tab): a short summary of what the licence
 * allows, the licence text and the notices of the code that comes with the
 * logbook. The text is in Licence.js.
 */
function buildLicence_(sheets, fresh) {
  buildTextTab_(sheets.licence, licenceRows_(), 'licence', fresh);
}

/**
 * Writes a tab of text rows in column B (see aboutRows_ for the kinds), with a
 * red frame around the warning rows if there are any, and protects the tab
 * with a warning. Used by the About and Licence tabs.
 */
function buildTextTab_(sheet, rows, protectionKey, fresh) {
  if (fresh) sizeFreshColumns_(sheet, 2);
  if (sheet.getMaxColumns() < 2) sheet.insertColumnsAfter(sheet.getMaxColumns(), 2 - sheet.getMaxColumns());
  removeOwnProtections_(sheet);
  sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).breakApart();
  sheet.clear();
  sheet.setHiddenGridlines(true);
  sheet.setFrozenRows(0);
  const needed = rows.length + 3;
  if (sheet.getMaxRows() < needed) sheet.insertRowsAfter(sheet.getMaxRows(), needed - sheet.getMaxRows());

  const width = 780;
  const red = '#b3261e';
  const boxFill = '#fdecea';
  // About 110 characters fit on a line at this width and font size.
  const heightOf = function (text, size) { return Math.max(24, Math.ceil(text.length / (size >= 12 ? 95 : 110)) * (size + 7) + 10); };
  let boxFirst = 0;
  let boxLast = 0;
  const stepNumbers = aboutStepNumbers_(rows);
  rows.forEach(function (r, i) {
    const row = i + 2; // one empty row on top
    const cell = sheet.getRange(row, 2);
    cell.setValue(r.text).setWrap(true).setVerticalAlignment('top').setFontSize(11);
    // The version lines are a formula, so they show the script that is really in the sheet.
    if (r.kind === 'versionInfo') {
      const ss = sheet.getParent();
      const at = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm');
      cell.setFormula('=LOGBOOK_VERSION_INFO("' + LOGBOOK_VERSION + '", ' + SCHEMA_VERSION + ', "' + at + '", TODAY())');
    }
    let size = 11;
    if (r.kind === 'title') { size = 22; cell.setFontSize(size).setFontWeight('bold'); }
    else if (r.kind === 'subtitle') { cell.setFontColor('#555555'); }
    else if (r.kind === 'heading') { size = 13; cell.setFontSize(size).setFontWeight('bold').setBackground(HEADER_COLORS.blue); }
    else if (r.kind === 'step') { cell.setValue(stepNumbers[i] + '. ' + r.text); }
    else if (r.kind === 'link') { cell.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(r.text).setLinkUrl(r.url).build()); }
    else if (r.kind.indexOf('warning') === 0) {
      if (!boxFirst) boxFirst = row;
      boxLast = row;
      cell.setBackground(boxFill).setFontColor('#3b0a07');
      if (r.kind === 'warningTitle') { size = 14; cell.setFontSize(size).setFontWeight('bold').setFontColor(red); }
      if (r.kind === 'warningStrong') cell.setFontWeight('bold');
    }
    sheet.setRowHeight(row, r.kind === 'versionInfo' ? 5 * 18 + 10 : heightOf(r.text, size));
  });
  // The red frame around the disclaimer.
  if (boxFirst) {
    sheet.getRange(boxFirst, 2, boxLast - boxFirst + 1, 1)
      .setBorder(true, true, true, true, false, false, red, SpreadsheetApp.BorderStyle.SOLID_THICK);
  }

  sheet.setColumnWidth(1, 24);
  sheet.setColumnWidth(2, width);
  // The whole sheet, like the Dashboard: the tab shows a lock and editing needs a confirmation.
  protectSheetWithWarning_(sheet, protectionKey);
}

// ---------------------------------------------------------------------------
// Charts tab
// ---------------------------------------------------------------------------

/**
 * Rewrites the Charts tab: the data blocks (CHARTS_BLOCKS, each one
 * LOGBOOK_CHARTS formula) to the right of the area reserved for the charts.
 * The tab belongs to the script, like the Dashboard.
 */
function buildCharts_(ss, sheets, fresh) {
  const sheet = sheets.charts;
  const last = CHARTS_BLOCKS[CHARTS_BLOCKS.length - 1];
  const width = last.col + last.headers.length - 1;
  if (fresh) sizeFreshColumns_(sheet, width);
  else if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());

  removeOwnProtections_(sheet);
  sheet.clear();
  sheet.getRange(1, 1).setValue('Charts').setFontWeight('bold').setFontSize(14);

  const inputs = [
    wholeTabRef_(sheets.flights), wholeTabRef_(sheets.aircraft), wholeTabRef_(sheets.certifications), wholeTabRef_(sheets.expenses),
    'List_currencies', 'List_liveRates', 'Settings_mainCurrency', 'TODAY()',
  ].join(',');
  CHARTS_BLOCKS.forEach(function (b) {
    const n = b.headers.length;
    sheet.getRange(CHARTS_FIRST_ROW - 3, b.col).setValue(b.title).setFontWeight('bold');
    if (b.note) sheet.getRange(CHARTS_FIRST_ROW - 2, b.col).setFormula('=LOGBOOK_CHARTS("' + b.note + '",' + inputs + ')').setFontStyle('italic');
    sheet.getRange(CHARTS_FIRST_ROW - 1, b.col, 1, n).setValues([b.headers]);
    styleHeaderRow_(sheet.getRange(CHARTS_FIRST_ROW - 1, b.col, 1, n), HEADER_COLORS.grey);
    sheet.getRange(CHARTS_FIRST_ROW, b.col).setFormula('=LOGBOOK_CHARTS("' + b.key + '",' + inputs + ')');
    b.formats.forEach(function (type, i) {
      sheet.getRange(CHARTS_FIRST_ROW, b.col + i, b.rows, 1).setNumberFormat(NUMBER_FORMATS[type] || '@').setHorizontalAlignment(i === 0 ? 'left' : 'right');
    });
    sheet.setColumnWidth(b.col, b.key === 'passengers' ? 90 : 80);
    if (n > 1) sheet.setColumnWidths(b.col + 1, n - 1, 95);
  });
  // The area for the charts (columns A to L), and the gaps between the data blocks.
  sheet.setColumnWidths(1, 12, 70);
  CHARTS_BLOCKS.slice(0, -1).forEach(function (b) { sheet.setColumnWidth(b.col + b.headers.length, 24); });
  sheet.getRange(2, 1).setValue('The charts draw the tables on the right. The setup rewrites this tab, so don\'t change it.').setFontStyle('italic');

  sheet.getCharts().forEach(function (chart) { sheet.removeChart(chart); });
  sheet.getRange(1, 1, sheet.getMaxRows(), 12).breakApart();
  chartsDefinitions_().forEach(function (c) {
    // The description: four rows above the chart, merged over the chart area.
    sheet.getRange(c.row - 4, 1, 4, 12).merge().setValue(c.text).setWrap(true).setVerticalAlignment('top').setFontSize(10);
    sheet.insertChart(buildChart_(sheet, c));
  });

  sheet.setFrozenRows(0);
  protectSheetWithWarning_(sheet, 'charts');
}

/** The cells of columns `from` to `to` (1 = first column of the block) of a Charts data block, header row included. */
function chartsDataRange_(sheet, blockKey, from, to) {
  const b = CHARTS_BLOCKS.filter(function (x) { return x.key === blockKey; })[0];
  return sheet.getRange(CHARTS_FIRST_ROW - 1, b.col + from - 1, b.rows + 1, to - from + 1);
}

/**
 * The three charts: title, type, which columns of which block, the options,
 * and where they go. Chart options are Google's chart options (the `series`
 * numbers count the columns after the first, which is the horizontal axis).
 * `text` is the description above the chart (four rows tall, so about 650 characters at most).
 */
function chartsDefinitions_() {
  const blue = '#4285f4';
  const green = '#34a853';
  const lightBlue = '#9fc3f8';
  const lightGreen = '#9ad5ab';
  const orange = '#fa7b17';
  const grey = '#9aa0a6';
  const red = '#d93025';
  return [
    {
      title: 'Hours per month', block: 'hours', row: 7, type: 'COMBO',
      text: 'Hours per month. The blue bars are your flight time in each month. The orange line is your flight time in the 90 days up to the end of that month (for this month, up to today). The line smooths out the bars, so you can see how long your gaps between flights were.',
      options: {
        series: { 0: { type: 'bars', color: blue, labelInLegend: 'Hours in the month' }, 1: { type: 'line', color: orange, lineWidth: 3, labelInLegend: 'Hours in the last 90 days' } },
        vAxis: { title: 'Hours', minValue: 0 },
        hAxis: { slantedText: true, slantedTextAngle: 60 },
      },
    },
    {
      title: 'Costs per month', block: 'costs', row: 32, type: 'COMBO', stacked: true,
      text: 'Costs per month. The bars are what you paid in each month, in your main currency: flights in blue, other expenses (headset, medical, exams and so on) in grey. The orange line, on the axis at the right, is the cost per flight hour of that month.',
      options: {
        series: {
          0: { type: 'bars', color: blue, labelInLegend: 'Flight costs' },
          1: { type: 'bars', color: grey, labelInLegend: 'Other expenses' },
          2: { type: 'line', color: orange, lineWidth: 3, targetAxisIndex: 1, labelInLegend: 'Cost per flight hour' },
        },
        vAxes: { 0: { title: 'Per month', minValue: 0 }, 1: { title: 'Per flight hour', minValue: 0 } },
        hAxis: { slantedText: true, slantedTextAngle: 60 },
      },
    },
    {
      title: 'Take-offs and landings for passengers (last 6 months, the smaller of the two)', block: 'passengers', row: 57, type: 'LINE',
      text: 'Can you take passengers? You need 5 take-offs and 5 landings in the last 6 months (CAR 401.05 (2)(a)). Each point on a line is that count for the 6 months before its date: the smaller of your take-offs and your landings, because you need both. Day counts all of them, Night only the night ones (shown once you hold a night rating). Above the red line (5) you can take passengers, below it you can\'t. The dark lines are the past. The light lines carry on from today and assume you don\'t fly again, so you see the date you drop below 5. It is the same rule as the Dashboard, for the aircraft class you flew most recently.',
      options: {
        series: {
          0: { color: blue, lineWidth: 3, labelInLegend: 'Day' },
          1: { color: lightBlue, lineWidth: 3, lineDashStyle: [4, 4], labelInLegend: 'Day, if you don\'t fly' },
          2: { color: red, lineWidth: 1, labelInLegend: 'Needed (5)' },
          3: { color: green, lineWidth: 3, labelInLegend: 'Night' },
          4: { color: lightGreen, lineWidth: 3, lineDashStyle: [4, 4], labelInLegend: 'Night, if you don\'t fly' },
        },
        vAxis: { title: 'Take-offs and landings', minValue: 0, format: '0' },
        hAxis: { format: 'MMM yyyy' },
      },
    },
  ];
}

/** Builds one chart of chartsDefinitions_ at its place on the Charts tab (columns A to L, 400 pixels high). */
function buildChart_(sheet, c) {
  const b = CHARTS_BLOCKS.filter(function (x) { return x.key === c.block; })[0];
  let builder = sheet.newChart()
    .setChartType(Charts.ChartType[c.type])
    .addRange(chartsDataRange_(sheet, c.block, 1, b.headers.length))
    .setNumHeaders(1)
    .setPosition(c.row, 1, 0, 0)
    .setOption('title', c.title)
    .setOption('width', 12 * 70)
    .setOption('height', 400)
    .setOption('legend', { position: 'bottom' });
  if (c.stacked) builder = builder.setOption('isStacked', true);
  Object.keys(c.options).forEach(function (key) { builder = builder.setOption(key, c.options[key]); });
  return builder.build();
}

// ---------------------------------------------------------------------------
// Dashboard tab
// ---------------------------------------------------------------------------

/**
 * Rewrites the Dashboard. It belongs to the script, like the Lists tab: every
 * run clears and rebuilds it. On the left the totals (taken from the Summary
 * tab) and the recent activity; on the right the night rating progress and
 * the status lines (custom functions, see CustomFunctions.js and Status.js).
 */
function buildDashboard_(sheets, fresh, ref) {
  const sheet = sheets.dashboard;
  if (fresh) sizeFreshColumns_(sheet, 8);
  if (sheet.getMaxColumns() < 8) sheet.insertColumnsAfter(sheet.getMaxColumns(), 8 - sheet.getMaxColumns());

  removeOwnProtections_(sheet);
  sheet.clear();
  sheet.setConditionalFormatRules([]);
  sheet.setFrozenRows(0);

  sheet.getRange('A1').setValue('Logbook dashboard').setFontWeight('bold').setFontSize(14);
  sheet.getRange('A2').setValue(ABOUT_DASHBOARD_LINE).setFontStyle('italic').setFontColor('#b3261e').setWrap(false);

  // Totals: one definition, the Total row of the Summary tab.
  const totals = dashboardTotals_();
  const summary = quoteSheetName_(sheets.summary.getName());
  sheet.getRange(3, 1, 1, 2).setValues([['Totals', '']]);
  styleHeaderRow_(sheet.getRange(3, 1, 1, 2), HEADER_COLORS.blue);
  totals.forEach(function (t, i) {
    const row = 4 + i;
    sheet.getRange(row, 1).setValue(t.label);
    sheet.getRange(row, 2)
      .setFormula('=' + summary + '!' + columnLetter_(2 + i) + '2')
      .setNumberFormat(NUMBER_FORMATS[t.format]);
  });

  // Recent activity.
  const recentTop = 4 + totals.length + 1;
  sheet.getRange(recentTop, 1, 1, 2).setValues([['Recent activity', '']]);
  styleHeaderRow_(sheet.getRange(recentTop, 1, 1, 2), HEADER_COLORS.blue);
  recentActivityRows_(ref, recentTop + 1).forEach(function (r, i) {
    const row = recentTop + 1 + i;
    sheet.getRange(row, 1).setValue(r.label);
    sheet.getRange(row, 2).setFormula(r.formula).setNumberFormat(NUMBER_FORMATS[r.format]).setHorizontalAlignment('right');
  });

  // Costs: a small block under the recent activity, in the display currency of the Costs tab.
  const costsTop = recentTop + 1 + recentActivityRows_(ref, recentTop + 1).length + 1;
  sheet.getRange(costsTop, 1, 1, 2).setValues([['Costs', '']]);
  styleHeaderRow_(sheet.getRange(costsTop, 1, 1, 2), HEADER_COLORS.blue);
  sheet.getRange(costsTop + 1, 1).setFormula('=LOGBOOK_COSTS("dashboard",' + costsFormulaInputs_(sheets).join(',') + ',' +
    quoteSheetName_(sheets.costs.getName()) + '!$B$3,"","",TODAY())');
  sheet.getRange(costsTop + 1, 2, 4, 1).setNumberFormat(NUMBER_FORMATS.money).setHorizontalAlignment('right');

  // Hours per month: a small column chart of the last 12 months of the Charts tab.
  const trendTop = costsTop + 6;
  sheet.getRange(trendTop, 1, 1, 2).setValues([['Hours per month (12 months)', '']]);
  styleHeaderRow_(sheet.getRange(trendTop, 1, 1, 2), HEADER_COLORS.blue);
  const hoursBlock = CHARTS_BLOCKS.filter(function (b) { return b.key === 'hours'; })[0];
  const trendColumn = columnLetter_(hoursBlock.col + 1);
  const trendFirst = CHARTS_FIRST_ROW + hoursBlock.rows - 12;
  const trendLast = CHARTS_FIRST_ROW + hoursBlock.rows - 1;
  sheet.getRange(trendTop + 1, 1, 1, 2).merge();
  sheet.getRange(trendTop + 1, 1).setFormula('=SPARKLINE(' + quoteSheetName_(sheets.charts.getName()) + '!' + trendColumn + trendFirst + ':' + trendColumn + trendLast +
    ',{"charttype","column";"color","#4285f4";"empty","ignore"})');
  sheet.setRowHeight(trendTop + 1, 44);

  // Rating progress (right, top; the night rating for now) and status lines (right, below).
  const whole = function (key) { return wholeTabRef_(sheets[key]); };
  const nightTop = 3;
  // Room for the night rating block: 8 requirement lines and one spare.
  const nightLines = 9;
  const statusTop = nightTop + nightLines + 2;
  sheet.getRange(nightTop, 4, 1, 5).setValues([['Rating progress', 'Status', 'Done', 'Required', 'Details']]);
  styleHeaderRow_(sheet.getRange(nightTop, 4, 1, 5), HEADER_COLORS.blue);
  sheet.getRange(nightTop + 1, 4).setFormula('=LOGBOOK_NIGHT_RATING(' + [whole('flights'), whole('certifications'), 'TODAY()', 'Settings_workingRating'].join(',') + ')');

  sheet.getRange(statusTop, 4, 1, 5).setValues([['Item', 'Status', 'Valid until', 'Days left', 'Details']]);
  styleHeaderRow_(sheet.getRange(statusTop, 4, 1, 5), HEADER_COLORS.blue);
  sheet.getRange(statusTop + 1, 4).setFormula('=LOGBOOK_STATUS(' + [
    whole('flights'), whole('aircraft'), whole('certifications'), whole('operators'), whole('checkouts'),
    quoteSheetName_(sheets.settings.getName()) + '!A2:C',
    PILOT_RANGE_PREFIX + 'dateOfBirth',
    'TODAY()',
  ].join(',') + ')');
  const statusRows = sheet.getMaxRows() - statusTop;
  sheet.getRange(statusTop + 1, 6, statusRows, 1).setNumberFormat('yyyy-mm-dd');
  sheet.getRange(statusTop + 1, 7, statusRows, 1).setNumberFormat('0');
  sheet.getRange(nightTop + 1, 6, nightLines, 2).setNumberFormat('@').setHorizontalAlignment('right');
  sheet.getRange(nightTop + 1, 8, nightLines, 1).setWrap(true);
  sheet.getRange(statusTop + 1, 8, statusRows, 1).setWrap(true);
  sheet.getRange(nightTop + 1, 4, nightLines, 5).setVerticalAlignment('top');
  sheet.getRange(statusTop + 1, 4, statusRows, 5).setVerticalAlignment('top');

  // Colour per status, on the whole line, for both blocks.
  const rules = [];
  [[nightTop + 1, nightLines], [statusTop + 1, statusRows]].forEach(function (block) {
    const lines = sheet.getRange(block[0], 4, block[1], 5);
    Object.keys(STATUS_COLORS).forEach(function (status) {
      rules.push(SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=$E' + block[0] + '="' + status + '"')
        .setBackground(STATUS_COLORS[status])
        .setRanges([lines])
        .build());
    });
  });
  sheet.setConditionalFormatRules(rules);

  // Columns: label, value, gap, item, status, valid until / done, days left / required, details.
  [190, 80, 24, 240, 110, 95, 70, 480].forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
  protectSheetWithWarning_(sheet, 'dashboard');
}
