/**
 * Text of the About tab: what this logbook is, a disclaimer that the pilot is
 * responsible, how to start, and where to read more. It is the first tab of
 * the sheet. The setup script writes it (buildAbout_ in SetupPages.js); the text
 * is plain data here so Node tests can check it (tests/about.test.js).
 *
 * This file only defines functions and plain constants; nothing runs at load time.
 */

/** Where the docs live once the project is public. */
const ABOUT_REPO_URL = 'https://github.com/maetthu-indermuehle/ca-pilot-logbook';

/** The blank template: opening it asks for a copy straight away. The newest release is always there (docs/developer/template.md). */
const ABOUT_TEMPLATE_URL = 'https://docs.google.com/spreadsheets/d/1P8rjdwit78zzFAmSXrvLV_UcXRVXbJv1daLlDciHMrs/copy';

/** The one line at the top of the Dashboard. */
const ABOUT_DASHBOARD_LINE = 'An aid only: you are responsible for your currency and your records. See the About tab.';

/**
 * The number shown before each 'step' row: it counts from 1 again after every heading, so a
 * second list of steps does not continue the first. Rows that are not steps get 0.
 *
 * @param {{kind: string}[]} rows
 * @return {number[]}
 */
function aboutStepNumbers_(rows) {
  let n = 0;
  return rows.map(function (r) {
    if (r.kind === 'heading') n = 0;
    if (r.kind !== 'step') return 0;
    n += 1;
    return n;
  });
}

/**
 * The Version block of the About tab, as lines of text. `live` is what the script in the
 * sheet is now (the custom function reads the constants every time), `setUp` is what the
 * last setup run saw. When they differ, the last line says to run the setup.
 *
 * @param {{version: string, date: string, structure: number}} live
 * @param {{version: string, structure: number, at?: string}} setUp The last setup run; empty version when unknown.
 *     `at` is when it ran, "YYYY-MM-DD HH:mm" in the spreadsheet's time zone (left out when unknown).
 * @return {string}
 */
function versionInfoText_(live, setUp) {
  const lines = [
    'Release version ' + live.version + ' (' + live.date + ')',
    'Structure version ' + live.structure,
  ];
  const known = setUp && setUp.version !== '' && !isNaN(setUp.structure);
  lines.push('Last set up with: release ' + (known ? setUp.version + ', structure ' + setUp.structure : 'unknown') + (known && setUp.at ? ', on ' + setUp.at : ''));
  if (!known || setUp.version !== live.version || setUp.structure !== live.structure) {
    lines.push('The script in this sheet is not the one the sheet was set up with. Run Logbook > Set up / upgrade sheet.');
  } else {
    lines.push('The script and the setup match.');
  }
  return lines.join('\n');
}

/**
 * The rows of the About tab, top down. `kind`: 'title', 'subtitle', 'warningTitle'
 * and 'warning' (the red box), 'warningStrong' (a bold paragraph in the box),
 * 'heading', 'text', 'step' (a numbered line), 'link' (text, then url) and
 * 'versionInfo' (the setup writes a formula that shows the live version; `text` is
 * what it shows right after a setup run).
 *
 * @param {number} version The structure version (SCHEMA_VERSION).
 * @return {{kind: string, text: string, url?: string}[]}
 */
