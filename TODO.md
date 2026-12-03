# TODO

## Publishing

The repo is public (2026-12). What is left:

1. **Blank template sheet.** Generate it with the setup script on a new, empty sheet (never copy a real logbook), check that the `Pilot`, `Certifications`, `Flights`, `Costs` and `Expenses` tabs are empty and the `Operators` and `Checkouts` tabs only have placeholder data, and share it as "make a copy". Then add the link to the quick start (step 1) and manual section 2.1, and to the README.
2. **Keep it clean.** Never commit personal data (see `CLAUDE.md`). Before a release, search the tree for names, emails, phone numbers, real registrations and local paths.

## Later: documentation

* **CSV import** is on ice; part 1 of the manual already holds the rules for an LLM-driven import.

## Later: features

* **More printout.** The flight pages print (see `docs/developer/print.md`). Later: A4 paper, and other formats (FAA, EASA) and switchable columns.
* **More charts.** The Charts tab has hours per month, costs per month and the passenger counts. Ideas not built: cumulative hours over time with goals (night rating, 100 hours), and a monthly split of dual and solo, day and night. Settings for the number of months (now fixed at 24).
* **Better error messages.** When the setup or the typing script stops, say which step, tab and cell failed, in plain words, and what to do next (for example "The setup stopped while copying the language rows to Certifications, row 6: run it again"), instead of Google's raw message such as "The data that you entered in cell A6 violates the data validation rules".
* **Status lines per aircraft category.** The Dashboard rules are written for aeroplanes: recurrent training, 5-year recency, medical and passengers don't separate helicopter from aeroplane, and the aircraft class list has only the four aeroplane classes. For a pilot with a helicopter licence (a separate licence per category, CAR 404.10), add per-category lines that only appear for categories held. Check the category rules in CAR 401.05 first. Also confirm the exact class names (CAR 401.06 and 401.39) and the medical category standards (404.04 to 404.06, 404.11), which were not read.
* **Progress for more ratings.** The setting "Rating I am working towards" only offers None and Night rating. For each further rating (instrument, VFR over-the-top, perhaps CPL), first check the experience requirements in Standard 421 as was done for the night rating (see `docs/developer/regulations.md`), then add its requirement list and tests in `src/Status.js` and the rating to the `workingRatings` list in `src/Schema.js`.
* **Operator per flight.** Flights find their operator through the registration's Operator in `Aircraft`. If an aircraft changes operator and you update that cell, all its old flights count for the new operator in the rental currency lines (the old operator's line loses them). Rare, so for now it is only a note in the manual (sections 9 and 10). Decided design when it gets built (2026-12-03):
  1. A new visible, grey, protected Flights column "Operator at the time" at the very end, after Check, so no column letter shifts. Not hidden, so it can be seen and overwritten. Structure version bump.
  2. A frozen-at-entry column alone is not enough, because the operator is usually still empty when a flight is entered (the Aircraft row is created by the first flight, and Operator is filled in later). So: a new flight gets the aircraft's operator if it has one; setting the Operator of an aircraft in the Aircraft tab fills it into that aircraft's flights that have none yet and never overwrites a filled one; changing a flight's registration takes the new aircraft's operator; typing over it is allowed (and adds a new name to the Operators tab).
  3. A one-time fill in the upgrade (only when the column is new): existing flights get their aircraft's current operator where empty. Later setup runs don't touch it.
  4. `rentalLines_` uses the flight's operator and falls back to the aircraft's current operator when the cell is empty.
  5. Tests for the rule, the typing script and the upgrade, a self-test with an aircraft that changes operator, a manual row in the Flights table, and a line in the import rules (an import through the API has to fill the column too).

## Later: simple shareable version

* Publish a simplified version of the sheet that needs no clasp or Apps Script setup: share a link, and people make their own copy (File > Make a copy). It may have less functionality than the full version. That's fine, and we don't design around this requirement.