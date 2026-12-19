/**
 * Setup, part 3: the Pilot tab. It is not a table but a block of single
 * fields on top and small sections (address history, logbook history) below,
 * one under the other. The hidden column A holds markers ("#details",
 * "#addresses", "#addresses.columns", the field keys) that the setup and the
 * typing script find the blocks by. See docs/developer/sheet-setup.md.
 */

// ---------------------------------------------------------------------------
// Pilot tab
// ---------------------------------------------------------------------------

/** Marker in the hidden column A: "#details", "#addresses", "#addresses.columns". */
function pilotMarker_(key, part) {
  return '#' + key + (part ? '.' + part : '');
}

/** Column A of the Pilot tab, one string per row. */
function pilotMarkers_(sheet) {
  return sheet.getRange(1, 1, sheet.getMaxRows(), 1).getValues()
    .map(function (r) { return String(r[0]); });
}

/**
 * Adds rows at the bottom of the Pilot tab. Returns the first new row. After
 * the fields block there is one empty row; after a section the next one
 * follows directly, because the section's own empty entry row is the gap. A
 * section's entry rows hold no content, so the last used row can't be found
 * from the content alone: the last marker row, plus those rows, counts too.
 */
function appendPilotRows_(sheet, count) {
  const markers = pilotMarkers_(sheet);
  let lastMarker = 0;
  markers.forEach(function (m, i) { if (m !== '') lastMarker = i + 1; });
  let first;
  if (lastMarker === 0) first = 1;
  else if (/\.columns$/.test(markers[lastMarker - 1])) first = lastMarker + PILOT_SECTION_ROWS + 1;
  else first = lastMarker + 2;
  first = Math.max(first, sheet.getLastRow() + 1);
  const needed = first + count - 1;
  if (sheet.getMaxRows() < needed) sheet.insertRowsAfter(sheet.getMaxRows(), needed - sheet.getMaxRows());
  return first;
}

/**
 * The last row of a Pilot section: the row before the next marker, or the
 * last row of the tab for the last section. `markers` are the values of
 * column A, `header` the section's header row.
 */
function pilotSectionEnd_(markers, header, maxRows) {
  for (let r = header + 1; r <= markers.length; r++) {
    if (markers[r - 1] !== '') return r - 1;
  }
  return maxRows;
}

/**
 * Makes sure a Pilot section has room for `count` entry rows: inserts rows at
 * its end, gives them the formats and dropdowns of its last row, and moves the
 * section's named range over them. Never removes rows. Returns false when the
 * section has no named range.
 */
