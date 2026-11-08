const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const dir = __dirname, old = '/Applications/grey.wire.app', installed = '/Applications/puff.wire.app', staged = path.join(dir, 'puff.wire.app'), rollback = path.join(dir, 'rollback', 'grey.wire.app');
const hash = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const target = path.join(old, 'Contents/Resources/app.asar');
if (hash(target) !== hash(path.join(dir, 'before-app.asar'))) throw Error('Installed app changed; refusing overwrite.');
if (fs.existsSync(installed)) throw Error('puff.wire.app already installed; refusing duplicate.');
cp.execFileSync(process.execPath, [path.join(dir, 'verify.cjs')], { stdio: 'inherit' });
if (cp.spawnSync('/usr/bin/pgrep', ['-f', 'grey.wire.app/Contents/MacOS']).status === 0) {
  cp.spawnSync('/usr/bin/osascript', ['-e', 'tell application id "dev.greywire.app" to quit']);
  for (let i = 0; i < 20 && cp.spawnSync('/usr/bin/pgrep', ['-f', 'grey.wire.app/Contents/MacOS']).status === 0; i++) cp.spawnSync('/bin/sleep', ['1']);
}
if (hash(target) !== hash(path.join(dir, 'before-app.asar'))) throw Error('App changed before install.');
cp.execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', staged], { stdio: 'inherit' });
fs.mkdirSync(path.join(dir, 'rollback'), { recursive: true });
fs.renameSync(old, rollback);
try {
  fs.renameSync(staged, installed);
  cp.execFileSync('/System/Library/Frameworks/CoreServices.framework/Versions/A/Frameworks/LaunchServices.framework/Versions/A/Support/lsregister', ['-f', installed]);
  cp.execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', installed], { stdio: 'inherit' });
  cp.execFileSync('/usr/bin/open', [installed]);
  cp.spawnSync('/bin/sleep', ['6']);
  const procs = cp.execFileSync('/usr/bin/pgrep', ['-fl', 'puff.wire.app/Contents']).toString();
  if (!procs.includes('MacOS/puff.wire') || !procs.includes('puff.wire Helper (Renderer)')) throw Error('Renamed bundle did not launch with helpers.');
  console.log('Installed puff.wire.app; old bundle retained at rollback/grey.wire.app.');
} catch (e) {
  if (fs.existsSync(installed)) fs.renameSync(installed, staged);
  fs.renameSync(rollback, old);
  throw e;
}