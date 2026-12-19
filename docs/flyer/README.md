# Flyer and demo logbook

The flyer for instructors and flight schools is issue #32. Its pictures come from a demo logbook with made-up data, never from a real logbook.

## Demo logbook

`demo/logbook-demo-backup.zip` is a backup of an invented pilot (Alex Example) who learned to fly at an invented club, passed the private pilot licence flight test in August 2026 and now works towards the night rating: 26 flights, the aircraft, the airports, the certifications, a few expenses. The pilot, the instructor, the examiner, the club, the registrations and all numbers are made up.

To get the demo logbook: make a copy of the [blank template](https://docs.google.com/spreadsheets/d/1P8rjdwit78zzFAmSXrvLV_UcXRVXbJv1daLlDciHMrs/copy), run **Logbook > Backup > Restore from backup...** in it and choose the ZIP.

The ZIP is made by `node scripts/make-demo-backup.js` (no packages needed). After a change of the structure version, run it again and commit the new ZIP: `tests/demo-backup.test.js` checks that the demo backup restores with the current code and has the current structure version.
