/**
 * Dashboard status rules: medical, 5-year recency, recurrent training,
 * passengers, IFR recency and rental currency. Pure functions without any
 * Google services, so every rule is tested with Node (tests/status.test.js).
 * The rules and their sources are in docs/developer/regulations.md and
 * docs/developer/dashboard.md. If a rule changes, update those docs first.
 *
 * Dates are day numbers (the same numbers Google Sheets uses: 1899-12-30 is
 * 0), so time zones and daylight saving never shift a date.
 *
 * Boundary rule [Decided]: something valid "within N months" of a date
 * stays valid through the day BEFORE the same date N months later. Medical
 * periods are the exception: CAR 404.04 (7) makes them end at a month end.
 */

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const DAY_MS_ = 86400000;
const SERIAL_EPOCH_ = 25569; // day number of 1970-01-01

/** Day number of a calendar date (month 1 to 12). */
function daySerial_(year, month, day) {
  return Date.UTC(year, month - 1, day) / DAY_MS_ + SERIAL_EPOCH_;
}

/** { year, month, day } of a day number. */
function dayParts_(serial) {
  const d = new Date((serial - SERIAL_EPOCH_) * DAY_MS_);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** "YYYY-MM-DD" of a day number. */
function dayText_(serial) {
  const p = dayParts_(serial);
  return p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0');
}

/** Same day `months` later (or earlier); the 31st becomes the month end if needed. Like EDATE. */
function addMonths_(serial, months) {
  const p = dayParts_(serial);
  const total = p.year * 12 + (p.month - 1) + months;
  const year = Math.floor(total / 12);
  const month = total - year * 12 + 1;
  const last = dayParts_(daySerial_(year, month + 1, 1) - 1).day;
  return daySerial_(year, month, Math.min(p.day, last));
}

/** Last day of the month `months` after the month of `serial`. Like EOMONTH. */
function endOfMonth_(serial, months) {
  const p = dayParts_(serial);
  return daySerial_(p.year, p.month + months + 1, 1) - 1;
}

/** Last valid day of something valid "within N months" of `serial` (the boundary rule). */
function withinMonths_(serial, months) {
  return addMonths_(serial, months) - 1;
}

/** Latest of the given day numbers, ignoring null. Null if there is none. */
function latest_(values) {
  let best = null;
  values.forEach(function (v) { if (v !== null && v !== undefined && (best === null || v > best)) best = v; });
  return best;
}

/** Earliest of the given day numbers, ignoring null. Null if there is none. */
function earliest_(values) {
  let best = null;
  values.forEach(function (v) { if (v !== null && v !== undefined && (best === null || v < best)) best = v; });
  return best;
}

// ---------------------------------------------------------------------------
// Status lines
// ---------------------------------------------------------------------------

const STATUS_CURRENT = 'Current';
const STATUS_SOON = 'Expires soon';
const STATUS_EXPIRED = 'Expired';
const STATUS_MISSING = 'Not recorded';
const STATUS_NA = 'Not applicable';
const STATUS_CHECK = 'Check data';
const STATUS_MET = 'Met';
const STATUS_PROGRESS = 'In progress';

/**
 * A line with a "valid until" date. Yellow when `warnDays` or fewer days
 * are left.
 */
function dateLine_(item, validUntil, today, warnDays, details) {
  if (validUntil === null) return { item: item, status: STATUS_MISSING, validUntil: null, details: details };
  const left = validUntil - today;
  let status = STATUS_CURRENT;
  if (left < 0) status = STATUS_EXPIRED;
  else if (left <= (warnDays || 0)) status = STATUS_SOON;
  return { item: item, status: status, validUntil: validUntil, details: details };
}

/** A line without a date, for example Not applicable or Check data. */
function plainLine_(item, status, details) {
  return { item: item, status: status, validUntil: null, details: details };
}

/**
 * All status lines.
 *
 * @param {Object} data
 *   today        day number
 *   dateOfBirth  day number or null
 *   flights      [{ date, type, registration, pic, copilot, dual,
 *                   dayTakeoffs, dayLandings, nightTakeoffs, nightLandings,
 *                   approaches }]  (hours and counts as numbers)
 *   aircraft     { REGISTRATION: { aircraftClass, operator } }
 *   certs        [{ kind, type, date, printedExpiry, option, medicalCategory }]
 *   checkouts    [{ operator, type, date }]
 *   operators    { OPERATOR IN CAPITALS: { name, currencyDays, warningDays } }
 *   warn         { medical, recency5y, recurrent, paxDay, paxNight, ifr }
 * @return {Array<{item, status, validUntil, details}>}
 */
function statusLines_(data) {
  // Entries after today don't count for anything.
  const past = function (rows) {
    return rows.filter(function (r) { return r.date !== null && r.date <= data.today; });
  };
  const d = {
    today: data.today,
    dateOfBirth: data.dateOfBirth,
    flights: past(data.flights),
    aircraft: data.aircraft,
    certs: past(data.certs),
    checkouts: past(data.checkouts),
    operators: data.operators,
    warn: data.warn || {},
  };
  return [].concat(
    medicalLines_(d),
    [recency5yLine_(d), recurrentLine_(d)],
    passengerLines_(d),
    [ifrLine_(d)],
    rentalLines_(d)
  );
}

/** Certifications rows of one kind, newest first. */
function certsOfKind_(d, kind) {
  return d.certs
    .filter(function (c) { return c.kind === kind; })
    .sort(function (a, b) { return b.date - a.date; });
}

/** True when a Certifications row of `kind` has a Type matching `pattern`. */
function hasCert_(d, kind, pattern) {
  return d.certs.some(function (c) { return c.kind === kind && pattern.test(String(c.type)); });
}

// ---------------------------------------------------------------------------
// Medical (CAR 404.04 (6) to (7))
// ---------------------------------------------------------------------------

/** The category number of a medical ("Category 3" gives 3), or null when none is entered. */
function medicalNumber_(text) {
  const m = String(text || '').match(/[1-4]/);
  return m ? Number(m[0]) : null;
}

/**
 * One medical line per set of privileges held: commercial (CPL, MPL, ATPL),
 * private (PPL, recreational or pilot permit, and every commercial holder
 * under 404.04 (6.3)) and the student pilot permit (only while nothing higher
 * is held). Without any permit or licence, the private rule is used.
 *
 * Only one medical is in effect: the newest one (CAR 404.04 (5)(c): a medical ends on the day
 * a new one is issued to the holder, whatever its category), so a newer Category 3 ends an
 * older Category 1 and the commercial line says so. Two medicals on the same day: the lower
 * category counts (the higher number, the fewer privileges). A medical without a category is
 * ignored, with a note (code review of 1.0.0, finding 3).
 */
function medicalLines_(d) {
  const all = certsOfKind_(d, CERT_KIND_MEDICAL);
  if (!all.length) return [plainLine_('Medical', STATUS_MISSING, 'No medical in the Certifications tab.')];

  const withCategory = all.filter(function (m) { return medicalNumber_(m.medicalCategory) !== null; });
  const ignored = all.filter(function (m) { return medicalNumber_(m.medicalCategory) === null; });
  const ignoredNote = ignored.length
    ? 'Ignored, because no medical category is entered: the medical of ' + ignored.map(function (m) { return dayText_(m.date); }).join(', ') + '. Enter its category.'
    : '';
  if (!withCategory.length) {
    return [plainLine_('Medical', STATUS_CHECK, 'No medical with a category in the Certifications tab. ' + ignoredNote)];
  }
  // Newest first; on the same day the lower category (higher number) first.
  const ordered = withCategory.slice().sort(function (a, b) {
    return (b.date - a.date) || (medicalNumber_(b.medicalCategory) - medicalNumber_(a.medicalCategory));
  });
  const medicals = ordered;
  const sameDay = ordered.filter(function (m) { return m.date === ordered[0].date && medicalNumber_(m.medicalCategory) !== medicalNumber_(ordered[0].medicalCategory); });

  const held = function (pattern) { return hasCert_(d, 'Permit', pattern) || hasCert_(d, 'Licence', pattern); };
  const commercial = held(/commercial|airline transport|multi-crew/i);
  const privateHeld = held(/private|recreational/i) || hasCert_(d, 'Permit', /^pilot permit/i);
  const student = held(/student/i);
  const nothing = !commercial && !privateHeld && !student;
  const dob = d.dateOfBirth;

  /**
   * One line, for the medical in effect (the newest one): it must be a category the privileges
   * accept (CAR 404.10), else the line says that the older medical ended with the newer one.
   * `period(exam, atLeast, capped)` gives { months, extra }.
   */
  const line = function (item, accepted, categoryText, period, firstNotes) {
    const medical = medicals[0];
    if (accepted.indexOf(medicalNumber_(medical.medicalCategory)) === -1) {
      const older = medicals.slice(1).filter(function (m) { return accepted.indexOf(medicalNumber_(m.medicalCategory)) !== -1; })[0];
      return plainLine_(item, STATUS_MISSING, 'The current medical is ' + medical.medicalCategory + ' (exam ' + dayText_(medical.date) + '), ' +
        'and these privileges need ' + categoryText + '.' +
        (older ? ' The older ' + older.medicalCategory + ' medical (exam ' + dayText_(older.date) + ') ended when the newer one was issued (CAR 404.04 (5)(c)).' : '') +
        ' CAR 404.10. ' + ignoredNote);
    }
    const exam = medical.date;
    // Age on the exam date. Without a date of birth the older (shorter) rule is assumed.
    const atLeast = function (years) { return dob === null || addMonths_(dob, years * 12) <= exam; };
    const capped = function (end) {
      return medical.printedExpiry !== null ? Math.min(end, medical.printedExpiry) : end;
    };
    const p = period(exam, atLeast, capped);
    const notes = [];
    if (dob === null) notes.push('Date of birth missing in the Pilot tab: the shorter period is used.');
    if (medical.printedExpiry !== null) notes.push('Capped at the printed expiry ' + dayText_(medical.printedExpiry) + '.');
    if (sameDay.length) {
      notes.push('Two medicals on the same date (' + [medical.medicalCategory].concat(sameDay.map(function (m) { return m.medicalCategory; })).join(' and ') +
        '): the lower category counts. Check the data.');
    }
    if (ignoredNote) notes.push(ignoredNote);
    const text = ['Exam ' + dayText_(exam) + '.'].concat(firstNotes || [], p.extra || [], notes).join(' ');
    return dateLine_(item, capped(endOfMonth_(exam, p.months)), d.today, d.warn.medical, text);
  };

  const lines = [];
  if (commercial) {
    lines.push(line('Medical, commercial privileges', [1], 'Category 1', function (exam, atLeast, capped) {
      const months = atLeast(60) ? 6 : 12;
      const extra = [];
      if (months === 12 && atLeast(40)) {
        extra.push('6 months (until ' + dayText_(capped(endOfMonth_(exam, 6))) + ') for single-pilot operations with passengers on board (404.04 (6.2)).');
      }
      return { months: months, extra: extra };
    }));
  }
  if (commercial || privateHeld || nothing) {
    lines.push(line('Medical, private privileges', [1, 3], 'Category 1 or 3', function (exam, atLeast) {
      return { months: atLeast(40) ? 24 : 60 };
    }, nothing ? ['No permit or licence recorded: the private pilot licence rule is used.'] : []));
  } else if (student) {
    lines.push(line('Medical, student pilot permit', [1, 3, 4], 'Category 1, 3 or 4', function () {
      return { months: 60 };
    }));
  }
  return lines;
}

// ---------------------------------------------------------------------------
// 5-year recency (CAR 401.05 (1))
// ---------------------------------------------------------------------------

/**
 * Current until the later of: the last flight with PIC or co-pilot time plus
 * 5 years, and (when both exist) the earlier of flight review and PSTAR plus
 * 12 months.
 */
function recency5yLine_(d) {
  // A blank logbook is not "expired": there is nothing to judge yet.
  if (!d.flights.length) return plainLine_('5-year recency', STATUS_NA, 'No flights logged yet.');

  const lastFlight = latest_(d.flights
    .filter(function (f) { return f.pic > 0 || f.copilot > 0; })
    .map(function (f) { return f.date; }));
  const review = (certsOfKind_(d, 'Flight review')[0] || {}).date || null;
  const pstar = (certsOfKind_(d, 'PSTAR')[0] || {}).date || null;

  const viaFlight = lastFlight !== null ? withinMonths_(lastFlight, 60) : null;
  const viaReview = review !== null && pstar !== null ? withinMonths_(Math.min(review, pstar), 12) : null;

  const details = [];
  if (lastFlight !== null) details.push('Last PIC or co-pilot flight ' + dayText_(lastFlight) + '.');
  if (review !== null || pstar !== null) {
    details.push('Flight review ' + (review !== null ? dayText_(review) : 'missing') + ', PSTAR ' + (pstar !== null ? dayText_(pstar) : 'missing') + '.');
  }
  const validUntil = latest_([viaFlight, viaReview]);
  // Flights exist, but none qualifies: this is the one case that is red.
  if (validUntil === null) {
    return plainLine_('5-year recency', STATUS_EXPIRED,
      'No flight with PIC or co-pilot time, and no flight review with PSTAR. Check that the hours of your PIC flights are in the PIC columns.');
  }
  return dateLine_('5-year recency', validUntil, d.today, d.warn.recency5y, details.join(' '));
}

// ---------------------------------------------------------------------------
// 24-month recurrent training (CAR 401.05 (2)(a), Standard 421.05 (2))
// ---------------------------------------------------------------------------

/**
 * Current until the newest qualifying entry plus 24 months (CAR 401.05 (2)(a)): recurrent
 * training, a flight review (option a) or a flight test (option f, the skill requirements).
 * What counts is the day it was successfully completed. A licence's or rating's issue date
 * is not such a day, so it never counts (code review of 1.0.0, finding 2). A newer licence
 * only reminds the pilot to record the test or training: it keeps the line Current while the
 * earlier entry is valid, and shows Check data when there is none or it has run out. An
 * Instrument test or IPC does not count here: Standard 421.05 (2) names a Pilot Proficiency
 * Check (e) but not a standalone IPC, so the logbook stays on the safe side.
 */
function recurrentLine_(d) {
  const labels = {};
  labels[CERT_KIND_RECURRENT] = 'Recurrent training';
  labels['Flight review'] = 'Flight review';
  labels['Flight test'] = 'Flight test';
  const newest = function (rows) { return rows.slice().sort(function (a, b) { return b.date - a.date; })[0] || null; };
  const e = newest(d.certs.filter(function (c) { return labels[c.kind]; }));
  const licence = newest(certsOfKind_(d, 'Licence'));
  const ipc = newest(certsOfKind_(d, 'Instrument test or IPC'));

  const asked = 'record the date of the test or training you completed: a Flight test, a Flight review or Recurrent training (Standard 421.05 (2)).';
  const ipcHint = ipc && (!e || ipc.date > e.date)
    ? ' An Instrument test or IPC on ' + dayText_(ipc.date) + ' does not count here; if it was your instrument rating flight test, record it as a Flight test with the type Instrument rating.'
    : '';
  const licenceNewer = licence && (!e || licence.date > e.date);
  const licenceText = licence ? 'A licence was issued on ' + dayText_(licence.date) + '. If you completed a flight test or written examination, ' + asked : '';

  if (!e) {
    if (licence) return plainLine_('Recurrent training', STATUS_CHECK, licenceText + ipcHint);
    return plainLine_('Recurrent training', STATUS_MISSING, 'No recurrent training, flight review or flight test in the Certifications tab.' + ipcHint);
  }
  let details = labels[e.kind] + ' ' + dayText_(e.date);
  if (e.kind === CERT_KIND_RECURRENT && e.option) details += ', ' + e.option;
  else if (e.type) details += ', ' + e.type;
  const result = dateLine_('Recurrent training', withinMonths_(e.date, 24), d.today, d.warn.recurrent, details + '.');
  // The IPC hint is only worth showing while the line needs attention (a pilot with a yearly IPC
  // would otherwise see it for good).
  if (result.status !== STATUS_CURRENT) result.details += ipcHint;
  if (!licenceNewer) return result;
  if (result.status === STATUS_EXPIRED) {
    return plainLine_('Recurrent training', STATUS_CHECK, 'The last recorded entry, ' + details + ', ran out on ' + dayText_(result.validUntil) + '. ' + licenceText + ipcHint);
  }
  result.details = details + '. ' + licenceText + (result.status !== STATUS_CURRENT ? ipcHint : '');
  return result;
}

// ---------------------------------------------------------------------------
// Passengers (CAR 401.05 (2)(b)), per aircraft class
// ---------------------------------------------------------------------------

/**
 * Date until which `need` take-offs and `need` landings stay within the
 * last 6 months, counting only `flights`. Null if there were never enough.
 */
function countUntil_(flights, takeoffs, landings, need) {
  const sorted = flights.slice().sort(function (a, b) { return b.date - a.date; });
  const nth = function (count) {
    let sum = 0;
    for (let i = 0; i < sorted.length; i++) {
      sum += count(sorted[i]) || 0;
      if (sum >= need) return sorted[i].date;
    }
    return null;
  };
  const t = nth(takeoffs);
  const l = nth(landings);
  if (t === null || l === null) return null;
  return withinMonths_(Math.min(t, l), 6);
}

/**
 * Per aircraft class flown in the last 5 years: a day line (5 take-offs and 5
 * landings, day or night, in the last 6 months) and, with a night rating, a
 * night line (5 night take-offs and 5 night landings). Registrations without
 * a class get one Check data line.
 */
function passengerLines_(d) {
  const since = addMonths_(d.today, -60);
  const recent = d.flights.filter(function (f) { return f.date > since && f.registration !== ''; });

  // Classes flown in the last 5 years, and registrations without a class.
  const classes = [];
  const missing = [];
  recent.forEach(function (f) {
    const a = d.aircraft[f.registration];
    const c = a ? a.aircraftClass : '';
    if (!c) { if (missing.indexOf(f.registration) === -1) missing.push(f.registration); return; }
    if (classes.indexOf(c) === -1) classes.push(c);
  });
  classes.sort();

  const night = hasCert_(d, 'Rating', /night/i);
  const windowStart = addMonths_(d.today, -6);
  const lines = [];

  classes.forEach(function (c) {
    const inClass = d.flights.filter(function (f) {
      const a = d.aircraft[f.registration];
      return a && a.aircraftClass === c;
    });
    const inWindow = inClass.filter(function (f) { return f.date > windowStart; });
    const sum = function (keys) {
      return inWindow.reduce(function (s, f) {
        return s + keys.reduce(function (t, k) { return t + (f[k] || 0); }, 0);
      }, 0);
    };

    const dayUntil = countUntil_(inClass,
      function (f) { return (f.dayTakeoffs || 0) + (f.nightTakeoffs || 0); },
      function (f) { return (f.dayLandings || 0) + (f.nightLandings || 0); }, 5);
    const dayDetails = sum(['dayTakeoffs', 'nightTakeoffs']) + ' take-offs and ' + sum(['dayLandings', 'nightLandings']) + ' landings in the last 6 months (5 each needed).';
    lines.push(countLine_('Passengers, day: ' + c, dayUntil, d.today, d.warn.paxDay, dayDetails));

    if (!night) return;
    const nightUntil = countUntil_(inClass,
      function (f) { return f.nightTakeoffs; },
      function (f) { return f.nightLandings; }, 5);
    const nightDetails = sum(['nightTakeoffs']) + ' night take-offs and ' + sum(['nightLandings']) + ' night landings in the last 6 months (5 each needed).';
    lines.push(countLine_('Passengers, night: ' + c, nightUntil, d.today, d.warn.paxNight, nightDetails));
  });

  if (!classes.length && !missing.length) {
    // Nothing to judge on a blank logbook. Missing classes are explained by the "Aircraft class" line below.
    lines.push(d.flights.length
      ? plainLine_('Passengers, day', STATUS_EXPIRED, 'No flights with a registration in the last 5 years.')
      : plainLine_('Passengers, day', STATUS_NA, 'No flights logged yet.'));
  }
  if (!night) lines.push(plainLine_('Passengers, night', STATUS_NA, 'No night rating in the Certifications tab.'));
  if (missing.length) {
    lines.push(plainLine_('Aircraft class', STATUS_CHECK,
      'No class in the Aircraft tab for ' + missing.join(', ') + '. Their take-offs and landings are not counted.'));
  }
  return lines;
}

/** Like dateLine_, but "never enough" is Expired, not Not recorded. */
function countLine_(item, validUntil, today, warnDays, details) {
  if (validUntil === null) return plainLine_(item, STATUS_EXPIRED, details);
  return dateLine_(item, validUntil, today, warnDays, details);
}

// ---------------------------------------------------------------------------
// IFR recency (CAR 401.05 (3) and (3.1))
// ---------------------------------------------------------------------------

/**
 * Only with an instrument rating: a test or IPC within 24 months, and from
 * the first day of the 7th month after it, 6 approaches in the last 6 months.
 * The rating's issue date is not a test: the rating only switches the line on, and the
 * date comes from an Instrument test or IPC row or a Flight test with the type Instrument
 * rating (code review of 1.0.0, finding 2). Without one the line says what to add.
 */
function ifrLine_(d) {
  const ratings = d.certs.filter(function (c) { return c.kind === 'Rating' && /instrument/i.test(String(c.type)); });
  if (!ratings.length) return plainLine_('IFR recency', STATUS_NA, 'No instrument rating in the Certifications tab.');

  const tests = certsOfKind_(d, 'Instrument test or IPC').map(function (c) { return c.date; })
    .concat(certsOfKind_(d, 'Flight test')
      .filter(function (c) { return String(c.type).trim().toLowerCase() === 'instrument rating'; })
      .map(function (c) { return c.date; }));
  const test = latest_(tests);
  if (test === null) {
    return plainLine_('IFR recency', STATUS_CHECK, 'The instrument rating is recorded, but no test or check. Add the date of the instrument rating flight test (a Flight test with the type Instrument rating) or of an IPC (Instrument test or IPC).');
  }
  const testUntil = withinMonths_(test, 24);
  // From the first day of the 7th month after the test: 6 approaches in the last 6 months.
  const approachesFrom = endOfMonth_(test, 6) + 1;
  const withApproaches = d.flights.filter(function (f) { return f.approaches > 0; });
  const approachUntil = countUntil_(withApproaches,
    function (f) { return f.approaches; }, function (f) { return f.approaches; }, 6);
  const validUntil = Math.min(testUntil, latest_([approachesFrom - 1, approachUntil]));

  const windowStart = addMonths_(d.today, -6);
  const count = withApproaches
    .filter(function (f) { return f.date > windowStart; })
    .reduce(function (s, f) { return s + f.approaches; }, 0);
  const details = 'Test or IPC ' + dayText_(test) + ' (valid until ' + dayText_(testUntil) + '). ' +
    count + ' approaches in the last 6 months; 6 needed from ' + dayText_(approachesFrom) + '.';
  return dateLine_('IFR recency', validUntil, d.today, d.warn.ifr, details);
}

// ---------------------------------------------------------------------------
// Rental currency (operator rule, docs/developer/dashboard.md)
// ---------------------------------------------------------------------------

/**
 * One line per operator and type: current until the latest of the checkout
 * (if there is a Checkouts row) and the last PIC or dual flight in that type,
 * in an aircraft of that operator, plus the operator's currency days.
 *
 * The lines come from the flying, not only from Checkouts: every operator
 * with currency days and every type flown as PIC or dual in its aircraft gets
 * a line, so a type without a checkout row shows as Expired once it is out of
 * date. A Checkouts row adds a line for a type not flown yet, and its date is
 * a qualifying date. The switch "Track rental currency" of an aircraft (No)
 * takes its flights out of the rule; when every known aircraft of an operator
 * and type is switched off, the line is left out, also when there is a
 * Checkouts row. An empty switch means Yes.
 */
function rentalLines_(d) {
  const groups = {};
  const order = [];
  const group = function (operator, type) {
    const id = operator.toUpperCase() + '|' + type;
    if (!groups[id]) { groups[id] = { operator: operator, type: type, checkout: null, lastFlight: null }; order.push(id); }
    return groups[id];
  };

  // The latest checkout per operator and type.
  d.checkouts.forEach(function (c) {
    const operator = String(c.operator).trim();
    const type = String(c.type).trim().toUpperCase();
    if (!operator || !type) return;
    const g = group(operator, type);
    if (c.date !== null && (g.checkout === null || c.date > g.checkout)) g.checkout = c.date;
  });

  // The last PIC or dual flight per operator and type, in aircraft that are tracked.
  d.flights.forEach(function (f) {
    const a = d.aircraft[f.registration];
    if (!a || a.trackRental === false || !(f.pic > 0 || f.dual > 0)) return;
    const operator = String(a.operator).trim();
    const type = String(f.type).trim().toUpperCase();
    if (!operator || !type) return;
    const g = group(operator, type);
    if (g.lastFlight === null || f.date > g.lastFlight) g.lastFlight = f.date;
  });

  // Operator and type of every known aircraft that is switched on.
  const tracked = {};
  const known = {};
  Object.keys(d.aircraft).forEach(function (registration) {
    const a = d.aircraft[registration];
    const operator = String(a.operator || '').trim().toUpperCase();
    const type = String(a.type || '').trim().toUpperCase();
    if (!operator || !type) return;
    known[operator + '|' + type] = true;
    if (a.trackRental !== false) tracked[operator + '|' + type] = true;
  });

  const lines = [];
  order.sort().forEach(function (id) {
    const g = groups[id];
    // Every aircraft we know of this operator and type is switched off: not wanted.
    if (known[id] && !tracked[id] && g.lastFlight === null) return;
    const op = d.operators[g.operator.toUpperCase()];
    if (!op || !(op.currencyDays > 0)) return;
    const qualifying = latest_([g.checkout, g.lastFlight]);
    if (qualifying === null) return;
    const details = (g.lastFlight !== null && (g.checkout === null || g.lastFlight >= g.checkout))
      ? 'Last PIC or dual flight ' + dayText_(g.lastFlight) + '.'
      : 'Checkout ' + dayText_(g.checkout) + ', no PIC or dual flight since.';
    const name = op.name || g.operator;
    lines.push(dateLine_('Rental: ' + name + ' ' + g.type, qualifying + op.currencyDays - 1, d.today, op.warningDays,
      details + ' Every ' + op.currencyDays + ' days.'));
  });
  return lines;
}

// ---------------------------------------------------------------------------
// Night rating progress (Standard 421.42 (1), docs/developer/regulations.md)
// ---------------------------------------------------------------------------

/**
 * Progress towards the night rating.
 *
 * @param {Object} data
 *   today    day number
 *   flights  [{ date, dual, nightTotal, nightDual, nightPic, xcNightDual,
 *               nightTakeoffs, nightLandings, hood, imc, sim, copilot }]
 *            (hours and counts as numbers; dual = any dual time on the flight)
 *   certs    [{ kind, type, date }]
 * @return {Array<{item, status, done, required, details}>}
 *
 * Decided rules:
 * - Night time before the private pilot licence is not counted (the owner's
 *   flight examiner). Without a licence recorded, all night time counts.
 * - Hood and IMC time counts only on flights with dual time, from any date.
 * - Instrument time flown at night counts as night time only: the overlap
 *   (the smaller of the flight's night time and its hood plus IMC time) is
 *   taken off the instrument time. Flights before the licence date have no
 *   counted night time, so nothing is taken off there.
 * - Simulator or FTD time counts up to 5 hours.
 */
function nightRatingLines_(data) {
  const today = data.today;
  const certs = data.certs.filter(function (c) { return c.date !== null && c.date <= today; });
  const isNight = function (c) { return c.kind === 'Rating' && /night/i.test(String(c.type)); };
  const held = earliest_(certs.filter(isNight).map(function (c) { return c.date; }));
  if (held !== null) {
    return [{ item: 'Night rating', status: STATUS_CURRENT, done: '', required: '', details: 'Held since ' + dayText_(held) + '. No progress to show.' }];
  }

  const ppl = earliest_(certs
    .filter(function (c) { return c.kind === 'Licence' && /private|commercial|airline|multi-crew/i.test(String(c.type)); })
    .map(function (c) { return c.date; }));
  const flights = data.flights.filter(function (f) { return f.date !== null && f.date <= today; });
  const counts = function (f) { return ppl === null || f.date >= ppl; };
  const round = function (x) { return Math.round(x * 10) / 10; };
  const sum = function (list, fn) { return list.reduce(function (s, f) { return s + (fn(f) || 0); }, 0); };
  const night = flights.filter(counts);

  const nightTime = sum(night, function (f) { return f.nightTotal; });
  const before = sum(flights.filter(function (f) { return !counts(f); }), function (f) { return f.nightTotal; });
  // Solo (CAR 400.01): for a pilot, the time as the sole flight crew member. Night PIC time is
  // solo, except on a flight with a name in Co-pilot / Passenger: before the night rating a
  // passenger may not be carried at night, so that person was flight crew (an instructor or a
  // safety pilot). On a flight with both dual and PIC time at night the take-offs and landings
  // cannot be told apart, so they are left out and the flight is listed for a check by hand.
  // The hours of the PIC columns stay solo time (finding 11).
  const named = function (f) { const n = String(f.copilot || '').trim().toLowerCase(); return n !== '' && n !== 'self'; };
  const picFlights = night.filter(function (f) { return f.nightPic > 0; });
  const notSolo = picFlights.filter(named);
  const soloFlights = picFlights.filter(function (f) { return !named(f); });
  const mixed = soloFlights.filter(function (f) { return f.nightDual > 0; });
  const landingFlights = soloFlights.filter(function (f) { return !(f.nightDual > 0); });
  const takeoffs = sum(landingFlights, function (f) { return f.nightTakeoffs; });
  const landings = sum(landingFlights, function (f) { return f.nightLandings; });
  const flightsText = function (list) { return list.length + (list.length === 1 ? ' flight' : ' flights') + ' (' + list.map(function (f) { return dayText_(f.date); }).join(', ') + ')'; };
  const soloNote = ['Solo means you were the sole flight crew member (CAR 400.01).'];
  if (notSolo.length) {
    soloNote.push(flightsText(notSolo) + ' with a name in Co-pilot / Passenger ' + (notSolo.length === 1 ? 'is' : 'are') +
      ' not counted (' + round(sum(notSolo, function (f) { return f.nightPic; })) + ' h): before the night rating nobody may be carried at night, so that person was flight crew. Remove the name if you flew alone.');
  }
  if (mixed.length) {
    soloNote.push(flightsText(mixed) + ' with both dual and PIC time at night: the take-offs and landings are not counted as solo. Check by hand.');
  }

  let air = 0;
  let sim = 0;
  flights.forEach(function (f) {
    sim += f.sim || 0;
    if (!(f.dual > 0)) return;
    const instrument = (f.hood || 0) + (f.imc || 0);
    const overlap = counts(f) ? Math.min(f.nightTotal || 0, instrument) : 0;
    air += instrument - overlap;
  });
  const simCounted = Math.min(sim, 5);
  const instrument = air + simCounted;

  // One requirement. `unit` is 'h' for hours (shown after Done and Required) or a word for the
  // "N ... missing" text of a count, for example 'more'.
  const line = function (item, done, required, details, unit) {
    const met = done >= required - 1e-9;
    const text = met ? details : [details, round(required - done) + ' ' + unit + ' missing.'].filter(Boolean).join(' ');
    return { item: item, status: met ? STATUS_MET : STATUS_PROGRESS, done: round(done), required: required, unit: unit === 'h' ? 'h' : '', details: text };
  };
  let nightNote = '';
  if (ppl === null) nightNote = 'No private pilot licence in Certifications: all night time counts.';
  else if (before > 0) nightNote = round(before) + ' h before the licence date (' + dayText_(ppl) + ') are not counted.';

  const test = certs
    .filter(function (c) { return c.kind === 'Flight test' && /night/i.test(String(c.type)); })
    .sort(function (a, b) { return b.date - a.date; })[0];
  let qualifying;
  if (!test) {
    qualifying = { item: 'Qualifying flight', status: STATUS_MISSING, done: '', required: '',
      details: 'No Flight test with the type Night rating in Certifications. It must be within 12 months before you apply.' };
  } else {
    const until = withinMonths_(test.date, 12);
    qualifying = { item: 'Qualifying flight', status: until >= today ? STATUS_CURRENT : STATUS_EXPIRED, done: '', required: '',
      details: 'Flight test ' + dayText_(test.date) + '. Apply by ' + dayText_(until) + '.' };
  }

  return [
    line('Night flight time', nightTime, 10, nightNote, 'h'),
    line('of which dual', sum(night, function (f) { return f.nightDual; }), 5, '', 'h'),
    line('of which dual cross-country', sum(night, function (f) { return f.xcNightDual; }), 2, '', 'h'),
    line('of which solo', sum(soloFlights, function (f) { return f.nightPic; }), 5, soloNote.join(' '), 'h'),
    line('Solo night take-offs and landings', Math.min(takeoffs, landings), 10,
      takeoffs + ' take-offs and ' + landings + ' landings on solo night PIC flights.' + (mixed.length ? ' ' + flightsText(mixed) + ' with dual and PIC time at night left out: check by hand.' : ''), 'more'),
    line('Dual instrument time', instrument, 10,
      round(air) + ' h in the air (hood and IMC on dual flights, not counted as night time), ' +
      round(simCounted) + ' h simulator (at most 5 h count, ' + round(sim) + ' h logged).', 'h'),
    line('Total for the rating', nightTime + instrument, 20, 'Night time plus dual instrument time.', 'h'),
    qualifying,
  ];
}

/**
 * Lines to the rows the cell shows. Done and Required are text ("1.5 h",
 * "10"), so no number or date format of the cell can change them. Nothing
 * done yet shows nothing.
 */
function nightRatingRows_(lines) {
  const text = function (value, unit) {
    return value === '' ? '' : value + (unit ? ' ' + unit : '');
  };
  return lines.map(function (l) {
    return [l.item, l.status, l.done === 0 ? '' : text(l.done, l.unit), text(l.required, l.unit), l.details || ''];
  });
}

/**
 * The progress block of the Dashboard for the rating chosen in Settings
 * ("Rating I am working towards"). Only the night rating exists so far.
 *
 * @param {Object} data input of nightRatingLines_.
 * @param {string} selected the setting's value: None or Night rating.
 */
function ratingProgressLines_(data, selected) {
  if (selected === 'Night rating') return nightRatingLines_(data);
  return [{
    item: 'Rating progress', status: STATUS_NA, done: '', required: '', unit: '',
    details: 'No rating selected. Choose the rating you are working towards in the Settings tab.',
  }];
}
