// The Licence tab text (src/Licence.js). Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const plain = (x) => JSON.parse(JSON.stringify(x));
const root = path.join(__dirname, '..');
const squash = (text) => text.replace(/\s+/g, ' ').trim();
const rows = () => plain(get('licenceRows_')());
const all = () => rows().map((r) => r.text).join('\n');

test('Licence: the licence text is the LICENSE file of the repository', () => {
  const file = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8');
  assert.strictEqual(squash(plain(get('LICENCE_TEXT')).join(' ')), squash(file));
});

test('Licence: the pdf-lib notice is the licence file kept next to it', () => {
  const lib = plain(get('LICENCE_THIRD_PARTY')).find((l) => l.name === 'pdf-lib');
  assert.ok(lib);
  const file = fs.readFileSync(path.join(root, 'src', 'vendor', 'pdf-lib-LICENSE.md'), 'utf8');
  assert.strictEqual(squash(lib.text.join(' ')), squash(file));
});

test('Licence: every library in src/vendor has a notice, and every notice names its file and holder', () => {
  const libs = plain(get('LICENCE_THIRD_PARTY'));
  const vendored = fs.readdirSync(path.join(root, 'src', 'vendor')).filter((f) => f.endsWith('.js'));
  for (const file of vendored) assert.ok(libs.some((l) => l.file === file), `no notice for src/vendor/${file}`);
  for (const lib of libs) {
    assert.ok(vendored.includes(lib.file), `${lib.name}: ${lib.file} is not in src/vendor`);
    assert.ok(lib.name && lib.version && lib.licence && /^https:\/\//.test(lib.url) && lib.use, lib.name);
    assert.ok(lib.text.length > 0 && squash(lib.text.join(' ')).length > 200, `${lib.name}: licence text too short`);
    assert.match(lib.text.join(' '), /Copyright|\(C\)/i, `${lib.name}: no copyright line`);
  }
  // The libraries inside pdf-lib 1.17.1 that the bundle names.
  for (const name of ['pdf-lib', '@pdf-lib/standard-fonts', '@pdf-lib/upng', 'pako', 'tslib']) assert.ok(libs.some((l) => l.name === name), name);
});

test('Licence: pako carries both its MIT notice and the zlib notice', () => {
  const pako = plain(get('LICENCE_THIRD_PARTY')).find((l) => l.name === 'pako');
  const text = pako.text.join(' ');
  assert.match(text, /The MIT License/);
  assert.match(text, /The origin of this software must not be misrepresented/);
  assert.match(text, /This notice may not be removed or altered from any source distribution/);
});

test('Licence: the summary says what you may do, that it is only a summary, and where the code is', () => {
  const list = rows();
  const text = all();
  assert.match(text, /use this logbook, copy it, change it and share it/);
  assert.match(text, /also commercially/);
  assert.match(text, /keep the copyright notice and the licence text/);
  assert.match(text, /as is", with no warranty/);
  assert.match(text, /Your own flights, records and personal details in your copy are yours/);
  assert.match(text, /not legal advice\. The licence text below is what counts/);
  const summary = list.findIndex((r) => r.text === 'This is a short summary, not legal advice. The licence text below is what counts.');
  const licence = list.findIndex((r) => r.kind === 'heading' && /MIT/.test(r.text));
  assert.ok(summary > 0 && summary < licence, 'the summary comes before the licence text');
  assert.ok(list.some((r) => r.kind === 'link' && /^https:\/\/github\.com\//.test(r.url)));
});

test('Licence: the rows use known kinds, are not too long, and have no em dashes', () => {
  const known = ['title', 'heading', 'text', 'link'];
  for (const r of rows()) {
    assert.ok(known.includes(r.kind), `unknown kind ${r.kind}`);
    assert.ok(r.text.length > 0 && r.text.length <= 900, `${r.text.slice(0, 40)}: ${r.text.length} characters`);
    assert.ok(!r.text.includes(String.fromCharCode(8212)), 'em dash');
  }
  assert.strictEqual(rows()[0].kind, 'title');
});

test('Licence: the tab is the last one, built after About, and the About tab points to it', () => {
  const tabs = plain(get('TABS'));
  assert.strictEqual(tabs[tabs.length - 1].key, 'licence');
  assert.strictEqual(tabs[tabs.length - 1].name, 'Licence');
  assert.ok(tabs[tabs.length - 1].build);
  const order = plain(get('BUILD_ORDER'));
  assert.ok(order.includes('licence'));
  const about = plain(get('aboutRows_')(get('SCHEMA_VERSION'))).map((r) => r.text).join('\n');
  assert.match(about, /last tab, Licence/);
});

test('licence.js defines functions and constants only (nothing runs at load time)', () => {
  const src = fs.readFileSync(path.join(root, 'src', 'Licence.js'), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '');
  const topLevel = code.split('\n').filter((l) => /^\S/.test(l) && !/^[}\])]/.test(l) && !l.startsWith('//'));
  for (const line of topLevel) assert.match(line, /^(const |function )/, line);
});

test('Licence: the tab says the software was made with the help of AI, under the licence text, and the README says it too', () => {
  const list = rows();
  const licence = list.findIndex((r) => r.kind === 'heading' && /MIT/.test(r.text));
  const ai = list.findIndex((r) => r.kind === 'heading' && /How this software was made/.test(r.text));
  const third = list.findIndex((r) => r.kind === 'heading' && /Code that comes with the logbook/.test(r.text));
  assert.ok(licence < ai && ai < third, 'the AI notice is under the licence text and before the third-party block');
  assert.match(list[ai + 1].text, /written by the author together with AI/);
  assert.match(list[ai + 1].text, /directs the AI, wrote part of the code, reviewed part of it/);
  assert.match(list[ai + 1].text, /you are responsible for your logbook/);
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.ok(readme.includes('This software was written by the author together with AI: Claude, by Anthropic, used through Claude Code.'));
  assert.ok(get('LICENCE_AI_NOTICE').startsWith('This software was written by the author together with AI: Claude, by Anthropic, used through Claude Code.'));
});
