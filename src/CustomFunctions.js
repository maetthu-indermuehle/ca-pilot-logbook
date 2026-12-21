/**
 * Custom functions: used in a cell like a formula. Google Sheets recalculates
 * them when one of their input ranges changes. TODAY() is passed in, so the
 * result also changes every day.
 *
 * They receive the cell values only (no tags), so tables are passed with
 * their header row and columns are found by header text. The setup script
 * sets those headers; if one is missing, the result says to run it.
 *
 * Each one has the same three steps: turn the raw cell values into plain
 * objects (the *Input_ functions, tested with Node), call the pure rules in
 * Status.js or Costs.js, and turn the result into the rows the cell shows.
 * Errors are shown in the cell instead of a #ERROR!, so the Dashboard says
 * what is wrong.
 *
 * Custom function names must be public (no trailing underscore) and are
 * written in capitals, like built-in functions.
 */

/**
 * Dashboard status lines: medical, recency, recurrent training, passengers,
 * IFR and rental currency. Written into the Dashboard by the setup script.
 *
 * @param {Array<Array<*>>} flights The Flights tab, from row 1.
 * @param {Array<Array<*>>} aircraft The Aircraft tab, from row 1.
 * @param {Array<Array<*>>} certifications The Certifications tab, from row 1.
 * @param {Array<Array<*>>} operators The Operators tab, from row 1.
 * @param {Array<Array<*>>} checkouts The Checkouts tab, from row 1.
 * @param {Array<Array<*>>} settings The Settings tab, columns A to C from row 2.
 * @param {Date} dateOfBirth The date of birth from the Pilot tab.
 * @param {Date} today TODAY().
 * @return {Array<Array<*>>} Item, Status, Valid until, Days left, Details.
 * @customfunction
 */
function LOGBOOK_STATUS(flights, aircraft, certifications, operators, checkouts, settings, dateOfBirth, today) {
  try {
    const data = statusInput_(
      { flights: flights, aircraft: aircraft, certifications: certifications, operators: operators, checkouts: checkouts },
      settings, sheetDay_(dateOfBirth), sheetDay_(today), sheetDay_
    );
    return statusRows_(statusLines_(data), data.today);
  } catch (err) {
    return [['Logbook', STATUS_CHECK, '', '', errorText_(err)]];
  }
}

/**
 * The Version block of the About tab. The setup writes this formula with the
 * versions it applied; the script's own versions are read here every time, so the
 * text shows the code that is really in the sheet.
 *
 * @param {string} setUpVersion The release version the setup applied.
 * @param {number} setUpStructure The structure version the setup applied.
 * @param {string} setUpAt When the setup ran, "YYYY-MM-DD HH:mm" in the spreadsheet's time zone.
 * @param {Date} today TODAY(), so the cell is recalculated at least once a day (a custom function may not take NOW()).
 * @return {string}
 * @customfunction
 */
function LOGBOOK_VERSION_INFO(setUpVersion, setUpStructure, setUpAt, today) {
  return versionInfoText_(
    { version: LOGBOOK_VERSION, date: LOGBOOK_RELEASE_DATE, structure: SCHEMA_VERSION },
    { version: String(setUpVersion), structure: Number(setUpStructure), at: String(setUpAt) }
  );
}

/** The spreadsheet's time zone, read once per call. */
function timeZone_() {
  if (!timeZone_.value) {
    try {
      timeZone_.value = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
    } catch (e) {
      timeZone_.value = Session.getScriptTimeZone();
    }
  }
  return timeZone_.value;
}

/** Day number of a cell value in the spreadsheet's time zone (see cellDay_). */
function sheetDay_(value) {
  return cellDay_(value, timeZone_());
}

/** The message of an error, for showing in a cell. */
function errorText_(err) {
  return String(err && err.message ? err.message : err);
}

