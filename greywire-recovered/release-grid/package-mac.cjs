/* Assemble distributable macOS bundles for both Apple Silicon and Intel from the INSTALLED app.
   The installed bundle carries every recovered layer; peak-desktop source is older and would ship
   the pre-rename identity, so this never rebuilds from source. Only the architecture-specific
   Electron runtime is swapped - app.asar, Info.plist identity and icons are preserved. */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const APP = '/Applications/puff.wire.app';
const RUNTIME = '/private/tmp/pw-dist/x64/Electron.app';
const OUT = '/private/tmp/pw-dist/mac';
const X64 = process.argv.includes('--x64-only') ? true : false;

const shasum = (p) => cp.execFileSync('/usr/bin/shasum', ['-a', '256', p]).toString().split(' ')[0];
const ditto = (from, to) => cp.execFileSync('/usr/bin/ditto', [from, to]);
const archs = (p) => cp.execFileSync('/usr/bin/lipo', ['-archs', p]).toString().trim();

const version = cp.execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleShortVersionString', path.join(APP, 'Contents/Info.plist')]).toString().trim();

function swapRuntime(target) {
  const entries = fs.readdirSync(path.join(RUNTIME, 'Contents/Frameworks'));
  // Whole frameworks: Electron Framework (with its Libraries/Helpers), Mantle, ReactiveObjC, Squirrel.
  for (const name of entries.filter((e) => e.endsWith('.framework'))) {
    const dst = path.join(target, 'Contents/Frameworks', name);
    fs.rmSync(dst, { recursive: true, force: true });
    ditto(path.join(RUNTIME, 'Contents/Frameworks', name), dst);
  }
  // Helper apps: keep the renamed bundle wrappers (their plists name puff.wire Helper*), swap only the Mach-O.
  for (const helper of fs.readdirSync(path.join(target, 'Contents/Frameworks')).filter((e) => e.endsWith('.app'))) {
    const base = helper.replace(/^puff\.wire/, 'Electron').replace(/\.app$/, '');
    const srcExe = path.join(RUNTIME, 'Contents/Frameworks', base + '.app', 'Contents/MacOS', base);
    const dstDir = path.join(target, 'Contents/Frameworks', helper, 'Contents/MacOS');
    if (!fs.existsSync(srcExe)) throw Error('missing x64 helper binary for ' + helper + ' (looked for ' + srcExe + ')');
    fs.rmSync(dstDir, { recursive: true, force: true });
    fs.mkdirSync(dstDir, { recursive: true });
    ditto(srcExe, path.join(dstDir, helper.replace(/\.app$/, '')));
  }
  // Main executable.
  const mainDir = path.join(target, 'Contents/MacOS');
  fs.rmSync(mainDir, { recursive: true, force: true });
  fs.mkdirSync(mainDir, { recursive: true });
  ditto(path.join(RUNTIME, 'Contents/MacOS/Electron'), path.join(mainDir, 'puff.wire'));
}

function sign(target) {
  cp.execFileSync('/usr/bin/codesign', ['--remove-signature', target], { stdio: 'pipe' });
  cp.execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', target], { stdio: 'inherit' });
  cp.execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', target], { stdio: 'inherit' });
}

function audit(target) {
  const found = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { walk(p); continue; }
      try { fs.accessSync(p, fs.constants.X_OK); } catch { continue; }
      let a; try { a = archs(p); } catch { continue; }
      if (!a) continue;
      (found[a] ||= []).push(path.relative(target, p));
    }
  };
  walk(target);
  return found;
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const builds = [];
if (!X64) {
  const arm = path.join(OUT, 'puff.wire-arm64/puff.wire.app');
  fs.mkdirSync(path.dirname(arm), { recursive: true });
  ditto(APP, arm);
  sign(arm);
  builds.push({ label: 'arm64', app: arm, dir: path.dirname(arm) });
}
{
  const x64 = path.join(OUT, 'puff.wire-x64/puff.wire.app');
  fs.mkdirSync(path.dirname(x64), { recursive: true });
  ditto(APP, x64);
  swapRuntime(x64);
  sign(x64);
  builds.push({ label: 'x86_64', app: x64, dir: path.dirname(x64) });
}

for (const b of builds) {
  const table = audit(b.app);
  const kinds = Object.keys(table);
  console.log(`\n${b.label}: ${kinds.map((k) => k + ' x' + table[k].length).join(', ')}`);
  const want = b.label === 'arm64' ? 'arm64' : 'x86_64';
  const wrong = kinds.filter((k) => k !== want);
  if (wrong.length) throw Error(`${b.label} bundle has mixed architectures: ${wrong.map((k) => k + ' -> ' + table[k].join(', ')).join(' | ')}`);
}

console.log('\nversion ' + version + '  built: ' + builds.map((b) => b.label).join(' + '));
console.log(OUT);
