/* Shared release-archive input for package-mac.cjs and package-win.cjs.
   Both packagers must be pointed at the SAME archive and pin its SHA-256, so a
   bundle can be assembled from a candidate layer without installing it first.
   Nothing here creates an output directory or touches the template app. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const SHA256_RE = /^[0-9a-f]{64}$/i;

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function usage(spec) {
  const extra = [];
  if (spec.allowTemplate) extra.push('[--template <app>]');
  if (spec.allowX64Only) extra.push('[--x64-only]');
  extra.push('[--runtime <dir>]', '[--out <dir>]', '[--dry-run]');
  return `Usage: node ${spec.name} --asar <path> --app-asar-sha256 <64-hex> ${extra.join(' ')}

--asar is the release archive that must ship in the bundle; --app-asar-sha256 pins it.
The archive hash is checked before any output is created or copied.
--dry-run validates the inputs and prints the plan without assembling anything.`;
}

function parseArgs(argv, spec) {
  const opts = {
    asar: null,
    expectedAsar: null,
    out: spec.defaultOut,
    runtime: spec.defaultRuntime ?? null,
    template: spec.defaultTemplate ?? null,
    dryRun: false,
    x64Only: false,
    help: false,
  };
  const need = (i, flag) => {
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw Error(`${flag} needs a value`);
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--asar') opts.asar = need(i++, '--asar');
    else if (arg === '--app-asar-sha256') opts.expectedAsar = need(i++, '--app-asar-sha256');
    else if (arg === '--out') opts.out = need(i++, '--out');
    else if (arg === '--runtime') opts.runtime = need(i++, '--runtime');
    else if (arg === '--template' && spec.allowTemplate) opts.template = need(i++, '--template');
    else if (arg === '--x64-only' && spec.allowX64Only) opts.x64Only = true;
    else throw Error(`unknown argument: ${arg}\n\n${usage(spec)}`);
  }
  if (opts.help) return opts;
  if (!opts.asar) throw Error(`--asar <path> is required; no implicit layer archive is used\n\n${usage(spec)}`);
  if (!opts.expectedAsar) throw Error(`--app-asar-sha256 <64-hex> is required\n\n${usage(spec)}`);
  if (!SHA256_RE.test(opts.expectedAsar)) throw Error('--app-asar-sha256 must be a 64-character hex SHA-256');
  opts.asar = path.resolve(opts.asar);
  if (opts.out) opts.out = path.resolve(opts.out);
  opts.expectedAsar = opts.expectedAsar.toLowerCase();
  if (opts.runtime) opts.runtime = path.resolve(opts.runtime);
  if (opts.template) opts.template = path.resolve(opts.template);
  return opts;
}

/** Read-only: the candidate exists and is exactly the archive the caller pinned. */
function validateArchive({ asar, expectedAsar }) {
  const file = path.resolve(asar);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw Error(`candidate archive missing: ${file}`);
  const actual = sha256File(file);
  if (actual !== expectedAsar) {
    throw Error(`candidate archive sha256 is ${actual}, but --app-asar-sha256 is ${expectedAsar}`);
  }
  return { asar: file, sha256: actual, bytes: fs.statSync(file).size };
}

module.exports = { SHA256_RE, sha256File, usage, parseArgs, validateArchive };