/**
 * Day number of a cell value (a Date, a day number, or empty). Null if empty.
 * A Date is read as a calendar date in `zone`, so a date typed in Vancouver
 * stays the same day whatever time zone the script runs in.
 */
function cellDay_(value, zone) {
  if (value === '' || value === null || value === undefined) return null;
  if (typeof value === 'number') return Math.floor(value);
  if (value instanceof Date || Object.prototype.toString.call(value) === '[object Date]') {
    const text = Utilities.formatDate(value, zone, 'yyyy-MM-dd').split('-');
    return daySerial_(Number(text[0]), Number(text[1]), Number(text[2]));
  }
  return null;
}

/** Lines to the rows the cell shows. */
function statusRows_(lines, today) {
  return lines.map(function (l) {
    return [
      l.item,
      l.status,
      l.validUntil === null ? '' : l.validUntil,
      l.validUntil === null ? '' : l.validUntil - today,
      l.details || '',
    ];
  });
}

/**
 * Rows of a table as objects keyed by column key, found by header text.
 * Rows without any value in `requiredKey` are skipped.
 */
function tableObjects_(table, values, keys, requiredKey) {
  const headers = (values[0] || []).map(function (h) { return String(h).trim(); });
  const index = {};
  keys.forEach(function (key) {
    const column = TABLES[table].columns.filter(function (c) { return c.key === key; })[0];
    const i = headers.indexOf(column.header);
    if (i === -1) {
      throw new Error('Column "' + column.header + '" not found in the ' + tabByKey_(table).name + ' tab. Run Logbook > Set up / upgrade sheet.');
    }
    index[key] = i;
  });
  return values.slice(1)
    .filter(function (row) { return row[index[requiredKey]] !== '' && row[index[requiredKey]] !== null; })
    .map(function (row) {
      const o = {};
      keys.forEach(function (k) { o[k] = row[index[k]]; });
      return o;
    });
}

/** Sum of number cells. */
function sumOf_(o, keys) {
  return keys.reduce(function (s, k) { return s + (typeof o[k] === 'number' ? o[k] : 0); }, 0);
}

/** Flight time column keys of one role (Dual, Pic or Copilot): se/me, day/night. */
function roleKeys_(role) {
  return flightTimeKeys_({ roles: [role] });
}

/**
 * Builds the input of statusLines_ from the raw tab values. Pure apart from
 * `toDay`, so it is tested with Node too. Hours are summed per role, and
 * "Dual received" counts as dual time (for the rental currency).
 */
