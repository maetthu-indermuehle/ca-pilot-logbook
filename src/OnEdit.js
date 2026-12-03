/**
 * Typing script: reacts when you type in the table tabs (Flights, Aircraft,
 * Aircraft Types, Airports, Operators, Checkouts, Expenses, Certifications).
 *
 * In Flights, for every edited row:
 * - a new row gets the next ID and the defaults (PIC, From, To, Rules);
 * - registration, type and airport identifiers are written in capitals;
 * - new registrations, types and airports are added to their tabs, and Type
 *   is filled in from the Aircraft tab;
 * - when the first cost is entered, Currency, Main currency and Rate are set
 *   and then frozen. Changing Currency looks up the rate again.
 *
 * In Expenses: the next ID, and the same currency steps as for flight costs.
 * In the Pilot tab: when the last row of a section (address history, logbook
 * history) is filled in, a new empty row is added below it.
 * In Aircraft and Checkouts: new types and operators are added to their tabs.
 * A checkout is copied to the Aircraft Types tab, but only into empty cells.
 * In all tabs, columns marked `upper` are written in capitals.
 *
 * onEdit is a simple trigger: Google Sheets runs it for edits made by a
 * person (typing, pasting), not for changes made by scripts. Rows written by
 * a script (for example a future CSV import) must do these steps themselves.
 */
function onEdit(e) {
  if (!e || !e.range) return;
  const notify = function (message, title) { e.source.toast(message, title || 'Logbook', 10); };
  try {
    handleEdit_(e.source, e.range, notify);
  } catch (err) {
    notify(String(err && err.message ? err.message : err), 'Logbook: error');
  }
}

/**
 * Handles one edit. `notify(message)` shows warnings: a toast in the sheet,
 * collected by the self-test.
 */
function handleEdit_(ss, range, notify) {
  if (range.getLastRow() < 2) return;
  const layout = loadLayout_(ss);
  if (!layout) {
    notify('The logbook structure is not set up yet. Run Logbook > Set up / upgrade sheet.');
    return;
  }
  const ctx = editContext_(ss, layout, notify);
  const sheet = range.getSheet();
  if (layout.tabs.pilot === sheet.getSheetId()) {
    handlePilotRows_(ss, sheet, range);
    return;
  }
  const table = ctx.tableOf(sheet);
  if (!table) return;

  if (table === 'flights') handleFlightRows_(ctx, sheet, range);
  else if (table === 'expenses') handleExpenseRows_(ctx, sheet, range);
  else handleRecordRows_(ctx, table, sheet, range);
  ctx.finish();
}

// ---------------------------------------------------------------------------
// Context: layout, settings, live rates and the Aircraft / Types / Airports
// lists, each loaded only when needed.
// ---------------------------------------------------------------------------

/**
 * Everything the edit handlers need, loaded lazily: an edit in Flights reads
 * the Settings and the live rates only when the row has a cost, the Airports
 * tab only when an airport was typed, and so on. Each read is a call to
 * Google, and onEdit has to stay fast. finish() writes back what changed
 * (the layout, the auto-added list) and shows the collected warnings.
 */
