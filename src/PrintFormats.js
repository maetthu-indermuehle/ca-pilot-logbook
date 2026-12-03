/**
 * Print formats: the layout of a printed logbook, as data.
 *
 * A format says which pages make up one spread, and for every page its
 * columns and column groups. The drawing code (PrintDraw.js) only walks this
 * description, and the logic (PrintLogic.js) only reads the keys it names, so
 * another logbook layout (FAA, EASA, ...) or switchable columns later means a
 * new or filtered definition here, not new logic. See
 * docs/developer/print.md, "Formats and columns as data".
 *
 * This file only defines functions; nothing runs at load time.
 */

/**
 * The Canadian format, as in the paper logbook and the reference printout:
 * Letter landscape, a left page (flight details and single-engine times) and a
 * right page (multi-engine, cross-country, take-offs and landings, instrument
 * and other).
 *
 * A column is { id, label, width, kind, format, align, keys, value }:
 *   kind    'text' (shows a value) or 'num' (shows and sums its keys)
 *   format  'time' (one decimal, hours) or 'int' (whole number); number columns only
 *   align   'l' or 'c'; text columns only
 *   keys    keys of the Flights columns shown; a number column shows the sum of them
 *   value   optional function (entry) returning the text of the cell, for cells
 *           that are not one Flights value (the date, Via together with Remarks)
 *   width   in points; null means the column takes an equal share of what the
 *           fixed columns leave over (see columnWidths_)
 * A number column outside every group is drawn with its label turned 90
 * degrees over the whole header (Total flight time). A text column's label is
 * wrapped over the whole header.
 *
 * A page is { side, stripLabel, totalLabels, totalsLabel, columns, groups,
 * strongLines }. `totalLabels` are the three totals rows; `totalsLabel` names
 * the column whose cell holds those labels (right-aligned) and their font size.
 *
 * A group is { title, from, count, sub } with column indexes; `sub` is an
 * optional list of { title, from, count } for a second header row (Day, Night).
 *
 * @param {string} key Format key, 'ca'.
 * @param {{headers: Object<string, string>=}=} options `headers` maps a Flights
 *     key to its current header text, used for the spare columns, which the
 *     owner may rename in the Flights tab.
 * @return {Object} { key, pageSize, layout, pages: [left, right] }
 */
function printFormat_(key, options) {
  if (key !== 'ca') throw new Error('Unknown print format: ' + key);
  const headers = (options && options.headers) || {};
  const roles = ['DUAL', 'PIC', 'CO-PILOT'];

  const text = function (id, label, width, align, keys, value) {
    return { id: id, label: label, width: width, kind: 'text', format: null, align: align, keys: keys, value: value || null };
  };
  const num = function (id, label, width, keys, format) {
    return { id: id, label: label, width: width, kind: 'num', format: format || 'time', align: 'c', keys: keys, value: null };
  };
  // Dual, PIC and Co-pilot columns for the keys of one engine type (day first, then night).
  const timeColumns = function (engine) {
    return flightTimeKeys_({ engines: [engine] }).map(function (k, i) { return num(k, roles[i % 3], 28, [k]); });
  };
  const dateValue = function (entry) { return entry.date; };

  const left = {
    side: 'left',
    stripLabel: 'LEFT',
    totalLabels: ['Page total', 'Total forwarded', 'Total to date'],
    totalsLabel: { column: 'remarks', size: 7 },
    columns: [
      text('date', 'DATE', 46, 'c', [], dateValue),
      text('aircraftType', 'MAKE / MODEL', 38, 'c', ['aircraftType']),
      text('registration', 'REGISTRATION', 46, 'c', ['registration']),
      text('pic', 'PILOT IN COMMAND', 62, 'l', ['pic']),
      text('copilot', 'CO-PILOT, STUDENT OR PASSENGER', 80, 'l', ['copilot']),
      text('from', 'FROM', 30, 'c', ['from']),
      text('to', 'TO', 30, 'c', ['to']),
      text('remarks', 'REMARKS', null, 'l', ['via', 'remarks'], function (entry) {
        return remarksWithVia_(entry.values.via, entry.values.remarks);
      }),
      text('rules', 'FLIGHT RULES', 24, 'c', ['rules']),
      num('total', 'TOTAL FLIGHT TIME', 30, ['total']),
    ].concat(timeColumns('se')),
    groups: [{
      title: 'SINGLE-ENGINE', from: 10, count: 6,
      sub: [{ title: 'DAY', from: 10, count: 3 }, { title: 'NIGHT', from: 13, count: 3 }],
    }],
  };

  const spare = function (n) { return headers['spare' + n] || 'Spare ' + n; };
  const right = {
    side: 'right',
    stripLabel: 'RIGHT',
    totalLabels: ['PAGE TOTAL', 'FORWARDED', 'TO DATE'],
    totalsLabel: { column: 'date', size: 6.2 },
    columns: [text('date', 'DATE', 44, 'c', [], dateValue)].concat(
      timeColumns('me'),
      timeColumns('xc'),
      [
        num('dayTakeoffs', 'T/O', null, ['dayTakeoffs'], 'int'),
        num('dayLandings', 'LDG', null, ['dayLandings'], 'int'),
        num('nightTakeoffs', 'T/O', null, ['nightTakeoffs'], 'int'),
        num('nightLandings', 'LDG', null, ['nightLandings'], 'int'),
        num('imc', 'ACTUAL IMC', null, ['imc']),
        num('hood', 'HOOD', null, ['hood']),
        num('sim', 'SIMULATOR', null, ['sim']),
        num('approaches', 'IFR APPROACHES', null, ['approaches'], 'int'),
        num('holds', 'HOLDING', null, ['holds'], 'int'),
        num('instructorTime', 'AS FLIGHT INSTRUCTOR', null, ['instructorTime']),
        num('dualReceived', 'DUAL RECEIVED', null, ['dualReceived']),
        num('groundTraining', 'GROUND TRAINING', null, ['groundTraining']),
        num('spare1', spare(1), null, ['spare1']),
        num('spare2', spare(2), null, ['spare2']),
        num('spare3', spare(3), null, ['spare3']),
      ]
    ),
    groups: [
      { title: 'MULTI-ENGINE', from: 1, count: 6, sub: [{ title: 'DAY', from: 1, count: 3 }, { title: 'NIGHT', from: 4, count: 3 }] },
      { title: 'CROSS-COUNTRY', from: 7, count: 6, sub: [{ title: 'DAY', from: 7, count: 3 }, { title: 'NIGHT', from: 10, count: 3 }] },
      { title: 'TAKE-OFFS / LANDINGS', from: 13, count: 4, sub: [{ title: 'DAY', from: 13, count: 2 }, { title: 'NIGHT', from: 15, count: 2 }] },
      { title: 'INSTRUMENT', from: 17, count: 5, sub: null },
      { title: 'OTHER', from: 22, count: 6, sub: null },
    ],
  };
  [left, right].forEach(function (page) { page.strongLines = strongLines_(page.columns, page.groups); });

  return {
    key: 'ca',
    pageSize: [792, 612],
    // Heights in points. Rows share what is left of the page; a row is never
    // lower than minRowHeight or higher than maxRowHeight.
    layout: { headerHeight: 70, totalsRowHeight: 15, stripHeight: 14, certHeight: 53, minRowHeight: 12, maxRowHeight: 24 },
    pages: [left, right],
  };
}

