const fs = require('fs'), path = require('path'), assert = require('assert/strict'), asar = require('../../peak-desktop/node_modules/@electron/asar');
const dir = __dirname, base = path.join(dir, 'baseline'), stage = path.join(dir, 'stage');
const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8');
const swap = (s) => s.split('grey.wire').join('puff.wire');
const pinned = ['dist/assets/index-motion-a4d6bf46fd.js', 'dist/assets/index-motion-c99ee46ffd.css', 'dist/index.html', 'package.json', 'dist-electron/main.js', 'dist-electron/firmwareUpdater.js'];
for (const f of pinned.filter(x => x !== 'package.json' && x !== 'dist-electron/main.js')) {
  assert.equal(read(stage, f), swap(read(base, f)), 'unexpected edit in ' + f);
}
assert.equal(read(stage, 'package.json'), read(base, 'package.json')
  .replace('"name": "greywire"', '"name": "puffwire"')
  .replace('"productName": "grey.wire"', '"productName": "puff.wire"'));
assert.equal(read(stage, 'dist-electron/main.js'), read(base, 'dist-electron/main.js')
  .replace("tray.setToolTip('grey.wire');", "tray.setToolTip('puff.wire');")
  .replace("{ label: 'Open grey.wire',", "{ label: 'Open puff.wire',")
  .replace('// Renamed from "Peak Desktop", then "greyWIRE": keep using the oldest data folder that exists so saved',
    '// Renamed from "Peak Desktop", "greyWIRE" and "grey.wire": keep using the oldest data folder that exists so saved')
  .replace("'greywire-art'", "'puffwire-art'"));
const walk = (root, rel = '') => fs.readdirSync(path.join(root, rel), { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(root, path.join(rel, e.name)) : [path.join(rel, e.name)]);
const files = walk(base);
assert.deepEqual(walk(stage).sort(), files.sort(), 'file set changed');
let identical = 0, renamed = 0;
for (const f of files) {
  if (pinned.includes(f)) continue;
  const b = fs.readFileSync(path.join(base, f)), s = fs.readFileSync(path.join(stage, f));
  if (/\.(js|css|html|json|txt|map)$/.test(f) && b.toString('utf8').includes('grey.wire')) {
    assert.equal(s.toString('utf8'), swap(b.toString('utf8')), 'unexpected edit in ' + f);
    renamed++;
  } else {
    assert(b.equals(s), 'changed beyond rename: ' + f);
    identical++;
  }
  if (/\.(js|css|html|json|txt|map)$/.test(f) && f !== 'dist-electron/main.js') {
    assert(!s.toString('utf8').includes('grey.wire'), 'brand left in ' + f);
  }
}
assert.equal(read(stage, 'dist/assets/index-motion-a4d6bf46fd.js').split('puff.wire').length - 1, 17);
const entries = asar.listPackage(path.join(dir, 'app.asar')).map(x => x.slice(1)).filter(x => !asar.statFile(path.join(dir, 'app.asar'), x).files).sort();
assert.deepEqual(entries, files.sort(), 'archive file set changed');
for (const f of entries) {
  assert(asar.extractFile(path.join(dir, 'app.asar'), f).equals(fs.readFileSync(path.join(stage, f))), 'archive differs from stage: ' + f);
}
console.log(`PASS: rename-only diff; ${identical} files byte-identical, ${renamed} dormant variants brand-swap only; archive matches stage.`);