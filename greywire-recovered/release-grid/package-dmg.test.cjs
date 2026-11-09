/* Input-validation tests for package-dmg.cjs. No DMG is produced:
   the positive case is dry-run, and every negative case must abort before output creation. */
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), assert = require('assert/strict');
const dir = __dirname, cli = path.join(dir, 'package-dmg.cjs');
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const APP = path.join(dir, 'downloads/puff.wire.app');
const APP_ASAR = path.join(APP, 'Contents/Resources/app.asar');
const tmp = '/private/tmp/pw-dmg-validation-test';

// downloads/ is gitignored, so this suite has no fixture on a clean checkout. Fail loudly and
// skip rather than reporting a broken test: the CLI contract is still covered on a build host.
if (!fs.existsSync(APP_ASAR)) {
  console.log('SKIP package-dmg input validation: local fixture missing at ' + APP_ASAR);
  console.log('     (downloads/ is gitignored; run package-mac.cjs with --asar to assemble a bundle first.)');
  process.exit(0);
}
const HASH = sha(APP_ASAR);

// Red-first: this module does not exist before the fix.
require('./package-dmg-lib.cjs');

function run(args) {
  return cp.spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
}
function fixture() {
  fs.rmSync(tmp, { recursive: true, force: true });
  const build = path.join(tmp, 'build');
  fs.mkdirSync(path.join(build, 'puff.wire-arm64'), { recursive: true });
  fs.symlinkSync(APP, path.join(build, 'puff.wire-arm64/puff.wire.app'), 'dir');
  return build;
}
function wrongIdentityBuild() {
  const app = path.join(tmp, 'wrong-build/puff.wire-arm64/puff.wire.app');
  fs.mkdirSync(path.join(app, 'Contents/MacOS'), { recursive: true });
  fs.mkdirSync(path.join(app, 'Contents/Resources'), { recursive: true });
  fs.writeFileSync(path.join(app, 'Contents/Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>com.example.not-puffwire</string>
<key>CFBundleExecutable</key><string>puff.wire</string>
</dict></plist>`);
  fs.symlinkSync(path.join(APP, 'Contents/MacOS/puff.wire'), path.join(app, 'Contents/MacOS/puff.wire'));
  fs.symlinkSync(path.join(APP, 'Contents/Resources/app.asar'), path.join(app, 'Contents/Resources/app.asar'));
  return path.join(tmp, 'wrong-build');
}
function assertNoOutput(out) {
  assert.equal(fs.existsSync(out), false, 'output directory was created: ' + out);
  assert.equal(fs.readdirSync(tmp).some((f) => f.endsWith('.dmg')), false, 'a DMG was produced');
}

try {
  const build = fixture();

  {
    const out = path.join(tmp, 'ok-out');
    const r = run(['--source', build, '--app-asar-sha256', HASH, '--target', 'arm64', '--out', out, '--dry-run']);
    assert.equal(r.status, 0, r.stderr + '\n' + r.stdout);
    assert.match(r.stdout, /dryRun/, 'dry-run report missing');
    assertNoOutput(out);
    console.log('PASS correct source + hash validates in dry-run');
  }

  {
    const out = path.join(tmp, 'bad-hash-out');
    const r = run(['--source', build, '--app-asar-sha256', '0'.repeat(64), '--target', 'arm64', '--out', out]);
    assert.notEqual(r.status, 0, 'wrong hash was accepted');
    assert.match(r.stderr + '\n' + r.stdout, /app\.asar|sha-?256/i, 'wrong-hash error is unclear');
    assertNoOutput(out);
    console.log('PASS wrong app.asar hash is rejected before output creation');
  }

  {
    const out = path.join(tmp, 'missing-source-out');
    const r = run(['--source', path.join(tmp, 'does-not-exist'), '--app-asar-sha256', HASH, '--target', 'arm64', '--out', out]);
    assert.notEqual(r.status, 0, 'missing source was accepted');
    assert.match(r.stderr + '\n' + r.stdout, /source/i, 'missing-source error is unclear');
    assertNoOutput(out);
    console.log('PASS missing source is rejected');
  }

  {
    const out = path.join(tmp, 'wrong-id-out');
    const r = run(['--source', wrongIdentityBuild(), '--app-asar-sha256', HASH, '--target', 'arm64', '--out', out]);
    assert.notEqual(r.status, 0, 'wrong bundle identity was accepted');
    assert.match(r.stderr + '\n' + r.stdout, /CFBundleIdentifier|identity/i, 'wrong-identity error is unclear');
    assertNoOutput(out);
    console.log('PASS stale/wrong source identity is rejected before output creation');
  }

  {
    const out = path.join(tmp, 'missing-hash-out');
    const r = run(['--source', build, '--target', 'arm64', '--out', out]);
    assert.notEqual(r.status, 0, 'missing expected hash was accepted');
    assert.match(r.stderr + '\n' + r.stdout, /app-asar-sha256/i, 'missing-hash error is unclear');
    assertNoOutput(out);
    console.log('PASS missing expected app.asar hash is rejected');
  }

  console.log('PASS package-dmg input validation');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
