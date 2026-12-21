/**
 * Sheet structure definition.
 *
 * This file describes the sheet: which tabs exist, the columns of the table
 * tabs (Flights, Aircraft, Aircraft Types, Airports, Operators, Checkouts,
 * Expenses, Certifications), the Pilot tab, the settings and the helper
 * lists. Setup.js builds the sheet from it. To change the structure, change
 * it here and run Logbook > Set up / upgrade sheet. Never change the
 * structure by hand in the live sheet.
 *
 * Keys (the `key` fields) are stable identifiers. The setup script tags each
 * tab and each table column with its key, so tabs and columns can be renamed
 * or moved in the sheet without breaking anything. Never change a key once a
 * sheet has been set up with it; change the header or name instead.
 *
 * This file must not depend on other files at load time.
 */

/**
 * Version of the sheet structure (tabs, columns, named ranges). Changes only when the
 * structure changes, and drives the migrations. Stored in the spreadsheet's document properties.
 */
const SCHEMA_VERSION = 20;

/**
 * Version of the logbook as a release, for people: MAJOR.MINOR.PATCH. Changes with every
 * release, including ones that leave the structure alone. Must match the top entry of
 * CHANGELOG.md (a test checks), and the git tag "v<version>". The date is the release date.
 */
const LOGBOOK_VERSION = '1.0.0';
const LOGBOOK_RELEASE_DATE = '2026-12-19';

/** Developer metadata keys used to tag tabs and columns. */
const TAB_META_KEY = 'logbook.tab';
const COLUMN_META_KEY = 'logbook.column';

/**
 * Developer metadata keys on the spreadsheet itself: the saved tab and column
 * positions (see Layout in Setup.js) and the structure version. Stored in the
 * file, not in the script's properties, so a copy of the file keeps them and
 * the self-test can work on a throwaway spreadsheet.
 */
const LAYOUT_META_KEY = 'logbook.layout';
const VERSION_META_KEY = 'logbook.schemaVersion';
/** The release version the last setup run saw in the script ("set up with" on the About tab). */
const LOGBOOK_VERSION_META_KEY = 'logbook.logbookVersion';

/** Things the typing script added once and must not add again (a list of keys, in the file). */
const AUTO_ADDED_META_KEY = 'logbook.autoAdded';

/** Prefix for the description of every protection the setup script creates. */
const PROTECTION_PREFIX = 'logbook:';

/** Drive folder for the automatic backup copies, created next to the spreadsheet. */
const BACKUP_FOLDER_NAME = 'Logbook backups';

/** Drive folder for the PDF printouts, created next to the spreadsheet. */
const PRINT_FOLDER_NAME = 'Logbook printouts';

/**
 * All planned tabs in display order. `build: true` marks the tabs the setup
 * script builds already; the others come in later steps.
 */
const TABS = [
  { key: 'about', name: 'About', build: true },
  { key: 'dashboard', name: 'Dashboard', build: true },
  { key: 'charts', name: 'Charts', build: true },
  { key: 'flights', name: 'Flights', build: true },
  { key: 'settings', name: 'Settings', build: true },
  { key: 'printSettings', name: 'Print Settings', build: true },
  { key: 'aircraft', name: 'Aircraft', build: true },
  { key: 'aircraftTypes', name: 'Aircraft Types', build: true },
  { key: 'airports', name: 'Airports', build: true },
  { key: 'operators', name: 'Operators', build: true },
  { key: 'checkouts', name: 'Checkouts', build: true },
  { key: 'costs', name: 'Costs', build: true },
  { key: 'expenses', name: 'Expenses', build: true },
  { key: 'certifications', name: 'Certifications', build: true },
  { key: 'pilot', name: 'Pilot', build: true },
  { key: 'summary', name: 'Summary', build: true },
  { key: 'lists', name: 'Lists', build: true },
  { key: 'licence', name: 'Licence', build: true },
];

/**
 * Order in which the tabs are built. Lists first, because the others use its
 * ranges; Pilot before Certifications, because the medical expiry uses the
 * date of birth.
 */
const BUILD_ORDER = ['lists', 'settings', 'printSettings', 'pilot', 'operators', 'aircraftTypes', 'aircraft', 'airports', 'checkouts', 'flights', 'expenses', 'certifications', 'summary', 'costs', 'charts', 'about', 'licence', 'dashboard'];

/**
 * Header colours of the column groups. `printed: false` marks groups that
 * never appear in the PDF printout (or are calculated); their headers are
 * grey and italic.
 */
const COLUMN_GROUPS = {
  details: { color: '#c9daf8', printed: true },
  se: { color: '#d9ead3', printed: true },
  me: { color: '#fce5cd', printed: true },
  xc: { color: '#fff2cc', printed: true },
  landings: { color: '#d0e0e3', printed: true },
  instrument: { color: '#d9d2e9', printed: true },
  other: { color: '#cfe2f3', printed: true },
  private: { color: '#d9d9d9', printed: false },
  record: { color: '#c9daf8', printed: true },
  stats: { color: '#d9d9d9', printed: false },
};

/**
 * Column types:
 *   id      automatic entry number, protected
 *   date    a date
 *   text    free text, stored as plain text (so "16-18" never turns into a date)
 *   list    dropdown from a list in the Lists tab (`list`, `strict`)
 *   hours   decimal hours, 0 to 24, in steps of 0.1
 *   count   whole number, 0 or more
 *   number  any number, 0 or more
 *   money   any amount
 *   rate    exchange rate, more than 0
 *   script  filled by the script, protected
 *   calc    calculated by a formula in the header cell, protected; `format`
 *           is one of text, count, hours, date, money
 *
 * Other column options:
 *   upper    the typing script writes the value in capitals
 *   suggest  { tab, column }: dropdown with the values of another table
 *            column; other values are still accepted (with a warning flag
 *            until the typing script has added them)
 */

