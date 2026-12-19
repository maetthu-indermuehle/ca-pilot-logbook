# Flyer and demo logbook

The flyer for instructors and flight schools is issue #32. Its pictures come from a demo logbook with made-up data, never from a real logbook.

## Flyer

[flyer.pdf](flyer.pdf) is one letter page, printed on both sides. The front says what the logbook is and does, the back is a short quick start with a QR code to the blank template. It carries no version number, so it stays valid across releases.

- `flyer.html` is the source: plain HTML and CSS with the system font, no web fonts, no scripts. The icons and the flight path are drawn in the file, so there is no third-party artwork. The navy header and footer run to the page edge; most office printers leave a thin white border there, which is fine.
- `images/dashboard-status.png` is the status part of the Dashboard of the demo logbook, `images/printout.png` the first printed logbook page of it. Both are cropped screenshots, made with `sips` on a Mac.
- `images/qr-template.svg` is the QR code to the template link, `images/qr-demo.svg` the one to the demo logbook (see below). Both were made once with `npx qrcode -t svg -q 1 -o images/<name>.svg "<link>" < /dev/null`, which adds no dependency to the project. Without `< /dev/null` the tool can wait for input forever when it runs without a terminal. The template link never changes, because the template is updated in place, and the demo link stays the same as long as the demo sheet is kept.

To build the PDF after a change, on a Mac with Google Chrome, in this folder:

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --no-pdf-header-footer --print-to-pdf=flyer.pdf flyer.html
```

Then open `flyer.pdf` and check that it has exactly two pages and that nothing is cut off at the bottom. Commit the source and the PDF together.

## Demo logbook

`demo/logbook-demo-backup.zip` is a backup of an invented pilot (Alex Example) who learned to fly at an invented club, passed the private pilot licence flight test in August 2026 and now works towards the night rating: 25 flights, the aircraft, the airports, the certifications, a few expenses. The pilot, the instructor, the examiner, the club, the registrations and all numbers are made up.

The flyer links to a view-only demo logbook: [the demo sheet](https://docs.google.com/spreadsheets/d/1mKIrp9p7qPsuWVt0nbXgD9Lwl_cxP2VMN1tLf2OCFc8/edit), owned by the same project account as the template and shared as "Anyone with the link, Viewer". It is a copy of the template with this backup restored. It is not updated by the release workflow, and its Dashboard counts from today, so its status lines turn red over time. To refresh it, regenerate the backup with later dates, restore it into a fresh copy of the template, and replace the demo sheet's content (or point the QR code to the new sheet).

To get your own demo logbook: make a copy of the [blank template](https://docs.google.com/spreadsheets/d/1P8rjdwit78zzFAmSXrvLV_UcXRVXbJv1daLlDciHMrs/copy), run **Logbook > Backup > Restore from backup...** in it and choose the ZIP.

The ZIP is made by `node scripts/make-demo-backup.js` (no packages needed). After a change of the structure version, run it again and commit the new ZIP: `tests/demo-backup.test.js` checks that the demo backup restores with the current code and has the current structure version.
