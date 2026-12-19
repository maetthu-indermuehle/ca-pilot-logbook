# Changelog

Each release has a section: what is new, what changed, and whether a backup from an older version restores cleanly. The version is `MAJOR.MINOR.PATCH`. The structure version (the sheet's layout, used by the setup and the restore) is named in each section; it often stays the same between releases.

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
