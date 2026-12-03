/**
 * PDF printout, phase 2: the records pages. Turns the pilot's records (read
 * from the Pilot, Certifications and Aircraft Types tabs by Print.js) into
 * blocks, and the flights into the yearly summary. No Google calls and no
 * drawing, so it is tested in Node (tests/print-records.test.js). Placing the
 * blocks on pages is layoutRecords_, drawing them is PrintDraw.js. Plan and
 * decisions: docs/developer/print-records.md.
 *
 * A block is plain data with a `kind`, a `title` and an `origin` (which tab
 * its data comes from, or 'reference' for the printed laws and guidance):
 *
 *   fields   { fields: [{ label, value }], note }          label and value pairs
 *   table    { columns: [{ label, weight, align }],        a header, one row per
 *              rows: [[text, ...]], recorded, emptyRows }  record, then empty rows
 *                                                           to write in by hand
 *   signoff  { boxes: [{ lead, fill, tail, lines,          boxes to sign: the recorded
 *              signatureLabel, signature }], recorded }    ones filled in, then empty ones
 *   list     { items: [text], columns }                    a short list in columns
 *   text     { reference, paragraphs: [{ indent, text }],  paragraphs of a law or manual
 *              credit }
 *
 * `weight` is a column's share of the width (the layout makes them add up to
 * the page), `recorded` the number of records in the block. Notes, scan links
 * and the Check columns are never read, and the medical and the date of birth
 * are never printed (decision 4 in print-records.md).
 *
 * This file only defines functions and plain constants; nothing runs at load time.
 */

/** Empty rows (or boxes) after the records of a block, to write in by hand. */
const PRINT_RECORDS_EMPTY = 2;

/** Certification kinds that have a block of their own; every other kind goes to the "other certificates" block. */
const PRINT_OWN_KINDS = ['Permit', 'Licence', 'Rating', 'Type rating', 'Flight review', 'PSTAR', 'Recurrent training', 'Language proficiency'];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** A value as trimmed text; empty for missing values. */
function recordText_(value) {
  return value === undefined || value === null ? '' : String(value).trim();
}

/** The non-empty parts of a list of values, joined. */
function recordJoin_(parts, separator) {
  return parts.map(recordText_).filter(function (p) { return p !== ''; }).join(separator);
}

/** Rows sorted by a 'YYYY-MM-DD' date field, oldest first, rows without a date last, same date in sheet order. */
function recordsByDate_(rows, key) {
  return rows
    .map(function (row, index) { return { row: row, index: index, date: recordText_(row[key]) }; })
    .sort(function (a, b) {
      if (a.date === b.date) return a.index - b.index;
      if (a.date === '') return 1;
      if (b.date === '') return -1;
      return a.date < b.date ? -1 : 1;
    })
    .map(function (x) { return x.row; });
}

/** The current address: the one with the latest effective date (the last one when dates are equal or missing). */
function recordsLatestAddress_(addresses) {
  let best = null;
  addresses.forEach(function (a, i) {
    const date = recordText_(a.effectiveDate);
    if (!best || date >= best.date) best = { date: date, address: a };
  });
  return best ? best.address : {};
}

/** The phone numbers of an address in one line: "Home 604 555 0100; Cell 778 555 0101". */
function recordsPhones_(address) {
  return [['Home', address.homePhone], ['Business', address.businessPhone], ['Cell', address.cellPhone]]
    .filter(function (p) { return recordText_(p[1]) !== ''; })
    .map(function (p) { return p[0] + ' ' + recordText_(p[1]); })
    .join('; ');
}

/** A table block. `columns` are [label, weight, align] triples. */
function recordsTable_(title, origin, columns, rows, emptyRows) {
  return {
    kind: 'table', title: title, origin: origin,
    columns: columns.map(function (c) { return { label: c[0], weight: c[1], align: c[2] || 'l' }; }),
    rows: rows, recorded: rows.length, emptyRows: emptyRows,
  };
}

// ---------------------------------------------------------------------------
// The blocks
// ---------------------------------------------------------------------------

/**
 * The blocks of the records pages in the order of the paper logbook: personal
 * information, address and logbook history, the certification records,
 * the air time reference, the recency pages (flight review, PSTAR, recurrent
 * training), the aircraft flown record, the air exercises and CAR 401.08. The
 * yearly summary is not a block (see summaryRows_).
 *
 * @param {Object} records What Print.js read: { pilot: { surname, givenNames },
 *     addresses, logbooks, certifications, aircraftTypes } with dates as
 *     'YYYY-MM-DD' text. Missing parts count as empty.
 * @param {Object} cfg From printConfig_ (`dateFormat` for the dates).
 * @return {Object[]} Blocks.
 */