function editContext_(ss, layout, notify) {
  let layoutChanged = false;
  const verified = {};
  const registries = {};
  const warnings = [];
  let settings = null;
  let liveRates = null;
  let offered = null;
  let offeredChanged = false;
  let aircraftList = null;

  // The keys of things the typing script added once (see autoClassRating_), from the file.
  const loadOffered = function () {
    if (!offered) {
      const raw = readFileMeta_(ss, AUTO_ADDED_META_KEY);
      offered = raw ? JSON.parse(raw) : [];
    }
    return offered;
  };

  const sheetOf = function (table) {
    const id = layout.tabs[table];
    let sheet = ss.getSheets().filter(function (s) { return s.getSheetId() === id; })[0];
    if (!sheet) {
      sheet = findTab_(ss, table);
      if (!sheet) throw new Error('Tab "' + tabByKey_(table).name + '" not found. Run Logbook > Set up / upgrade sheet.');
      layout.tabs[table] = sheet.getSheetId();
      layoutChanged = true;
    }
    return sheet;
  };

  // Checks the saved column positions against the header row once per edit.
  // If a column was moved since the last setup, the tags are searched again.
  const columnsOf = function (table) {
    if (verified[table]) return layout.columns[table];
    const sheet = sheetOf(table);
    const map = layout.columns[table] || {};
    const headers = sheet.getRange(1, 1, 1, sheet.getMaxColumns()).getValues()[0];
    const ok = TABLES[table].columns.every(function (c) {
      return map[c.key] && headers[map[c.key] - 1] === c.header;
    });
    if (!ok) {
      layout.columns[table] = findColumns_(sheet);
      layoutChanged = true;
    }
    verified[table] = true;
    return layout.columns[table];
  };

  return {
    tableOf: function (sheet) {
      const id = sheet.getSheetId();
      return Object.keys(TABLES).filter(function (t) { return layout.tabs[t] === id; })[0] || null;
    },
    columns: columnsOf,
    settings: function () {
      if (!settings) {
        const value = function (key) {
          const range = ss.getRangeByName('Settings_' + key);
          return range ? String(range.getValue()).trim() : '';
        };
        settings = {
          mainCurrency: value('mainCurrency').toUpperCase(),
          defaultPilot: value('defaultPilot'),
          homeAirport: value('homeAirport').toUpperCase(),
        };
      }
      return settings;
    },
    liveRates: function () {
      if (!liveRates) {
        liveRates = {};
        const codes = ss.getRangeByName('List_currencies');
        const rates = ss.getRangeByName('List_liveRates');
        if (codes && rates) {
          const r = rates.getValues();
          codes.getValues().forEach(function (row, i) {
            liveRates[String(row[0]).toUpperCase()] = r[i] ? r[i][0] : '';
          });
        }
      }
      return liveRates;
    },
    registry: function (table, keyColumn, keepCase) {
      const id = table + '.' + keyColumn;
      if (!registries[id]) registries[id] = registry_(sheetOf(table), columnsOf(table), keyColumn, keepCase);
      return registries[id];
    },
    sheet: sheetOf,
    // The Aircraft tab as [{ registration, type }], read once per edit (for the Registration dropdown).
    aircraftList: function () {
      if (!aircraftList) {
        const sheet = sheetOf('aircraft');
        const map = columnsOf('aircraft');
        const rows = sheet.getRange(2, 1, sheet.getMaxRows() - 1, sheet.getMaxColumns()).getValues();
        aircraftList = rows
          .map(function (r) { return { registration: String(r[map.registration - 1]).trim(), type: String(r[map.aircraftType - 1]).trim() }; })
          .filter(function (a) { return a.registration !== ''; });
      }
      return aircraftList;
    },
    noteAircraft: function (registration, type) {
      if (aircraftList) aircraftList.push({ registration: String(registration).trim(), type: String(type).trim() });
    },
    // Things added once (see autoClassRating_), kept in the spreadsheet file.
    offered: loadOffered,
    markOffered: function (key) {
      loadOffered().push(key);
      offeredChanged = true;
    },
    warn: function (message) {
      if (warnings.indexOf(message) === -1) warnings.push(message);
    },
    finish: function () {
      if (layoutChanged) writeFileMeta_(ss, LAYOUT_META_KEY, JSON.stringify(layout));
      if (offeredChanged) writeFileMeta_(ss, AUTO_ADDED_META_KEY, JSON.stringify(offered));
      if (warnings.length) notify(warnings.join('\n'));
    },
  };
}

/**
 * A list tab (Aircraft, Aircraft Types, Airports, Operators) indexed by its
 * key column. Keys are compared in capitals. New keys are written in capitals
 * unless `keepCase` is set (operator names).
 */
function registry_(sheet, map, keyColumn, keepCase) {
  const column = map[keyColumn];
  const values = sheet.getRange(2, column, sheet.getMaxRows() - 1, 1).getValues()
    .map(function (r) { return String(r[0]).trim().toUpperCase(); });
  const index = {};
  let lastRow = 1;
  values.forEach(function (v, i) {
    if (v === '') return;
    index[v] = i + 2;
    lastRow = i + 2;
  });

  return {
    row: function (key) { return index[String(key).toUpperCase()] || 0; },
    value: function (row, key) { return sheet.getRange(row, map[key]).getValue(); },
    set: function (row, key, value) { sheet.getRange(row, map[key]).setValue(value); },
    add: function (key, fields) {
      const row = lastRow + 1;
      if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 50);
      sheet.getRange(row, column).setValue(keepCase ? String(key).trim() : String(key).toUpperCase());
      Object.keys(fields || {}).forEach(function (k) {
        if (fields[k] !== '' && map[k]) sheet.getRange(row, map[k]).setValue(fields[k]);
      });
      index[String(key).toUpperCase()] = row;
      lastRow = row;
      return row;
    },
  };
}

