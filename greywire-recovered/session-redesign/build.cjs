const fs = require('node:fs');
const path = require('node:path');
const asar = require('../../peak-desktop/node_modules/@electron/asar');
const esbuild = require('../../peak-desktop/node_modules/esbuild');
const root = path.resolve(__dirname, '..');
const original = path.join(__dirname, 'original-app.asar');
const asset = 'dist/assets/index-BGUHQqkd.js';
let bundle = esbuild.transformSync(asar.extractFile(original, asset).toString(), { minify: false }).code;
// Replace whole functions using the JS parser's top-level boundaries.
const ts = require('../../peak-desktop/node_modules/typescript');
const tree = ts.createSourceFile('renderer.js', bundle, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const ranges = tree.statements.filter(s => ts.isFunctionDeclaration(s) && ['kT', 'RT', 'T5', 'P5', 'Q5', 'iT', 'KT'].includes(s.name?.text));
if (ranges.length !== 7) throw new Error('Installed renderer no longer matches the recovered version');
for (const node of ranges.sort((a,b) => b.pos - a.pos)) bundle = bundle.slice(0,node.pos) + '\n' + bundle.slice(node.end);
const replacement = esbuild.transformSync(fs.readFileSync(path.join(__dirname, 'SessionPanel.jsx'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'main-menu/MainMenu.jsx'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'firmware-updater/FirmwareEntry.jsx'), 'utf8'), { loader: 'jsx', jsxFactory: 'k.createElement', jsxFragment: 'k.Fragment' }).code;
const presentation = esbuild.transformSync(fs.readFileSync(path.join(root, 'studio-settings/StudioSettings.jsx'), 'utf8'), { loader: 'jsx', jsxFactory: 'k.createElement', jsxFragment: 'k.Fragment' }).code;
const insertion = bundle.indexOf('const jT =');
if (insertion < 0) throw new Error('Session module boundary missing');
bundle = bundle.slice(0,insertion) + replacement + '\n' + presentation + '\n' + bundle.slice(insertion);
const shellClass = 'relative z-10 flex h-full flex-col transition-[opacity,transform,filter]';
if (!bundle.includes(shellClass)) throw new Error('App shell boundary missing');
bundle = bundle.replace(shellClass, 'menu-shell ' + shellClass);
// Preserve the music-preset release when rebuilding the recovered older renderer.
const musicModule = fs.readFileSync(path.join(root, 'music-presets/MusicPresets.js'), 'utf8');
const musicTree = ts.createSourceFile('renderer.js', bundle, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const audioRenderer = musicTree.statements.find(s => ts.isFunctionDeclaration(s) && s.name?.text === 'a_');
if (!audioRenderer || !bundle.slice(audioRenderer.pos, audioRenderer.end).includes('kn.read(t.audio.sensitivity)')) throw new Error('Audio renderer boundary changed');
bundle = bundle.slice(0, audioRenderer.pos) + `
function a_(t, r) {
  const audio = kn.read(t.audio.sensitivity);
  sl = audio;
  if (!audio) return Mn;
  if (t.audio.drops) i_(audio, r);
  const colors = greywireMusic.engine.render(t.audio, audio, r);
  Qn = greywireMusic.engine.beatGlow;
  const remaining = Oe.getState().dropUntil - r;
  if (remaining > 0) return De((zone, index) => Je($e(ui((r * 0.4 + index * 90) % 360, 1, 0.5), 0.5 + 0.5 * audio.level), [255, 255, 255], Qn * 0.8 * Math.min(1, remaining / 600)));
  return colors;
}
` + bundle.slice(audioRenderer.end);
const musicStyle = 'd.jsx("div", { className: "mt-2.5 flex items-center gap-3", children: d.jsx(Ht, { label: "Music style", size: "sm", value: t.style, onChange: (y) => r({ style: y }), options: O_ }) })';
if (!bundle.includes(musicStyle)) throw new Error('Music style control boundary changed');
bundle = bundle.replace(musicStyle, 'd.jsx("div", { className: "mt-2.5", children: d.jsx(greywireMusic.Picker, {}) })');
bundle += '\n' + musicModule;
// Startup intro: replace the old welcome splash with the bridge (see startup-intro/build.cjs).
const startupIntro = require('../startup-intro/build.cjs');
bundle = startupIntro.patchRenderer(bundle, ts);
// Apply the app name after patches that identify the preserved original renderer.
bundle = bundle.replaceAll('greyWIRE', 'puff.wire').replaceAll('Peak Desktop', 'puff.wire');
// Parse the entire assembled renderer before touching output files.
esbuild.transformSync(bundle, { loader: 'js' });
fs.writeFileSync(path.join(root,asset), bundle);
// Always ship the original entry point; a preview build must never stay wired into dist.
fs.writeFileSync(path.join(root,'dist/index.html'), asar.extractFile(original,'dist/index.html'));
fs.rmSync(path.join(root,'dist/assets/session-preview.js'), { force: true });
const css = 'dist/assets/index-DGYM4CAV.css';
fs.writeFileSync(path.join(root,css), asar.extractFile(original,css).toString() + '\n' + fs.readFileSync(path.join(__dirname,'session.css'),'utf8') + '\n' + fs.readFileSync(path.join(root,'main-menu/menu.css'),'utf8') + '\n' + fs.readFileSync(path.join(root,'firmware-updater/firmware.css'),'utf8'));
console.log('Built Sessions and polished main menu from the recovered renderer.');

// Version asset URLs so Electron cannot reuse an earlier renderer from its cache.
const crypto = require('node:crypto');
const digest = value => crypto.createHash('sha256').update(value).digest('hex').slice(0, 10);
fs.appendFileSync(path.join(root, css), '\n' + fs.readFileSync(path.join(root, 'studio-settings/studio-settings.css'), 'utf8'));
const styles = fs.readFileSync(path.join(root, css));
const rendererName = `index-menu-${digest(bundle)}.js`;
const styleName = `index-menu-${digest(styles)}.css`;
fs.writeFileSync(path.join(root, 'dist/assets', rendererName), bundle);
fs.writeFileSync(path.join(root, 'dist/assets', styleName), styles);
const html = asar.extractFile(original, 'dist/index.html').toString()
  .replaceAll('greyWIRE', 'puff.wire').replaceAll('Peak Desktop', 'puff.wire')
  .replace(path.basename(asset), rendererName).replace(path.basename(css), styleName);
fs.writeFileSync(path.join(root, 'dist/index.html'), html);
startupIntro.patchHtml(root);
