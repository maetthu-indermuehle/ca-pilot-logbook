// Loads the Apps Script files from src/ into one shared context, the same way
// Apps Script does (all files share one global scope). Only the pure parts
// (no Google services) can be called from tests.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

/**
 * @param {{pdfLib: boolean}=} options `pdfLib: true` also loads the bundled
 *     pdf-lib (src/vendor), for tests that draw PDFs.
 */
function loadAppsScript(options) {
  const dir = path.join(__dirname, '..', 'src');
  const context = vm.createContext({});
  if (options && options.pdfLib) vm.runInContext(fs.readFileSync(path.join(dir, 'vendor', 'pdf-lib.min.js'), 'utf8'), context, { filename: 'pdf-lib.min.js' });
  fs.readdirSync(dir)
    .filter((f) => f.endsWith('.js'))
    .sort()
    .forEach((f) => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), context, { filename: f }));
  // Top-level const values are not properties of the context, so read them by name.
  return (name) => vm.runInContext(name, context);
}

module.exports = { loadAppsScript };