/** Column keys whose columns lie between two column numbers (inclusive). */
function keysInColumns_(map, firstColumn, lastColumn) {
  return Object.keys(map).filter(function (k) { return map[k] >= firstColumn && map[k] <= lastColumn; });
}

/** Columns a person types into: not ID, script or calculated columns. */
function inputKeys_(columns) {
  return columns
    .filter(function (c) { return c.type !== 'id' && c.type !== 'script' && c.type !== 'calc'; })
    .map(function (c) { return c.key; });
}

/** Hands out the next IDs of a tab's ID column, reading the column only once. */
function idCounter_(sheet, column) {
  let next = null;
  return function () {
    if (next === null) {
      next = nextId_(sheet.getRange(2, column, sheet.getMaxRows() - 1, 1).getValues().map(function (r) { return r[0]; }));
    }
    return next++;
  };
}

/**
 * Row access for the edit handlers: get(key) reads the row, set(key, value)
 * records a change, save() writes the changed cells.
 */
function rowEditor_(sheet, map, rowNumber, values) {
  const changes = {};
  const get = function (k) { return values[map[k] - 1]; };
  return {
    get: get,
    set: function (k, value) {
      if (get(k) === value) return;
      changes[k] = value;
      values[map[k] - 1] = value;
    },
    isEmpty: function (keys) { return !keys.some(function (k) { return get(k) !== ''; }); },
    save: function () {
      Object.keys(changes).forEach(function (k) { sheet.getRange(rowNumber, map[k]).setValue(changes[k]); });
    },
  };
}

/**
 * Currency, frozen main currency and rate for a row with amounts in
 * `amountKeys`. The rate is looked up when it is empty or Currency was edited.
 */
function applyCurrency_(ctx, row, amountKeys, edited, rowNumber) {
  if (row.isEmpty(amountKeys)) return;
  const s = ctx.settings();
  if (row.get('mainCurrency') === '') row.set('mainCurrency', s.mainCurrency);
  if (row.get('currency') === '') row.set('currency', row.get('mainCurrency'));
  if (row.get('rate') !== '' && edited.indexOf('currency') === -1) return;
  const currency = String(row.get('currency')).toUpperCase();
  const rate = exchangeRate_(currency, row.get('mainCurrency'), s.mainCurrency, ctx.liveRates());
  if (rate === null) {
    row.set('rate', '');
    ctx.warn('No exchange rate for ' + currency + ' available right now. Please type the rate into the Rate column (row ' + rowNumber + ').');
  } else {
    row.set('rate', rate);
  }
}

/** Reads the edited rows of a tab (row 2 and below). Returns null if none. */
function editedRows_(sheet, range) {
  const first = Math.max(range.getRow(), 2);
  const last = range.getLastRow();
  if (last < first) return null;
  return {
    first: first,
    values: sheet.getRange(first, 1, last - first + 1, sheet.getMaxColumns()).getValues(),
  };
}

// ---------------------------------------------------------------------------
// Flights
// ---------------------------------------------------------------------------

/**
 * Flights: the routine of a new row (ID and defaults), capitals, new aircraft,
 * types and airports, the type that follows the registration, the narrowed
 * Registration dropdown, and the frozen currency and rate of the costs.
 */
