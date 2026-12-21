# Self-test in Google, from GitHub

The self-test (**Logbook > Developer > Self-test**, see [sheet-setup.md](sheet-setup.md)) checks the parts that only run in Google: the setup, the typing script, backups and restores, printing. Normally someone opens the dialog and waits. The workflow [`self-test.yml`](../../.github/workflows/self-test.yml) runs the same parts from GitHub, so a branch can be checked in Google without anyone at the computer.

## What it does

It is started for one branch, in one of two ways:

- **Push a branch named `selftest/<parts>`**, for example `git push origin my-branch:selftest/backup`. The part list sits in the branch name (`selftest/setup,flights`, `selftest/everything`); anything after a second slash is ignored, so `selftest/backup/my-change` works too. GitHub uses the workflow file of the pushed branch, so this works before the file is on `main`. Delete the branch afterwards.
- **Actions > Self-test in Google > Run workflow**, or `gh workflow run self-test.yml --ref my-branch -f parts=backup`. GitHub offers this only once the workflow file is on the default branch (`main`).

1. It runs the Node tests and the personal-data check.
2. It pushes the branch's `src/` to a separate **CI spreadsheet** (plus `executionApi` in the manifest, like the template workflow). Never to the template, never to a real logbook.
3. [`scripts/self-test-ci.js`](../../scripts/self-test-ci.js) calls `selfTestStart`, then `selfTestPart` for each part, then `selfTestFinish` with `clasp run`, exactly like the dialog. Each call is its own run of the script with its own 6-minute limit.
4. The report goes into the log and onto the run page. The run fails when a check fails.

The self-test works in a throwaway spreadsheet in a folder of its own next to the CI spreadsheet, and moves both to the trash when everything passes (on a failure they are kept for checking, in the CI account's Drive).

`parts` takes the keys from `selfTestParts_` in `src/SelfTest.js`: `setup`, `flights`, `records`, `dashboard`, `rerun`, `printBuild`, `printFile`, `backup`, `purge`, comma separated, or `everything`. The parts a part needs are added by themselves.

The script also works from a computer: with a `.clasp.json` for the CI spreadsheet and clasp signed in as its owner, run `node scripts/self-test-ci.js backup`.

## One-time setup

It reuses the Cloud project and the sign-in of the template workflow ([template.md](template.md), "One-time setup"). The self-test needs no scope beyond the four listed there.

1. **CI spreadsheet.** Signed in as the template account, make a copy of the template and name it `ca-pilot-logbook CI self-test`. Put it in a folder of its own (for example `ca-pilot-logbook CI`), because the self-test makes its throwaway folders next to it. Do not share it.
2. **Link it to the Cloud project.** In the copy: **Extensions > Apps Script > Project Settings > Google Cloud Platform (GCP) Project > Change project**, and paste the project number of the template's Cloud project. Note the **Script ID** on the same page.
3. **API deployment.** In Cloud Shell (signed in as the template account), in the clone used for the template: set `.clasp.json` to the CI script ID (`rootDir` `src`), add `"executionApi": {"access": "MYSELF"}` to `src/appsscript.json` in that clone only, and run `clasp push --force`, then `clasp create-deployment --description "API"`. The workflow runs the newest pushed code (the Apps Script API's development mode), so this deployment never needs to be moved. Put `.clasp.json` back to the template afterwards.
4. **GitHub.** **Settings > Environments > New environment** `selftest`. Add the **secret** `CLASPRC_JSON` (the same content as in the environment `template`) and the **variable** `SELFTEST_SCRIPT_ID` (the CI script ID). Deployment branches: **No restriction**, because the point is to test branches before they are merged.
5. **Check.** Run the workflow on `develop` with `parts` `setup`. It should end with "N passed, 0 failed". Look at the first line of the log, "Throwaway spreadsheet in ...": it should name the folder of the CI spreadsheet. If it says "My Drive", the script does not see its own spreadsheet through the API (`getActiveSpreadsheet` is null there); the test still works, but tell the maintainer.

**About the token [Decided 2026-12-21].** The secret signs in as the template account, and the environment allows every branch. Anyone who can start a workflow (people with write access to the repository; never a pull request from a fork) can run code from a branch with it. That is the same trust as pushing to the template with clasp by hand, and the owner accepted it: everyone else works from a fork. If this ever becomes too wide, use a separate Google account for the CI spreadsheet instead: it needs to be added to the Cloud project (IAM, role Editor), its own clasp sign-in (step C of the template setup, signed in as that account) and its own secret in `selftest`.

## When it fails

- **"Requested entity was not found" or "NOT_FOUND"**: the CI script is not linked to the Cloud project (step 2), or has no API deployment (step 3).
- **"The caller does not have permission"** or a missing scope: the token is not from the CI spreadsheet's owner, or lacks a scope. See step C of the template setup.
- **A part "did not finish"**: it ran into the 6-minute limit or an error outside the checks. The report says which part; the throwaway spreadsheet is kept.