function recordsBlocks_(records, cfg) {
  const r = records || {};
  const pilot = r.pilot || {};
  const date = function (iso) { return recordText_(iso) ? formatDate_(recordText_(iso), cfg.dateFormat) : ''; };
  const t = recordText_;
  const addresses = (r.addresses || []).filter(function (a) { return recordJoin_(Object.keys(a).map(function (k) { return a[k]; }), '') !== ''; });
  const certs = (r.certifications || []).filter(function (c) { return t(c.kind) !== '' && t(c.kind) !== CERT_KIND_MEDICAL; });
  const ofKinds = function (kinds) {
    return recordsByDate_(certs.filter(function (c) { return kinds.indexOf(t(c.kind)) >= 0; }), 'date');
  };
  const classOf = function (c) { return recordJoin_([c.category, c.class], ', '); };

  const current = recordsLatestAddress_(addresses);
  const personal = {
    kind: 'fields', title: 'Personal Information', origin: 'pilot',
    fields: [
      ['Surname', pilot.surname], ['Given names', pilot.givenNames], ['Address', current.address], ['City', current.city],
      ['Province or state', current.province], ['Postal or ZIP code', current.postalCode], ['Country', current.country],
      ['Home phone', current.homePhone], ['Business phone', current.businessPhone], ['Cell phone', current.cellPhone], ['Email', current.email],
    ].map(function (f) { return { label: f[0], value: t(f[1]) }; }),
    note: 'This logbook contains important aeronautical records. If found, please contact the owner.',
  };

  const addressHistory = recordsTable_('Address History', 'pilot',
    [['Effective date', 2], ['Address', 4], ['City', 2], ['Province or state', 2], ['Postal or ZIP code', 2], ['Country', 2], ['Phone numbers', 7], ['Email', 4]],
    recordsByDate_(addresses, 'effectiveDate').map(function (a) {
      return [date(a.effectiveDate), t(a.address), t(a.city), t(a.province), t(a.postalCode), t(a.country), recordsPhones_(a), t(a.email)];
    }), PRINT_RECORDS_EMPTY);

  const logbookHistory = recordsTable_('Logbook History', 'pilot',
    [['Logbook number', 2], ['From', 2], ['To', 2]],
    (r.logbooks || []).filter(function (l) { return t(l.logbookNumber) !== '' || t(l.fromDate) !== '' || t(l.toDate) !== ''; })
      .map(function (l) { return [t(l.logbookNumber), date(l.fromDate), date(l.toDate)]; }), PRINT_RECORDS_EMPTY);

  const ratings = recordsTable_('Ratings Record', 'certifications',
    [['Rating', 3], ['Category and/or class', 3], ['Date of original issue', 2]],
    ofKinds(['Rating']).map(function (c) { return [t(c.type), classOf(c), date(c.date)]; }), PRINT_RECORDS_EMPTY);

  const permits = recordsTable_('Permits and Licences Record', 'certifications',
    [['Permit or licence', 3], ['Category and/or class', 3], ['Date of original issue', 2], ['Licence or reference no.', 2], ['Issued by', 2]],
    ofKinds(['Permit', 'Licence']).map(function (c) { return [t(c.type) || t(c.kind), classOf(c), date(c.date), t(c.number), t(c.issuedBy)]; }), PRINT_RECORDS_EMPTY);

  const languages = recordsTable_('Aviation Language Proficiency', 'certifications',
    [['Language', 2], ['Level', 2], ['Issued by', 2], ['Examiner', 3], ['Examiner licence no.', 2], ['Date', 2]],
    ofKinds(['Language proficiency']).map(function (c) { return [t(c.type), t(c.level), t(c.issuedBy), t(c.person), t(c.personLicence), date(c.date)]; }), PRINT_RECORDS_EMPTY);

  const typeRatings = recordsTable_('Aircraft Type Ratings Record', 'certifications',
    [['Type', 4], ['Date of original issue', 2]],
    ofKinds(['Type rating']).map(function (c) { return [t(c.type), date(c.date)]; }), PRINT_RECORDS_EMPTY);

  const others = recordsByDate_(certs.filter(function (c) { return PRINT_OWN_KINDS.indexOf(t(c.kind)) < 0; }), 'date');
  const otherCertificates = recordsTable_('Flight Tests, Instrument Tests and Other Certificates', 'certifications',
    [['Kind', 3], ['Type', 3], ['Date', 2], ['Examiner', 3], ['Examiner licence no.', 2], ['Issued by', 2], ['Number', 2]],
    others.map(function (c) { return [t(c.kind), t(c.type), date(c.date), t(c.person), t(c.personLicence), t(c.issuedBy), t(c.number)]; }), PRINT_RECORDS_EMPTY);

  const airTime = PRINT_TEXT_AIM_41;
  const airTimeText = { kind: 'text', title: airTime.title, origin: 'reference', reference: airTime.reference, paragraphs: airTime.paragraphs, credit: airTime.source };
  const roundingTable = recordsTable_(airTime.tableTitle, 'reference', [[airTime.tableHeader[0], 2, 'c'], [airTime.tableHeader[1], 2, 'c']], airTime.table, 0);

  // Flight review and PSTAR: what is recorded filled in, then empty boxes for the next ones.
  const reviewBox = function (c) {
    const filled = !!c;
    return {
      lead: 'This is to certify that the skill requirement for', fill: filled ? t(c.type) : '', tail: '(permit or licence) has been met.',
      lines: [
        { label: 'Instructor’s licence no.', value: filled ? t(c.personLicence) : '' },
        { label: 'Instructor’s name', value: filled ? t(c.person) : '' },
        { label: 'Date', value: filled ? date(c.date) : '' },
      ],
      signatureLabel: 'Instructor’s signature', signature: filled ? 'Signed on paper' : '',
    };
  };
  const pstarBox = function (c) {
    const filled = !!c;
    return {
      lead: 'The PSTAR written examination (Air Regulations) has been completed.', fill: null, tail: null,
      lines: [{ label: 'Date', value: filled ? date(c.date) : '' }],
      signatureLabel: 'Signature', signature: filled ? 'Signed on paper' : '',
    };
  };
  const signoff = function (title, kind, makeBox) {
    const recorded = ofKinds([kind]);
    const boxes = recorded.map(makeBox);
    for (let i = 0; i < PRINT_RECORDS_EMPTY; i++) boxes.push(makeBox(null));
    return { kind: 'signoff', title: title, origin: 'certifications', boxes: boxes, recorded: recorded.length };
  };

  const recurrent = recordsTable_('Recency Requirements: Recurrent Training Programs, CAR 401.05 (2)(a)', 'certifications',
    [['Date', 2], ['Option', 5], ['Description', 6], ['Signature', 4]],
    ofKinds(['Recurrent training']).map(function (c) { return [date(c.date), t(c.option), t(c.description), '']; }), PRINT_RECORDS_EMPTY);

  const aircraftFlown = recordsTable_('Aircraft Flown Record', 'aircraftTypes',
    [['Type designator', 2], ['Manufacturer and model', 4], ['Number and type of engine(s)', 3], ['Weight group', 2], ['Check pilot or instructor: name and licence no.', 5], ['Date', 2]],
    (r.aircraftTypes || []).filter(function (a) { return t(a.typeDesignator) !== ''; }).map(function (a) {
      const licence = t(a.checkoutLicence);
      return [t(a.typeDesignator), t(a.makeModel), t(a.engines), t(a.weightGroup), t(a.checkoutBy) + (licence ? ' (' + licence + ')' : ''), date(a.checkoutDate)];
    }), PRINT_RECORDS_EMPTY);

  const exercises = {
    kind: 'list', title: 'Air Exercises: Fixed Wings', origin: 'reference', columns: 2,
    items: LISTS.filter(function (l) { return l.key === 'airExercises'; })[0].values.slice(),
  };

  const law = PRINT_TEXT_CAR_40108;
  const personalLogs = { kind: 'text', title: law.title, origin: 'reference', reference: '', paragraphs: law.paragraphs, credit: law.source };

  return [
    personal, addressHistory, logbookHistory, ratings, permits, languages, typeRatings, otherCertificates,
    airTimeText, roundingTable,
    signoff('Recency Requirements: Flight Review, CAR 401.05 (1)(b)', 'Flight review', reviewBox),
    signoff('Recency Requirements: PSTAR, CAR 401.05 (1)(b)', 'PSTAR', pstarBox),
    recurrent, aircraftFlown, exercises, personalLogs,
  ];
}

