const fs = require('fs'), path = require('path'), asar = require('../../peak-desktop/node_modules/@electron/asar');
const dir = __dirname, base = path.join(dir, 'baseline'), stage = path.join(dir, 'stage');
fs.rmSync(stage, { recursive: true, force: true });
fs.cpSync(base, stage, { recursive: true });
const entry = 'dist/assets/index-motion-a4d6bf46fd.js', cssFile = 'dist/assets/index-motion-c99ee46ffd.css';
// The supplied Code 1.ttf is byte-identical to the bundled Code-BVqq9hAP.ttf; reuse it.
const src = fs.readFileSync(path.join(dir, 'code-1.ttf'));
const bundled = fs.readFileSync(path.join(stage, 'dist/assets/Code-BVqq9hAP.ttf'));
if (!src.equals(bundled)) { fs.writeFileSync(path.join(stage, 'dist/assets/code-1.ttf'), src); }
const asset = src.equals(bundled) ? 'Code-BVqq9hAP.ttf' : 'code-1.ttf';
const face = (rel) => `@font-face{font-family:"Code";src:url(${rel}) format("truetype");font-weight:400;font-style:normal;font-display:block}`;
const rule = '.gw-split>span{font-family:"Code","GW Code",ui-monospace,monospace}';
let code = fs.readFileSync(path.join(stage, entry), 'utf8');
const anchor = 'a.appendChild(l);';
if (code.split(anchor).length - 1 !== 1) throw Error('shadow style anchor not unique');
code = code.replace(anchor, 'l.textContent += ' + JSON.stringify(face('./assets/' + asset) + rule) + '; ' + anchor);
fs.writeFileSync(path.join(stage, entry), code);
fs.appendFileSync(path.join(stage, cssFile), '\n' + face('./' + asset) + rule + '\n');
asar.createPackage(stage, path.join(dir, 'app.asar')).then(() => console.log('Built code-font layer using ' + asset));