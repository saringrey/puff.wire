const fs = require('fs'), path = require('path'), asar = require('../../peak-desktop/node_modules/@electron/asar');
const dir = __dirname, base = path.join(dir, 'baseline'), stage = path.join(dir, 'stage');
fs.rmSync(stage, { recursive: true, force: true });
fs.cpSync(base, stage, { recursive: true });
const rep = (s, from, to, count) => {
  const n = s.split(from).length - 1;
  if (n !== count) throw Error(`expected ${count} occurrences of ${JSON.stringify(from)}, found ${n}`);
  return s.split(from).join(to);
};
const patch = (file, pairs) => {
  const p = path.join(stage, file);
  let s = fs.readFileSync(p, 'utf8');
  for (const [from, to, count] of pairs) s = rep(s, from, to, count);
  fs.writeFileSync(p, s);
};
// Every dotted occurrence in the renderer is display copy or the brand constant;
// internal ids (greywire-intro, peak.* keys, greywire:* events) stay untouched.
patch('dist/assets/index-motion-a4d6bf46fd.js', [['grey.wire', 'puff.wire', 17]]);
patch('dist/assets/index-motion-c99ee46ffd.css', [['grey.wire ui-clean layer', 'puff.wire ui-clean layer', 1]]);
patch('dist/index.html', [['<title>grey.wire</title>', '<title>puff.wire</title>', 1]]);
patch('package.json', [['"name": "greywire"', '"name": "puffwire"', 1], ['"productName": "grey.wire"', '"productName": "puff.wire"', 1]]);
patch('dist-electron/main.js', [
  ["tray.setToolTip('grey.wire');", "tray.setToolTip('puff.wire');", 1],
  ["{ label: 'Open grey.wire',", "{ label: 'Open puff.wire',", 1],
  ['// Renamed from "Peak Desktop", then "greyWIRE": keep using the oldest data folder that exists so saved',
   '// Renamed from "Peak Desktop", "greyWIRE" and "grey.wire": keep using the oldest data folder that exists so saved', 1],
  ["'greywire-art'", "'puffwire-art'", 1],
]);
patch('dist-electron/firmwareUpdater.js', [['grey.wire', 'puff.wire', 3]]);
// Dormant build variants ship in the archive; keep them brand-consistent too.
const walk = (rel = '') => fs.readdirSync(path.join(stage, rel), { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(path.join(rel, e.name)) : [path.join(rel, e.name)]);
let swept = 0;
const pinned = ['dist/assets/index-motion-a4d6bf46fd.js', 'dist/assets/index-motion-c99ee46ffd.css', 'dist/index.html', 'package.json', 'dist-electron/main.js', 'dist-electron/firmwareUpdater.js'];
for (const f of walk()) {
  if (pinned.includes(f) || !/\.(js|css|html|json)$/.test(f)) continue;
  const p = path.join(stage, f), s = fs.readFileSync(p, 'utf8');
  if (!s.includes('grey.wire')) continue;
  fs.writeFileSync(p, s.split('grey.wire').join('puff.wire'));
  swept++;
}
console.log('Brand-swept dormant variants:', swept);
asar.createPackage(stage, path.join(dir, 'app.asar')).then(() =>
  console.log('Packed app.asar; renderer, native copy and package identity renamed to puff.wire.'));