function pilotSectionRoom_(ss, section, count) {
  const name = PILOT_RANGE_PREFIX + section.key;
  const range = ss.getRangeByName(name);
  if (!range) return false;
  if (range.getNumRows() >= count) return true;
  const sheet = range.getSheet();
  const first = range.getRow();
  const column = range.getColumn();
  const n = section.columns.length;
  // The section ends before the next marker row, the way buildPilot_ and the typing script see it.
  const end = pilotSectionEnd_(pilotMarkers_(sheet), first - 1, sheet.getMaxRows());
  const missing = count - (end - first + 1);
  if (missing > 0) {
    sheet.insertRowsAfter(end, missing);
    // copyTo only uses the top-left cell of the destination, so it goes row by row.
    const last = sheet.getRange(end, column, 1, n);
    for (let r = end + 1; r <= end + missing; r++) {
      const row = sheet.getRange(r, column, 1, n);
      last.copyTo(row, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
      last.copyTo(row, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
    }
  }
  // Rows inserted below the last row of a range don't extend it: the named range is moved
  // over the whole section.
  const rows = Math.max(count, end - first + 1);
  ss.getNamedRanges().filter(function (r) { return r.getName() === name; }).forEach(function (r) {
    r.setRange(sheet.getRange(first, column, rows, n));
  });
  return true;
}

/**
 * Builds the Pilot tab: the fields block on top, then the sections one under
 * the other. Adds missing fields and sections, never removes rows and never
 * changes values you typed. Column A (hidden) holds the markers.
 */
function buildPilot_(ss, sheet, fresh, log) {
  const width = 1 + Math.max(2, Math.max.apply(null, PILOT_SECTIONS.map(function (s) { return s.columns.length; })));
  if (fresh) sizeFreshColumns_(sheet, width);
  else if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());

  // Fields block.
  let markers = pilotMarkers_(sheet);
  let title = markers.indexOf(pilotMarker_('details')) + 1;
  const newBlock = !title;
  if (newBlock) {
    // Reserves one row per field below the title.
    title = appendPilotRows_(sheet, 1 + PILOT_FIELDS.length);
    sheet.getRange(title, 1).setValue(pilotMarker_('details'));
    log.push('Pilot: fields block added.');
  }
  PILOT_FIELDS.forEach(function (field, i) {
    markers = pilotMarkers_(sheet);
    if (markers.indexOf(field.key) !== -1) return;
    // Goes right below the previous field (or the title). In an existing
    // block a new row is inserted there, so nothing below is overwritten.
    const previous = i === 0 ? title : markers.indexOf(PILOT_FIELDS[i - 1].key) + 1;
    if (!newBlock) {
      sheet.insertRowAfter(previous);
      log.push('Pilot: field "' + field.label + '" added.');
    }
    sheet.getRange(previous + 1, 1).setValue(field.key);
  });

  // Sections.
  PILOT_SECTIONS.forEach(function (section) {
    markers = pilotMarkers_(sheet);
    if (markers.indexOf(pilotMarker_(section.key)) !== -1) return;
    const first = appendPilotRows_(sheet, 2 + PILOT_SECTION_ROWS);
    sheet.getRange(first, 1, 2, 1).setValues([[pilotMarker_(section.key)], [pilotMarker_(section.key, 'columns')]]);
    log.push('Pilot: section "' + section.title + '" added.');
  });

  // Pass over everything: labels, headers, formats, validation, named ranges.
  removeOwnProtections_(sheet);
  markers = pilotMarkers_(sheet);
  const columnWidths = [0, 140, 200];

  const titleRow = markers.indexOf(pilotMarker_('details')) + 1;
  sheet.getRange(titleRow, 2).setValue('Pilot details').setFontWeight('bold').setFontSize(12);
  const fieldRows = PILOT_FIELDS.map(function (field) { return markers.indexOf(field.key) + 1; });
  const lastFieldRow = Math.max.apply(null, fieldRows);
  // The labels share one protection (title row down to the last field).
  protectWithWarning_(sheet.getRange(titleRow, 2, lastFieldRow - titleRow + 1, 1), 'pilot.details');
  PILOT_FIELDS.forEach(function (field, i) {
    const row = fieldRows[i];
    sheet.getRange(row, 2).setValue(field.label).setFontWeight('bold').setBackground(HEADER_COLORS.blue);
    const value = sheet.getRange(row, 3);
    value.setNote(field.note || '');
    value.setNumberFormat(NUMBER_FORMATS[field.type] || '@');
    value.setDataValidation(columnValidation_(ss, field, columnLetter_(3), row));
    setNamedRange_(ss, PILOT_RANGE_PREFIX + field.key, value);
  });

  PILOT_SECTIONS.forEach(function (section) {
    const top = markers.indexOf(pilotMarker_(section.key)) + 1;
    const header = top + 1;
    // The section ends before the next row with a marker.
    let end = pilotSectionEnd_(markers, header, sheet.getMaxRows());
    // A section has at least one row for entries. More are added by the typing script (and never
    // removed here), so rows reserved by an older version stay as they are.
    if (end - header < PILOT_SECTION_ROWS) {
      sheet.insertRowsAfter(header, PILOT_SECTION_ROWS - (end - header));
      markers = pilotMarkers_(sheet);
      end = pilotSectionEnd_(markers, header, sheet.getMaxRows());
    }
    if (section.key === 'addresses') migrateAddressCountry_(sheet, header, end, log);
    const n = section.columns.length;

    const titleCell = sheet.getRange(top, 2);
    titleCell.setValue(section.title).setFontWeight('bold').setFontSize(12).setNote(section.note || '');
    sheet.getRange(header, 2, 1, n).setValues([section.columns.map(function (c) { return c.header; })]);
    styleHeaderRow_(sheet.getRange(header, 2, 1, n), COLUMN_GROUPS.record.color);
    protectWithWarning_(sheet.getRange(top, 2, 2, n), 'pilot.' + section.key);

    // Formats and dropdowns of the entry rows, batched: one call per format and per run of neighbouring columns.
    const items = section.columns.map(function (c, i) { return { c: c, column: 2 + i, letter: columnLetter_(2 + i) }; });
    const byFormat = {};
    items.forEach(function (x) {
      const format = NUMBER_FORMATS[x.c.type] || '@';
      (byFormat[format] = byFormat[format] || []).push(x.letter + (header + 1) + ':' + x.letter + end);
    });
    Object.keys(byFormat).forEach(function (format) { sheet.getRangeList(byFormat[format]).setNumberFormat(format); });
    columnRuns_(items, function (a, b) { return validationKey_(a.c) === validationKey_(b.c); }).forEach(function (run) {
      sheet.getRange(header + 1, run[0].column, end - header, run.length)
        .setDataValidation(columnValidation_(ss, run[0].c, run[0].letter, header + 1));
    });
    items.forEach(function (x) {
      columnWidths[x.column - 1] = Math.max(columnWidths[x.column - 1] || 0, x.c.width || 120);
    });
    setNamedRange_(ss, PILOT_RANGE_PREFIX + section.key, sheet.getRange(header + 1, 2, end - header, n));
  });

  columnWidths.forEach(function (w, i) { if (i > 0 && w) sheet.setColumnWidth(i + 1, w); });
  sheet.hideColumns(1);
  protectWithWarning_(sheet.getRange('A:A'), 'pilot.markers');
}
