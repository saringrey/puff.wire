/* Assemble the portable Windows build: Electron's win32-x64 runtime plus an explicitly
   supplied app.asar. The renderer is architecture-independent and the app has no native
   modules, so the same archive the Mac runs is the archive Windows runs. Only the runtime
   changes. The candidate archive and its SHA-256 are required arguments, so this never
   silently ships a layer archive by convention. */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { parseArgs, sha256File, usage, validateArchive } = require('../release-grid/asar-input.cjs');
const DEFAULT_RUNTIME = '/private/tmp/pw-dist/win';
const NAME = 'puff.wire-1.0.0-windows-x64';

// PE machine field, read out of the DOS header's e_lfanew. 0x8664 = AMD64.
function machineOf(file) {
  const b = fs.readFileSync(file);
  if (b.length < 0x40 || b.toString('latin1', 0, 2) !== 'MZ') return 'not-pe';
  const off = b.readUInt32LE(0x3c);
  if (b.readUInt32LE(off) !== 0x4550) return 'bad-sig';
  const m = b.readUInt16LE(off + 4);
  return { 0x8664: 'x64', 0x14c: 'x86', 0xaa64: 'arm64' }[m] || 'unknown-0x' + m.toString(16);
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2), {
      name: 'package-win.cjs',
      defaultOut: path.join(__dirname, 'downloads'),
      defaultRuntime: DEFAULT_RUNTIME,
    });
  } catch (e) {
    console.error('package-win: ' + e.message);
    process.exitCode = 1;
    return;
  }
  if (opts.help) {
    console.log(usage({ name: 'package-win.cjs' }));
    return;
  }

  let archive;
  try {
    archive = validateArchive(opts);
    if (!opts.runtime || !fs.existsSync(opts.runtime) || !fs.statSync(opts.runtime).isDirectory()) {
      throw Error(`Electron win32-x64 runtime missing: ${opts.runtime}`);
    }
  } catch (e) {
    console.error('package-win: ' + e.message);
    process.exitCode = 1;
    return;
  }

  const TARGET = path.join(opts.out, NAME);
  const zip = path.join(opts.out, NAME + '.zip');
  if (opts.dryRun) {
    console.log(JSON.stringify({
      dryRun: true,
      asar: archive.asar,
      appAsarSha256: archive.sha256,
      runtime: opts.runtime,
      output: TARGET,
      zip,
    }, null, 2));
    return;
  }

  fs.rmSync(TARGET, { recursive: true, force: true });
  fs.mkdirSync(TARGET, { recursive: true });
  for (const entry of fs.readdirSync(opts.runtime)) {
    if (entry === 'electron.exe') continue;
    cp.execFileSync('/usr/bin/ditto', [path.join(opts.runtime, entry), path.join(TARGET, entry)]);
  }
  fs.copyFileSync(path.join(opts.runtime, 'electron.exe'), path.join(TARGET, 'puff.wire.exe'));
  fs.rmSync(path.join(TARGET, 'resources', 'default_app.asar'), { force: true });
  fs.copyFileSync(archive.asar, path.join(TARGET, 'resources', 'app.asar'));

  const problems = [];
  for (const f of fs.readdirSync(TARGET)) {
    if (!/\.(exe|dll)$/i.test(f)) continue;
    const m = machineOf(path.join(TARGET, f));
    if (m !== 'x64') problems.push(f + ' is ' + m);
  }
  if (problems.length) throw Error('architecture problems:\n' + problems.join('\n'));

  for (const required of ['icudtl.dat', 'resources.pak', 'chrome_100_percent.pak', 'chrome_200_percent.pak', 'snapshot_blob.bin', 'v8_context_snapshot.bin', 'ffmpeg.dll', 'd3dcompiler_47.dll', 'dxcompiler.dll', 'electron_wer.dll', 'vulkan-1.dll', 'vk_swiftshader.dll', 'vk_swiftshader_icd.json', 'locales', 'resources/app.asar']) {
    if (!fs.existsSync(path.join(TARGET, required))) problems.push('missing ' + required);
  }
  if (problems.length) throw Error(problems.join('\n'));

  const locales = fs.readdirSync(path.join(TARGET, 'locales')).length;
  const shipped = sha256File(path.join(TARGET, 'resources', 'app.asar'));
  if (shipped !== archive.sha256) {
    throw Error(`app.asar did not survive the copy: ${shipped} instead of ${archive.sha256}`);
  }

  fs.rmSync(zip, { force: true });
  cp.execFileSync('/usr/bin/ditto', ['-c', '-k', '--keepParent', TARGET, zip]);

  console.log(JSON.stringify({
    exe: 'puff.wire.exe',
    pe: 'all .exe/.dll are AMD64',
    asar: archive.asar,
    asarSha256: shipped,
    locales,
    runtimeVersion: fs.readFileSync(path.join(TARGET, 'version'), 'utf8').trim(),
    zip,
    zipBytes: fs.statSync(zip).size,
    zipSha256: sha256File(zip),
  }, null, 2));
}

main();
