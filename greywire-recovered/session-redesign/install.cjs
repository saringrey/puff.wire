const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const asar = require('../../peak-desktop/node_modules/@electron/asar');
const application = '/Applications/greywire.app';
const target = path.join(application,'Contents/Resources/app.asar');
const plist = path.join(application,'Contents/Info.plist');
const source = path.join(__dirname,'updated-app.asar');
const html = asar.extractFile(source,'dist/index.html').toString();
const renderer = asar.extractFile(source,'dist/assets/index-BGUHQqkd.js').toString();
if (html.includes('session-preview') || renderer.includes('previewProfiles')) throw new Error('Refusing to install preview fixtures');
if (!renderer.includes('session-workspace')) throw new Error('Sessions redesign missing');
const backup = path.join(__dirname,'before-install');
fs.mkdirSync(backup,{recursive:true});
for (const [from,name] of [[target,'app.asar'],[plist,'Info.plist']]) {
  if (!fs.existsSync(path.join(backup,name))) fs.copyFileSync(from,path.join(backup,name));
}
const hash = crypto.createHash('sha256').update(asar.getRawHeader(source).headerString).digest('hex');
fs.copyFileSync(source,target);
cp.execFileSync('/usr/libexec/PlistBuddy',['-c',`Set :ElectronAsarIntegrity:Resources/app.asar:hash ${hash}`,plist]);
cp.execFileSync('/usr/bin/codesign',['--force','--deep','--sign','-',application],{stdio:'inherit'});
cp.execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',application],{stdio:'inherit'});
console.log('Installed consolidated Sessions. Production entry point and signature verified.');