// ---------------------------------------------------------------------------
// The yearly summary
// ---------------------------------------------------------------------------

/**
 * The rows of the yearly summary: the totals of an earlier logbook, one row
 * per year with flights, and the grand total. It covers every flight, not only
 * the printed date range, and uses the keys the flight pages sum, so its grand
 * total equals the last "to date" of a printout of all flights.
 *
 * @param {{date: string, values: Object}[]} entries All flights with a date.
 * @param {Object<string, number>} previous Totals of an earlier logbook by key (previousForwarded_).
 * @param {Object} format From printFormat_.
 * @return {{previous: {label: string, values: Object}, years: {label: string, values: Object}[], grand: {label: string, values: Object}}}
 */
function summaryRows_(entries, previous, format) {
  const keys = printSumKeys_(format);
  const byYear = {};
  entries.forEach(function (e) {
    const year = e.date.slice(0, 4);
    (byYear[year] = byYear[year] || []).push(e);
  });
  const years = Object.keys(byYear).sort().map(function (year) {
    return { label: year, values: printTotals_(byYear[year], keys) };
  });
  const before = {};
  const grand = {};
  keys.forEach(function (k) {
    before[k] = (previous && previous[k]) || 0;
    grand[k] = years.reduce(function (sum, y) { return sum + y.values[k]; }, before[k]);
  });
  return {
    previous: { label: 'Previous logbook totals', values: before },
    years: years,
    grand: { label: 'Grand total', values: grand },
  };
}