/**
 * Indexes of the vertical lines drawn strong (thicker): the edges of the
 * groups and their second-row groups, and the left edge of the first number
 * column. The outer edges of the table are always strong and not listed.
 *
 * @param {Object[]} columns Columns of a format page.
 * @param {Object[]} groups Groups of a format page.
 * @return {number[]} Sorted line indexes (line i is the left edge of column i).
 */
function strongLines_(columns, groups) {
  const lines = {};
  const firstNumber = columns.findIndex(function (c) { return c.kind === 'num'; });
  if (firstNumber >= 0) lines[firstNumber] = true;
  groups.forEach(function (g) {
    lines[g.from] = true;
    lines[g.from + g.count] = true;
    (g.sub || []).forEach(function (s) { lines[s.from] = true; lines[s.from + s.count] = true; });
  });
  return Object.keys(lines).map(Number).filter(function (i) { return i > 0 && i < columns.length; }).sort(function (a, b) { return a - b; });
}

/**
 * The format of the yearly summary spread, made from the logbook page format:
 * the same number columns and groups, but the text columns of each page (date,
 * aircraft, pilots, route, remarks, flight rules) are replaced by one wide YEAR
 * column that holds the year or "Previous logbook totals" or "Grand total".
 * The number columns share the rest of the width. So the summary adds up the
 * same keys as the flight pages and uses the same header drawing.
 *
 * @param {Object} format From printFormat_.
 * @return {Object} Like a format: { key, pageSize, layout, pages: [left, right] }.
 */
function summaryFormat_(format) {
  const pages = format.pages.map(function (page) {
    const first = page.columns.findIndex(function (c) { return c.kind === 'num'; });
    const year = { id: 'year', label: 'YEAR', width: 110, kind: 'text', format: null, align: 'l', keys: [], value: null };
    const numbers = page.columns.slice(first).map(function (c) { return Object.assign({}, c, { width: null }); });
    const columns = [year].concat(numbers);
    // The columns before the first number column became one: group indexes move left by the difference.
    const shift = first - 1;
    const groups = page.groups.map(function (g) {
      return {
        title: g.title, from: g.from - shift, count: g.count,
        sub: g.sub ? g.sub.map(function (s) { return { title: s.title, from: s.from - shift, count: s.count }; }) : null,
      };
    });
    return { side: page.side, stripLabel: page.stripLabel, columns: columns, groups: groups, strongLines: strongLines_(columns, groups) };
  });
  return { key: format.key + '-summary', pageSize: format.pageSize, layout: format.layout, pages: pages };
}
