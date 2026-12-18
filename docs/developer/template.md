# The blank template sheet

*Issue #1. Status: the first template (v1) is published.*

A pilot who doesn't want to use clasp or paste script files can copy a ready-made blank sheet with **File > Make a copy**. The copy keeps the attached script, so the whole logbook works in it. This page says how the template is made, what it must look like, and how a new version is released.

## Rules

- **The template is generated, never edited by hand.** Make a new empty spreadsheet, push `src/` to it with clasp, and run **Logbook > Set up / upgrade sheet**. That is what "sheet as code" means for the template too. The result is a pure product of this repository at one commit.
- **Never turn a real logbook into a template**, not even after deleting the rows. Copies carry version history, and the owner's own sheets hold personal data.
- **Nothing personal inside.** The template has no flights, no pilot details, no certifications, no costs, no scans or links.
- **The script is the repository's `src/`**, unchanged, at the commit named in the release notes below.
- **Owned by the project account, not a person.** The template belongs to the project's own Google account, so no personal address shows in the sheet, its sharing or its locks. Make new versions there. Never share the template with a personal account as editor: the locks list their editors, and a copy would carry that over.
- **View access, copy only.** The sharing link is "Anyone with the link can view". Nobody can edit the template, and everybody can copy it.

## Making a template (or a new version)

1. Create a new, empty Google Sheet named for example `Canadian Pilot Logbook (template vX.Y)`. Open **Extensions > Apps Script**, rename the project to `Canadian Pilot Logbook`, and copy the Script ID.
2. Point a clasp file at it (kept out of git, like the others) and push:

   ```sh
   cp clasp.example.json .clasp-template.json
   # paste the Script ID into .clasp-template.json
   clasp push --project .clasp-template.json
   ```
3. Reload the sheet, click **Logbook > Set up / upgrade sheet**, wait for the popup. Do not log any flight.
4. **Check that it is blank** (the checklist below).
5. Leave the time zone under **File > Settings** alone. Every copier sets their own (the quick start says so).
6. **Share:** Share > General access > Anyone with the link > **Viewer**. Take the link and replace the end `/edit...` with `/copy`. Opening that link asks the visitor to make a copy straight away.
7. Put that `/copy` link into the quick start (step 1), manual section 2.1 and the README, in one pull request, and note the version below.

### Blank checklist

- The tabs are all there, in the order of `TABS` in `src/Schema.js`, and **About** is the first one.
- **Flights**, **Costs**, **Expenses**, **Certifications**, **Pilot**, **Checkouts**: no entries.
- **Aircraft**, **Operators**, **Airports**, **Aircraft Types**: nothing but what the setup itself puts there (the lists of types and airports that ship with the script).
- **Settings**: only the defaults. No name, no home airport.
- **File > Version history > See version history**: only the setup's own changes. No earlier content.
- **Extensions > Apps Script**: the same files as `src/`, and no `.clasp.json` or other personal file.
- No file in the sheet's Drive folder was added by the setup (no backup copies). The setup only makes a backup when Flights has entries.

## Releasing a new version

A pilot's copy never changes by itself, and the script in it cannot be updated from outside. So a new version is a **new template sheet** (a new link), made with the steps above, and the old one stays available until you take it down.

- Each template has a version note. Keep the list here: the template name, the date, the repository commit, the structure version (`SCHEMA_VERSION`).
- The user manual (section 2.1) explains how a pilot with a copy moves to a newer version: copy the changed script files by hand, or make a copy of the new template and paste the entries over (manual section "Updating your copy").
- Release a new template when the structure version changes in a way pilots should have, not for every commit. A pilot who is a version behind keeps a working logbook; the setup only upgrades the structure.

## Releases

| Template | Date | Commit | Structure version | Link |
|---|---|---|---|---|
| Canadian Pilot Logbook template v1 | 2026-12-18 | `ffc1638` (`src/` unchanged since) | 19 | [Make a copy](https://docs.google.com/spreadsheets/d/1P8rjdwit78zzFAmSXrvLV_UcXRVXbJv1daLlDciHMrs/copy) |
