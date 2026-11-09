/* Assemble the portable Windows build: Electron's win32-x64 runtime plus our app.asar.
   The renderer is architecture-independent and the app has no native modules, so the same
   archive the Mac runs is the archive Windows runs. Only the runtime changes. */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const RUNTIME = '/private/tmp/pw-dist/win';
const ASAR = path.join(__dirname, 'app.asar');
const OUT = path.join(__dirname, 'downloads');
const NAME = 'puff.wire-1.0.0-windows-x64';
const TARGET = path.join(OUT, NAME);

const sha = (p) => cp.execFileSync('/usr/bin/shasum', ['-a', '256', p]).toString().split(' ')[0];

// PE machine field, read out of the DOS header's e_lfanew. 0x8664 = AMD64.
function machineOf(file) {
  const b = fs.readFileSync(file);
  if (b.length < 0x40 || b.toString('latin1', 0, 2) !== 'MZ') return 'not-pe';
  const off = b.readUInt32LE(0x3c);
  if (b.readUInt32LE(off) !== 0x4550) return 'bad-sig';
  const m = b.readUInt16LE(off + 4);
  return { 0x8664: 'x64', 0x14c: 'x86', 0xaa64: 'arm64' }[m] || 'unknown-0x' + m.toString(16);
}

fs.rmSync(TARGET, { recursive: true, force: true });
fs.mkdirSync(TARGET, { recursive: true });
for (const entry of fs.readdirSync(RUNTIME)) {
  if (entry === 'electron.exe') continue;
  cp.execFileSync('/usr/bin/ditto', [path.join(RUNTIME, entry), path.join(TARGET, entry)]);
}
fs.copyFileSync(path.join(RUNTIME, 'electron.exe'), path.join(TARGET, 'puff.wire.exe'));
fs.rmSync(path.join(TARGET, 'resources', 'default_app.asar'), { force: true });
fs.copyFileSync(ASAR, path.join(TARGET, 'resources', 'app.asar'));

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
const same = sha(ASAR) === sha(path.join(TARGET, 'resources', 'app.asar'));
if (!same) throw Error('app.asar did not survive the copy');

const zip = path.join(OUT, NAME + '.zip');
fs.rmSync(zip, { force: true });
cp.execFileSync('/usr/bin/ditto', ['-c', '-k', '--keepParent', TARGET, zip]);

console.log(JSON.stringify({
  exe: 'puff.wire.exe',
  pe: 'all .exe/.dll are AMD64',
  asarSha256: sha(ASAR),
  locales,
  runtimeVersion: fs.readFileSync(path.join(TARGET, 'version'), 'utf8').trim(),
  zip,
  zipBytes: fs.statSync(zip).size,
  zipSha256: sha(zip),
}, null, 2));
