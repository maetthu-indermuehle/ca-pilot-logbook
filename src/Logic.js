/**
 * Small rules of the typing script (OnEdit.js) and the setup, kept apart from
 * the Google calls so they can be tested with Node (tests/logic.test.js).
 * Only retry_ touches a Google service (Utilities.sleep), and the tests pass
 * their own sleep function.
 */

/**
 * Exchange rate from `currency` to `mainCurrency`, using the live rates table
 * of the Lists tab. That table holds every currency's rate to the *current*
 * main currency, so a row frozen against an older main currency gets a cross
 * rate. Returns null when a rate is missing.
 *
 * @param {string} currency currency of the bill.
 * @param {string} mainCurrency the row's (frozen) main currency.
 * @param {string} currentMain the main currency in Settings now.
 * @param {Object<string, *>} liveRates currency code -> rate to currentMain.
 */
function exchangeRate_(currency, mainCurrency, currentMain, liveRates) {
  if (!currency || currency === mainCurrency) return 1;
  const toCurrent = function (c) { return c === currentMain ? 1 : liveRates[c]; };
  const a = toCurrent(currency);
  const b = toCurrent(mainCurrency);
  if (typeof a !== 'number' || typeof b !== 'number' || !(a > 0) || !(b > 0)) return null;
  return Math.round((a / b) * 1e6) / 1e6;
}

/** Splits a Via entry into identifiers in capitals: "cycw, cypk" -> ["CYCW", "CYPK"]. */
function splitIdentifiers_(text) {
  return String(text).toUpperCase().split(/[\s,;/]+/).filter(function (s) { return s !== ''; });
}

/** Next entry number: the highest number in `values` plus one. */
function nextId_(values) {
  let max = 0;
  values.forEach(function (v) {
    const n = Number(v);
    if (v !== '' && isFinite(n) && n > max) max = n;
  });
  return Math.floor(max) + 1;
}

/**
 * The single-engine land class rating comes with the private pilot licence
 * flight test, so adding a private pilot licence row (aeroplane) also adds a
 * class rating row with the same details. It is offered once per category and
 * class (`offered` is the list of keys already offered), so a row the owner
 * deleted never comes back. Returns null when nothing is to be done, or
 * { key, values } where `values` is the new row (null when a single-engine
 * land class rating exists already, so the offer is only recorded).
 *
 * @param {Object} row the edited Certifications row (kind, type, category, date, number, person, personLicence, scan).
 * @param {Array<{kind, class}>} existing all Certifications rows.
 * @param {string[]} offered keys offered before.
 */
function autoClassRating_(row, existing, offered) {
  if (row.kind !== 'Licence' || !/private pilot/i.test(String(row.type))) return null;
  if (row.date === '' || row.date === null || row.date === undefined) return null;
  const category = String(row.category || '').trim().toLowerCase();
  if (category !== '' && category !== 'aeroplane') return null;
  const key = 'class:Aeroplane:Single-engine land';
  if (offered.indexOf(key) !== -1) return null;
  const has = existing.some(function (r) {
    return r.kind === 'Rating' && String(r.class).trim().toLowerCase() === 'single-engine land';
  });
  if (has) return { key: key, values: null };
  return {
    key: key,
    values: {
      kind: 'Rating',
      type: 'Aircraft class rating',
      category: 'Aeroplane',
      class: 'Single-engine land',
      date: row.date,
      number: row.number,
      person: row.person,
      personLicence: row.personLicence,
      scan: row.scan,
    },
  };
}

/**
 * Registrations for the Registration dropdown of a flight with this type:
 * the aircraft of that type, plus aircraft whose type is not known yet
 * (they could be of this type). Null when no type is given (all
 * registrations are offered).
 *
 * @param {Array<{registration, type}>} aircraft the Aircraft tab.
 * @param {string} type the flight's type.
 */
function registrationsForType_(aircraft, type) {
  const wanted = String(type === null || type === undefined ? '' : type).trim().toUpperCase();
  if (wanted === '') return null;
  const list = [];
  aircraft.forEach(function (a) {
    const registration = String(a.registration || '').trim();
    const own = String(a.type === null || a.type === undefined ? '' : a.type).trim().toUpperCase();
    if (registration !== '' && (own === wanted || own === '') && list.indexOf(registration) === -1) list.push(registration);
  });
  return list.sort();
}

/**
 * Which Pilot section needs a new empty row because its last entry row was
 * edited. `markers` are the values of column A (see Setup.js), `maxRows` the
 * number of rows of the tab, `editedFirst` and `editedLast` the edited rows.
 * The last section is not handled: all the rows below it are free.
 * Returns { key, header, end } (1-based rows) or null.
 *
 * @param {string[]} markers
 * @param {string[]} sectionKeys section keys in the order of the tab.
 */
function pilotSectionNeedingRow_(markers, sectionKeys, maxRows, editedFirst, editedLast) {
  for (let i = 0; i < sectionKeys.length; i++) {
    const top = markers.indexOf('#' + sectionKeys[i]) + 1;
    if (!top) continue;
    const header = top + 1;
    let end = maxRows;
    for (let r = header + 1; r <= markers.length; r++) {
      if (markers[r - 1] !== '') { end = r - 1; break; }
    }
    const isLast = markers.slice(end).every(function (m) { return m === ''; });
    if (isLast || end <= header) continue;
    if (editedFirst <= end && editedLast >= end) return { key: sectionKeys[i], header: header, end: end };
  }
  return null;
}

/**
 * Structure version 14: the language proficiency records moved from the Pilot
 * tab to the Certifications tab. Converts the rows of the old Pilot section
 * (language, level, examiner, examiner licence no., certification date) to
 * Certifications rows. Empty rows are left out.
 */
function languageRowsToCertifications_(rows) {
  return rows
    .filter(function (r) { return r.some(function (v) { return v !== '' && v !== null && v !== undefined; }); })
    .map(function (r) {
      return { kind: 'Language proficiency', type: r[0], level: r[1], person: r[2], personLicence: r[3], date: r[4] };
    });
}

/**
 * Runs `fn` and repeats it (up to three times in all) when Google answers with
 * a temporary error, which happens now and then under load, for example
 * "Service Spreadsheets failed while accessing document". Other errors are
 * thrown at once. Only use it for steps that can safely be run again.
 *
 * @param {function(): *} fn the step.
 * @param {function(string)=} onRetry called with the error message before a repeat.
 * @param {function(number)=} sleep waits for the given milliseconds (default Utilities.sleep).
 */
function retry_(fn, onRetry, sleep) {
  const wait = sleep || function (ms) { Utilities.sleep(ms); };
  let attempt = 0;
  for (;;) {
    try {
      return fn();
    } catch (err) {
      attempt++;
      const message = String(err && err.message ? err.message : err);
      const temporary = /Service Spreadsheets failed|Service error|Internal error|Server error|Rate limit|temporarily|timed out/i.test(message);
      if (!temporary || attempt >= 3) throw err;
      if (onRetry) onRetry(message);
      wait(3000 * attempt);
    }
  }
}
