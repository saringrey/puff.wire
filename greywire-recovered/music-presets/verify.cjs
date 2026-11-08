const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const asar = require('../../peak-desktop/node_modules/@electron/asar');
const ts = require('../../peak-desktop/node_modules/typescript');
const archive = process.argv[2] || path.resolve(__dirname, '../main-menu/app.asar');
const html = asar.extractFile(archive, 'dist/index.html').toString();
const entry = 'dist/' + html.match(/src="\.\/(.*?)"/)[1];
const renderer = asar.extractFile(archive, entry).toString();
assert(renderer.includes('Music visual preset'), 'Music presets missing from the active entry point');
assert(renderer.includes('session-workspace') && renderer.includes('menu-shell'), 'Recent redesigns missing');
assert(!html.includes('preview') && !renderer.includes('previewProfiles'), 'Preview fixture included');
const tree = ts.createSourceFile('renderer.js', renderer, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const helpers = tree.statements.filter(s => ts.isFunctionDeclaration(s) && ['be', 'De', '$e', 'Je', 'ui', 'ts', 'io'].includes(s.name?.text));
assert.equal(helpers.length, 7);
const context = vm.createContext({ console, Float32Array });
const moduleSource = fs.readFileSync(path.join(__dirname, 'MusicPresets.js'), 'utf8');
vm.runInContext(helpers.map(s => renderer.slice(s.pos, s.end)).join('\n') + '\nconst Sl = ["base","mid","glass","logo"], Rl = () => {};\n' + moduleSource + '\nglobalThis.music = greywireMusic;', context);
assert.equal(context.music.presets.length, 12);
for (const preset of context.music.presets) {
  for (let frame = 0; frame < 240; frame++) {
    const now = frame * 33;
    const colors = context.music.engine.render(preset, context.music.engine.demo(now), now);
    for (const zone of ['base', 'mid', 'glass', 'logo']) {
      assert.equal(colors[zone].length, 3);
      for (const channel of colors[zone]) assert(Number.isFinite(channel) && channel >= 0 && channel <= 255, `${preset.name}: invalid channel`);
    }
  }
}
console.log('PASS: active entry contains all 12 music presets, menu and session redesigns; 2,880 rendered frames have valid LED colors.');
