const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const asar = require('../../peak-desktop/node_modules/@electron/asar');
const target = '/Applications/puff.wire.app';
const old = '/Applications/greyWIRE.app';
if (fs.existsSync(target) && fs.existsSync(old)) throw new Error('Both app bundles exist; refusing to overwrite either.');
const app = fs.existsSync(target) ? target : old;
const archive = path.join(app, 'Contents/Resources/app.asar');
const plist = path.join(app, 'Contents/Info.plist');
const source = path.join(__dirname, 'app.asar');
cp.execFileSync(process.execPath, [path.join(__dirname, '../music-presets/verify.cjs'), source], { stdio: 'inherit' });
const html = asar.extractFile(source, 'dist/index.html').toString();
if (!html.includes('<title>puff.wire</title>')) throw new Error('App branding missing');
const backup = path.join(__dirname, 'before-puff-wire');
fs.mkdirSync(backup, { recursive: true });
for (const [from, name] of [[archive, 'app.asar'], [plist, 'Info.plist']]) {
  if (!fs.existsSync(path.join(backup, name))) fs.copyFileSync(from, path.join(backup, name));
}
// Quit by stable bundle ID before replacing the running archive.
cp.spawnSync('/usr/bin/osascript', ['-e', 'tell application id "dev.greywire.app" to quit']);
const hash = crypto.createHash('sha256').update(asar.getRawHeader(source).headerString).digest('hex');
fs.copyFileSync(source, archive);
const info = JSON.parse(cp.execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', plist], { encoding: 'utf8' }));
for (const key of Object.keys(info)) {
  if (typeof info[key] === 'string' && info[key].includes('greyWIRE')) {
    cp.execFileSync('/usr/libexec/PlistBuddy', ['-c', `Set :${key} ${info[key].replaceAll('greyWIRE', 'puff.wire')}`, plist]);
  }
}
const executable = path.join(app, 'Contents/MacOS', info.CFBundleExecutable);
if (info.CFBundleExecutable !== 'puff.wire') fs.renameSync(executable, path.join(app, 'Contents/MacOS/puff.wire'));
cp.execFileSync('/usr/libexec/PlistBuddy', ['-c', `Set :ElectronAsarIntegrity:Resources/app.asar:hash ${hash}`, plist]);
if (app !== target) fs.renameSync(app, target);
// Electron resolves helper bundles from the main executable's name on macOS.
const frameworks = path.join(target, 'Contents/Frameworks');
for (const name of fs.readdirSync(frameworks).filter(n => n.startsWith('greyWIRE Helper') && n.endsWith('.app'))) {
  const helper = path.join(frameworks, name);
  const helperPlist = path.join(helper, 'Contents/Info.plist');
  const metadata = JSON.parse(cp.execFileSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', helperPlist], { encoding: 'utf8' }));
  for (const key of Object.keys(metadata)) {
    if (typeof metadata[key] === 'string' && metadata[key].includes('greyWIRE')) {
      cp.execFileSync('/usr/libexec/PlistBuddy', ['-c', `Set :${key} ${metadata[key].replaceAll('greyWIRE', 'puff.wire')}`, helperPlist]);
    }
  }
  fs.renameSync(path.join(helper, 'Contents/MacOS', metadata.CFBundleExecutable), path.join(helper, 'Contents/MacOS', metadata.CFBundleExecutable.replaceAll('greyWIRE', 'puff.wire')));
  fs.renameSync(helper, path.join(frameworks, name.replaceAll('greyWIRE', 'puff.wire')));
}
cp.execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', target], { stdio: 'inherit' });
cp.execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', target], { stdio: 'inherit' });
console.log(`Installed ${target}; prior archive and Info.plist saved in ${backup}`);
