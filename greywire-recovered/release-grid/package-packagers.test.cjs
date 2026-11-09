/* Input-validation tests for package-mac.cjs and package-win.cjs. No bundle is assembled:
   the positive cases are dry-run, and every negative case must abort before output creation.
   The candidate archive is a local fixture, so this does not depend on any installed app or
   on the gitignored release archives. */
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), assert = require('assert/strict');
const dir = __dirname;
const tmp = '/private/tmp/pw-packager-input-test';
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

// Red-first: this module does not exist before the fix.
const lib = require('./asar-input.cjs');

const winCli = path.join(dir, '../win-port/package-win.cjs');
const macCli = path.join(dir, 'package-mac.cjs');
function run(script, args) {
  return cp.spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}
function assertNoOutput(out) {
  assert.equal(fs.existsSync(out), false, 'output directory was created: ' + out);
}
function candidate() {
  const file = path.join(tmp, 'candidate.asar');
  fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(file, 'stand-in release archive: byte content is irrelevant to the contract\n');
  return file;
}
function macTemplate() {
  const app = path.join(tmp, 'template/puff.wire.app');
  fs.mkdirSync(path.join(app, 'Contents/MacOS'), { recursive: true });
  fs.mkdirSync(path.join(app, 'Contents/Resources'), { recursive: true });
  fs.writeFileSync(path.join(app, 'Contents/MacOS/puff.wire'), 'not a mach-o; dry-run never executes it');
  fs.writeFileSync(path.join(app, 'Contents/Resources/app.asar'), 'template archive');
  fs.writeFileSync(path.join(app, 'Contents/Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>dev.puffwire.app</string>
<key>CFBundleExecutable</key><string>puff.wire</string>
<key>CFBundleShortVersionString</key><string>1.0.0</string>
<key>ElectronAsarIntegrity</key><dict><key>Resources/app.asar</key><dict>
<key>algorithm</key><string>SHA256</string>
<key>hash</key><string>template-hash</string>
</dict></dict>
</dict></plist>`);
  return app;
}
function runtimeDir(name) {
  const runtime = path.join(tmp, name);
  fs.mkdirSync(runtime, { recursive: true });
  return runtime;
}

try {
  fs.rmSync(tmp, { recursive: true, force: true });
  const asar = candidate();
  const hash = sha(asar);

  {
    assert.throws(() => lib.parseArgs([], { name: 'package-win.cjs' }), /--asar/, 'missing --asar was accepted');
    assert.throws(() => lib.parseArgs(['--asar', asar], { name: 'package-win.cjs' }), /app-asar-sha256/, 'missing hash was accepted');
    assert.throws(() => lib.parseArgs(['--asar', asar, '--app-asar-sha256', 'abc'], { name: 'package-win.cjs' }), /64-character/, 'short hash was accepted');
    assert.throws(() => lib.parseArgs(['--asar', asar, '--app-asar-sha256', hash, '--nope'], { name: 'package-win.cjs' }), /unknown argument/, 'unknown flag was accepted');
    const opts = lib.parseArgs(['--asar', asar, '--app-asar-sha256', hash.toUpperCase()], { name: 'package-win.cjs' });
    assert.equal(opts.asar, path.resolve(asar));
    assert.equal(opts.expectedAsar, hash);
    console.log('PASS both packagers share explicit --asar/--app-asar-sha256 parsing');
  }

  {
    assert.deepEqual(lib.validateArchive({ asar, expectedAsar: hash }), {
      asar: path.resolve(asar),
      sha256: hash,
      bytes: fs.statSync(asar).size,
    });
    assert.throws(() => lib.validateArchive({ asar, expectedAsar: '0'.repeat(64) }), /sha256|does not match/i, 'wrong hash was accepted');
    assert.throws(() => lib.validateArchive({ asar: path.join(tmp, 'missing.asar'), expectedAsar: hash }), /missing|cannot read/i, 'missing archive was accepted');
    console.log('PASS candidate archive hash is verified before use');
  }

  {
    const out = path.join(tmp, 'win-missing-hash-out');
    const r = run(winCli, ['--asar', asar, '--out', out]);
    assert.notEqual(r.status, 0, 'Windows packager accepted a missing expected hash');
    assert.match(r.stderr + '\n' + r.stdout, /app-asar-sha256/i, 'Windows missing-hash error is unclear');
    assertNoOutput(out);

    const wrong = path.join(tmp, 'win-wrong-hash-out');
    const w = run(winCli, ['--asar', asar, '--app-asar-sha256', '0'.repeat(64), '--runtime', runtimeDir('win-runtime'), '--out', wrong]);
    assert.notEqual(w.status, 0, 'Windows packager accepted the wrong candidate archive');
    assert.match(w.stderr + '\n' + w.stdout, /sha256|does not match/i, 'Windows wrong-hash error is unclear');
    assertNoOutput(wrong);
    console.log('PASS Windows packager aborts before output on bad input');
  }

  {
    const out = path.join(tmp, 'win-dry-out');
    const r = run(winCli, ['--asar', asar, '--app-asar-sha256', hash, '--runtime', runtimeDir('win-runtime'), '--out', out, '--dry-run']);
    assert.equal(r.status, 0, r.stderr + '\n' + r.stdout);
    const report = JSON.parse(r.stdout);
    assert.equal(report.dryRun, true, 'Windows dry-run marker missing');
    assert.equal(report.appAsarSha256, hash, 'Windows dry-run lost the pinned archive');
    assert.equal(report.asar, path.resolve(asar), 'Windows dry-run lost the candidate path');
    assertNoOutput(out);
    console.log('PASS Windows dry-run validates the candidate without assembling a zip');
  }

  {
    const out = path.join(tmp, 'mac-missing-hash-out');
    const r = run(macCli, ['--asar', asar, '--out', out]);
    assert.notEqual(r.status, 0, 'macOS packager accepted a missing expected hash');
    assert.match(r.stderr + '\n' + r.stdout, /app-asar-sha256/i, 'macOS missing-hash error is unclear');
    assertNoOutput(out);

    const wrong = path.join(tmp, 'mac-wrong-hash-out');
    const w = run(macCli, ['--asar', asar, '--app-asar-sha256', '0'.repeat(64), '--out', wrong]);
    assert.notEqual(w.status, 0, 'macOS packager accepted the wrong candidate archive');
    assert.match(w.stderr + '\n' + w.stdout, /sha256|does not match/i, 'macOS wrong-hash error is unclear');
    assertNoOutput(wrong);
    console.log('PASS macOS packager aborts before output on bad input');
  }

  {
    const out = path.join(tmp, 'mac-dry-out');
    const r = run(macCli, [
      '--asar', asar,
      '--app-asar-sha256', hash,
      '--template', macTemplate(),
      '--runtime', runtimeDir('mac-runtime/Electron.app'),
      '--out', out,
      '--dry-run',
    ]);
    assert.equal(r.status, 0, r.stderr + '\n' + r.stdout);
    const report = JSON.parse(r.stdout);
    assert.equal(report.dryRun, true, 'macOS dry-run marker missing');
    assert.equal(report.appAsarSha256, hash, 'macOS dry-run lost the pinned archive');
    assert.deepEqual(report.targets.map((t) => t.target), ['arm64', 'x64'], 'macOS dry-run lost a target');
    assertNoOutput(out);
    console.log('PASS macOS dry-run plans both architectures from the same candidate archive');
  }

  {
    const template = macTemplate();
    const out = path.join(template, 'Contents');
    const r = run(macCli, [
      '--asar', asar,
      '--app-asar-sha256', hash,
      '--template', template,
      '--runtime', runtimeDir('mac-runtime/Electron.app'),
      '--out', out,
      '--dry-run',
    ]);
    assert.notEqual(r.status, 0, 'an --out inside the template was accepted');
    assert.match(r.stderr + '\n' + r.stdout, /refusing to use --out/i, 'unsafe-out error is unclear');
    assert.equal(fs.existsSync(path.join(out, 'puff.wire-arm64')), false, 'unsafe --out was populated');
    console.log('PASS macOS refuses an --out that would touch the template app');
  }

  {
    const out = path.join(tmp, 'mac-bad-template-out');
    const wrongTemplate = path.join(tmp, 'wrong-template/puff.wire.app');
    fs.mkdirSync(path.join(wrongTemplate, 'Contents/MacOS'), { recursive: true });
    fs.mkdirSync(path.join(wrongTemplate, 'Contents/Resources'), { recursive: true });
    fs.writeFileSync(path.join(wrongTemplate, 'Contents/MacOS/puff.wire'), 'x');
    fs.writeFileSync(path.join(wrongTemplate, 'Contents/Resources/app.asar'), 'x');
    fs.writeFileSync(path.join(wrongTemplate, 'Contents/Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>com.example.not-puffwire</string>
<key>CFBundleExecutable</key><string>puff.wire</string>
<key>CFBundleShortVersionString</key><string>1.0.0</string>
</dict></plist>`);
    const r = run(macCli, [
      '--asar', asar,
      '--app-asar-sha256', hash,
      '--template', wrongTemplate,
      '--runtime', runtimeDir('mac-runtime/Electron.app'),
      '--out', out,
      '--dry-run',
    ]);
    assert.notEqual(r.status, 0, 'wrong template identity was accepted');
    assert.match(r.stderr + '\n' + r.stdout, /CFBundleIdentifier|identity/i, 'wrong-template error is unclear');
    assertNoOutput(out);
    console.log('PASS macOS template identity is checked before output');
  }

  console.log('PASS package-mac/package-win input validation');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
