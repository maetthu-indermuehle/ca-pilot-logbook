# Changelog

Each release has a section: what is new, what changed, and whether a backup from an older version restores cleanly. The version is `MAJOR.MINOR.PATCH`. The structure version (the sheet's layout, used by the setup and the restore) is named in each section; it often stays the same between releases.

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