function statusInput_(tabs, settings, dateOfBirth, today, toDay) {
  const picKeys = roleKeys_('Pic');
  const copilotKeys = roleKeys_('Copilot');
  const dualKeys = roleKeys_('Dual');
  const countKeys = ['dayTakeoffs', 'dayLandings', 'nightTakeoffs', 'nightLandings', 'approaches'];

  const flights = tableObjects_('flights', tabs.flights,
    ['date', 'aircraftType', 'registration', 'dualReceived'].concat(picKeys, copilotKeys, dualKeys, countKeys), 'date')
    .map(function (f) {
      const o = {
        date: toDay(f.date),
        type: String(f.aircraftType).trim().toUpperCase(),
        registration: String(f.registration).trim().toUpperCase(),
        pic: sumOf_(f, picKeys),
        copilot: sumOf_(f, copilotKeys),
        dual: sumOf_(f, dualKeys) + sumOf_(f, ['dualReceived']),
      };
      countKeys.forEach(function (k) { o[k] = sumOf_(f, [k]); });
      return o;
    });

  const aircraft = {};
  tableObjects_('aircraft', tabs.aircraft, ['registration', 'aircraftType', 'aircraftClass', 'operator', 'trackRental'], 'registration')
    .forEach(function (a) {
      aircraft[String(a.registration).trim().toUpperCase()] = {
        type: String(a.aircraftType).trim().toUpperCase(),
        aircraftClass: String(a.aircraftClass).trim(),
        operator: String(a.operator).trim(),
        // Empty means Yes: only an explicit No switches an aircraft off.
        trackRental: String(a.trackRental).trim().toLowerCase() !== 'no',
      };
    });

  const certs = tableObjects_('certifications', tabs.certifications,
    ['kind', 'type', 'date', 'printedExpiry', 'option', 'medicalCategory'], 'kind')
    .map(function (c) {
      return {
        kind: String(c.kind).trim(),
        type: String(c.type).trim(),
        date: toDay(c.date),
        printedExpiry: toDay(c.printedExpiry),
        option: String(c.option).trim(),
        medicalCategory: String(c.medicalCategory).trim(),
      };
    });

  const checkouts = tableObjects_('checkouts', tabs.checkouts, ['operator', 'aircraftType', 'checkoutDate'], 'operator')
    .map(function (c) {
      return { operator: String(c.operator).trim(), type: String(c.aircraftType).trim(), date: toDay(c.checkoutDate) };
    });

  const operators = {};
  tableObjects_('operators', tabs.operators, ['operator', 'currencyDays', 'warningDays'], 'operator')
    .forEach(function (o) {
      const name = String(o.operator).trim();
      operators[name.toUpperCase()] = {
        name: name,
        currencyDays: typeof o.currencyDays === 'number' ? o.currencyDays : 0,
        warningDays: typeof o.warningDays === 'number' ? o.warningDays : 0,
      };
    });

  // Settings: column A is the key, C the value. An empty or non-number warning window uses the default.
  const s = {};
  (settings || []).forEach(function (row) { if (row[0] !== '') s[String(row[0])] = row[2]; });
  const days = function (key) {
    if (typeof s[key] === 'number') return s[key];
    return SETTINGS.filter(function (x) { return x.key === key; })[0].value;
  };

  return {
    today: today,
    dateOfBirth: dateOfBirth,
    flights: flights,
    aircraft: aircraft,
    certs: certs,
    checkouts: checkouts,
    operators: operators,
    warn: {
      medical: days('warnMedical'),
      recency5y: days('warnRecency5y'),
      recurrent: days('warnRecurrent'),
      paxDay: days('warnPaxDay'),
      paxNight: days('warnPaxNight'),
      ifr: days('warnIfr'),
    },
  };
}

/**
 * Progress towards the rating chosen in Settings: for the night rating,
 * required against done for Standard 421.42 (1). Written into the Dashboard
 * by the setup script.
 *
 * @param {Array<Array<*>>} flights The Flights tab, from row 1.
 * @param {Array<Array<*>>} certifications The Certifications tab, from row 1.
 * @param {Date} today TODAY().
 * @param {string} workingRating The setting "Rating I am working towards".
 * @return {Array<Array<*>>} Requirement, Status, Done, Required, Details.
 * @customfunction
 */
function LOGBOOK_NIGHT_RATING(flights, certifications, today, workingRating) {
  try {
    const data = nightRatingInput_({ flights: flights, certifications: certifications }, sheetDay_(today), sheetDay_);
    return nightRatingRows_(ratingProgressLines_(data, String(workingRating).trim()));
  } catch (err) {
    return [['Night rating', STATUS_CHECK, '', '', errorText_(err)]];
  }
}