/** Builds the six Dual / PIC / Co-pilot columns for day and night of one group. */
function timeColumns_(group, keyPrefix, headerPrefix, notePrefix) {
  const columns = [];
  [['Day', 'Day'], ['Night', 'Night']].forEach(function (period) {
    [['Dual', 'Dual'], ['PIC', 'Pic'], ['Co-pilot', 'Copilot']].forEach(function (role) {
      columns.push({
        key: keyPrefix + period[1] + role[1],
        header: headerPrefix + ' ' + period[0] + ' ' + role[0],
        group: group,
        type: 'hours',
        note: notePrefix + ', ' + period[0].toLowerCase() + ', ' + role[0] + '. Decimal hours.',
      });
    });
  });
  return columns;
}

/**
 * Keys of the flight time columns (the 12 single- and multi-engine columns
 * that add up to Total), optionally only some engines, periods or roles:
 * flightTimeKeys_({ roles: ['Pic'] }) gives seDayPic, seNightPic, meDayPic,
 * meNightPic. The one place that knows how these keys are built.
 *
 * @param {{engines: string[]=, periods: string[]=, roles: string[]=}=} only
 *     engines from se, me; periods from Day, Night; roles from Dual, Pic, Copilot.
 * @return {string[]}
 */
function flightTimeKeys_(only) {
  const o = only || {};
  const keys = [];
  (o.engines || ['se', 'me']).forEach(function (engine) {
    (o.periods || ['Day', 'Night']).forEach(function (period) {
      (o.roles || ['Dual', 'Pic', 'Copilot']).forEach(function (role) { keys.push(engine + period + role); });
    });
  });
  return keys;
}

/** Keys of the five cost columns of a flight, in their order. */
const FLIGHT_COST_KEYS = ['rentalCost', 'fuelCost', 'instructorCost', 'feesCost', 'otherCost'];

/** Statistics columns shared by Aircraft and Aircraft Types. */
function flownStatsColumns_() {
  return [
    { key: 'flights', header: 'Flights', group: 'stats', type: 'calc', format: 'count', width: 60, note: 'Calculated: number of flights.' },
    { key: 'hours', header: 'Hours', group: 'stats', type: 'calc', format: 'hours', width: 60, note: 'Calculated: total flight time.' },
    { key: 'firstFlown', header: 'First flown', group: 'stats', type: 'calc', format: 'date', width: 90, note: 'Calculated: date of the first flight.' },
    { key: 'lastFlown', header: 'Last flown', group: 'stats', type: 'calc', format: 'date', width: 90, note: 'Calculated: date of the last flight.' },
  ];
}

/** The columns of the Flights tab, in their default order. */
const FLIGHT_COLUMNS = [
  { key: 'id', header: 'ID', group: 'details', type: 'id', width: 50, note: 'Entry number. Filled in automatically.' },
  { key: 'date', header: 'Date', group: 'details', type: 'date', width: 90, note: 'Date of the flight, YYYY-MM-DD.' },
  { key: 'aircraftType', header: 'Type', group: 'details', type: 'text', upper: true, suggest: { tab: 'aircraftTypes', column: 'typeDesignator' }, width: 70, note: 'Aircraft type, for example C172. Filled in from the Aircraft tab when the registration is known; can be overwritten.' },
  { key: 'registration', header: 'Registration', group: 'details', type: 'text', upper: true, suggest: { tab: 'aircraft', column: 'registration' }, width: 95, note: 'Registration mark, for example C-GABC. New registrations are added to the Aircraft tab.' },
  { key: 'pic', header: 'PIC', group: 'details', type: 'text', width: 90, note: 'Pilot in command. SELF when it is you.' },
  { key: 'copilot', header: 'Co-pilot / Passenger', group: 'details', type: 'text', width: 130, note: 'Co-pilot, student or passenger. SELF when it is you.' },
  { key: 'from', header: 'From', group: 'details', type: 'text', upper: true, suggest: { tab: 'airports', column: 'identifier' }, width: 65, note: 'Place of departure (airport identifier). New identifiers are added to the Airports tab.' },
  { key: 'via', header: 'Via', group: 'details', type: 'text', width: 90, note: 'All intermediate take-offs and landings (CAR 401.08 (2)(f)), separated by spaces.' },
  { key: 'to', header: 'To', group: 'details', type: 'text', upper: true, suggest: { tab: 'airports', column: 'identifier' }, width: 65, note: 'Place of arrival (airport identifier).' },
  { key: 'remarks', header: 'Remarks', group: 'details', type: 'text', width: 170, note: 'Exercise numbers from the Flight Training Manual (see the Lists tab), flight number, mission or other remarks.' },
  { key: 'rules', header: 'Rules', group: 'details', type: 'list', list: 'rules', strict: true, width: 65, note: 'Flight rules (CAR 401.08 (2)(d)): VFR, IFR or VFR-OTT.' },
  { key: 'total', header: 'Total', group: 'details', type: 'calc', format: 'hours', width: 50, note: 'Calculated: the sum of all SE and ME time columns. Enter the time in the Dual, PIC and Co-pilot columns. Flight time is block time: from first moving under own power until coming to rest.' },
].concat(
  timeColumns_('se', 'se', 'SE', 'Single-engine'),
  timeColumns_('me', 'me', 'ME', 'Multi-engine'),
  timeColumns_('xc', 'xc', 'XC', 'Cross-country'),
  [
    { key: 'dayTakeoffs', header: 'Day T/O', group: 'landings', type: 'count', note: 'Number of take-offs by day.' },
    { key: 'dayLandings', header: 'Day Ldg', group: 'landings', type: 'count', note: 'Number of landings by day.' },
    { key: 'nightTakeoffs', header: 'Night T/O', group: 'landings', type: 'count', note: 'Number of take-offs at night.' },
    { key: 'nightLandings', header: 'Night Ldg', group: 'landings', type: 'count', note: 'Number of landings at night.' },

    { key: 'imc', header: 'IMC', group: 'instrument', type: 'hours', note: 'Actual instrument time (IMC). Decimal hours.' },
    { key: 'hood', header: 'Hood', group: 'instrument', type: 'hours', note: 'Simulated instrument time under the hood. Decimal hours.' },
    { key: 'sim', header: 'Sim/FTD', group: 'instrument', type: 'hours', note: 'Simulator or flight training device time. Decimal hours.' },
    { key: 'approaches', header: 'Approaches', group: 'instrument', type: 'count', note: 'Number of instrument approaches.' },
    { key: 'holds', header: 'Holds', group: 'instrument', type: 'count', note: 'Number of holding procedures.' },

    { key: 'instructorTime', header: 'Instructor time', group: 'other', type: 'hours', note: 'Time as flight instructor. Decimal hours.' },
    { key: 'dualReceived', header: 'Dual received', group: 'other', type: 'hours', note: 'Dual instruction received. Decimal hours.' },
    { key: 'groundTraining', header: 'Ground training', group: 'other', type: 'hours', note: 'Ground training time. Decimal hours.' },
    { key: 'spare1', header: 'Spare 1', group: 'other', type: 'number', note: 'Spare column, free to use.' },
    { key: 'spare2', header: 'Spare 2', group: 'other', type: 'number', note: 'Spare column, free to use.' },
    { key: 'spare3', header: 'Spare 3', group: 'other', type: 'number', note: 'Spare column, free to use.' },

    { key: 'rentalType', header: 'Rental type', group: 'private', type: 'list', list: 'rentalTypes', strict: true, width: 70, note: 'Wet or dry rental. Never printed.' },
    { key: 'rentalCost', header: 'Rental', group: 'private', type: 'money', note: 'Aircraft rental as billed. Never printed.' },
    { key: 'fuelCost', header: 'Fuel', group: 'private', type: 'money', note: 'Fuel, mainly for dry rentals. Never printed.' },
    { key: 'instructorCost', header: 'Instructor fee', group: 'private', type: 'money', note: 'Instructor as billed. Never printed.' },
    { key: 'feesCost', header: 'Fees', group: 'private', type: 'money', note: 'Landing, parking and navigation fees. Never printed.' },
    { key: 'otherCost', header: 'Other cost', group: 'private', type: 'money', note: 'Anything else tied to this flight. Never printed.' },
    { key: 'currency', header: 'Currency', group: 'private', type: 'list', list: 'currencies', strict: false, width: 65, note: 'Currency of the bill. Set to the main currency when the first cost is entered. Changing it looks up today\'s rate again.' },
    { key: 'mainCurrency', header: 'Main currency', group: 'private', type: 'script', width: 65, note: 'Main currency when the cost was entered. Filled in by the script and then frozen.' },
    { key: 'rate', header: 'Rate', group: 'private', type: 'rate', width: 70, note: 'Exchange rate from Currency to Main currency on the day the cost was entered. Filled in by the script and then frozen; can be overwritten.' },
    { key: 'costTotal', header: 'Total cost', group: 'private', type: 'calc', format: 'money', width: 80, note: 'Calculated: sum of the cost columns, in Currency.' },
    { key: 'costTotalMain', header: 'Total cost (main)', group: 'private', type: 'calc', format: 'money', width: 90, note: 'Calculated: Total cost converted to Main currency.' },
    { key: 'costNote', header: 'Cost note', group: 'private', type: 'text', width: 120, note: 'Free text, for example the invoice number. Never printed.' },
    { key: 'notes', header: 'Notes', group: 'private', type: 'text', width: 200, note: 'Private notes: weather, lessons learned. Never printed.' },
    { key: 'airTime', header: 'Air time', group: 'private', type: 'hours', note: 'Optional: air time (wheels off to wheels on). Decimal hours. Never printed.' },
    { key: 'check', header: 'Check', group: 'private', type: 'calc', format: 'text', width: 220, note: 'Calculated: shows problems in the row, for example times that do not add up. Empty when everything is fine.' },
  ]
);

