const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const asar = require('../../peak-desktop/node_modules/@electron/asar');
const ts = require('../../peak-desktop/node_modules/typescript');
const esbuild = require('../../peak-desktop/node_modules/esbuild');
const root = path.resolve(__dirname, '..');
const original = esbuild.transformSync(asar.extractFile(path.join(root,'session-redesign/original-app.asar'),'dist/assets/index-BGUHQqkd.js').toString(),{minify:false}).code;
const built = fs.readFileSync(path.join(root,'dist/assets/index-BGUHQqkd.js'),'utf8');
const functions = source => new Map(ts.createSourceFile('renderer.js',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS).statements.filter(ts.isFunctionDeclaration).map(n=>[n.name?.text,source.slice(n.pos,n.end).trim()]));
const before=functions(original), after=functions(built);
// Every editor, utility control and settings panel remains the original implementation.
const retained=['Q_','eT','K_','z_','B_','U_','W_','J5','G_','rT','tT','BT','GT','VT','WT','HT','UT','XT'];
for(const name of retained){
  const normalize=s=>s.replaceAll('greyWIRE','puff.wire').replaceAll('Peak Desktop','puff.wire');
  let expected=normalize(before.get(name));
  if(name==='z_')expected=expected.replace('d.jsx("div", { className: "mt-2.5 flex items-center gap-3", children: d.jsx(Ht, { label: "Music style", size: "sm", value: t.style, onChange: (y) => r({ style: y }), options: O_ }) })','d.jsx("div", { className: "mt-2.5", children: d.jsx(greywireMusic.Picker, {}) })');
  assert.equal(after.get(name),expected,`${name}: existing controls changed`);
}
assert(built.includes('studio-workspace') && built.includes('settings-workspace'));
console.log(`PASS: ${retained.length} existing lighting editors, utility controls and settings components retained verbatim; music preset upgrade retained.`);