/** Builds the input of nightRatingLines_ from the raw tab values. */
function nightRatingInput_(tabs, today, toDay) {
  const nightKeys = flightTimeKeys_({ periods: ['Night'] });
  const keys = ['date', 'copilot', 'xcNightDual', 'nightTakeoffs', 'nightLandings', 'hood', 'imc', 'sim', 'dualReceived']
    .concat(roleKeys_('Dual'), nightKeys)
    .filter(function (k, i, all) { return all.indexOf(k) === i; });

  const flights = tableObjects_('flights', tabs.flights, keys, 'date').map(function (f) {
    return {
      date: toDay(f.date),
      copilot: String(f.copilot === undefined || f.copilot === null ? '' : f.copilot).trim(),
      dual: sumOf_(f, roleKeys_('Dual')) + sumOf_(f, ['dualReceived']),
      nightTotal: sumOf_(f, nightKeys),
      nightDual: sumOf_(f, ['seNightDual', 'meNightDual']),
      nightPic: sumOf_(f, ['seNightPic', 'meNightPic']),
      xcNightDual: sumOf_(f, ['xcNightDual']),
      nightTakeoffs: sumOf_(f, ['nightTakeoffs']),
      nightLandings: sumOf_(f, ['nightLandings']),
      hood: sumOf_(f, ['hood']),
      imc: sumOf_(f, ['imc']),
      sim: sumOf_(f, ['sim']),
    };
  });
  const certs = tableObjects_('certifications', tabs.certifications, ['kind', 'type', 'date'], 'kind').map(function (c) {
    return { kind: String(c.kind).trim(), type: String(c.type).trim(), date: toDay(c.date) };
  });
  return { today: today, flights: flights, certs: certs };
}

/**
 * Costs: one block of the Costs tab, or the cost block of the Dashboard
 * (block "dashboard"). Amounts are shown in the display currency. Written
 * into the Costs and Dashboard tabs by the setup script.
 *
 * @param {string} block totals, categories, months, aircraft, types, flights or dashboard.
 * @param {Array<Array<*>>} flights The Flights tab, from row 1.
 * @param {Array<Array<*>>} expenses The Expenses tab, from row 1.
 * @param {Array<Array<*>>} codes The currency codes of the Lists tab.
 * @param {Array<Array<*>>} rates The live rates next to them.
 * @param {string} mainCurrency The main currency of the Settings tab.
 * @param {string} displayCurrency The currency to show amounts in.
 * @param {Date} from First day of the range, or empty.
 * @param {Date} to Last day of the range, or empty.
 * @param {Date} today TODAY().
 * @return {Array<Array<*>>} The rows of the block.
 * @customfunction
 */
function LOGBOOK_COSTS(block, flights, expenses, codes, rates, mainCurrency, displayCurrency, from, to, today) {
  try {
    const input = costsInput_({ flights: flights, expenses: expenses }, codes, rates, mainCurrency, displayCurrency);
    const rows = block === 'dashboard'
      ? costsDashboardRows_(input, sheetDay_(today))
      : costsBlock_(block, costsCompute_(input, sheetDay_(from), sheetDay_(to)));
    // A custom function must return at least one cell.
    return rows.length ? rows : [['']];
  } catch (err) {
    return [[errorText_(err)]];
  }
}

/**
 * Builds the input of costsCompute_ from the raw tab values. `codes` and
 * `rates` are the currency list and the live rates column of the Lists tab.
 * `toDay` is only passed by the tests.
 */
function costsInput_(tabs, codes, rates, mainCurrency, displayCurrency, toDay) {
  const day = toDay || sheetDay_;
  const currentMain = String(mainCurrency).trim().toUpperCase();
  const display = String(displayCurrency).trim().toUpperCase() || currentMain;
  const live = {};
  (codes || []).forEach(function (row, i) {
    const code = String(row[0]).trim().toUpperCase();
    if (code !== '') live[code] = rates && rates[i] ? rates[i][0] : '';
  });

  const hourKeys = flightTimeKeys_();
  const flights = tableObjects_('flights', tabs.flights,
    ['id', 'date', 'registration', 'aircraftType', 'currency', 'mainCurrency', 'rate'].concat(FLIGHT_COST_KEYS, hourKeys), 'date')
    .map(function (f) {
      return {
        id: f.id,
        date: day(f.date),
        registration: String(f.registration).trim().toUpperCase(),
        type: String(f.aircraftType).trim().toUpperCase(),
        hours: Math.round(sumOf_(f, hourKeys) * 10) / 10,
        rental: sumOf_(f, ['rentalCost']),
        fuel: sumOf_(f, ['fuelCost']),
        instructor: sumOf_(f, ['instructorCost']),
        fees: sumOf_(f, ['feesCost']),
        other: sumOf_(f, ['otherCost']),
        currency: f.currency,
        mainCurrency: f.mainCurrency,
        rate: typeof f.rate === 'number' ? f.rate : '',
      };
    });
  const expenses = tableObjects_('expenses', tabs.expenses,
    ['id', 'date', 'category', 'amount', 'currency', 'mainCurrency', 'rate', 'flightId'], 'date')
    .map(function (e) {
      return {
        id: e.id,
        date: day(e.date),
        category: String(e.category).trim(),
        amount: typeof e.amount === 'number' ? e.amount : 0,
        currency: e.currency,
        mainCurrency: e.mainCurrency,
        rate: typeof e.rate === 'number' ? e.rate : '',
        flightId: e.flightId,
      };
    });
  return { display: display, currentMain: currentMain, live: live, flights: flights, expenses: expenses };
}

