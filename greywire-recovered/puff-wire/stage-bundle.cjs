const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), asar = require('../../peak-desktop/node_modules/@electron/asar');
const dir = __dirname, src = '/Applications/grey.wire.app', dest = path.join(dir, 'puff.wire.app');
const pb = (plist, cmd) => cp.execFileSync('/usr/libexec/PlistBuddy', ['-c', cmd, plist]).toString().trim();
fs.rmSync(dest, { recursive: true, force: true });
cp.execFileSync('/bin/cp', ['-R', src, dest]);
fs.renameSync(path.join(dest, 'Contents/MacOS/grey.wire'), path.join(dest, 'Contents/MacOS/puff.wire'));
for (const suffix of ['', ' (GPU)', ' (Plugin)', ' (Renderer)']) {
  const bundle = path.join(dest, 'Contents/Frameworks', `puff.wire Helper${suffix}.app`);
  fs.renameSync(path.join(dest, 'Contents/Frameworks', `grey.wire Helper${suffix}.app`), bundle);
  fs.renameSync(path.join(bundle, 'Contents/MacOS', `grey.wire Helper${suffix}`), path.join(bundle, 'Contents/MacOS', `puff.wire Helper${suffix}`));
  const plist = path.join(bundle, 'Contents/Info.plist');
  pb(plist, `Set :CFBundleExecutable puff.wire Helper${suffix}`);
  pb(plist, `Set :CFBundleDisplayName puff.wire Helper${suffix}`);
  pb(plist, `Set :CFBundleIdentifier ${pb(plist, 'Print :CFBundleIdentifier').replace('dev.greywire.app', 'dev.puffwire.app')}`);
}
const plist = path.join(dest, 'Contents/Info.plist');
for (const key of ['CFBundleExecutable', 'CFBundleName', 'CFBundleDisplayName']) pb(plist, `Set :${key} puff.wire`);
pb(plist, 'Set :CFBundleIdentifier dev.puffwire.app');
pb(plist, 'Set :CFBundleIconFile puffwire.icns');
for (const key of ['NSBluetoothAlwaysUsageDescription', 'NSBluetoothPeripheralUsageDescription', 'NSAudioCaptureUsageDescription', 'NSMicrophoneUsageDescription', 'NSAppleEventsUsageDescription']) {
  pb(plist, `Set :${key} ${pb(plist, `Print :${key}`).split('grey.wire').join('puff.wire')}`);
}
pb(plist, 'Set :NSHumanReadableCopyright Copyright © 2026 puff.wire');
fs.copyFileSync(path.join(dir, 'app.asar'), path.join(dest, 'Contents/Resources/app.asar'));
fs.copyFileSync(path.join(dir, 'puffwire.icns'), path.join(dest, 'Contents/Resources/puffwire.icns'));
fs.rmSync(path.join(dest, 'Contents/Resources/electron.icns'));
const integrity = crypto.createHash('sha256').update(asar.getRawHeader(path.join(dir, 'app.asar')).headerString).digest('hex');
pb(plist, `Set :ElectronAsarIntegrity:Resources/app.asar:hash ${integrity}`);
fs.rmSync(path.join(dest, 'Contents/_CodeSignature'), { recursive: true, force: true });
cp.execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', dest], { stdio: 'inherit' });
cp.execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', dest], { stdio: 'inherit' });
console.log('Staged and signed puff.wire.app; integrity', integrity);