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

/** The one line at the top of the Dashboard. */
const ABOUT_DASHBOARD_LINE = 'An aid only: you are responsible for your currency and your records. See the About tab.';

/**
 * The rows of the About tab, top down. `kind`: 'title', 'subtitle', 'warningTitle'
 * and 'warning' (the red box), 'warningStrong' (a bold paragraph in the box),
 * 'heading', 'text', 'step' (a numbered line) and 'link' (text, then url).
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
    { kind: 'text', text: 'An open source pilot logbook for Canadian pilots. The Flights tab has one row per flight, with the columns of a paper logbook and what CAR 401.08 asks for. The Dashboard shows your totals, what is current and what is about to expire. The Charts tab shows how you fly and what it costs. The logbook prints as a PDF in the classic two-page logbook layout.' },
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
    { kind: 'heading', text: 'Version' },
    { kind: 'text', text: 'Structure version ' + version + '. After you update the script, run Logbook > Set up / upgrade sheet. It never deletes or changes your flights.' },
  ];
}
