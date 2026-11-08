const fs = require('fs'), path = require('path'), asar = require('../../peak-desktop/node_modules/@electron/asar'), esbuild = require('../../peak-desktop/node_modules/esbuild'), ts = require('../../peak-desktop/node_modules/typescript');
const dir = __dirname, p = path.join(dir, 'before-app.asar'), stage = path.join(dir, 'stage');
const html = asar.extractFile(p, 'dist/index.html').toString(), entry = 'dist/' + html.match(/src="\.\/(.*?)"/)[1], css = 'dist/' + html.match(/href="\.\/(.*?)"/)[1];
let code = asar.extractFile(p, entry).toString();
const styles = fs.readFileSync(path.join(dir, 'clean.css'), 'utf8');
function change(name, fn) {
  const tree = ts.createSourceFile('r.js', code, 99, true), node = tree.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  if (!node) throw Error('Missing function ' + name);
  const next = fn(code.slice(node.pos, node.end));
  if (next === code.slice(node.pos, node.end)) throw Error('No-op patch in ' + name);
  code = code.slice(0, node.pos) + '\n' + next + code.slice(node.end);
}
function rep(s, from, to) { if (!s.includes(from)) throw Error('Pattern not found: ' + from.slice(0, 80)); return s.replace(from, to); }

change('GlyphTide', s => s.replaceAll('"#6be5ff"', '"#ffffff"'));
change('MonoIntroView', s => {
  const marker = 'className: "mono-gate absolute inset-0 z-30"';
  const at = s.indexOf(marker); if (at < 0) throw Error('gate marker');
  const start = s.lastIndexOf('R.createElement("div"', at);
  const word = s.indexOf('text: "YOUR PEAK"', at); if (word < 0) throw Error('gate word');
  const end = s.indexOf(')))', word) + 3;
  const gate = 'R.createElement("div", { className: "mono-gate absolute inset-0 z-30" }, R.createElement("h1", { className: "mono-gate-stack" }, R.createElement("span", { className: "text-chrome font-mega mono-gate-word" }, "FREE"), R.createElement("span", { className: "text-chrome font-mega mono-gate-word" }, "YOUR"), R.createElement("span", { className: "text-chrome font-mega mono-gate-word" }, "PEAK")), R.createElement(MonoOrb, { label: "Start", onClick: ot, size: 110 }))';
  s = s.slice(0, start) + gate + s.slice(end);
  s = rep(s, 'className: "absolute inset-x-0 bottom-9 flex flex-col items-center gap-3"', 'className: "absolute inset-x-0 mono-scroll-cue flex flex-col items-center gap-3"');
  s = rep(s, 'className: "no-drag font-mono text-[11px] uppercase tracking-[0.14em]", onClick: () => Le(1)', 'className: "no-drag font-mono text-[11px] uppercase tracking-[0.14em] mono-scroll-button", onClick: () => Le(1)');
  s = rep(s, 'R.createElement("span", { className: "scroll-cue" }), " Scroll to begin"', '"Scroll to begin", R.createElement(ScrollArrow)');
  return s;
});
change('lh', s => rep(s, 'e ?? Rf[n % Rf.length]', 'e ?? gwAccent()'));
change('Pf', s => rep(s, 'Mt.getState().profileColors[n] ?? Rf[n % Rf.length]', 'Mt.getState().profileColors[n] ?? gwAccent()'));
change('X3', s => rep(s, 't.setProperty("--color-accent", e)', 't.setProperty("--color-accent", gwAccent())'));
change('vM', s => rep(s, 'return { accent: n && yD.test(n) ? n : "#d8b46a" };', 'return { accent: gwAccent() };'));
change('q3', s => {
  s = rep(s, 'S.setHeatTint(x);', 'S.setHeatTint(null);');
  return rep(s, 'const _ = x ? { tint: x, intensity: 1.25, speed: 1.15 } : f ? ZE(m, { tint: l.tint, accent: c.accent }) : { tint: l.tint, intensity: 1, speed: 1 };', 'const _ = { tint: "#ffffff", intensity: 1, speed: 1 };');
});
change('xj', s => rep(s, 'a.appendChild(l);', 'l.textContent += ' + JSON.stringify(styles) + '; a.appendChild(l);'));
code += '\n' + esbuild.transformSync(fs.readFileSync(path.join(dir, 'Clean.jsx'), 'utf8'), { loader: 'jsx', jsxFactory: 'R.createElement' }).code;
fs.rmSync(stage, { recursive: true, force: true });
asar.extractAll(p, stage);
fs.writeFileSync(path.join(stage, entry), code);
fs.appendFileSync(path.join(stage, css), '\n' + styles);
asar.createPackage(stage, path.join(dir, 'app.asar')).then(() => console.log('Built ui-clean layer'));