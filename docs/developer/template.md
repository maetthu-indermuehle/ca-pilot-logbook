# The blank template sheet

*Issue #1. Status: the first template (v1) is published.*

A pilot who doesn't want to use clasp or paste script files can copy a ready-made blank sheet with **File > Make a copy**. The copy keeps the attached script, so the whole logbook works in it. This page says how the template is made, what it must look like, and how a new version is released.

## Rules

- **The template is generated, never edited by hand.** Make a new empty spreadsheet, push `src/` to it with clasp, and run **Logbook > Set up / upgrade sheet**. That is what "sheet as code" means for the template too. The result is a pure product of this repository at one commit.
- **Never turn a real logbook into a template**, not even after deleting the rows. Copies carry version history, and the owner's own sheets hold personal data.
- **Nothing personal inside.** The template has no flights, no pilot details, no certifications, no costs, no scans or links.
- **The script is the repository's `src/`**, unchanged, at the release tag (the workflow pushes exactly the tagged code).
- **Owned by the project account, not a person.** The template belongs to the project's own Google account, so no personal address shows in the sheet, its sharing or its locks. Make new versions there. Never share the template with a personal account as editor: the locks list their editors, and a copy would carry that over.
- **The link is in the sheet too.** The About tab links to the newest template (`ABOUT_TEMPLATE_URL` in `src/About.js`), and a test checks that this is the same link as in the README and on this page. If the template is ever replaced by a new sheet, change all three in one pull request.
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
7. Put that `/copy` link into the quick start (step 1), manual section 2.1 and the README, in one pull request.

### Blank checklist

Most of this is checked by code: in the template, the setup popup ends with a **Template check** (`templateProblems_` in `src/Template.js`): the release and structure version in the file, the tabs and their order, no entries in the tables, the Pilot tab and the Summary, the Settings and Print Settings at their defaults, and no protection twice or from someone else. The self-test runs the same check on a freshly set up spreadsheet. Version history and sharing can't be read from code.

- The tabs are all there, in the order of `TABS` in `src/Schema.js`, **About** is the first one and **Licence** the last.
- **Flights**, **Costs**, **Expenses**, **Certifications**, **Pilot**, **Checkouts**: no entries.
- **Aircraft**, **Operators**, **Airports**, **Aircraft Types**: nothing but what the setup itself puts there (the lists of types and airports that ship with the script).
- **Settings**: only the defaults. No name, no home airport.
- **File > Version history > See version history**: only the setup's own changes. No earlier content.
- **Extensions > Apps Script**: the same files as `src/`, and no `.clasp.json` or other personal file.
- No file in the sheet's Drive folder was added by the setup (no backup copies). The setup only makes a backup when Flights has entries.

## One-time setup for the release workflow (issue #20)

