/* Create and mount-verify the macOS DMGs for the explicitly supplied build.
   Inputs are never implicit: --source names the build root and --app-asar-sha256
   pins the archive. Both are validated before output creation or hdiutil. */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { TARGETS, parseArgs, plistValue, sha256File, usage, validateSource } = require('./package-dmg-lib.cjs');
const exec = (cmd, args) => cp.execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'] }).toString();

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error('package-dmg: ' + e.message);
    process.exitCode = 1;
    return;
  }
  if (opts.help) {
    console.log(usage());
    return;
  }

  let validated;
  try {
    validated = validateSource(opts);
  } catch (e) {
    console.error('package-dmg: ' + e.message);
    process.exitCode = 1;
    return;
  }

  if (opts.dryRun) {
    console.log(JSON.stringify({
      dryRun: true,
      source: validated.source,
      output: opts.out,
      expectedAsarSha256: opts.expectedAsar,
      targets: validated.targets.map(({ target, app, arch, bundleIdentifier, appAsarSha256, label, short }) => ({ target, app, arch, bundleIdentifier, appAsarSha256, label, short })),
    }, null, 2));
    return;
  }

  const version = plistValue(path.join(validated.targets[0].app, 'Contents/Info.plist'), 'CFBundleShortVersionString');
  fs.mkdirSync(opts.out, { recursive: true });
  const report = [];
  for (const t of validated.targets) {
    const spec = TARGETS[t.target];
    const stage = path.join('/private/tmp/pw-dist/dmg-stage', spec.short);
    fs.rmSync(stage, { recursive: true, force: true });
    fs.mkdirSync(stage, { recursive: true });
    cp.execFileSync('/usr/bin/ditto', [t.app, path.join(stage, 'puff.wire.app')]);
    fs.symlinkSync('/Applications', path.join(stage, 'Applications'));

    const dmg = path.join(opts.out, `puff.wire-${version}-${spec.short}.dmg`);
    fs.rmSync(dmg, { force: true });
    cp.execFileSync('/usr/bin/hdiutil', ['create', '-volname', `puff.wire ${spec.label}`, '-srcfolder', stage, '-ov', '-format', 'UDZO', '-fs', 'HFS+', dmg], { stdio: 'pipe' });

    // Mount it back and check the app that actually shipped, not the folder we built.
    const mnt = `/private/tmp/pw-dist/mnt-${spec.short}`;
    fs.rmSync(mnt, { recursive: true, force: true });
    fs.mkdirSync(mnt, { recursive: true });
    let arch, asar;
    try {
      cp.execFileSync('/usr/bin/hdiutil', ['attach', '-nobrowse', '-readonly', '-mountpoint', mnt, dmg], { stdio: 'pipe' });
      const app = path.join(mnt, 'puff.wire.app');
      arch = cp.execFileSync('/usr/bin/lipo', ['-archs', path.join(app, 'Contents/MacOS/puff.wire')]).toString().trim();
      asar = sha256File(path.join(app, 'Contents/Resources/app.asar'));
      cp.execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', app], { stdio: 'pipe' });
      if (arch !== spec.arch) throw Error(`${spec.short} DMG shipped ${arch} instead of ${spec.arch}`);
      if (asar !== opts.expectedAsar) throw Error(`${spec.short} DMG shipped app.asar ${asar} instead of ${opts.expectedAsar}`);
      if (!fs.lstatSync(path.join(mnt, 'Applications')).isSymbolicLink()) throw Error('Applications alias missing');
    } finally {
      cp.spawnSync('/usr/bin/hdiutil', ['detach', mnt], { stdio: 'ignore' });
    }
    report.push({ label: spec.label, dmg, arch, appAsarSha256: asar, signature: 'verified', bytes: fs.statSync(dmg).size, sha256: sha256File(dmg) });
  }
  console.log(JSON.stringify(report, null, 2));
}

main();
