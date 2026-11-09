const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert/strict'), cp = require('child_process'), asar = require('../../peak-desktop/node_modules/@electron/asar'), ts = require('../../peak-desktop/node_modules/typescript');
const dir = __dirname, base = path.join(dir, 'baseline'), stage = path.join(dir, 'stage');
const entry = 'dist/assets/index-motion-a4d6bf46fd.js', mainFile = 'dist-electron/main.js';

cp.execFileSync(process.execPath, ['--check', path.join(stage, mainFile)], { stdio: 'inherit' });

// Evaluate the real BrowserWindow options literal on each platform instead of trusting the patch text.
const mainSrc = fs.readFileSync(path.join(stage, mainFile), 'utf8');
function windowOptions(platform) {
  const start = mainSrc.indexOf('win = new electron_1.BrowserWindow({');
  const open = mainSrc.indexOf('{', start);
  let depth = 0, end = -1;
  for (let i = open; i < mainSrc.length; i++) {
    if (mainSrc[i] === '{') depth++;
    else if (mainSrc[i] === '}') { depth--; if (!depth) { end = i + 1; break; } }
  }
  assert(end > 0, 'could not bracket the BrowserWindow options');
  return vm.runInNewContext('(' + mainSrc.slice(open, end) + ')', {
    process: { platform },
    electron_1: { app: { getName: () => 'puff.wire' } },
    node_path_1: { default: { join: (...a) => a.join('/') } },
    __dirname: '/stage/dist-electron',
    DEV_URL: undefined,
  });
}
const mac = windowOptions('darwin'), win = windowOptions('win32');
assert.equal(mac.titleBarStyle, 'hiddenInset', 'macOS frame changed');
assert.equal(JSON.stringify(mac.trafficLightPosition), JSON.stringify({ x: 18, y: 20 }), 'macOS traffic lights moved');
assert.equal(mac.titleBarOverlay, undefined, 'macOS picked up the Windows overlay');
assert.equal(win.titleBarStyle, 'hidden', 'Windows is not using the overlay frame');
assert.equal(win.titleBarOverlay.color, '#05060a', 'Windows caption colour');
assert.equal(win.titleBarOverlay.symbolColor, '#eef1f7', 'Windows caption glyphs');
assert.equal(win.titleBarStyle === 'hiddenInset', false, 'Windows kept the macOS-only style');
assert.equal(mainSrc.includes("process.platform === 'darwin'"), true);
assert(mainSrc.includes('const withAudio = request.audioRequested && process.platform === \'darwin\';'), 'loopback not gated');
assert(mainSrc.includes("if (process.platform === 'darwin')\n        tray.setTitle"), 'tray title not gated');

const decl = (s) => new Map(ts.createSourceFile('r.js', s, 99, true).statements.filter((n) => ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)).map((n) => [n.name.text, s.slice(n.pos, n.end).trim()]));
const before = decl(fs.readFileSync(path.join(base, entry), 'utf8'));
const afterSrc = fs.readFileSync(path.join(stage, entry), 'utf8');
const after = decl(afterSrc);
let unchanged = 0;
for (const [name, body] of before) {
  if (name === 'C5') { assert.notEqual(after.get(name), body, 'settings panel not patched'); continue; }
  assert.equal(after.get(name), body, 'unexpected renderer change in ' + name); unchanged++;
}
assert(afterSrc.includes('rail: Ht.isMac ? "Mac" : "System"'), 'rail not platform-aware');
assert(afterSrc.includes('"Windows may ask once."'), 'Bluetooth copy not platform-aware');
assert(afterSrc.includes('Ht.isMac && h.jsx(pn, { label: "Live Dock icon"'), 'Dock toggle not hidden on Windows');

const walk = (root, rel = '') => fs.readdirSync(path.join(root, rel), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(root, path.join(rel, e.name)) : [path.join(rel, e.name)]);
const files = walk(base);
let identical = 0;
for (const f of files) {
  if (f === entry || f === mainFile) continue;
  assert(fs.readFileSync(path.join(base, f)).equals(fs.readFileSync(path.join(stage, f))), 'changed beyond scope ' + f); identical++;
}
const entries = asar.listPackage(path.join(dir, 'app.asar')).map((x) => x.slice(1)).filter((x) => !asar.statFile(path.join(dir, 'app.asar'), x).files).sort();
assert.deepEqual(entries, files.sort(), 'archive file set changed');
for (const f of entries) assert(asar.extractFile(path.join(dir, 'app.asar'), f).equals(fs.readFileSync(path.join(stage, f))), 'archive differs ' + f);
console.log(`PASS: main.js parses and yields a native frame on both platforms; ${unchanged} renderer declarations unchanged (only C5 patched); ${identical} other files byte-identical.`);
