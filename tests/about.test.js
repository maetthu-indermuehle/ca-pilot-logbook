// The About tab text (src/About.js). Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const { loadAppsScript } = require('./load');

const get = loadAppsScript();
const plain = (x) => JSON.parse(JSON.stringify(x));
const rows = () => plain(get('aboutRows_')(19));
const all = () => rows().map((r) => r.text).join('\n');

test('About: the disclaimer comes first and says the pilot is responsible', () => {
  const list = rows();
  const kinds = list.map((r) => r.kind);
  assert.ok(kinds.indexOf('warningTitle') < kinds.indexOf('heading'), 'the disclaimer is above everything else');
  assert.match(list.find((r) => r.kind === 'warningTitle').text, /RESPONSIBLE/);
  const text = all();
  assert.match(text, /not approved, endorsed or reviewed by Transport Canada/);
  assert.match(text, /You, the pilot, alone are responsible/);
  assert.match(text, /no warranty of any kind and accept no liability/);
  assert.match(text, /Never rely on this sheet saying "Current"/);
});

test('About: the red box is one block of rows next to each other', () => {
  const kinds = rows().map((r) => r.kind);
  const inBox = kinds.map((k, i) => (k.startsWith('warning') ? i : -1)).filter((i) => i >= 0);
  assert.strictEqual(inBox[inBox.length - 1] - inBox[0] + 1, inBox.length, 'rows of the box are not next to each other');
});

test('About: known kinds, links with an address, numbered steps, the version, no em dashes', () => {
  const known = ['title', 'subtitle', 'warningTitle', 'warning', 'warningStrong', 'heading', 'text', 'step', 'link', 'versionInfo'];
  for (const r of rows()) {
    assert.ok(known.includes(r.kind), `unknown kind ${r.kind}`);
    assert.ok(r.text.length > 0);
    assert.ok(!r.text.includes(String.fromCharCode(8212)), 'em dash');
    if (r.kind === 'link') assert.match(r.url, /^https:\/\/(github\.com\/|docs\.google\.com\/spreadsheets\/d\/[\w-]+\/copy$)/);
    // The box has to fit a row of a few lines; very long paragraphs would be cut off.
    assert.ok(r.text.length <= 600, `${r.kind} text of ${r.text.length} characters is too long`);
  }
  assert.ok(rows().filter((r) => r.kind === 'step').length >= 4);
  assert.match(all(), /Structure version 19/);
});

test('About: the dashboard line points to the About tab', () => {
  assert.match(get('ABOUT_DASHBOARD_LINE'), /you are responsible/);
  assert.match(get('ABOUT_DASHBOARD_LINE'), /About tab/);
});

test('About: it is the first tab and is built', () => {
  const tabs = plain(get('TABS'));
  assert.strictEqual(tabs[0].key, 'about');
  assert.strictEqual(tabs[0].name, 'About');
  assert.ok(tabs[0].build);
  assert.ok(plain(get('BUILD_ORDER')).includes('about'));
});

test('About: the version block names both versions, and says to run the setup when they differ', () => {
  const info = get('versionInfoText_');
  const live = { version: '0.9.1', date: '2027-01-05', structure: 19 };
  const same = info(live, { version: '0.9.1', structure: 19 });
  assert.match(same, /Release version 0\.9\.1 \(2027-01-05\)/);
  assert.match(same, /Structure version 19/);
  assert.match(same, /Last set up with: release 0\.9\.1, structure 19/);
  assert.match(same, /The script and the setup match\./);
  assert.doesNotMatch(same, /Run Logbook/);
  const newerScript = info(live, { version: '0.9.0', structure: 19 });
  assert.match(newerScript, /Last set up with: release 0\.9\.0, structure 19/);
  assert.match(newerScript, /Run Logbook > Set up \/ upgrade sheet\./);
  assert.match(info(live, { version: '0.9.1', structure: 18 }), /Run Logbook/);
  assert.match(info(live, { version: '0.9.1', structure: 19, at: '2027-01-05 14:30' }), /Last set up with: release 0\.9\.1, structure 19, on 2027-01-05 14:30\n/);
  assert.doesNotMatch(info(live, { version: '', structure: NaN, at: '2027-01-05 14:30' }), /, on /);
  assert.match(info(live, { version: '', structure: NaN }), /Last set up with: release unknown[\s\S]*Run Logbook/);
});

test('About: the versionInfo row shows the current versions, and the sheet formula is written by the setup', () => {
  const row = rows().find((r) => r.kind === 'versionInfo');
  assert.ok(row);
  assert.match(row.text, new RegExp('Release version ' + get('LOGBOOK_VERSION').replace(/\./g, '\\.')));
  assert.match(row.text, /The script and the setup match\./);
});

test('About: a section explains Google\'s warning, before "How to start"', () => {
  const list = rows();
  const heading = list.findIndex((r) => r.kind === 'heading' && /Google's warning/.test(r.text));
  const start = list.findIndex((r) => r.kind === 'heading' && r.text === 'How to start');
  assert.ok(heading > 0 && heading < start, 'the warning section comes before "How to start"');
  const block = list.slice(heading, start).map((r) => r.text).join('\n');
  assert.match(block, /hasn't verified this app/);
  assert.match(block, /Advanced/);
  assert.match(block, /Allow/);
  assert.match(block, /open source/);
  assert.match(block, /build the logbook yourself/);
  assert.match(block, /sends nothing to anyone outside your Google account/);
  assert.ok(list.slice(heading, start).some((r) => r.kind === 'link' && /github\.com\/.*\/docs\/developer\/README\.md$/.test(r.url)), 'link to the developer guide');
});

test('About: steps are numbered from 1 again after each heading', () => {
  const list = rows();
  const numbers = plain(get('aboutStepNumbers_')(list));
  const steps = list.map((r, i) => (r.kind === 'step' ? numbers[i] : -1)).filter((n) => n >= 0);
  assert.deepStrictEqual(steps, [1, 2, 3, 1, 2, 3, 4, 5]);
  list.forEach((r, i) => { if (r.kind !== 'step') assert.strictEqual(numbers[i], 0); });
});

test('About: the version block links to the changelog', () => {
  const link = rows().find((r) => r.kind === 'link' && /changelog/i.test(r.text));
  assert.ok(link);
  assert.match(link.url, /\/blob\/main\/CHANGELOG\.md$/);
});

test('About: the version block links to the newest template and to the update steps, for people who never open GitHub', () => {
  const list = rows();
  const version = list.findIndex((r) => r.kind === 'heading' && r.text === 'Version');
  const block = list.slice(version);
  const template = block.find((r) => r.kind === 'link' && /newest version/i.test(r.text));
  assert.ok(template);
  assert.strictEqual(template.url, get('ABOUT_TEMPLATE_URL'));
  assert.match(template.url, /\/copy$/);
  const update = block.find((r) => r.kind === 'link' && /update your logbook/i.test(r.text));
  assert.ok(update);
  assert.match(update.url, /manual\.md#24-updating-your-copy$/);
  assert.match(block.map((r) => r.text).join('\n'), /Export backup now[\s\S]*Restore from backup/);
});

test('About: the update link points at a heading that exists in the manual', () => {
  const manual = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'docs', 'user', 'manual.md'), 'utf8');
  assert.match(manual, /^### 2\.4 Updating your copy$/m);
});

test('About: the template link is the one in the README and the template page', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const url = get('ABOUT_TEMPLATE_URL');
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8').includes(url), 'README');
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'docs', 'developer', 'template.md'), 'utf8').includes(url), 'template page');
});
