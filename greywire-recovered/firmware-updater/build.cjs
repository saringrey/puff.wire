const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.resolve(__dirname, '..');
fs.copyFileSync(path.join(__dirname,'main.cjs'), path.join(root,'dist-electron/firmware-updater.cjs'));
cp.execFileSync(process.execPath,[path.join(root,'session-redesign/build.cjs')],{stdio:'inherit'});
for (const file of ['main.js','preload.js','firmware-updater.cjs']) {
  cp.execFileSync(process.execPath,['--check',path.join(root,'dist-electron',file)],{stdio:'inherit'});
}
