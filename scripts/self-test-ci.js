#!/usr/bin/env node
// Runs the self-test in a spreadsheet through the Apps Script API, the way the dialog
// (Logbook > Developer > Self-test) does it: selfTestStart, then selfTestPart for each
// part, then selfTestFinish. Each call is its own run of the script, so each part has
// its own 6-minute limit, like in the dialog.
//
// It uses clasp: the current folder needs a .clasp.json for the spreadsheet's script, and
// clasp must be signed in with an account that may run it (docs/developer/self-test-ci.md).
//
//   node scripts/self-test-ci.js            every part
//   node scripts/self-test-ci.js backup     only "Backup and restore" (and the parts it needs)
//   node scripts/self-test-ci.js setup,flights
//
// Exits with 1 when a check failed or a call did not work. When GITHUB_STEP_SUMMARY is
// set (in GitHub Actions), the report is added to the run page.
'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');

const keys = (process.argv[2] || '').split(',').map((k) => k.trim()).filter((k) => k && k !== 'everything');

/** Runs one function of the script and returns what it returned. Throws with the script's error. */
function run(name, params) {
  const out = spawnSync('clasp', ['--json', 'run', name, '-p', JSON.stringify(params)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const text = out.stdout || '';
  const start = text.indexOf('{');
  let result;
  try {
    result = JSON.parse(text.slice(start));
  } catch (err) {
    throw new Error(name + ': clasp gave no readable answer.\n' + text + (out.stderr || ''));
  }
  if (result.error) {
    const detail = (result.error.details || [])[0] || {};
    throw new Error(name + ': ' + (detail.errorMessage || result.error.message) +
      (detail.scriptStackTraceElements ? '\n' + JSON.stringify(detail.scriptStackTraceElements) : ''));
  }
  return result.response;
}

function main() {
  let state = run('selfTestStart', [keys]);
  console.log('Throwaway spreadsheet in "' + state.where + '". Parts: ' + state.parts.join(', ') + '.');
  let error = null;
  for (let i = 0; i < state.keys.length; i++) {
    const before = Date.now();
    try {
      state = run('selfTestPart', [state, i]);
    } catch (err) {
      // The dialog does the same: the part did not finish, and the finish reports it.
      error = state.parts[i] + ': ' + err.message;
      console.log('- ' + state.parts[i] + ': did not finish');
      break;
    }
    console.log('- ' + state.parts[i] + ': ' + Math.round((Date.now() - before) / 1000) + ' s, ' +
      state.passed + ' passed, ' + state.failures.length + ' failed so far');
  }
  const report = run('selfTestFinish', [state, error]);
  console.log('\n' + report);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '## Self-test\n\n```\n' + report + '\n```\n');
  }
  const ok = /^\d+ passed, 0 failed/.test(report);
  process.exit(ok ? 0 : 1);
}

try {
  main();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