The release workflow ([developer guide, section 9.1](README.md#91-releasing)) pushes the code to the template and runs the setup there with the Apps Script API (`clasp run`). It needs the items below, once. All of it works in the browser and in Google Cloud Shell. **Never paste the token file anywhere except the GitHub secret** (not into an issue, a chat or the repository).

**A. Google Cloud project (signed in as the project account).**

1. Open the [Google Cloud console](https://console.cloud.google.com/), create a project (for example `pilot-logbook-release`), and note its **project number** (Dashboard, "Project info").
2. **APIs & Services > Library**: enable the **Google Apps Script API**. Also turn on **Google Apps Script API** at [script.google.com/home/usersettings](https://script.google.com/home/usersettings).
3. **APIs & Services > OAuth consent screen** (Google Auth platform): user type **External**, app name for example `Logbook release`, and the project account as support and developer contact. Then set the publishing status to **In production** (button "Publish app"). While it is in "Testing", the token expires after 7 days. Google shows the "unverified" warning when you sign in: that is expected, you are the only user.
4. **Credentials > Create credentials > OAuth client ID**, type **Desktop app**. Download the JSON file and upload it to Cloud Shell (next step) as `client.json`.

**B. Link the template's script to that project.** Open the template, **Extensions > Apps Script > Project Settings > Google Cloud Platform (GCP) Project > Change project**, paste the project number. (The project must belong to the same account.)

**C. Sign in with clasp in Cloud Shell** (the Cloud Shell icon in the console, signed in as the project account):

```sh
npm install -g @google/clasp
clasp login --creds client.json --no-localhost --extra-scopes \
  https://www.googleapis.com/auth/spreadsheets,https://www.googleapis.com/auth/drive,https://www.googleapis.com/auth/script.scriptapp,https://www.googleapis.com/auth/script.container.ui
```

Open the link it prints in the browser (signed in as the project account), allow everything, and paste the address of the page it ends on (it may show an error page: that address is what clasp needs) back into Cloud Shell. The result is the file `~/.clasprc.json`. The four scopes are the ones the script uses (Sheets, Drive, triggers and menus); `clasp run` only works if the token has every scope the script needs. If the test run says a scope is missing, note the message: the scope is added to the list and the login repeated.

**D. GitHub.** In the repository settings:

1. **Environments > New environment** `template`. No required reviewer (see issue #34 for why, and for an approval that would be worth having). Under "Deployment branches and tags" choose **Selected branches and tags** and add the tag rule `v*` and the branch rule `main` (so a run can also be started by hand from `main`).
2. In that environment add the **secret** `CLASPRC_JSON` (the whole content of `~/.clasprc.json`, from `cat ~/.clasprc.json` in Cloud Shell) and the **variables** `TEMPLATE_SCRIPT_ID` (the script ID in your local `.clasp-template.json`) and `TEMPLATE_DEPLOYMENT_ID` (the ID of the API deployment, see E).
3. **Settings > Rules > Rulesets > New tag ruleset**, target `v*`, enforcement **Active**, rule **Restrict creations**, with the repository admin role in the bypass list. Only you can then create a release tag, and only a release tag can use the environment.

**E. API deployment.** In Cloud Shell, with a clone of the repository and a `.clasp.json` with the script ID (`rootDir` `src`), enable the **Google Drive API** and the **Google Sheets API** for the Cloud project in the console, add `"executionApi": {"access": "MYSELF"}` to `src/appsscript.json` in that clone only, and run `clasp push --force`, `clasp create-version "first"` and `clasp create-deployment --description "API"`. The ID it prints (`AKfycb...`) is `TEMPLATE_DEPLOYMENT_ID`. Check with `clasp run setupFromApi --nondev`: it should print `ok: true` and `problems: []`.

**F. Renewing.** The token stops working after about 6 months without use, or when the account's password is changed or access is revoked. Then repeat C and replace the secret.

## Releasing a new version (in place)

A pilot's copy never changes by itself, and the script in it cannot be updated from outside. The template, though, is **updated in place**: the same sheet and the same link get every new release, so the link in the README, the quick start and the manual never changes. Copies that are already made are not affected. How a pilot with a copy moves to a newer version: manual section 2.4.

The full release procedure (version, changelog, tag, GitHub release) is in the [developer guide, section 9.1](README.md#91-releasing). The template part runs on GitHub: publishing the release starts the workflow [`release-template.yml`](../../.github/workflows/release-template.yml). It needs the one-time setup above.

1. The workflow runs the tests and the personal-data check on the tagged code and checks that the tag, `LOGBOOK_VERSION` and the changelog agree.
2. It pushes `src/` to the template (plus `executionApi` in the manifest), makes a version and moves the API deployment to it.
3. It runs the setup in the template with `clasp run setupFromApi --nondev` and fails unless the template check says `ok: true` and `problems: []`. The setup rebuilds the About tab with the new version.
4. It adds "Template updated to vX.Y.Z" to the release notes, and writes a summary on the run page: the result of the template check, the commits and the files changed in `src/` since the previous release.

If it fails, read the run's log. Fix the cause, and start the workflow again by hand (**Actions > Update the template > Run workflow**, from `main`, with the tag). Two checks stay manual and optional: the sharing is still "Anyone with the link can view" with no other account added, and a copy made from the link works.

Release a new template version for every release, also for fixes: the template has to be the newest working logbook. A pilot who is a version behind keeps a working logbook; the setup only upgrades the structure.

## Releases

The template link (always the newest release): [Make a copy](https://docs.google.com/spreadsheets/d/1P8rjdwit78zzFAmSXrvLV_UcXRVXbJv1daLlDciHMrs/copy). What each release brings is in the [changelog](../../CHANGELOG.md) and on the [releases page](https://github.com/maetthu-indermuehle/ca-pilot-logbook/releases). Every release is put into the template; the releases page lists them all.
