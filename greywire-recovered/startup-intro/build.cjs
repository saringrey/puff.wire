/**
 * Startup intro add-on for greyWIRE.
 *
 * `buildBundle()` compiles src/ into dist/greywire-intro.js (typecheck first).
 * `patchRenderer()` swaps the old welcome splash (U5) for a bridge that hands the intro the app's stores.
 * `patchHtml()` copies the bundle into greyWIRE's dist and loads it ahead of the renderer.
 *
 * session-redesign/build.cjs calls all three, so the normal rebuild includes the intro.
 */
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');

const here = __dirname;
const desktop = path.resolve(here, '../../peak-desktop');
const bin = (name) => path.join(desktop, 'node_modules/.bin', name);

function buildBundle() {
  const link = path.join(here, 'node_modules');
  if (!fs.existsSync(link)) fs.symlinkSync('../../peak-desktop/node_modules', link);
  cp.execFileSync(bin('tsc'), ['-p', path.join(here, 'tsconfig.json')], { stdio: 'inherit' });
  cp.execFileSync(bin('vite'), ['build', '--config', path.join(here, 'vite.config.mjs')], { stdio: 'inherit', cwd: here });
  const out = path.join(here, 'dist/greywire-intro.js');
  if (!fs.existsSync(out)) throw new Error('Intro bundle missing');
  return out;
}

const BRIDGE = `
function U5({ onLeave: t }) {
  k.useEffect(() => {
    const intro = window.greywireIntro;
    if (!intro) return void t();
    intro.attach({ settings: te, device: ee, music: kn, bridge: Xe, bluetoothAvailable: Bx(), leave: t });
  }, []);
  return null;
}
`;

function patchRenderer(bundle, ts) {
  const tree = ts.createSourceFile('renderer.js', bundle, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const welcome = tree.statements.find((s) => ts.isFunctionDeclaration(s) && s.name?.text === 'U5');
  if (!welcome || !bundle.slice(welcome.pos, welcome.end).includes('"Welcome to greyWIRE"')) throw new Error('Welcome splash boundary changed');
  for (const id of [/[,\s]te = /, /[,\s]ee = /, /[,\s]kn = /, /[,\s]Xe = \{/, /function Bx\(/]) {
    if (!id.test(bundle)) throw new Error(`Renderer identifier missing: ${id}`);
  }
  return bundle.slice(0, welcome.pos) + BRIDGE + bundle.slice(welcome.end);
}

function patchHtml(root) {
  const src = buildBundle();
  const code = fs.readFileSync(src);
  const name = `greywire-intro-${crypto.createHash('sha256').update(code).digest('hex').slice(0, 10)}.js`;
  const assets = path.join(root, 'dist/assets');
  for (const f of fs.readdirSync(assets)) if (/^greywire-intro-[a-f0-9]+\.js$/.test(f)) fs.rmSync(path.join(assets, f));
  fs.writeFileSync(path.join(assets, name), code);
  const htmlPath = path.join(root, 'dist/index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const entry = html.match(/^.*<script type="module"[^>]*><\/script>\s*$/m);
  if (!entry) throw new Error('Renderer script tag missing');
  // A classic script runs before module scripts, so the intro is up before the app mounts.
  // It goes after the module tag because packaging checks read the first src= as the renderer.
  fs.writeFileSync(htmlPath, html.replace(entry[0], `${entry[0]}\n    <script src="./assets/${name}"></script>`));
  console.log(`Startup intro: ${name} (${(code.length / 1024).toFixed(0)} KB)`);
}

module.exports = { buildBundle, patchRenderer, patchHtml };
if (require.main === module) buildBundle();
