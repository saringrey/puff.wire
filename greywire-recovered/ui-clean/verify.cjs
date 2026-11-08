const fs = require('fs'), path = require('path'), assert = require('assert/strict'), asar = require('../../peak-desktop/node_modules/@electron/asar'), ts = require('../../peak-desktop/node_modules/typescript'), esbuild = require('../../peak-desktop/node_modules/esbuild');
function renderer(name) { const p = path.join(__dirname, name), h = asar.extractFile(p, 'dist/index.html').toString(); return esbuild.transformSync(asar.extractFile(p, 'dist/' + h.match(/src="\.\/(.*?)"/)[1]).toString(), { minify: false }).code; }
function sheet(name) { const p = path.join(__dirname, name), h = asar.extractFile(p, 'dist/index.html').toString(); return asar.extractFile(p, 'dist/' + h.match(/href="\.\/(.*?)"/)[1]).toString(); }
function declarations(s) { return new Map(ts.createSourceFile('r.js', s, 99, true).statements.filter(n => ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)).map(n => [n.name?.text, s.slice(n.pos, n.end).trim()])); }
const before = declarations(renderer('before-app.asar')), code = renderer('app.asar'), after = declarations(code);
const allowed = ['GlyphTide', 'MonoIntroView', 'lh', 'Pf', 'X3', 'vM', 'q3', 'xj'];
let unchanged = 0;
for (const [name, body] of before) { if (allowed.includes(name)) continue; assert.equal(after.get(name), body, 'Unexpected functional change: ' + name); unchanged++; }
for (const marker of ['Apply to heat profile', 'Customize lighting', 'Detailed telemetry', 'monoInstallProfileLighting', 'useMotionPolicy', 'motion-chapters', 'MotionChapterContent', 'pointercancel', 'electric-launch', 'LAUNCH', 'mono-gate-stack', 'ScrollArrow', 'gwAccent', 'useDeviceIdle']) assert(code.includes(marker), 'Missing ' + marker);
assert(!code.includes('text: "YOUR PEAK"'), 'Gate still uses the single-line headline');
assert(!code.includes('__motionProbe') && !code.includes('__quality') && !code.includes('__audit'), 'Test instrumentation leaked into production');
assert(!after.get('_i').includes('requestAnimationFrame'), 'Display text has a scramble loop');
assert(after.get('GlyphTide').includes('drawImage'), 'Glyph atlas missing');
assert(after.get('GlyphTide').includes('previous[i] === appearance'), 'Incremental glyph cache missing');
assert(after.get('GlyphTide').includes('media.addEventListener'), 'Live motion preference missing');
assert(!after.get('GlyphTide').includes('#6be5ff'), 'Plasma still tinted cyan');
for (const name of ['Ie', 'qe', 'Mt']) assert(code.includes(name + '.getState()'));
const css = sheet('app.asar'), clean = fs.readFileSync(path.join(__dirname, 'clean.css'), 'utf8');
assert(css.trimEnd().endsWith(clean.trimEnd()), 'clean.css is not the final cascade layer');
const original = path.join(__dirname, 'before-app.asar'), built = path.join(__dirname, 'app.asar');
let nativeFiles = 0;
for (const f of asar.listPackage(original).filter(f => /\/dist-electron\/.*\.(?:js|cjs)$/.test(f))) { const rel = f.replace(/^\//, ''); assert(asar.extractFile(original, rel).equals(asar.extractFile(built, rel)), 'Native implementation changed: ' + rel); nativeFiles++; }
console.log(`PASS: ${unchanged} existing functions/classes and ${nativeFiles} native files unchanged; palette, gate stack and scroll cue patched; clean.css last in cascade.`);