function aboutRows_(version) {
  return [
    { kind: 'title', text: 'Canadian Pilot Logbook' },
    { kind: 'subtitle', text: 'An open source pilot logbook on Google Sheets. One row per flight, every total calculated.' },
    { kind: 'warningTitle', text: 'READ THIS FIRST: YOU ARE RESPONSIBLE' },
    { kind: 'warning', text: 'This logbook is a personal record-keeping tool. It is not approved, endorsed or reviewed by Transport Canada or any other authority, and it is no substitute for your own judgement, the advice of an instructor or examiner, or the Canadian Aviation Regulations (CARs).' },
    { kind: 'warning', text: 'The Dashboard, the currency and recency lines, the medical dates, the rating progress, the charts, the totals and the printout are calculated from what you enter and from rules the author read in the CARs. They can be wrong: a rule may be misread or out of date, a regulation may have changed, an entry may be incorrect, or the sheet or Google\'s services may fail.' },
    { kind: 'warningStrong', text: 'You, the pilot, alone are responsible for your logbook, for the accuracy of your entries, and for knowing whether you are current, medically fit and legally allowed to fly. Check the current CARs and your own records before every flight. Never rely on this sheet saying "Current".' },
    { kind: 'warning', text: 'The author and the contributors give no warranty of any kind and accept no liability for any loss, damage, violation or accident that results from using this logbook. It is provided "as is" under the MIT licence.' },
    { kind: 'heading', text: 'What this is' },
    { kind: 'text', text: 'An open source pilot logbook for Canadian pilots. The Flights tab has one row per flight, with the columns of a paper logbook and what CAR 401.08 asks for. The Dashboard shows your totals, what is current and what is about to expire. The Charts tab shows how you fly and what it costs. The logbook prints as a PDF in the classic two-page logbook layout. It is open source under the MIT licence (see the last tab).' },
    { kind: 'heading', text: 'Google\'s warning and what the script may do' },
    { kind: 'text', text: 'The first time you run the logbook, Google says "Google hasn\'t verified this app". That is expected: Google shows it for every script that has not been through its app review, including the one in your copy of this logbook. Allow it like this:' },
    { kind: 'step', text: 'Click Advanced (bottom left of the warning).' },
    { kind: 'step', text: 'Click "Go to" and the name of this logbook.' },
    { kind: 'step', text: 'Read the list of what the script may do, and click Allow.' },
    { kind: 'text', text: 'What the script does with that access: it edits this spreadsheet; it creates files in your Drive, next to the spreadsheet (backup copies, backup ZIPs, PDF printouts); it runs on a schedule only if you turn on automatic backups; and it shows dialogs. It sends nothing to anyone outside your Google account. Google words the Drive and Sheets permissions broadly ("all your spreadsheets", "all your Drive files"), because the script cannot ask for less than that. It only works on this file and the folders next to it.' },
    { kind: 'text', text: 'Every script in this logbook is open source. All of it is in the GitHub project below, so you can read it before you allow it, and compare it with the copy in your sheet (Extensions > Apps Script). You can also build the logbook yourself from the repository instead of copying the template. Then you own and control every script.' },
    { kind: 'link', text: 'The source code on GitHub (every script, open to read)', url: ABOUT_REPO_URL },
    { kind: 'link', text: 'Build it yourself (developer guide)', url: ABOUT_REPO_URL + '/blob/main/docs/developer/README.md' },
    { kind: 'heading', text: 'How to start' },
    { kind: 'step', text: 'Settings: set your main currency and your home airport.' },
    { kind: 'step', text: 'Pilot and Certifications: enter your name, date of birth, licence, ratings and medical.' },
    { kind: 'step', text: 'Flights: type your flights. IDs, capitals and new aircraft and airports fill in by themselves.' },
    { kind: 'step', text: 'Aircraft: set the class of each aircraft. The passenger currency needs it.' },
    { kind: 'step', text: 'Dashboard: read the status lines, and check them against the CARs yourself.' },
    { kind: 'heading', text: 'Where to read more' },
    { kind: 'link', text: 'Quick start (ten minutes to your first flight)', url: ABOUT_REPO_URL + '/blob/main/docs/user/quick-start.md' },
    { kind: 'link', text: 'User manual (every tab and column)', url: ABOUT_REPO_URL + '/blob/main/docs/user/manual.md' },
    { kind: 'link', text: 'Source code, updates and issues', url: ABOUT_REPO_URL },
    { kind: 'text', text: 'The licence of this logbook, what you may do with your copy, and the licences of the code it uses are on the last tab, Licence.' },
    { kind: 'heading', text: 'Version' },
    { kind: 'versionInfo', text: versionInfoText_({ version: LOGBOOK_VERSION, date: LOGBOOK_RELEASE_DATE, structure: version }, { version: LOGBOOK_VERSION, structure: version }) },
    { kind: 'text', text: 'The release version is the logbook as a whole and changes with every release. The structure version is the layout of the sheet and only changes when the layout does. After you update the script, run Logbook > Set up / upgrade sheet. It never deletes or changes your flights.' },
    { kind: 'link', text: 'What is new in each version (changelog)', url: ABOUT_REPO_URL + '/blob/main/CHANGELOG.md' },
    { kind: 'text', text: 'To move to a newer version: export a backup (Logbook > Backup > Export backup now), open the newest template, make a copy, and restore the backup in the copy (Logbook > Backup > Restore from backup...). The manual has the steps.' },
    { kind: 'link', text: 'The newest version: open the blank template and make a copy', url: ABOUT_TEMPLATE_URL },
    { kind: 'link', text: 'How to update your logbook (manual, section 2.4)', url: ABOUT_REPO_URL + '/blob/main/docs/user/manual.md#24-updating-your-copy' },
  ];
}
