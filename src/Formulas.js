/**
 * Formula builders. Pure functions without any Google services, so they can
 * be tested with Node (see tests/). They return formula text; Setup writes it.
 *
 * Calculated columns use one formula in the header cell that fills the whole
 * column: ={"Header"; ARRAYFORMULA(...)}. Sorting or adding rows can never
 * break them, and there is no formula in the data cells to overwrite.
 *
 * Conventions in the formula text:
 * - Columns are referred to through `ref(tab, key)`, which gives the open
 *   data range of a column ("'Flights'!B2:B"), so formulas follow moved columns.
 * - Names inside LET and LAMBDA start with "v_" (v_tot, v_date). A name like
 *   "tot1" or "xc2" would be read as a cell reference.
 * - Check messages each end in a space and are joined with &; TRIM removes
 *   the last space. An empty result means the row is fine.
 */

/** Converts a column number (1 = A) to its letter (A, B, ..., Z, AA, ...). */
function columnLetter_(n) {
  let letters = '';
  while (n > 0) {
    const rest = (n - 1) % 26;
    letters = String.fromCharCode(65 + rest) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/**
 * Custom data validation formula for one column type, written for the first
 * data row (row 2 unless `firstRow` is given). Google Sheets adjusts it for
 * the rows below.
 * Returns null for types that have no custom formula.
 */
function validationFormula_(type, letter, firstRow) {
  const c = letter + (firstRow || 2);
  switch (type) {
    case 'hours':
      return '=OR(ISBLANK(' + c + '),AND(ISNUMBER(' + c + '),' + c + '>=0,' + c + '<=24,MOD(ROUND(' + c + '*10,6),1)=0))';
    case 'count':
      return '=OR(ISBLANK(' + c + '),AND(ISNUMBER(' + c + '),' + c + '>=0,' + c + '=INT(' + c + ')))';
    case 'number':
      return '=OR(ISBLANK(' + c + '),AND(ISNUMBER(' + c + '),' + c + '>=0))';
    case 'money':
      return '=OR(ISBLANK(' + c + '),ISNUMBER(' + c + '))';
    case 'rate':
      return '=OR(ISBLANK(' + c + '),AND(ISNUMBER(' + c + '),' + c + '>0))';
    default:
      return null;
  }
}

/** Help text shown when a value fails validation. */
function validationHelpText_(type) {
  switch (type) {
    case 'hours': return 'Decimal hours from 0 to 24, in steps of 0.1 (6 minutes).';
    case 'count': return 'A whole number, 0 or more.';
    case 'number': return 'A number, 0 or more.';
    case 'money': return 'An amount, for example 185.50.';
    case 'rate': return 'An exchange rate greater than 0.';
    case 'date': return 'A date, for example 2026-11-28.';
    default: return '';
  }
}

/**
 * Header-cell formulas of all calculated columns of one table tab.
 *
 * @param {string} table table key, for example flights or certifications.
 * @param {function(string, string): string} ref returns the open-ended data
 *     range of a column, for example ref('flights', 'date') -> "'Flights'!B2:B".
 * @param {string} mainCurrencyName named range of the main currency setting.
 * @return {Object<string, string>} formula per column key.
 */
function tableFormulas_(table, ref, mainCurrencyName) {
  switch (table) {
    case 'flights': return flightFormulas_(ref, mainCurrencyName);
    case 'aircraft': return flownStatsFormulas_(ref('aircraft', 'registration'), ref('flights', 'registration'), ref);
    case 'aircraftTypes': return flownStatsFormulas_(ref('aircraftTypes', 'typeDesignator'), ref('flights', 'aircraftType'), ref);
    case 'airports': return airportFormulas_(ref);
    case 'expenses': return expenseFormulas_(ref, mainCurrencyName);
    case 'certifications': return certificationFormulas_(ref);
    default: return {};
  }
}

/** Formulas of the calculated Flights columns. */
function flightFormulas_(ref, mainCurrencyName) {
  const r = function (key) { return ref('flights', key); };
  const sum = function (keys) { return keys.map(r).join('+'); };

  const timeKeys = flightTimeKeys_();
  // Cross-country columns are named like the time columns, with "xc" for the engine.
  const xcKeys = flightTimeKeys_({ engines: ['xc'] });

  // Empty when the row has no date or no cost, so the column stays clean.
  const costTotal =
    '={"Total cost";ARRAYFORMULA(LET(' +
    'v_s,' + sum(FLIGHT_COST_KEYS) + ',' +
    'IF((LEN(' + r('date') + ')=0)+(v_s=0),"",v_s)))}';

  // Flight time: the sum of all single- and multi-engine time columns.
  const total =
    '={"Total";ARRAYFORMULA(LET(' +
    'v_s,' + sum(timeKeys) + ',' +
    'IF(v_s=0,"",ROUND(v_s,1))))}';

  const costTotalMain = convertedFormula_('Total cost (main)', r('costTotal'), r('rate'), r('currency'), r('mainCurrency'), mainCurrencyName);

  // [condition, message]. In a condition, * is AND and + is OR (on whole columns).
  const checks = [
    ['(v_tot=0)*(LEN(v_sim)=0)*(LEN(v_gr)=0)', 'No flight time.'],
    ['v_xc>v_tot+0.001', 'Cross-country more than Total.'],
    ['v_ins>v_tot+0.001', 'Instrument time more than Total.'],
    ['(v_nto+v_nld>0)*(v_night=0)', 'Night take-off or landing without night time.'],
    ['(v_tot>0)*(v_dld+v_nld=0)', 'No landings.'],
    ['v_date>TODAY()', 'Date in the future.'],
    // The name column is filled in with the default pilot on every new row, so a dual flight
    // with that name still in it is probably a mistake (PIC time belongs in the PIC columns).
    ['(LEN(v_pic)>0)*(UPPER(TRIM(v_pic))=UPPER(TRIM(Settings_defaultPilot)))*(v_dualT>0)*(v_picT=0)',
      'You are named as PIC but only dual time is logged.'],
  ];
  const check =
    '={"Check";ARRAYFORMULA(LET(' +
    'v_date,' + r('date') + ',' +
    'v_tot,' + sum(timeKeys) + ',' +
    'v_xc,' + sum(xcKeys) + ',' +
    'v_night,' + sum(flightTimeKeys_({ periods: ['Night'] })) + ',' +
    'v_ins,' + sum(['imc', 'hood']) + ',' +
    'v_sim,' + r('sim') + ',' +
    'v_gr,' + r('groundTraining') + ',' +
    'v_dld,' + r('dayLandings') + ',' +
    'v_nto,' + r('nightTakeoffs') + ',' +
    'v_nld,' + r('nightLandings') + ',' +
    'v_pic,' + r('pic') + ',' +
    'v_dualT,' + sum(flightTimeKeys_({ roles: ['Dual'] })) + ',' +
    'v_picT,' + sum(flightTimeKeys_({ roles: ['Pic'] })) + ',' +
    'v_msg,' + checkMessages_(checks) + ',' +
    'IF(LEN(v_date)=0,"",TRIM(v_msg))))}';

  return { total: total, costTotal: costTotal, costTotalMain: costTotalMain, check: check };
}

/**
 * The text of a Check column: each message whose condition holds, followed by
 * a space, joined with &. The caller TRIMs the result.
 *
 * @param {Array<Array<string>>} checks [condition, message] pairs.
 */
function checkMessages_(checks) {
  return checks.map(function (c) {
    return 'IF(' + c[0] + ',"' + c[1] + ' ","")';
  }).join('&');
}

/**
 * An amount converted with its frozen rate. Without a rate, only amounts
 * already in the main currency (or without a currency) can be shown.
 */
function convertedFormula_(header, amount, rate, currency, mainCurrency, mainCurrencyName) {
  return '={"' + header + '";ARRAYFORMULA(LET(' +
    'v_t,' + amount + ',' +
    'v_fx,' + rate + ',' +
    'v_cur,' + currency + ',' +
    'v_main,IF(LEN(' + mainCurrency + '),' + mainCurrency + ',' + mainCurrencyName + '),' +
    'IF(LEN(v_t)=0,"",IF(LEN(v_fx),v_t*v_fx,IF((LEN(v_cur)=0)+(v_cur=v_main),v_t,"")))))}';
}

/** Amount (main) of the Expenses tab. */
function expenseFormulas_(ref, mainCurrencyName) {
  const r = function (key) { return ref('expenses', key); };
  return {
    amountMain: convertedFormula_('Amount (main)', r('amount'), r('rate'), r('currency'), r('mainCurrency'), mainCurrencyName),
  };
}

/**
 * Expiry and Check of the Certifications tab.
 *
 * Medical expiry (CAR 404.04 (6) and (7)), for private pilot licence
 * privileges: valid 60 months under 40, 24 months at 40 or older, counted from
 * the first day of the month after the exam. So it ends on the last day of the
 * exam month, 60 or 24 months later: EOMONTH. The age is taken on the exam
 * date. A printed expiry always wins. The Dashboard works out the other
 * privileges itself (Status.js).
 */
function certificationFormulas_(ref) {
  const r = function (key) { return ref('certifications', key); };
  const dob = PILOT_RANGE_PREFIX + 'dateOfBirth';
  const medical = '(v_k="' + CERT_KIND_MEDICAL + '")';

  const expiry =
    '={"Expiry";ARRAYFORMULA(LET(' +
    'v_k,' + r('kind') + ',' +
    'v_d,' + r('date') + ',' +
    'v_p,' + r('printedExpiry') + ',' +
    'v_age40,IF(ISNUMBER(' + dob + '),EDATE(' + dob + ',480),""),' +
    'IF(LEN(v_p),v_p,IF(' + medical + '*ISNUMBER(v_d)*ISNUMBER(v_age40),EOMONTH(v_d,IF(v_d<v_age40,60,24)),""))))}';

  const checks = [
    ['(LEN(v_k)=0)*(LEN(v_d)>0)', 'Kind missing.'],
    ['(LEN(v_k)>0)*(LEN(v_d)=0)', 'No date.'],
    ['ISNUMBER(v_d)*(v_d>TODAY())', 'Date in the future.'],
    ['(v_k="' + CERT_KIND_RECURRENT + '")*(LEN(v_o)=0)', 'Option missing.'],
    [medical + '*(LEN(v_p)=0)*NOT(ISNUMBER(' + dob + '))', 'Date of birth missing in the Pilot tab.'],
    [medical + '*(LEN(v_mc)=0)', 'Medical category missing.'],
  ];
  const check =
    '={"Check";ARRAYFORMULA(LET(' +
    'v_k,' + r('kind') + ',' +
    'v_d,' + r('date') + ',' +
    'v_p,' + r('printedExpiry') + ',' +
    'v_o,' + r('option') + ',' +
    'v_mc,' + r('medicalCategory') + ',' +
    'v_msg,' + checkMessages_(checks) + ',' +
    'IF(LEN(v_k)+LEN(v_d)=0,"",TRIM(v_msg))))}';

  return { expiry: expiry, check: check };
}

/**
 * Flights, Hours, First flown and Last flown for Aircraft (by registration)
 * and Aircraft Types (by type).
 *
 * @param {string} keys the table's own key column, for example "'Aircraft'!A2:A".
 * @param {string} flightKeys the matching Flights column.
 */
function flownStatsFormulas_(keys, flightKeys, ref) {
  const dates = ref('flights', 'date');
  const totals = ref('flights', 'total');
  const minMax = function (header, fn) {
    return '={"' + header + '";MAP(' + keys + ',LAMBDA(v_k,IF(LEN(v_k)=0,"",LET(v_d,' + fn + '(' + dates + ',' + flightKeys + ',v_k),IF(v_d=0,"",v_d)))))}';
  };
  return {
    flights: '={"Flights";ARRAYFORMULA(IF(LEN(' + keys + ')=0,"",COUNTIF(' + flightKeys + ',' + keys + ')))}',
    hours: '={"Hours";ARRAYFORMULA(IF(LEN(' + keys + ')=0,"",SUMIF(' + flightKeys + ',' + keys + ',' + totals + ')))}',
    firstFlown: minMax('First flown', 'MINIFS'),
    lastFlown: minMax('Last flown', 'MAXIFS'),
  };
}

/** Visits, First visit and Last visit for Airports. A visit is a flight with the airport in From, Via or To. */
function airportFormulas_(ref) {
  const ids = ref('airports', 'identifier');
  const dates = ref('flights', 'date');
  const match =
    '((' + ref('flights', 'from') + '=v_k)+(' + ref('flights', 'to') + '=v_k)+' +
    'ISNUMBER(SEARCH(" "&v_k&" "," "&' + ref('flights', 'via') + '&" "))>0)';
  const perAirport = function (header, body) {
    return '={"' + header + '";MAP(' + ids + ',LAMBDA(v_k,IF(LEN(v_k)=0,"",' + body + ')))}';
  };
  return {
    visits: perAirport('Visits', 'SUMPRODUCT(--' + match + ')'),
    firstVisit: perAirport('First visit', 'IFERROR(MIN(FILTER(' + dates + ',' + match + ')),"")'),
    lastVisit: perAirport('Last visit', 'IFERROR(MAX(FILTER(' + dates + ',' + match + ')),"")'),
  };
}

/**
 * Live exchange rate formula for one row of the Lists tab: the rate from the
 * currency in `cell` to the main currency.
 */
function liveRateFormula_(cell, mainCurrencyName) {
  return '=IF(' + cell + '="","",IF(' + cell + '=' + mainCurrencyName + ',1,' +
    'IFERROR(GOOGLEFINANCE("CURRENCY:"&' + cell + '&' + mainCurrencyName + '),"")))';
}

/**
 * Formulas of the Summary tab. Row 2 (Total) is the Flights total plus the
 * "Previous logbook totals" typed into row 3. From row 4, one row per year.
 *
 * @param {function(string, string): string} ref data range of a Flights column.
 * @param {Array<{keys: string[], count: boolean}>} totals dashboardTotals_().
 * @param {string[]} letters the Summary column letter of each total.
 * @return {{years: string, totals: string[], perYear: string[]}} the year
 *     list formula for A4, the Total formulas, and the per-year formulas
 *     (each one fills its column from row 4 down).
 */
function summaryFormulas_(ref, totals, letters, yearRows) {
  const dates = ref('flights', 'date');
  const years =
    '=IFERROR(SORT(UNIQUE(ARRAYFORMULA(YEAR(FILTER(' + dates + ',ISNUMBER(' + dates + ')))))),"")';
  const inYear = function (range) {
    return range + ',' + dates + ',">="&DATE(v_y,1,1),' + dates + ',"<="&DATE(v_y,12,31)';
  };
  const lastRow = 3 + yearRows;

  return {
    years: years,
    totals: totals.map(function (t, i) {
      // A flight is a row with flight time (ground-only and simulator-only rows are not flights).
      const flights = t.count
        ? 'COUNTIF(' + ref('flights', t.keys[0]) + ',">0")'
        : 'SUM(' + t.keys.map(function (k) { return ref('flights', k); }).join(',') + ')';
      return '=' + flights + '+N(' + letters[i] + '3)';
    }),
    perYear: totals.map(function (t) {
      const term = t.count
        ? 'COUNTIFS(' + dates + ',">="&DATE(v_y,1,1),' + dates + ',"<="&DATE(v_y,12,31),' + ref('flights', t.keys[0]) + ',">0")'
        : t.keys.map(function (k) { return 'SUMIFS(' + inYear(ref('flights', k)) + ')'; }).join('+');
      return '=MAP($A$4:$A$' + lastRow + ',LAMBDA(v_y,IF(LEN(v_y)=0,"",' + term + ')))';
    }),
  };
}

/**
 * The "Recent activity" block of the Dashboard: label, formula and format of
 * each row. Flights after today don't count. `firstRow` is the sheet row of
 * the first line (Last flight), which the next lines refer to.
 */
function recentActivityRows_(ref, firstRow) {
  const dates = ref('flights', 'date');
  const total = ref('flights', 'total');
  const landings = [ref('flights', 'dayLandings'), ref('flights', 'nightLandings')];
  const last = 'B' + firstRow;
  const sinceDays = function (days) { return dates + ',">"&(TODAY()-' + days + '),' + dates + ',"<="&TODAY()'; };
  const year = function (offset) {
    return dates + ',">="&DATE(YEAR(TODAY())' + offset + ',1,1),' + dates + ',"<="&MIN(TODAY(),DATE(YEAR(TODAY())' + offset + ',12,31))';
  };
  const rows = [
    { label: 'Last flight', format: 'date', formula: '=IF(COUNTIFS(' + dates + ',"<="&TODAY())=0,"",MAXIFS(' + dates + ',' + dates + ',"<="&TODAY()))' },
    { label: 'Aircraft', format: 'text', formula: '=IF(LEN(' + last + ')=0,"",IFERROR(INDEX(' + ref('flights', 'registration') + ',MATCH(' + last + ',' + dates + ',0)),""))' },
    { label: 'Days since', format: 'count', formula: '=IF(LEN(' + last + ')=0,"",TODAY()-' + last + ')' },
  ];
  [30, 90, 365].forEach(function (days) {
    rows.push({ label: 'Hours, last ' + days + ' days', format: 'hours', formula: '=SUMIFS(' + total + ',' + sinceDays(days) + ')' });
  });
  [30, 90, 365].forEach(function (days) {
    rows.push({
      label: 'Landings, last ' + days + ' days',
      format: 'count',
      formula: '=' + landings.map(function (l) { return 'SUMIFS(' + l + ',' + sinceDays(days) + ')'; }).join('+'),
    });
  });
  rows.push({ label: 'Hours this year', format: 'hours', formula: '=SUMIFS(' + total + ',' + year('') + ')' });
  rows.push({ label: 'Hours last year', format: 'hours', formula: '=SUMIFS(' + total + ',' + year('-1') + ')' });
  return rows;
}
