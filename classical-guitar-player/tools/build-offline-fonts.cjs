// Rebuild after replacing any of the score fonts: node tools/build-offline-fonts.cjs
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const fonts = [
  ['Leland', 'Leland.otf', 'normal', '400'],
  ['Academico', 'Academico-Regular.otf', 'normal', '400'],
  ['Academico', 'Academico-Italic.otf', 'italic', '400'],
  ['Academico', 'Academico-Bold.otf', 'normal', '700'],
  ['Academico', 'Academico-BoldItalic.otf', 'italic', '700']
];
const entries = fonts.map(([family, file, style, weight]) => ({
  family, style, weight,
  data: fs.readFileSync(path.join(root, 'assets', file)).toString('base64')
}));
// Local file pages may be denied access to font URLs by browser origin rules.
fs.writeFileSync(path.join(root, 'js', 'offline-font-data.js'),
  'window.GuitarOfflineFonts=' + JSON.stringify(entries) + ';\n');