/** Aircraft tab: one row per registration. */
const AIRCRAFT_COLUMNS = [
  { key: 'registration', header: 'Registration', group: 'record', type: 'text', upper: true, width: 95, note: 'Registration mark. Added automatically when it is first used in Flights.' },
  { key: 'aircraftType', header: 'Type', group: 'record', type: 'text', upper: true, suggest: { tab: 'aircraftTypes', column: 'typeDesignator' }, width: 70, note: 'Aircraft type, for example C172. Taken from the first flight that names one, or typed here.' },
  { key: 'aircraftClass', header: 'Class', group: 'record', type: 'list', list: 'aircraftClasses', strict: true, width: 140, note: 'Aircraft class. Needed for passenger currency (same category and class, CAR 401.05 (2)(b)).' },
  { key: 'operator', header: 'Operator', group: 'record', type: 'text', suggest: { tab: 'operators', column: 'operator' }, width: 150, note: 'Rental operator, club or owner. New names are added to the Operators tab. Rental type currency only applies to operators with currency days there.' },
  { key: 'trackRental', header: 'Track rental currency', group: 'record', type: 'list', list: 'yesNo', strict: true, width: 90, note: 'No: ignore this aircraft for the rental currency lines on the Dashboard (its flights don\'t count, and it doesn\'t add a line). Empty means Yes.' },
  { key: 'hourlyRate', header: 'Hourly rate', group: 'record', type: 'money', width: 75, note: 'Optional, for your information.' },
  { key: 'rateCurrency', header: 'Rate currency', group: 'record', type: 'list', list: 'currencies', strict: false, width: 70, note: 'Currency of the hourly rate.' },
  { key: 'notes', header: 'Notes', group: 'record', type: 'text', width: 220, note: 'Free text.' },
].concat(flownStatsColumns_());

/** Aircraft Types tab: one row per type (the paper logbook's "Aircraft flown record"). */
const AIRCRAFT_TYPE_COLUMNS = [
  { key: 'typeDesignator', header: 'Type designator', group: 'record', type: 'text', upper: true, width: 90, note: 'Type designator, for example C172. Added automatically when it is first used.' },
  { key: 'makeModel', header: 'Manufacturer and model', group: 'record', type: 'text', width: 170, note: 'For example Cessna 172S.' },
  { key: 'engines', header: 'Engines', group: 'record', type: 'text', width: 110, note: 'Number and type of engines, for example 1 piston.' },
  { key: 'weightGroup', header: 'Weight group', group: 'record', type: 'text', width: 90, note: 'Weight group.' },
  { key: 'checkoutBy', header: 'Checkout by', group: 'record', type: 'text', width: 130, note: 'Check pilot or instructor who did the checkout on this type. Copied from the first checkout in the Checkouts tab if empty; can be typed here.' },
  { key: 'checkoutLicence', header: 'Instructor licence no.', group: 'record', type: 'text', width: 110, note: 'Licence number of the check pilot or instructor. Copied from the Checkouts tab if empty.' },
  { key: 'checkoutDate', header: 'Checkout date', group: 'record', type: 'date', width: 90, note: 'Date of the checkout. Copied from the Checkouts tab if empty.' },
  { key: 'notes', header: 'Notes', group: 'record', type: 'text', width: 220, note: 'Free text.' },
].concat(flownStatsColumns_());

