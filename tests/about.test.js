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
  const known = ['title', 'subtitle', 'warningTitle', 'warning', 'warningStrong', 'heading', 'text', 'step', 'link'];
  for (const r of rows()) {
    assert.ok(known.includes(r.kind), `unknown kind ${r.kind}`);
    assert.ok(r.text.length > 0);
    assert.ok(!r.text.includes(String.fromCharCode(8212)), 'em dash');
    if (r.kind === 'link') assert.match(r.url, /^https:\/\/github\.com\//);
    // The box has to fit a row of a few lines; very long paragraphs would be cut off.
    assert.ok(r.text.length <= 600, `${r.kind} text of ${r.text.length} characters is too long`);
  }
  assert.ok(rows().filter((r) => r.kind === 'step').length >= 4);
  assert.match(all(), /Structure version 19\./);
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
