const fs = require('fs'), path = require('path'), assert = require('assert/strict'), asar = require('../../peak-desktop/node_modules/@electron/asar'), ts = require('../../peak-desktop/node_modules/typescript');
const dir = __dirname, base = path.join(dir, 'baseline'), stage = path.join(dir, 'stage');
const entry = 'dist/assets/index-motion-a4d6bf46fd.js', cssFile = 'dist/assets/index-motion-c99ee46ffd.css';
const decl = (s) => new Map(ts.createSourceFile('r.js', s, 99, true).statements.filter((n) => ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)).map((n) => [n.name.text, s.slice(n.pos, n.end).trim()]));
const before = decl(fs.readFileSync(path.join(base, entry), 'utf8'));
const after = decl(fs.readFileSync(path.join(stage, entry), 'utf8'));
let unchanged = 0;
for (const [name, body] of before) {
  if (name === 'xj') { assert.notEqual(after.get(name), body); continue; }
  assert.equal(after.get(name), body, 'unexpected change ' + name); unchanged++;
}
const walk = (root, rel = '') => fs.readdirSync(path.join(root, rel), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(root, path.join(rel, e.name)) : [path.join(rel, e.name)]);
const files = walk(base);
let identical = 0;
for (const f of files) {
  if (f === entry || f === cssFile) continue;
  assert(fs.readFileSync(path.join(base, f)).equals(fs.readFileSync(path.join(stage, f))), 'changed beyond scope ' + f); identical++;
}
const css = fs.readFileSync(path.join(stage, cssFile), 'utf8');
assert(css.includes('@font-face{font-family:"Code"'), 'Code face missing');
assert(css.trim().endsWith('.gw-split>span{font-family:"Code","GW Code",ui-monospace,monospace}'), 'Code rule not last');
const entries = asar.listPackage(path.join(dir, 'app.asar')).map((x) => x.slice(1)).filter((x) => !asar.statFile(path.join(dir, 'app.asar'), x).files).sort();
assert.deepEqual(entries, files.sort(), 'archive file set changed');
for (const f of entries) assert(asar.extractFile(path.join(dir, 'app.asar'), f).equals(fs.readFileSync(path.join(stage, f))), 'archive differs ' + f);
console.log(`PASS: ${unchanged} declarations unchanged (only xj); ${identical} other files byte-identical; Code face + splash rule appended.`);