/**
 * The data behind the Charts tab: hours per month, costs per month and the
 * take-offs and landings for passengers. Written into the Charts tab by the
 * setup script.
 *
 * @param {string} block 'hours', 'costs', 'costsNote', 'passengers' or 'passengersNote'.
 * @param {Array<Array<*>>} flights The Flights tab, from row 1.
 * @param {Array<Array<*>>} aircraft The Aircraft tab, from row 1.
 * @param {Array<Array<*>>} certifications The Certifications tab, from row 1.
 * @param {Array<Array<*>>} expenses The Expenses tab, from row 1.
 * @param {Array<Array<*>>} codes The currency list of the Lists tab.
 * @param {Array<Array<*>>} rates The live rates next to it.
 * @param {string} mainCurrency The main currency setting.
 * @param {Date} today TODAY().
 * @return {Array<Array<*>>} The rows of the block.
 * @customfunction
 */
function LOGBOOK_CHARTS(block, flights, aircraft, certifications, expenses, codes, rates, mainCurrency, today) {
  try {
    const day = sheetDay_(today);
    const input = chartsInput_({ flights: flights, aircraft: aircraft, certifications: certifications, expenses: expenses },
      codes, rates, mainCurrency, sheetDay_);
    return chartsRows_(block, input, day);
  } catch (err) {
    return [[errorText_(err)]];
  }
}

/**
 * Builds the input of chartsRows_ from the raw tab values. Pure apart from
 * `toDay`, which only the tests pass.
 */
function chartsInput_(tabs, codes, rates, mainCurrency, toDay) {
  const day = toDay || sheetDay_;
  const costs = costsInput_({ flights: tabs.flights, expenses: tabs.expenses }, codes, rates, mainCurrency, mainCurrency, day);
  const countKeys = ['dayTakeoffs', 'dayLandings', 'nightTakeoffs', 'nightLandings'];
  const flights = tableObjects_('flights', tabs.flights, ['date', 'registration'].concat(countKeys), 'date').map(function (f) {
    const o = { date: day(f.date), registration: String(f.registration).trim().toUpperCase() };
    countKeys.forEach(function (k) { o[k] = sumOf_(f, [k]); });
    return o;
  });
  const aircraft = {};
  tableObjects_('aircraft', tabs.aircraft, ['registration', 'aircraftClass'], 'registration').forEach(function (a) {
    aircraft[String(a.registration).trim().toUpperCase()] = { aircraftClass: String(a.aircraftClass).trim() };
  });
  const certs = tableObjects_('certifications', tabs.certifications, ['kind', 'type'], 'kind').map(function (c) {
    return { kind: String(c.kind).trim(), type: String(c.type).trim() };
  });
  return { costs: costs, pax: { flights: flights, aircraft: aircraft, night: hasCert_({ certs: certs }, 'Rating', /night/i) } };
}
