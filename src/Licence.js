/**
 * Text of the Licence tab (the last tab): a short summary of what the licence
 * of the logbook allows, the licence text, and the notices of the code that
 * comes with the logbook. The setup script writes it (buildLicence_ in
 * SetupPages.js). The text is plain data here so Node tests can check it
 * (tests/licence.test.js): the licence text must match the LICENSE file of the
 * repository, and the pdf-lib notice must match src/vendor/pdf-lib-LICENSE.md.
 *
 * The licence texts are in paragraphs (the line breaks of the original files
 * are joined, nothing else is changed), so the tab shows each paragraph in one
 * cell. When a library is added to src/vendor/, add its notice to
 * LICENCE_THIRD_PARTY (a test fails otherwise).
 *
 * This file only defines functions and plain constants; nothing runs at load time.
 */

/** The licence of the logbook: the LICENSE file of the repository, in paragraphs. */
const LICENCE_TEXT = [
  'MIT License',
  'Copyright (c) 2026 Matthias Indermuehle',
  'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
  'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
  'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
];

/**
 * Code that comes with the logbook, with its licence text in paragraphs. `file` is the
 * file in src/vendor/ that contains it. The texts are copied from the published packages
 * (the versions pdf-lib 1.17.1 depends on) and, for tslib, from the notice kept in the
 * header of pdf-lib.min.js.
 */
const LICENCE_THIRD_PARTY = [
  {
    name: 'pdf-lib',
    version: '1.17.1',
    licence: 'MIT',
    url: 'https://github.com/Hopding/pdf-lib',
    file: 'pdf-lib.min.js',
    use: 'Makes the PDF of the printout.',
    text: [
      'MIT License',
      'Copyright (c) 2019 Andrew Dillon',
      'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
      'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
      'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
    ],
  },
  {
    name: '@pdf-lib/standard-fonts',
    version: '1.0.0',
    licence: 'MIT',
    url: 'https://github.com/Hopding/standard-fonts',
    file: 'pdf-lib.min.js',
    use: 'The standard PDF fonts, included in pdf-lib.',
    text: [
      'MIT License',
      'Copyright (c) 2018 Andrew Dillon',
      'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
      'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
      'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
    ],
  },
  {
    name: '@pdf-lib/upng',
    version: '1.0.1',
    licence: 'MIT',
    url: 'https://github.com/Hopding/upng',
    file: 'pdf-lib.min.js',
    use: 'Reads PNG images, included in pdf-lib.',
    text: [
      'MIT License',
      'Copyright (c) 2017 Photopea',
      'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
      'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
      'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
    ],
  },
  {
    name: 'pako',
    version: '1.0.11',
    licence: 'MIT and Zlib',
    url: 'https://github.com/nodeca/pako',
    file: 'pdf-lib.min.js',
    use: 'Compression, included in pdf-lib.',
    text: [
      '(The MIT License)',
      'Copyright (C) 2014-2017 by Vitaly Puzrin and Andrei Tuputcyn',
      'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
      'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
      'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
    ].concat([
      'Parts of pako are a port of zlib and carry this notice:',
    ], [
      '(C) 1995-2013 Jean-loup Gailly and Mark Adler (C) 2014-2017 Vitaly Puzrin and Andrey Tupitsin',
      'This software is provided \'as-is\', without any express or implied warranty. In no event will the authors be held liable for any damages arising from the use of this software.',
      'Permission is granted to anyone to use this software for any purpose, including commercial applications, and to alter it and redistribute it freely, subject to the following restrictions:',
      '1. The origin of this software must not be misrepresented; you must not claim that you wrote the original software. If you use this software in a product, an acknowledgment in the product documentation would be appreciated but is not required. 2. Altered source versions must be plainly marked as such, and must not be misrepresented as being the original software. 3. This notice may not be removed or altered from any source distribution.',
    ]),
  },
  {
    name: 'tslib',
    version: '1.x',
    licence: 'Apache License 2.0, as stated in the notice kept in pdf-lib.min.js',
    url: 'https://github.com/Microsoft/tslib',
    file: 'pdf-lib.min.js',
    use: 'Helper code of TypeScript, included in pdf-lib.',
    text: [
      'Copyright (c) Microsoft Corporation. All rights reserved. Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0',
      'THIS CODE IS PROVIDED ON AN *AS IS* BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, EITHER EXPRESS OR IMPLIED, INCLUDING WITHOUT LIMITATION ANY IMPLIED WARRANTIES OR CONDITIONS OF TITLE, FITNESS FOR A PARTICULAR PURPOSE, MERCHANTABLITY OR NON-INFRINGEMENT.',
      'See the Apache Version 2.0 License for specific language governing permissions and limitations under the License.',
    ],
  },
];

/**
 * How the software was made. Shown under the licence text on the Licence tab, and in the README
 * (a test checks that the README has the same first sentence).
 */
const LICENCE_AI_NOTICE = 'This software was written by the author together with AI: Claude, by Anthropic, used through Claude Code. The author directs the AI, wrote part of the code, reviewed part of it, and tests it, but the code can still contain mistakes. See the disclaimer on the About tab: you are responsible for your logbook and for checking your currency.';

/** The short summary above the licence text. Each entry is one row. */
const LICENCE_SUMMARY = [
  'You may use this logbook, copy it, change it and share it, for yourself or for others, also commercially.',
  'If you share it, or a changed version of it, keep the copyright notice and the licence text below with it.',
  'It comes "as is", with no warranty of any kind. The author and the contributors are not liable for anything that happens because of it. You, the pilot, are responsible for your logbook and your currency (see the About tab).',
  'The licence covers the logbook software: the script and the sheet. Your own flights, records and personal details in your copy are yours.',
  'The code is on GitHub, where you can read it, build your own logbook from it, and suggest changes.',
];

/**
 * The rows of the Licence tab, top down (the kinds are the ones of aboutRows_:
 * 'title', 'heading', 'text', 'link').
 *
 * @return {{kind: string, text: string, url?: string}[]}
 */
function licenceRows_() {
  const rows = [
    { kind: 'title', text: 'Licence' },
    { kind: 'heading', text: 'What you may do with your copy, in short' },
  ];
  LICENCE_SUMMARY.forEach(function (text) { rows.push({ kind: 'text', text: text }); });
  rows.push({ kind: 'link', text: 'The code on GitHub', url: ABOUT_REPO_URL });
  rows.push({ kind: 'text', text: 'This is a short summary, not legal advice. The licence text below is what counts.' });

  rows.push({ kind: 'heading', text: 'The licence of this logbook (MIT)' });
  LICENCE_TEXT.forEach(function (text) { rows.push({ kind: 'text', text: text }); });

  rows.push({ kind: 'heading', text: 'How this software was made' });
  rows.push({ kind: 'text', text: LICENCE_AI_NOTICE });

  rows.push({ kind: 'heading', text: 'Code that comes with the logbook' });
  rows.push({ kind: 'text', text: 'The PDF printout uses the library pdf-lib, which is bundled into the script, and the libraries pdf-lib contains. Their licences require that these notices stay with the code.' });
  LICENCE_THIRD_PARTY.forEach(function (lib) {
    rows.push({ kind: 'text', text: lib.name + ' ' + lib.version + ' (' + lib.licence + '). ' + lib.use + ' ' + lib.url });
    lib.text.forEach(function (text) { rows.push({ kind: 'text', text: text }); });
  });
  return rows;
}
