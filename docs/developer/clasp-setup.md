# Developer Setup with clasp

*Draft v0.1, 2026-11-29.*

The Apps Script code lives in `src/` in this repo. [clasp](https://github.com/google/clasp) is Google's command line tool that copies it into the script of a Google Sheet. The repo is always the source of truth.

## Two sheets

| Sheet | Purpose | clasp project file |
|---|---|---|
| Test sheet | A throwaway sheet. Every change is pushed and tried here first. | `.clasp.json` (the default) |
| Live sheet | The real logbook with real data. Only gets code that worked on the test sheet. | `.clasp-live.json` |

Both project files are ignored by git, because they point to the owner's own sheets. `clasp.example.json` shows the format.

Because `.clasp.json` points to the test sheet, a plain `clasp push` can never reach the live sheet by accident.

## One-time setup

1. **Install clasp** (needs Node.js 20 or newer):

   ```sh
   npm install -g @google/clasp
   ```

2. **Enable the Apps Script API** for your Google account: open <https://script.google.com/home/usersettings> and switch "Google Apps Script API" on.

3. **Log in.** This opens a browser window where you allow clasp to access your Apps Script projects:

   ```sh
   clasp login
   ```

   The login is stored in `~/.clasprc.json` in your home folder, outside the repo.

4. **Create the test sheet.** In Google Drive, create a new Google Sheet, for example "ca-pilot-logbook TEST". Open **Extensions > Apps Script**. Click **Untitled project** at the top left and rename it, for example to "ca-pilot-logbook TEST" (Google shows this name in the permission prompts; clasp can't rename it). Then open **Project Settings** (gear icon) and copy the **Script ID**.

5. **Connect the repo to the test sheet:**

   ```sh
   cp clasp.example.json .clasp.json
   ```

   Then replace `PASTE-THE-SCRIPT-ID-HERE` in `.clasp.json` with the Script ID.

6. **Push and try it:**

   ```sh
   clasp push
   ```

   On the first push to a new sheet, clasp asks whether to overwrite the sheet's default manifest. Answer yes, or use `clasp push --force`. That is safe, because a new sheet only has Google's empty `Code.gs`.

   Reload the sheet. A **Logbook** menu appears. The first time you use it, Google asks you to authorize the script.

## Live sheet

Only after the test sheet works. Same steps 4 and 5, but with the live sheet (name its script project "ca-pilot-logbook") and a file called `.clasp-live.json`:

```sh
cp clasp.example.json .clasp-live.json
# paste the live sheet's Script ID into .clasp-live.json
clasp push --project .clasp-live.json
```

## Things to know

- `clasp push` **replaces all script files** in the sheet with the files in `src/`. Don't edit code in the online script editor; those changes get overwritten on the next push.
- Pushing code changes nothing in the sheet itself. The structure only changes when you run **Logbook > Set up / upgrade sheet**.
- `clasp open-script` opens the script editor of the current project in the browser.
