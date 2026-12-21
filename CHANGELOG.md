# Changelog

Each release has a section: what is new, what changed, and whether a backup from an older version restores cleanly. The version is `MAJOR.MINOR.PATCH`. The structure version (the sheet's layout, used by the setup and the restore) is named in each section; it often stays the same between releases.

## 1.0.1 (2026-12-21)

A fix release, from the code review of 1.0.0 (issues #40 and #43). It fixes backups and four rules of the status lines on the Dashboard.

Structure version: 20.

What changed in backups:

- **Backup names and the pruning.** A backup file now carries the name of its logbook, for example "Logbook automatic backup 2026-12-19 0300 (My logbook).zip", and the spreadsheet's ID in its Drive description. The automatic pruning deletes only automatic backups that it can show are from this logbook. Backups of other logbooks in the same folder, backups you made with Export backup now, and backups made before version 1.0.1 are never deleted automatically. If you have many old ones, delete them by hand once.
- **A restore with several addresses.** Restoring a backup with two or more addresses in the address history used to stop half way, after other data was written. The restore now makes room first.
- **An incomplete backup is refused.** If a file that held entries is missing from the ZIP (for example after unpacking and zipping it again), the restore stops before it writes anything and names the file. Before, those entries were dropped with a note.
- **Blank settings stay blank.** A setting you cleared on purpose (a title line, the Costs dates) used to come back as the template's default after a restore. It now comes back blank. The main currency is the exception: a blank one is ignored.

What changed on the Dashboard (check every line against the CARs yourself):

- **Recurrent training** counts the day you passed a flight test, a flight review or recurrent training, never the day a licence was issued. If you recorded only the licence, the line says **Check data** until you add the flight test. An Instrument test or IPC does not count here: record your instrument rating flight test as a Flight test with the type Instrument rating.
- **IFR recency** counts from the day you passed the instrument rating flight test or an IPC, not the day the rating was issued. A rating without a recorded test shows **Check data**.
- **Medical.** Only your newest medical counts: a new one ends the older one, whatever its category (CAR 404.04 (5)(c)). A Category 3 medical after a Category 1 ends your commercial privileges. Two medicals on the same date: the lower category counts. A medical without a category is ignored, so enter the category.
- **Night rating, solo time.** A night flight with a name in Co-pilot / Passenger is not counted as solo time, because nobody may be carried at night before the rating. The line lists those flights. A flight with both dual and PIC time at night keeps its PIC hours as solo hours, but its take-offs and landings are left out and listed to check by hand.

For the project: the self-test works in a folder of its own and can no longer delete real backups, and it can be started from GitHub (docs/developer/self-test-ci.md).

Backups from 0.9.0, 0.10.0, 0.10.1 and 1.0.0 restore into this version.

## 1.0.0 (2026-12-19)

The first full release. The code is the same as in 0.10.1; what changes is the promise: from now on, every 1.x release restores every backup made with 1.x. Removing or renaming something a backup contains needs version 2.0.0.

Structure version: 20.

What the logbook does:

- All tabs: Flights, Aircraft, Aircraft Types, Airports, Operators, Checkouts, Expenses, Certifications, Pilot, Costs, Summary, Dashboard, Charts, Settings, Print Settings, Lists, About, Licence.
- The typing script fills in IDs, capitals, new aircraft and airports, and exchange rates.
- The Dashboard shows totals and the status of medical, 5-year recency, recurrent training, passengers, IFR, rental currency and night rating progress, with warning windows you can set. Check every line against the CARs yourself (see the About tab).
- The Charts tab: hours and costs per month, take-offs and landings for passengers.
- The PDF printout of the flight pages and the records pages, in the two-page paper logbook layout.
- Backup and restore: a ZIP of CSV files, automatic weekly or monthly backups, restore into an empty logbook, and a backup copy of the sheet before every setup and purge.
- A blank template to copy, updated in place for every release, and checked by the release workflow.
- The About tab explains Google's "unverified app" warning and what the script may do; the Licence tab has the MIT licence and the notices of the code that comes with it.

What changed since 0.10.1: nothing in the logbook. Releases are no longer marked as test releases.

Backups from 0.9.0, 0.10.0 and 0.10.1 restore into this version, and every later 1.x release keeps restoring them.

## 0.10.1 (2026-12-19)

A test release: the first one that updates the blank template automatically.

Structure version: 20.

What is new:

- **Template check:** in the blank template, the setup popup ends with a check that the template is still blank and on the new release (no entries, Settings at their defaults, the tabs in order, no protection twice). The self-test runs the same check on a fresh logbook.
- **Release workflow** (for the project, not for pilots): publishing a release updates the template on GitHub after the owner approves it, and fails if the template check finds a problem.
- A privacy page (`docs/privacy.md`).

What changed for pilots: nothing. Copies of the logbook behave as in 0.10.0.

Backups from 0.9.0 and 0.10.0 restore into this version.

## 0.10.0 (2026-12-18)

Structure version: 20.

What is new:

- **Licence tab** (the last tab): a short summary of what the licence allows, the full MIT licence text, and the licence notices of the code that comes with the logbook (pdf-lib and the libraries inside it). The pdf-lib notice did not reach copies of the sheet before.
- **About tab:** explains Google's "unverified app" warning (Advanced, Go to, Allow), what the script may do with your Google account and why, that all the code is open and can be compared with the copy in your sheet, and how to build the logbook yourself. It links to the changelog, to the newest template and to the update steps in the manual.
- An AI disclaimer under the licence (and in the README): the software was written by the author together with AI.
- Step numbers on the About tab count from 1 in each block.
- README and quick start: a "Get the logbook" section, and the same explanation of the warning.
- Manual 2.4: how to see which version you have and what is new.
- **Setup timing:** the setup popup and the self-test report show how long the setup took and where it spends its time. The setup also keeps protections that already match instead of recreating them. The sheet it produces is the same as before.

What changed: the structure version is 20 because of the new Licence tab. Run Logbook > Set up / upgrade sheet to add it.

Backups from 0.9.0 restore into this version.

## 0.9.0 (2026-12-18)

A test release: it checks the release process before anything is announced.

Structure version: 19.

What the logbook can do in this version:

- All tabs: Flights, Aircraft, Aircraft Types, Airports, Operators, Checkouts, Expenses, Certifications, Pilot, Costs, Summary, Dashboard, Charts, Settings, Print Settings, Lists, About.
- The typing script (IDs, capitals, new aircraft and airports, exchange rates).
- The Dashboard rules for medical, 5-year recency, recurrent training, passengers, IFR, rental currency and night rating progress.
- The PDF printout of the flight pages and the records pages.
- Backup and restore: export a ZIP of CSV files, automatic backups, restore into an empty logbook.
- A self-test and a purge for a fresh start.
- A blank template sheet to copy, which is updated in place for every release.
- A release version and a structure version, both shown on the About tab with the time of the last setup run. The version is also written into every backup.

Backups from earlier versions restore into this one.