/** Airports tab: one row per identifier. */
const AIRPORT_COLUMNS = [
  { key: 'identifier', header: 'Identifier', group: 'record', type: 'text', upper: true, width: 80, note: 'Airport identifier, for example CYVR. Added automatically when it is first used in Flights.' },
  { key: 'name', header: 'Name', group: 'record', type: 'text', width: 200, note: 'Airport name.' },
  { key: 'location', header: 'Location', group: 'record', type: 'text', width: 150, note: 'City and province or country.' },
  { key: 'notes', header: 'Notes', group: 'record', type: 'text', width: 220, note: 'Free text.' },
  { key: 'visits', header: 'Visits', group: 'stats', type: 'calc', format: 'count', width: 60, note: 'Calculated: number of flights that started, stopped or ended here.' },
  { key: 'firstVisit', header: 'First visit', group: 'stats', type: 'calc', format: 'date', width: 90, note: 'Calculated: date of the first visit.' },
  { key: 'lastVisit', header: 'Last visit', group: 'stats', type: 'calc', format: 'date', width: 90, note: 'Calculated: date of the last visit.' },
];

/** Operators tab: rental operators, clubs and owners. */
const OPERATOR_COLUMNS = [
  { key: 'operator', header: 'Operator', group: 'record', type: 'text', width: 180, note: 'Rental operator, club or owner. Added automatically when it is first used in Aircraft or Checkouts.' },
  { key: 'currencyDays', header: 'Currency days', group: 'record', type: 'count', width: 75, note: 'Rental type currency: a dual or PIC flight on the type is needed within this many days. Leave empty when there is no such rule, for example a private owner.' },
  { key: 'warningDays', header: 'Warning days', group: 'record', type: 'count', width: 75, note: 'Days before the rental currency runs out when the dashboard turns yellow.' },
  { key: 'notes', header: 'Notes', group: 'record', type: 'text', width: 260, note: 'Free text.' },
];

/** Checkouts tab: one row per checkout (operator and aircraft type). */
const CHECKOUT_COLUMNS = [
  { key: 'operator', header: 'Operator', group: 'record', type: 'text', suggest: { tab: 'operators', column: 'operator' }, width: 180, note: 'Operator that did the checkout. New names are added to the Operators tab.' },
  { key: 'aircraftType', header: 'Type', group: 'record', type: 'text', upper: true, suggest: { tab: 'aircraftTypes', column: 'typeDesignator' }, width: 70, note: 'Aircraft type, for example C172. New types are added to the Aircraft Types tab.' },
  { key: 'checkoutDate', header: 'Checkout date', group: 'record', type: 'date', width: 90, note: 'Date of the checkout. Counts as a qualifying flight for rental currency.' },
  { key: 'checkedOutBy', header: 'Checked out by', group: 'record', type: 'text', width: 140, note: 'Check pilot or instructor.' },
  { key: 'instructorLicence', header: 'Instructor licence no.', group: 'record', type: 'text', width: 110, note: 'Licence number of the check pilot or instructor.' },
  { key: 'notes', header: 'Notes', group: 'record', type: 'text', width: 220, note: 'Free text.' },
];

/** Expenses tab: everything bought for flying that is not tied to one flight. */
const EXPENSE_COLUMNS = [
  { key: 'id', header: 'ID', group: 'record', type: 'id', width: 50, note: 'Entry number. Filled in automatically.' },
  { key: 'date', header: 'Date', group: 'record', type: 'date', width: 90, note: 'Date of the purchase.' },
  { key: 'category', header: 'Category', group: 'record', type: 'list', list: 'expenseCategories', strict: false, width: 120, note: 'Category, used for the cost overview.' },
  { key: 'description', header: 'Description', group: 'record', type: 'text', width: 220, note: 'What it was, for example the headset model.' },
  { key: 'amount', header: 'Amount', group: 'record', type: 'money', width: 80, note: 'Amount as billed.' },
  { key: 'currency', header: 'Currency', group: 'record', type: 'list', list: 'currencies', strict: false, width: 65, note: 'Currency of the bill. Set to the main currency when the amount is entered. Changing it looks up today\'s rate again.' },
  { key: 'mainCurrency', header: 'Main currency', group: 'record', type: 'script', width: 65, note: 'Main currency when the amount was entered. Filled in by the script and then frozen.' },
  { key: 'rate', header: 'Rate', group: 'record', type: 'rate', width: 70, note: 'Exchange rate from Currency to Main currency on the day the amount was entered. Filled in by the script and then frozen; can be overwritten.' },
  { key: 'amountMain', header: 'Amount (main)', group: 'stats', type: 'calc', format: 'money', width: 90, note: 'Calculated: Amount converted to Main currency.' },
  { key: 'receipt', header: 'Receipt', group: 'record', type: 'text', width: 140, note: 'Optional link to the receipt on Drive.' },
  { key: 'flightId', header: 'Flight ID', group: 'record', type: 'count', width: 60, note: 'Optional: ID of a flight this belongs to.' },
  { key: 'notes', header: 'Notes', group: 'record', type: 'text', width: 220, note: 'Free text.' },
];

/** Kinds of Certifications rows that formulas look for. Must be in the certKinds list. */
const CERT_KIND_MEDICAL = 'Medical';
const CERT_KIND_RECURRENT = 'Recurrent training';

/**
 * Certifications tab: one table for permits, licences, ratings, type ratings,
 * flight reviews, PSTAR, recurrent training, instrument checks and medicals.
 * The Kind column says which; columns that don't apply stay empty. The PDF
 * printout groups the rows by kind, like the records pages of the paper
 * logbook.
 */
