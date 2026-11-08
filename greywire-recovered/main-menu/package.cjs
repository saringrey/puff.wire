const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const asar = require('../../peak-desktop/node_modules/@electron/asar');
(async () => {
  const root = path.resolve(__dirname, '..');
  const productionHtml = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
  if (productionHtml.includes('session-preview')) throw new Error('Refusing to package a preview entry point; run session-redesign/package.cjs to restore production HTML.');
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'greywire-menu-'));
  for (const name of ['dist', 'dist-electron', 'node_modules', 'package.json']) {
    fs.cpSync(path.join(root, name), path.join(stage, name), { recursive: true });
  }
  const entry = fs.readFileSync(path.join(stage, 'dist/index.html'), 'utf8');
  if (!/src="\.\/assets\/index-(?:BGUHQqkd|menu-[a-f0-9]+)\.js"/.test(entry)) throw new Error('dist/index.html does not load the production renderer; run session-redesign/build.cjs first');
  fs.rmSync(path.join(stage, 'dist/assets/session-preview.js'), { force: true });
  const output = path.join(__dirname, 'app.asar');
  await asar.createPackage(stage, output);
  const listing = asar.listPackage(output);
  for (const required of ['/dist/index.html', '/dist/assets/index-BGUHQqkd.js', '/dist/assets/index-DGYM4CAV.css', '/dist-electron/main.js']) {
    if (!listing.includes(required)) throw new Error(`Missing ${required}`);
  }
  console.log(`Packaged ${listing.length} files: ${output}`);
})();
