/**
 * Upgrades of existing logbooks: steps that move or reshape data when the
 * structure changes. Each one recognises the old shape by itself (it does not
 * read the structure version), so it is safe to run on any copy and does
 * nothing once the data is in the new shape. runSetup_ (Setup.js) calls them;
 * the backup copy is made before. Every step says in the popup what it did.
 */

/**
 * Structure version 14: the aviation language proficiency records moved from a
 * section of the Pilot tab to the Certifications tab (kind "Language
 * proficiency"), where there can be any number of them, from any country. The
 * rows of the old section are copied there once, and the section is removed.
 * The old section is recognised by its marker in the hidden column A.
 */
function migrateLanguageProficiency_(ss, sheets, maps, log) {
  const pilot = sheets.pilot;
  const markers = pilotMarkers_(pilot);
  const top = markers.indexOf('#languages') + 1;
  if (!top) return;
  const header = top + 1;
  const end = pilotSectionEnd_(markers, header, pilot.getMaxRows());
  const rows = end > header ? pilot.getRange(header + 1, 2, end - header, 5).getValues() : [];
  const entries = languageRowsToCertifications_(rows);

  if (entries.length) {
    const certs = sheets.certifications;
    const map = maps.certifications;
    const kinds = certs.getRange(2, map.kind, certs.getMaxRows() - 1, 1).getValues();
    let last = 1;
    kinds.forEach(function (r, i) { if (r[0] !== '') last = i + 2; });
    if (certs.getMaxRows() < last + entries.length) certs.insertRowsAfter(certs.getMaxRows(), last + entries.length - certs.getMaxRows());
    entries.forEach(function (entry, i) {
      Object.keys(entry).forEach(function (k) {
        if (entry[k] !== '' && map[k]) certs.getRange(last + 1 + i, map[k]).setValue(entry[k]);
      });
    });
  }
  pilot.deleteRows(top, end - top + 1);
  ss.getNamedRanges().filter(function (n) { return n.getName() === PILOT_RANGE_PREFIX + 'languages'; })
    .forEach(function (n) { n.remove(); });
  log.push('Pilot: the language proficiency section moved to the Certifications tab (' + entries.length + ' entries copied).');
}

/**
 * Structure version 12: the address history got a Country column after the
 * postal code. Position-based columns, so phone numbers and email, which
 * used to start there, are moved one column to the right. Runs once: the
 * old layout is recognised by "Home phone" being where Country is now.
 */
function migrateAddressCountry_(sheet, header, end, log) {
  if (sheet.getRange(header, 7).getValue() !== 'Home phone') return;
  const rows = end - header;
  const moved = sheet.getRange(header + 1, 7, rows, 4).getValues(); // home phone, business phone, cell phone, email
  sheet.getRange(header + 1, 7, rows, 5).clearContent();
  sheet.getRange(header + 1, 8, rows, 4).setValues(moved);
  log.push('Pilot: Country column added to the address history (phone numbers and email moved one column to the right).');
}

/**
 * Structure version 10: Total (flight time) in Flights became a calculated
 * column, the sum of the SE and ME time columns. Typed Total values would
 * block its formula, so they are removed once (the setup has made a backup
 * first). The header cell has the formula from then on, which tells this
 * step it has already run. Rows where the typed Total differed from the sum
 * of the time columns are listed, because their time is gone from the total.
 */
function migrateTotalColumn_(sheet, map, fresh, log) {
  if (fresh || !map.total || sheet.getRange(1, map.total).getFormula() !== '') return;
  const rows = sheet.getMaxRows() - 1;
  if (rows < 1) return;
  const data = sheet.getRange(2, 1, rows, sheet.getMaxColumns()).getValues();
  const timeKeys = flightTimeKeys_();
  let removed = 0;
  const different = [];
  data.forEach(function (row, i) {
    const typed = row[map.total - 1];
    if (typed === '') return;
    removed++;
    const split = timeKeys.reduce(function (s, k) { return s + (typeof row[map[k] - 1] === 'number' ? row[map[k] - 1] : 0); }, 0);
    if (!(typeof typed === 'number') || Math.abs(typed - split) > 0.001) different.push(i + 2);
  });
  if (removed === 0) return;
  sheet.getRange(2, map.total, rows, 1).clearContent();
  log.push('Flights: Total is now calculated from the time columns. ' + removed + ' typed Total values were removed.');
  if (different.length) {
    log.push('Flights: in these rows the typed Total differed from the sum of the time columns, so enter the time in the Dual, PIC and Co-pilot columns: ' +
      different.slice(0, 20).join(', ') + (different.length > 20 ? ', ...' : '') + '.');
  }
}