function handleFlightRows_(ctx, sheet, range) {
  const map = ctx.columns('flights');
  const rows = editedRows_(sheet, range);
  if (!rows) return;
  const edited = keysInColumns_(map, range.getColumn(), range.getLastColumn());
  // Read here, not at the top of the file: Schema.js loads after this file.
  const inputKeys = inputKeys_(FLIGHT_COLUMNS);
  const nextId = idCounter_(sheet, map.id);

  rows.values.forEach(function (v, i) {
    const rowNumber = rows.first + i;
    const row = rowEditor_(sheet, map, rowNumber, v);
    const get = row.get;
    const set = row.set;

    // Empty rows (for example after deleting a row's content) are left alone.
    if (row.isEmpty(inputKeys)) return;

    // New row: ID and defaults.
    if (get('id') === '') {
      set('id', nextId());
      const s = ctx.settings();
      if (get('pic') === '' && s.defaultPilot) set('pic', s.defaultPilot);
      if (s.homeAirport) {
        if (get('from') === '') set('from', s.homeAirport);
        if (get('to') === '') set('to', s.homeAirport);
      }
      if (get('rules') === '') set('rules', DEFAULT_RULES);
    }

    // Capitals.
    FLIGHT_COLUMNS.forEach(function (c) {
      const value = get(c.key);
      if (c.upper && typeof value === 'string' && value !== '') set(c.key, value.trim().toUpperCase());
    });
    if (get('via') !== '') set('via', splitIdentifiers_(get('via')).join(' '));

    // Aircraft: add new registrations, fill in or pass on the type.
    const registration = get('registration');
    if (registration !== '') {
      const aircraft = ctx.registry('aircraft', 'registration');
      const aircraftRow = aircraft.row(registration);
      if (!aircraftRow) {
        aircraft.add(registration, { aircraftType: get('aircraftType') });
        ctx.noteAircraft(registration, get('aircraftType'));
      } else {
        const knownType = String(aircraft.value(aircraftRow, 'aircraftType')).trim().toUpperCase();
        // The type follows the registration: filled in when empty, and replaced when the
        // registration was typed (and the type wasn't) and the aircraft is of another type.
        const registrationTyped = edited.indexOf('registration') !== -1 && edited.indexOf('aircraftType') === -1;
        if (knownType && get('aircraftType') === '') {
          set('aircraftType', knownType);
        } else if (knownType && registrationTyped && get('aircraftType') !== knownType) {
          ctx.warn('Type changed to ' + knownType + ', the type of ' + registration + ' in the Aircraft tab (row ' + rowNumber + ').');
          set('aircraftType', knownType);
        } else if (!knownType && get('aircraftType') !== '') {
          aircraft.set(aircraftRow, 'aircraftType', get('aircraftType'));
        }
      }
    }

    // Aircraft types.
    addType_(ctx, get('aircraftType'));

    // Airports.
    const identifiers = [get('from'), get('to')].concat(splitIdentifiers_(get('via')))
      .filter(function (s) { return s !== ''; });
    if (identifiers.length) {
      const airports = ctx.registry('airports', 'identifier');
      identifiers.forEach(function (id) { if (!airports.row(id)) airports.add(id); });
    }

    // Registration dropdown: only the aircraft of this type (not for big pastes, to stay fast).
    if (rows.values.length <= 10 && (edited.indexOf('aircraftType') !== -1 || edited.indexOf('registration') !== -1)) {
      narrowRegistrations_(ctx, sheet, map, rowNumber, get('aircraftType'));
    }

    // Costs: currency, frozen main currency and rate.
    applyCurrency_(ctx, row, FLIGHT_COST_KEYS, edited, rowNumber);

    row.save();
  });
}

/** Adds a type to the Aircraft Types tab if it isn't there yet. Returns its row (0 for none). */
function addType_(ctx, type) {
  if (type === '' || type === null || type === undefined) return 0;
  const types = ctx.registry('aircraftTypes', 'typeDesignator');
  return types.row(type) || types.add(type);
}

