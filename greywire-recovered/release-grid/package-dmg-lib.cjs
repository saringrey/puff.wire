/* Explicit input parsing and read-only source validation for package-dmg.cjs.
   Nothing here creates an output directory, runs hdiutil, or writes a DMG. */
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');

const APP_ID = 'dev.puffwire.app';
const APP_EXECUTABLE = 'puff.wire';
const TARGETS = {
  arm64: { dir: 'puff.wire-arm64/puff.wire.app', arch: 'arm64', label: 'Apple Silicon', short: 'apple-silicon' },
  x64: { dir: 'puff.wire-x64/puff.wire.app', arch: 'x86_64', label: 'Intel', short: 'intel' },
};

const usage = () => `Usage: node package-dmg.cjs --source <build-root> --app-asar-sha256 <64-hex> [--target arm64|x64|both] [--out <dir>] [--dry-run]

<build-root> must contain:
  ${TARGETS.arm64.dir}
  ${TARGETS.x64.dir}
Only the selected --target directories are required (default: both).
The source app.asar hash must match --app-asar-sha256 on every selected target.
--dry-run validates and prints the plan without creating output or a DMG.`;

function parseArgs(argv) {
  const opts = { source: null, expectedAsar: null, out: path.join(__dirname, 'downloads'), target: 'both', dryRun: false, help: false };
  const need = (i, flag) => {
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw Error(`${flag} needs a value`);
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--source') opts.source = need(i++, '--source');
    else if (arg === '--app-asar-sha256') opts.expectedAsar = need(i++, '--app-asar-sha256');
    else if (arg === '--out') opts.out = need(i++, '--out');
    else if (arg === '--target') opts.target = need(i++, '--target');
    else throw Error(`unknown argument: ${arg}\n\n${usage()}`);
  }
  if (opts.help) return opts;
  if (!opts.source) throw Error(`--source <build-root> is required; no implicit build path is used\n\n${usage()}`);
  if (!opts.expectedAsar) throw Error(`--app-asar-sha256 <64-hex> is required\n\n${usage()}`);
  if (!/^[0-9a-f]{64}$/i.test(opts.expectedAsar)) throw Error('--app-asar-sha256 must be a 64-character hex SHA-256');
  if (!['arm64', 'x64', 'both'].includes(opts.target)) throw Error('--target must be arm64, x64 or both');
  opts.source = path.resolve(opts.source);
  opts.out = path.resolve(opts.out);
  opts.expectedAsar = opts.expectedAsar.toLowerCase();
  return opts;
}

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function plistValue(plist, key) {
  try {
    return cp.execFileSync('/usr/libexec/PlistBuddy', ['-c', `Print :${key}`, plist], { encoding: 'utf8' }).trim();
  } catch (e) {
    throw Error(`cannot read ${key} from ${plist}: ${e.message}`);
  }
}

function archOf(file) {
  try {
    return cp.execFileSync('/usr/bin/lipo', ['-archs', file], { encoding: 'utf8' }).trim();
  } catch (e) {
    throw Error(`cannot read architecture of ${file}: ${e.message}`);
  }
}

function validateTarget(source, expectedAsar, target) {
  const spec = TARGETS[target];
  const app = path.join(source, spec.dir);
  const rel = path.relative(source, app);
  if (!fs.existsSync(app) || !fs.statSync(app).isDirectory()) throw Error(`source app missing: ${rel}`);
  const plist = path.join(app, 'Contents/Info.plist');
  const executable = path.join(app, 'Contents/MacOS', APP_EXECUTABLE);
  const asar = path.join(app, 'Contents/Resources/app.asar');
  for (const [label, file] of [['Info.plist', plist], ['executable', executable], ['app.asar', asar]]) {
    if (!fs.existsSync(file)) throw Error(`source app is incomplete: ${rel}/Contents/${label === 'Info.plist' ? 'Info.plist' : label === 'executable' ? 'MacOS/' + APP_EXECUTABLE : 'Resources/app.asar'} missing`);
  }

  const bundleId = plistValue(plist, 'CFBundleIdentifier');
  if (bundleId !== APP_ID) throw Error(`${rel}: CFBundleIdentifier is "${bundleId}", expected "${APP_ID}"`);
  const exeName = plistValue(plist, 'CFBundleExecutable');
  if (exeName !== APP_EXECUTABLE) throw Error(`${rel}: CFBundleExecutable is "${exeName}", expected "${APP_EXECUTABLE}"`);

  const actualAsar = sha256File(asar);
  if (actualAsar !== expectedAsar) {
    throw Error(`${rel}: app.asar sha256 is ${actualAsar}, but --app-asar-sha256 is ${expectedAsar}`);
  }

  const arch = archOf(executable);
  if (arch !== spec.arch) throw Error(`${rel}: executable architecture is "${arch}", expected "${spec.arch}"`);

  try {
    cp.execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', app], { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    const detail = (e.stderr && e.stderr.toString().trim()) || e.message;
    throw Error(`${rel}: source signature does not verify: ${detail}`);
  }

  return { target, app, arch, bundleIdentifier: bundleId, executable: exeName, appAsarSha256: actualAsar, label: spec.label, short: spec.short };
}

/** Read-only. Validates every selected app exists, is the right product/arch, has the expected
    archive and a valid signature. Never creates output. */
function validateSource(opts) {
  if (!opts.source) throw Error('--source is required');
  if (!fs.existsSync(opts.source) || !fs.statSync(opts.source).isDirectory()) throw Error(`source build root missing: ${opts.source}`);
  const targets = opts.target === 'both' ? ['arm64', 'x64'] : [opts.target];
  return { source: opts.source, targets: targets.map((t) => validateTarget(opts.source, opts.expectedAsar, t)) };
}

module.exports = { APP_ID, APP_EXECUTABLE, TARGETS, usage, parseArgs, sha256File, plistValue, validateSource };