const CERTIFICATION_COLUMNS = [
  { key: 'kind', header: 'Kind', group: 'record', type: 'list', list: 'certKinds', strict: true, width: 150, note: 'What this row records.' },
  { key: 'type', header: 'Type', group: 'record', type: 'list', list: 'certTypes', strict: false, width: 170, note: 'Permit, licence or rating type, the aircraft type for a type rating, the language for a language proficiency, or the certificate for a radio certificate. Other values can be typed.' },
  { key: 'category', header: 'Category', group: 'record', type: 'list', list: 'certCategories', strict: false, width: 120, note: 'Aircraft category of the permit, licence or rating (CAR 101.01). A pilot licence is per category: record aeroplane and helicopter as two rows.' },
  { key: 'class', header: 'Class', group: 'record', type: 'list', list: 'aircraftClasses', strict: false, width: 140, note: 'Aeroplane class of a class rating. Single-engine land comes with the private pilot licence flight test, so it needs no row of its own; record other classes (single-engine sea, multi-engine) here.' },
  { key: 'medicalCategory', header: 'Medical category', group: 'record', type: 'list', list: 'medicalCategories', strict: false, width: 110, note: 'Medical rows only, required: a medical without a category is ignored. The newest medical counts (a new one ends the older one). The Dashboard checks it against the privileges its category allows (CAR 404.10): Category 1 for commercial, 1 or 3 for private, 1, 3 or 4 for a student permit.' },
  { key: 'date', header: 'Date', group: 'record', type: 'date', width: 90, note: 'Date of original issue (licences, ratings), or the day the review, test, exam, check or training was passed or completed. Record passed tests only.' },
  { key: 'number', header: 'Licence or reference no.', group: 'record', type: 'text', width: 120, note: 'Permit or licence number, or another reference.' },
  { key: 'issuedBy', header: 'Issued by', group: 'record', type: 'text', width: 130, note: 'Country or authority that issued the document, for example Canada or Switzerland. Optional.' },
  { key: 'person', header: 'Instructor or examiner', group: 'record', type: 'text', width: 140, note: 'For a flight review: the instructor. Otherwise optional.' },
  { key: 'personLicence', header: 'Their licence no.', group: 'record', type: 'text', width: 110, note: 'Licence number of the instructor or examiner.' },
  { key: 'option', header: 'Option', group: 'record', type: 'list', list: 'recurrentOptions', strict: true, width: 200, note: 'Recurrent training only: which option of Standard 421.05 (2) it was.' },
  { key: 'level', header: 'Level', group: 'record', type: 'list', list: 'languageLevels', strict: false, width: 100, note: 'Language proficiency only: the level, for example Operational or Expert. Other values can be typed.' },
  { key: 'description', header: 'Description', group: 'record', type: 'text', width: 200, note: 'For example the seminar title.' },
  { key: 'printedExpiry', header: 'Printed expiry', group: 'record', type: 'date', width: 90, note: 'Expiry date printed on the document, if any. Takes priority over the calculated expiry.' },
  { key: 'expiry', header: 'Expiry', group: 'stats', type: 'calc', format: 'date', width: 90, note: 'Calculated: the printed expiry, or for a medical the expiry for private pilot licence privileges, from the exam date and your date of birth (CAR 404.04). The Dashboard shows the expiry for each set of privileges you hold (student permit, private, commercial).' },
  { key: 'scan', header: 'Scan', group: 'record', type: 'text', width: 140, note: 'Optional link to the scan in the Certifications folder on Drive.' },
  { key: 'notes', header: 'Notes', group: 'record', type: 'text', width: 200, note: 'Free text.' },
  { key: 'check', header: 'Check', group: 'stats', type: 'calc', format: 'text', width: 220, note: 'Calculated: shows problems in the row. Empty when everything is fine.' },
];

/** The table tabs, their columns and how many columns stay frozen on the left. */
const TABLES = {
  flights: { columns: FLIGHT_COLUMNS, frozenColumns: 4 },
  aircraft: { columns: AIRCRAFT_COLUMNS, frozenColumns: 1 },
  aircraftTypes: { columns: AIRCRAFT_TYPE_COLUMNS, frozenColumns: 1 },
  airports: { columns: AIRPORT_COLUMNS, frozenColumns: 1 },
  operators: { columns: OPERATOR_COLUMNS, frozenColumns: 1 },
  checkouts: { columns: CHECKOUT_COLUMNS, frozenColumns: 2 },
  expenses: { columns: EXPENSE_COLUMNS, frozenColumns: 2 },
  certifications: { columns: CERTIFICATION_COLUMNS, frozenColumns: 2 },
};

/**
 * Pilot tab. On top a block of single fields (named ranges "Pilot_<key>"),
 * below it the sections, one under the other. Each section is a small table
 * with a title row and a header row; rows can be added inside a section.
 *
 * Column A is hidden and holds the markers the setup script finds the
 * blocks by. Section columns are found by their position, so new columns may
 * only be added at the END of a section's column list.
 */
const PILOT_FIELDS = [
  { key: 'surname', label: 'Surname', type: 'text' },
  { key: 'givenNames', label: 'Given names', type: 'text' },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date', note: 'Needed for the medical expiry (CAR 404.04). Not in the paper logbook.' },
  { key: 'notes', label: 'Notes', type: 'text' },
];

const PILOT_SECTIONS = [
  {
    key: 'addresses',
    title: 'Address history',
    note: 'One row per address. The row with the latest effective date is the current address.',
    columns: [
      { key: 'effectiveDate', header: 'Effective date', type: 'date', width: 130 },
      { key: 'address', header: 'Address', type: 'text', width: 200 },
      { key: 'city', header: 'City', type: 'text', width: 120 },
      { key: 'province', header: 'Province or state', type: 'text', width: 110 },
      { key: 'postalCode', header: 'Postal or ZIP code', type: 'text', width: 110 },
      { key: 'country', header: 'Country', type: 'text', width: 110 },
      { key: 'homePhone', header: 'Home phone', type: 'text', width: 110 },
      { key: 'businessPhone', header: 'Business phone', type: 'text', width: 110 },
      { key: 'cellPhone', header: 'Cell phone', type: 'text', width: 110 },
      { key: 'email', header: 'Email', type: 'text', width: 180 },
    ],
  },
  {
    key: 'logbooks',
    title: 'Logbook history',
    note: 'Earlier logbooks. The paper logbook is logbook 1.',
    columns: [
      { key: 'logbookNumber', header: 'Logbook no.', type: 'text' },
      { key: 'fromDate', header: 'From', type: 'date' },
      { key: 'toDate', header: 'To', type: 'date' },
      { key: 'notes', header: 'Notes', type: 'text' },
    ],
  },
];