/** Adds an operator to the Operators tab if it isn't there yet. */
function addOperator_(ctx, name) {
  const value = String(name).trim();
  if (value === '') return;
  const operators = ctx.registry('operators', 'operator', true);
  if (!operators.row(value)) operators.add(value);
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------

/** Expenses: the next ID for a new row, and the frozen currency and rate of the amount. */
function handleExpenseRows_(ctx, sheet, range) {
  const map = ctx.columns('expenses');
  const rows = editedRows_(sheet, range);
  if (!rows) return;
  const edited = keysInColumns_(map, range.getColumn(), range.getLastColumn());
  const inputKeys = inputKeys_(EXPENSE_COLUMNS);
  const nextId = idCounter_(sheet, map.id);

  rows.values.forEach(function (v, i) {
    const rowNumber = rows.first + i;
    const row = rowEditor_(sheet, map, rowNumber, v);
    if (row.isEmpty(inputKeys)) return;
    if (row.get('id') === '') row.set('id', nextId());
    applyCurrency_(ctx, row, ['amount'], edited, rowNumber);
    row.save();
  });
}

// ---------------------------------------------------------------------------
// Other table tabs
// ---------------------------------------------------------------------------

/**
 * The other table tabs: capitals in the key columns, and the links between
 * tabs (an aircraft's type and operator, a checkout's operator and type, the
 * class rating that comes with a private pilot licence).
 */
function handleRecordRows_(ctx, table, sheet, range) {
  const map = ctx.columns(table);
  const rows = editedRows_(sheet, range);
  if (!rows) return;
  const upperKeys = TABLES[table].columns.filter(function (c) { return c.upper; }).map(function (c) { return c.key; });

  rows.values.forEach(function (v, i) {
    const rowNumber = rows.first + i;
    upperKeys.forEach(function (k) {
      const value = v[map[k] - 1];
      if (typeof value !== 'string' || value === '') return;
      const upper = value.trim().toUpperCase();
      if (upper !== value) sheet.getRange(rowNumber, map[k]).setValue(upper);
      v[map[k] - 1] = upper;
    });
    const get = function (k) { return v[map[k] - 1]; };
    if (table === 'aircraft') {
      addType_(ctx, get('aircraftType'));
      addOperator_(ctx, get('operator'));
    }
    if (table === 'certifications') offerClassRating_(ctx, sheet, map, get);
    if (table === 'checkouts') {
      addOperator_(ctx, get('operator'));
      const typeRow = addType_(ctx, get('aircraftType'));
      if (typeRow && get('checkoutDate') !== '') copyCheckout_(ctx, typeRow, get);
    }
  });
}

/** Copies a checkout into the Aircraft Types row, only into empty cells. */
function copyCheckout_(ctx, typeRow, get) {
  const types = ctx.registry('aircraftTypes', 'typeDesignator');
  [['checkoutDate', 'checkoutDate'], ['checkoutBy', 'checkedOutBy'], ['checkoutLicence', 'instructorLicence']]
    .forEach(function (pair) {
      const value = get(pair[1]);
      if (value !== '' && types.value(typeRow, pair[0]) === '') types.set(typeRow, pair[0], value);
    });
}

/**
 * A new private pilot licence (aeroplane) also gets a single-engine land class
 * rating row, once. See autoClassRating_.
 */
function offerClassRating_(ctx, sheet, map, get) {
  if (get('kind') !== 'Licence') return;
  const all = sheet.getRange(2, 1, sheet.getMaxRows() - 1, sheet.getMaxColumns()).getValues().map(function (r) {
    return { kind: r[map.kind - 1], class: r[map.class - 1] };
  });
  const row = {};
  ['kind', 'type', 'category', 'date', 'number', 'person', 'personLicence', 'scan'].forEach(function (k) { row[k] = get(k); });
  const result = autoClassRating_(row, all, ctx.offered());
  if (!result) return;
  ctx.markOffered(result.key);
  if (!result.values) return;
  const fields = {};
  Object.keys(result.values).forEach(function (k) { if (k !== 'kind') fields[k] = result.values[k]; });
  ctx.registry('certifications', 'kind', true).add(result.values.kind, fields);
}

/**
 * Sets the Registration dropdown of one flight row to the aircraft of its
 * type (any registration can still be typed). Without a type, or when no
 * aircraft is known for it, the dropdown offers all registrations again.
 */
function narrowRegistrations_(ctx, sheet, map, rowNumber, type) {
  const list = registrationsForType_(ctx.aircraftList(), type);
  let rule;
  if (list && list.length) {
    rule = SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(true).build();
  } else {
    const aircraft = ctx.sheet('aircraft');
    const column = ctx.columns('aircraft').registration;
    rule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(aircraft.getRange(2, column, aircraft.getMaxRows() - 1, 1), true)
      .setAllowInvalid(true)
      .build();
  }
  sheet.getRange(rowNumber, map.registration).setDataValidation(rule);
}

/**
 * Pilot tab: when the last entry row of a section is filled in, inserts a new
 * empty row below it, with the same formats and dropdowns, and extends the
 * section's named range. So there is always one empty row ready.
 */
function handlePilotRows_(ss, sheet, range) {
  const markers = pilotMarkers_(sheet);
  const sectionKeys = PILOT_SECTIONS.map(function (s) { return s.key; });
  const found = pilotSectionNeedingRow_(markers, sectionKeys, sheet.getMaxRows(), range.getRow(), range.getLastRow());
  if (!found) return;
  const section = PILOT_SECTIONS.filter(function (s) { return s.key === found.key; })[0];
  const n = section.columns.length;
  if (sheet.getRange(found.end, 2, 1, n).isBlank()) return;

  sheet.insertRowAfter(found.end);
  const above = sheet.getRange(found.end, 2, 1, n);
  const below = sheet.getRange(found.end + 1, 2, 1, n);
  above.copyTo(below, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  above.copyTo(below, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  below.clearContent();
  // Inserting below the last row of a range doesn't extend it: the section's named range is moved.
  ss.getNamedRanges().filter(function (r) { return r.getName() === PILOT_RANGE_PREFIX + found.key; }).forEach(function (r) {
    r.setRange(sheet.getRange(found.header + 1, 2, found.end + 1 - found.header, n));
  });
}
