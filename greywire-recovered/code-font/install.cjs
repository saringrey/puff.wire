const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), asar = require('../../peak-desktop/node_modules/@electron/asar');
const dir = __dirname, app = '/Applications/puff.wire.app', target = path.join(app, 'Contents/Resources/app.asar'), plist = path.join(app, 'Contents/Info.plist');
const hash = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
if (hash(target) !== hash(path.join(dir, 'before-app.asar'))) throw Error('Installed app changed; refusing overwrite.');
cp.execFileSync(process.execPath, [path.join(dir, 'verify.cjs')], { stdio: 'inherit' });
if (cp.spawnSync('/usr/bin/pgrep', ['-f', 'puff.wire.app/Contents/MacOS']).status === 0) {
  cp.spawnSync('/usr/bin/osascript', ['-e', 'tell application id "dev.puffwire.app" to quit']);
  for (let i = 0; i < 20 && cp.spawnSync('/usr/bin/pgrep', ['-f', 'puff.wire.app/Contents/MacOS']).status === 0; i++) cp.spawnSync('/bin/sleep', ['1']);
}
if (hash(target) !== hash(path.join(dir, 'before-app.asar'))) throw Error('App changed before install.');
const source = path.join(dir, 'app.asar');
fs.copyFileSync(source, target);
try {
  const integrity = crypto.createHash('sha256').update(asar.getRawHeader(source).headerString).digest('hex');
  cp.execFileSync('/usr/libexec/PlistBuddy', ['-c', `Set :ElectronAsarIntegrity:Resources/app.asar:hash ${integrity}`, plist]);
  cp.execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  cp.execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
  if (hash(source) !== hash(target)) throw Error('Archive differs after install.');
  cp.execFileSync('/usr/bin/open', [app]);
  cp.spawnSync('/bin/sleep', ['6']);
  const procs = cp.execFileSync('/usr/bin/pgrep', ['-fl', 'puff.wire.app/Contents']).toString();
  if (!procs.includes('MacOS/puff.wire') || !procs.includes('puff.wire Helper (Renderer)')) throw Error('Updated bundle did not launch with helpers.');
  console.log('Installed code-font splash wordmark in puff.wire; original archive and plist retained.');
} catch (e) {
  fs.copyFileSync(path.join(dir, 'before-app.asar'), target);
  fs.copyFileSync(path.join(dir, 'before-Info.plist'), plist);
  cp.spawnSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', app]);
  throw e;
}