/** Named ranges of the Pilot fields and sections: "Pilot_<key>". */
const PILOT_RANGE_PREFIX = 'Pilot_';

/**
 * Rows a new Pilot section starts with: one empty row for the first entry.
 * The typing script adds the next empty row when the last row of a section
 * is filled in (see OnEdit.js), so there is always one empty row ready and
 * no reserved rows.
 */
const PILOT_SECTION_ROWS = 1;

/** Rows of the Settings tab. Values are only written when a row is created. */
const SETTINGS = [
  { key: 'mainCurrency', label: 'Main currency', value: 'CAD', list: 'currencies', note: 'Currency all costs are converted to. Saved with every cost entry; changing it only affects new entries.' },
  { key: 'defaultPilot', label: 'Default pilot name', value: 'SELF', note: 'Filled in as PIC on a new flight.' },
  { key: 'homeAirport', label: 'Home airport', value: '', note: 'Filled in as From and To on a new flight, for example CYVR.' },
  { key: 'workingRating', label: 'Rating I am working towards', value: 'None', list: 'workingRatings', note: 'The Dashboard shows the progress towards this rating. None shows nothing. More ratings are added once their requirements are checked.' },
  { key: 'warnMedical', label: 'Warning window: medical (days)', value: 60, type: 'days', note: 'Days before expiry when the dashboard turns yellow.' },
  { key: 'warnRecency5y', label: 'Warning window: 5-year recency (days)', value: 90, type: 'days', note: 'Days before expiry when the dashboard turns yellow.' },
  { key: 'warnRecurrent', label: 'Warning window: recurrent training (days)', value: 60, type: 'days', note: 'Days before expiry when the dashboard turns yellow.' },
  { key: 'warnPaxDay', label: 'Warning window: passengers by day (days)', value: 14, type: 'days', note: 'Days before expiry when the dashboard turns yellow.' },
  { key: 'warnPaxNight', label: 'Warning window: passengers at night (days)', value: 14, type: 'days', note: 'Days before expiry when the dashboard turns yellow.' },
  { key: 'warnIfr', label: 'Warning window: IFR recency (days)', value: 30, type: 'days', note: 'Days before expiry when the dashboard turns yellow.' },
];

/**
 * Rows of the Print Settings tab, same shape as SETTINGS plus these types:
 * `date` (empty or a date), `number` (with `min` and `max`) and `multiline`
 * (text with line breaks). Named ranges are "Print_<key>". Values are only
 * written when a row is created, so changes in the sheet survive every setup.
 * Meaning of each setting: docs/developer/print-implementation.md.
 */
const PRINT_RANGE_PREFIX = 'Print_';

const PRINT_PLACEHOLDER_NOTE = 'Placeholders: {pilot} {licence} {from} {to} {print_date} {entries} {pages} {first_page} {last_page} {hours_range} {forwarded} {total} {filter} {spreadsheet}. Empty lines at the end are left out.';

/** The Costs tab's default From and To (B4, B5): this calendar year. */
const COSTS_DEFAULT_FROM_FORMULA = '=DATE(YEAR(TODAY()),1,1)';
const COSTS_DEFAULT_TO_FORMULA = '=DATE(YEAR(TODAY()),12,31)';

const PRINT_TITLE_LINES = [
  'Pilot: {pilot}',
  'Licence: {licence}',
  'Data range: {from} to {to}',
  'Entries: {entries} on {pages} logbook pages',
  'Page numbers: {first_page} to {last_page}',
  'Hours in this printout: {hours_range}',
  'Total forwarded: {forwarded}',
  'Total to date: {total}',
  'Printed: {print_date}',
  'Source: {spreadsheet}',
];

