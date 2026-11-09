const fs = require('fs'), path = require('path'), crypto = require('crypto'), assert = require('assert/strict');
const asar = require('../../peak-desktop/node_modules/@electron/asar');
const dir = __dirname, base = path.join(dir, 'baseline'), stage = path.join(dir, 'stage');
const KNOWN_INSTALLED = '6e6dfe74642e41dd69811429e5dfbbf85c115197a4f7b19db060538635af0608';
const hash = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

assert.equal(hash(path.join(dir, 'before-app.asar')), KNOWN_INSTALLED, 'captured archive is not the installed win-port app');
assert(fs.existsSync(path.join(stage, 'dist')), 'stage missing; run build.cjs first');
assert.equal(fs.readFileSync(path.join(base, 'dist-electron/main.js')).equals(fs.readFileSync(path.join(stage, 'dist-electron/main.js'))), true, 'main process changed');

const walk = (root, rel = '') => fs.readdirSync(path.join(root, rel), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(root, path.join(rel, e.name)) : [path.join(rel, e.name)]);
const files = walk(base);

// Tie the extracted baseline to the captured archive: a future re-capture that forgets to
// re-extract baseline/ must fail here, not silently verify a candidate against stale bytes.
const captured = asar.listPackage(path.join(dir, 'before-app.asar')).map((x) => x.slice(1)).filter((x) => !asar.statFile(path.join(dir, 'before-app.asar'), x).files).sort();
assert.deepEqual(captured, files.slice().sort(), 'baseline/ is not the captured before-app.asar file set; re-extract the baseline');
for (const f of captured) {
  assert(asar.extractFile(path.join(dir, 'before-app.asar'), f).equals(fs.readFileSync(path.join(base, f))), 'baseline differs from before-app.asar: ' + f);
}

const html = fs.readFileSync(path.join(stage, 'dist/index.html'), 'utf8');
const entry = 'dist/' + html.match(/src="\.\/(.*?)"/)[1];
let identical = 0;
for (const f of files) {
  if (f === entry) continue;
  assert(fs.readFileSync(path.join(base, f)).equals(fs.readFileSync(path.join(stage, f))), 'changed beyond the simulator driver: ' + f);
  identical++;
}
assert.equal(fs.readFileSync(path.join(base, entry)).equals(fs.readFileSync(path.join(stage, entry))), false, 'renderer entry was not patched');

const code = fs.readFileSync(path.join(stage, entry), 'utf8');
assert.equal(code.includes('lightOk(detail)'), true, 'simulator lightOk helper missing');
assert.equal(code.includes('this.h && this.h.onLightStatus && this.h.onLightStatus({ ok: true, detail, at: Date.now() })'), true, 'simulator does not emit onLightStatus');
assert.equal(code.includes('this.lightOk("Simulator light: " + mode)'), true, 'setLight does not report status');
assert.equal(code.includes('this.lightOk("Simulator profile colour saved")'), true, 'setProfileLight does not report status');
assert.equal(code.includes('this.lightOk("Simulator preview")'), true, 'streamLight does not report status');

const entries = asar.listPackage(path.join(dir, 'app.asar')).map((x) => x.slice(1)).filter((x) => !asar.statFile(path.join(dir, 'app.asar'), x).files).sort();
assert.deepEqual(entries, files.sort(), 'archive file set changed');
for (const f of entries) assert(asar.extractFile(path.join(dir, 'app.asar'), f).equals(fs.readFileSync(path.join(stage, f))), 'archive differs ' + f);

const candidate = hash(path.join(dir, 'app.asar'));
assert.notEqual(candidate, KNOWN_INSTALLED, 'candidate is still the installed archive');
console.log(`PASS sim-light-status: baseline ${KNOWN_INSTALLED}; candidate ${candidate}; ${identical + 1} files, only ${entry} changed; simulator emits LightStatus and main process is byte-identical.`);