const PRINT_SETTINGS = [
  { key: 'dateFrom', label: 'Date from', value: '', type: 'date', note: 'First date to print. Empty: from the first flight.' },
  { key: 'dateTo', label: 'Date to', value: '', type: 'date', note: 'Last date to print. Empty: up to the last flight.' },
  { key: 'includeNoFlightTime', label: 'Include entries without flight time', value: 'No', list: 'yesNo', note: 'Yes also prints rows without flight time, for example ground school. Totals cover only the printed rows.' },
  { key: 'frontPages', label: 'Pages in front of the flight pages', value: 'Title page', list: 'frontPages', note: 'What is printed before the flight pages in a full printout: the title page, the records pages (personal information, permits, licences, ratings and the other pages of the paper logbook), both, or nothing. The records pages replace the title page unless you choose both. The records pages alone are Logbook > Printing > Print records pages.' },
  { key: 'rowsPerPage', label: 'Rows per page', value: 22, type: 'number', min: 10, max: 40, note: 'Rows on each logbook page.' },
  { key: 'firstPageNumber', label: 'First page number', value: 1, type: 'number', min: 1, max: 9999, note: 'Number of the first printed logbook page.' },
  { key: 'marginSide', label: 'Side margin (mm)', value: 10, type: 'number', min: 0, max: 40, note: 'Space at the left and right edge of the paper.' },
  { key: 'marginTopBottom', label: 'Top and bottom margin (mm)', value: 8.5, type: 'number', min: 0, max: 40, note: 'Space at the top and bottom edge of the paper.' },
  { key: 'marginBinding', label: 'Binding margin (mm)', value: 0, type: 'number', min: 0, max: 40, note: 'Extra space on the bound edge: the right edge of left pages, the left edge of right pages.' },
  { key: 'printer', label: 'Printer', value: 'Duplex', list: 'printerModes', note: 'Duplex: the printer prints both sides. By hand: all fronts first, then you put the stack back in and print the backs. Use Logbook > Printing > Flip test to find the right settings.' },
  { key: 'backOrder', label: 'By hand: order of the backs', value: 'Reverse', list: 'backOrders', note: 'Only used for By hand.' },
  { key: 'rotateBacks', label: 'By hand: turn the backs 180 degrees', value: 'No', list: 'yesNo', note: 'Only used for By hand.' },
  { key: 'title', label: 'Title page: title', value: 'LOGBOOK PRINTOUT', note: 'The big title on the first page.' },
  { key: 'dateFormat', label: 'Date format', value: 'YYYY-MM-DD', list: 'dateFormats', note: 'For the title page, the meta box, the file name and the dates on the records pages. The flight rows always use YYYY-MM-DD.' },
].concat(
  PRINT_TITLE_LINES.map(function (line, i) {
    return { key: 'titleLine' + (i + 1), label: 'Title page: line ' + (i + 1), value: line, note: i === 0 ? PRINT_PLACEHOLDER_NOTE : 'Empty lines at the end are left out.' };
  }),
  [
    { key: 'titleNotes', label: 'Title page: notes', value: '', type: 'multiline', note: 'Free text in a box under the lines. For several lines press Alt+Enter (Option+Enter on a Mac).' },
    { key: 'metaLine1', label: 'Meta box: line 1', value: 'Pilot: {pilot}', note: 'The box at the bottom of every right page. Placeholders as for the title page.' },
    { key: 'metaLine2', label: 'Meta box: line 2', value: 'Licence no.: {licence}', note: 'Placeholders as for the title page.' },
    { key: 'metaLine3', label: 'Meta box: line 3', value: '', note: 'Placeholders as for the title page.' },
    { key: 'fileName', label: 'PDF file name', value: 'Logbook printout {from} to {to} at {print_date}', note: 'Without .pdf. Placeholders as for the title page.' },
  ]
);

/**
 * Totals block of the Dashboard: label, the Flights columns summed (or
 * counted for `count: true`) and the number format type.
 */
function dashboardTotals_() {
  const time = flightTimeKeys_;
  return [
    { label: 'Total flight time', keys: ['total'], format: 'hours' },
    { label: 'PIC', keys: time({ roles: ['Pic'] }), format: 'hours' },
    { label: 'Dual', keys: time({ roles: ['Dual'] }), format: 'hours' },
    { label: 'Co-pilot', keys: time({ roles: ['Copilot'] }), format: 'hours' },
    { label: 'Day', keys: time({ periods: ['Day'] }), format: 'hours' },
    { label: 'Night', keys: time({ periods: ['Night'] }), format: 'hours' },
    { label: 'Single-engine', keys: time({ engines: ['se'] }), format: 'hours' },
    { label: 'Multi-engine', keys: time({ engines: ['me'] }), format: 'hours' },
    { label: 'Cross-country PIC', keys: ['xcDayPic', 'xcNightPic'], format: 'hours' },
    { label: 'Cross-country dual', keys: ['xcDayDual', 'xcNightDual'], format: 'hours' },
    { label: 'Instrument, actual (IMC)', keys: ['imc'], format: 'hours' },
    { label: 'Instrument, hood', keys: ['hood'], format: 'hours' },
    { label: 'Simulator or FTD', keys: ['sim'], format: 'hours' },
    { label: 'Take-offs by day', keys: ['dayTakeoffs'], format: 'count' },
    { label: 'Landings by day', keys: ['dayLandings'], format: 'count' },
    { label: 'Take-offs at night', keys: ['nightTakeoffs'], format: 'count' },
    { label: 'Landings at night', keys: ['nightLandings'], format: 'count' },
    { label: 'Flights', keys: ['total'], count: true, format: 'count' },
    { label: 'Ground training', keys: ['groundTraining'], format: 'hours' },
  ];
}

/** Status texts of the Dashboard and their colours. */
const STATUS_COLORS = {
  'Current': '#d9ead3',
  'Expires soon': '#fff2cc',
  'Expired': '#f4cccc',
  'Not recorded': '#f4cccc',
  'Not applicable': '#efefef',
  'Check data': '#fff2cc',
  'Met': '#d9ead3',
  'In progress': '#fff2cc',
};

/** Summary tab: rows reserved for the year rows (the tab lists at most this many years). */
const SUMMARY_YEAR_ROWS = 40;

/**
 * The blocks of the Costs tab, side by side, each filled downward by one
 * LOGBOOK_COSTS formula (Costs.js). `col` is the first column, `headers`
 * the column titles, `formats` the number format type per column (or per
 * row when `rowFormats` is given, for the Totals block).
 */
const COSTS_BLOCKS = [
  { key: 'totals', title: 'Totals (date range)', col: 1, headers: ['Item', 'Amount'], formats: ['text', 'money'],
    rowFormats: ['money', 'money', 'money', 'hours', 'count', 'money', 'money', 'text'] },
  { key: 'categories', title: 'By category', col: 4, headers: ['Category', 'Amount'], formats: ['text', 'money'] },
  { key: 'months', title: 'By month', col: 7, headers: ['Month', 'Flight costs', 'Expenses', 'Total', 'Hours'], formats: ['text', 'money', 'money', 'money', 'hours'] },
  { key: 'aircraft', title: 'By aircraft', col: 13, headers: ['Registration', 'Type', 'Flights', 'Hours', 'Cost', 'Cost per hour'], formats: ['text', 'text', 'count', 'hours', 'money', 'money'] },
  { key: 'types', title: 'By type', col: 20, headers: ['Type', 'Flights', 'Hours', 'Cost', 'Cost per hour'], formats: ['text', 'count', 'hours', 'money', 'money'] },
  { key: 'flights', title: 'Per flight (newest first)', col: 26, headers: ['Date', 'Registration', 'Type', 'Hours', 'Rental', 'Fuel', 'Instructor fee', 'Fees', 'Other', 'Linked expenses', 'Total', 'Per hour'],
    formats: ['date', 'text', 'text', 'hours', 'money', 'money', 'money', 'money', 'money', 'money', 'money', 'money'] },
];

/** First row of the cost block formulas (title row 7, header row 8). */
const COSTS_FIRST_ROW = 9;

/**
 * The data blocks of the Charts tab, side by side to the right of the charts
 * (the charts take columns A to L). Each is filled downward by one
 * LOGBOOK_CHARTS formula (Charts.js) and has a title row, a note row (itself
 * a LOGBOOK_CHARTS formula with the key in `note`), a header row and the
 * data from CHARTS_FIRST_ROW. `rows` is the fixed number of data rows.
 */
const CHARTS_BLOCKS = [
  { key: 'hours', title: 'Hours per month', col: 13, headers: ['Month', 'Hours', 'Last 90 days'], formats: ['text', 'hours', 'hours'], rows: 24 },
  { key: 'costs', title: 'Costs per month', col: 17, note: 'costsNote', headers: ['Month', 'Flight costs', 'Other expenses', 'Cost per hour'], formats: ['text', 'money', 'money', 'money'], rows: 24 },
  { key: 'passengers', title: 'Passengers: take-offs and landings in the last 6 months', col: 22, note: 'passengersNote',
    // The night columns come last: a column without any number is left out of a chart, and that would shift the
    // styles of every series after it (the 5 line would get the night style) for a pilot without a night rating.
    headers: ['Date', 'Day', 'Day (if you don\'t fly)', 'Needed', 'Night', 'Night (if you don\'t fly)'], formats: ['date', 'count', 'count', 'count', 'count', 'count'], rows: 79 },
];

/** Rows of the Charts tab above the data: title, note, header (data starts below). */
const CHARTS_FIRST_ROW = 6;

/** Default flight rules for a new flight. */
const DEFAULT_RULES = 'VFR';

/**
 * Lists in the Lists tab. The tab is managed by the script and rewritten on
 * every run. An entry with `ratesFor` is not a list but a column of live
 * exchange rates (GOOGLEFINANCE) next to that list, each to the main currency.
 */
const LISTS = [
  { key: 'rules', header: 'Flight rules', values: ['VFR', 'IFR', 'VFR-OTT'] },
  { key: 'rentalTypes', header: 'Rental type', values: ['Wet', 'Dry'] },
  { key: 'yesNo', header: 'Yes or no', values: ['Yes', 'No'] },
  { key: 'printerModes', header: 'Printer', values: ['Duplex', 'By hand'] },
  { key: 'backOrders', header: 'Order of the backs', values: ['Reverse', 'Same'] },
  { key: 'frontPages', header: 'Pages in front of the flight pages', values: ['Title page', 'Records pages', 'Records pages and title page', 'None'] },
  { key: 'dateFormats', header: 'Date format', values: ['YYYY-MM-DD', 'DD.MM.YYYY', 'MM/DD/YYYY', 'DD MMM YYYY'] },
  { key: 'aircraftClasses', header: 'Aircraft class', values: ['Single-engine land', 'Single-engine sea', 'Multi-engine land', 'Multi-engine sea'] },
  { key: 'currencies', header: 'Currency', values: ['CAD', 'USD', 'EUR', 'CHF', 'GBP', 'AUD', 'NZD', 'MXN', 'JPY'] },
  { key: 'liveRates', header: 'Rate to main currency (live)', ratesFor: 'currencies' },
  { key: 'expenseCategories', header: 'Expense category', values: ['Gear', 'Medical', 'Exams', 'Ground school', 'Books and charts', 'Memberships', 'Licence fees', 'Other'] },
  {
    key: 'certKinds',
    header: 'Certification kind',
    values: ['Permit', 'Licence', 'Rating', 'Type rating', 'Flight review', 'PSTAR', CERT_KIND_RECURRENT, 'Flight test', 'Instrument test or IPC', CERT_KIND_MEDICAL, 'Language proficiency', 'Radio certificate'],
  },
  {
    key: 'certTypes',
    header: 'Type (permit, licence, rating, certificate or language)',
    values: [
      'Student pilot permit', 'Pilot permit', 'Private pilot licence', 'Commercial pilot licence',
      'Airline transport pilot licence', 'Night rating', 'VFR over-the-top rating', 'Aircraft class rating',
      'Second officer rating', 'Instrument rating', 'Flight instructor rating',
      'Radio operator certificate', 'English', 'French',
    ],
  },
  {
    key: 'recurrentOptions',
    header: 'Recurrent training option (Std 421.05 (2))',
    values: [
      '(a) Flight review', '(b) Transport Canada safety seminar', '(c) Approved recurrent training program',
      '(d) Self-paced study program', '(e) Training program or PPC (CARs Parts IV, VI, VII)',
      '(f) Skill requirements for a permit, licence or rating', '(g) Written exam for a permit, licence or rating',
    ],
  },
  { key: 'workingRatings', header: 'Rating in progress', values: ['None', 'Night rating'] },
  { key: 'certCategories', header: 'Aircraft category', values: ['Aeroplane', 'Helicopter', 'Gyroplane', 'Glider', 'Balloon', 'Ultra-light aeroplane'] },
  { key: 'medicalCategories', header: 'Medical category', values: ['Category 1', 'Category 3', 'Category 4', 'Category 2'] },
  { key: 'languageLevels', header: 'Language level', values: ['Operational', 'Expert'] },
  {
    key: 'airExercises',
    header: 'Air exercises (aeroplane)',
    values: [
      '1 Familiarization', '2 Aeroplane Familiarization and Preparation for Flight', '3 Ancillary Controls',
      '4 Taxiing', '5 Attitudes and Movements', '6 Straight and Level Flight', '7 Climbing', '8 Descending',
      '9 Turns', '10 Range and Endurance', '11 Slow Flight', '12 Stall', '13 Spin', '14 Spiral', '15 Sideslip',
      '16 Take-Off', '17 Circuit', '18 Approach and Landing', '19 First Solo', '20 Illusions Created by Drift',
      '21 Precautionary Landing', '22 Forced Landing', '23 Pilot Navigation', '24 Instrument Flying',
      '25 Night Flying', '26 Floatplane', '27 Skiplane', '28 Type Conversion', '29 Emergency Procedures',
      '30 Radio Communications',
    ],
  },
];
