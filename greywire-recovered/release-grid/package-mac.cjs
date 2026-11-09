/* Assemble distributable macOS bundles from the installed app's identity/runtime plus an
   explicitly supplied release archive. The installed bundle carries every recovered layer;
   peak-desktop source is older and would ship the pre-rename identity, so this never rebuilds
   from source. Only the architecture-specific Electron runtime is swapped; app.asar,
   Info.plist identity and icons are preserved except for the supplied archive and its
   ElectronAsarIntegrity hash. The candidate archive is pinned by SHA-256 and validated before
   any output is created, and /Applications is never written. */
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const { parseArgs, sha256File, usage, validateArchive } = require('./asar-input.cjs');
const { plistValue } = require('./package-dmg-lib.cjs');

const DEFAULT_TEMPLATE = '/Applications/puff.wire.app';
const DEFAULT_RUNTIME = '/private/tmp/pw-dist/x64/Electron.app';
const DEFAULT_OUT = '/private/tmp/pw-dist/mac';
const APP_ID = 'dev.puffwire.app';
const APP_EXECUTABLE = 'puff.wire';

const ditto = (from, to) => cp.execFileSync('/usr/bin/ditto', [from, to]);
const archs = (p) => cp.execFileSync('/usr/bin/lipo', ['-archs', p]).toString().trim();

function swapRuntime(target, runtime) {
  const entries = fs.readdirSync(path.join(runtime, 'Contents/Frameworks'));
  // Whole frameworks: Electron Framework (with its Libraries/Helpers), Mantle, ReactiveObjC, Squirrel.
  for (const name of entries.filter((e) => e.endsWith('.framework'))) {
    const dst = path.join(target, 'Contents/Frameworks', name);
    fs.rmSync(dst, { recursive: true, force: true });
    ditto(path.join(runtime, 'Contents/Frameworks', name), dst);
  }
  // Helper apps: keep the renamed bundle wrappers (their plists name puff.wire Helper*), swap only the Mach-O.
  for (const helper of fs.readdirSync(path.join(target, 'Contents/Frameworks')).filter((e) => e.endsWith('.app'))) {
    const base = helper.replace(/^puff\.wire/, 'Electron').replace(/\.app$/, '');
    const srcExe = path.join(runtime, 'Contents/Frameworks', base + '.app', 'Contents/MacOS', base);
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
  ditto(path.join(runtime, 'Contents/MacOS/Electron'), path.join(mainDir, 'puff.wire'));
}

/** Replace the template's archive with the pinned candidate and prove the copy. */
function replaceArchive(target, archive) {
  const dst = path.join(target, 'Contents/Resources/app.asar');
  fs.copyFileSync(archive.asar, dst);
  const shipped = sha256File(dst);
  if (shipped !== archive.sha256) {
    throw Error(`app.asar did not survive the copy: ${shipped} instead of ${archive.sha256}`);
  }
  return shipped;
}

/** Electron checks this header hash at launch; it must describe the archive we just wrote. */
function setAsarIntegrity(target) {
  const plist = path.join(target, 'Contents/Info.plist');
  // Lazy: the packager must still parse/validate on a machine without peak-desktop deps.
  const asar = require(path.join(__dirname, '../../peak-desktop/node_modules/@electron/asar'));
  const integrity = crypto
    .createHash('sha256')
    .update(asar.getRawHeader(path.join(target, 'Contents/Resources/app.asar')).headerString)
    .digest('hex');
  cp.execFileSync('/usr/libexec/PlistBuddy', ['-c', `Set :ElectronAsarIntegrity:Resources/app.asar:hash ${integrity}`, plist], { stdio: 'pipe' });
  return integrity;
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

function validateTemplate(template) {
  if (!template || !fs.existsSync(template) || !fs.statSync(template).isDirectory()) {
    throw Error(`template app missing: ${template}`);
  }
  const plist = path.join(template, 'Contents/Info.plist');
  const executable = path.join(template, 'Contents/MacOS', APP_EXECUTABLE);
  const asar = path.join(template, 'Contents/Resources/app.asar');
  for (const [label, file] of [['Info.plist', plist], ['executable', executable], ['app.asar', asar]]) {
    if (!fs.existsSync(file)) throw Error(`template app is incomplete: ${label} missing at ${file}`);
  }
  const bundleId = plistValue(plist, 'CFBundleIdentifier');
  if (bundleId !== APP_ID) throw Error(`${template}: CFBundleIdentifier is "${bundleId}", expected "${APP_ID}"`);
  const exeName = plistValue(plist, 'CFBundleExecutable');
  if (exeName !== APP_EXECUTABLE) throw Error(`${template}: CFBundleExecutable is "${exeName}", expected "${APP_EXECUTABLE}"`);
  return { template, version: plistValue(plist, 'CFBundleShortVersionString') };
}

/** Never let a configurable --out delete or overwrite the installed template. */
function assertSafeOut(out, template) {
  const contains = (parent, child) => {
    const rel = path.relative(parent, child);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  };
  if (contains(out, template)) throw Error(`refusing to use --out ${out}: the template app is inside it`);
  if (contains(template, out)) throw Error(`refusing to use --out ${out}: it is inside the template app`);
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2), {
      name: 'package-mac.cjs',
      defaultOut: DEFAULT_OUT,
      defaultRuntime: DEFAULT_RUNTIME,
      defaultTemplate: DEFAULT_TEMPLATE,
      allowTemplate: true,
      allowX64Only: true,
    });
  } catch (e) {
    console.error('package-mac: ' + e.message);
    process.exitCode = 1;
    return;
  }
  if (opts.help) {
    console.log(usage({ name: 'package-mac.cjs', allowTemplate: true, allowX64Only: true }));
    return;
  }

  let archive, template;
  try {
    archive = validateArchive(opts);
    template = validateTemplate(opts.template);
    if (!opts.runtime || !fs.existsSync(opts.runtime) || !fs.statSync(opts.runtime).isDirectory()) {
      throw Error(`Electron x64 runtime missing: ${opts.runtime}`);
    }
    assertSafeOut(opts.out, template.template);
  } catch (e) {
    console.error('package-mac: ' + e.message);
    process.exitCode = 1;
    return;
  }

  const targets = [];
  if (!opts.x64Only) targets.push({ target: 'arm64', app: path.join(opts.out, 'puff.wire-arm64/puff.wire.app'), arch: 'arm64', label: 'arm64' });
  targets.push({ target: 'x64', app: path.join(opts.out, 'puff.wire-x64/puff.wire.app'), arch: 'x86_64', label: 'x86_64' });

  if (opts.dryRun) {
    console.log(JSON.stringify({
      dryRun: true,
      template: template.template,
      version: template.version,
      asar: archive.asar,
      appAsarSha256: archive.sha256,
      runtime: opts.runtime,
      output: opts.out,
      targets: targets.map(({ target, app, arch }) => ({ target, app, arch, appAsarSha256: archive.sha256 })),
    }, null, 2));
    return;
  }

  fs.rmSync(opts.out, { recursive: true, force: true });
  fs.mkdirSync(opts.out, { recursive: true });

  const builds = [];
  for (const t of targets) {
    fs.mkdirSync(path.dirname(t.app), { recursive: true });
    ditto(template.template, t.app);
    if (t.target === 'x64') swapRuntime(t.app, opts.runtime);
    const shipped = replaceArchive(t.app, archive);
    setAsarIntegrity(t.app);
    // The archive changed after runtime substitution, so the bundle must be re-signed.
    sign(t.app);
    // Verify the final artifact, not the staging copy.
    const finalHash = sha256File(path.join(t.app, 'Contents/Resources/app.asar'));
    if (finalHash !== archive.sha256) {
      throw Error(`${t.target} bundle shipped app.asar ${finalHash} instead of ${archive.sha256}`);
    }
    builds.push({ label: t.label, app: t.app, dir: path.dirname(t.app), appAsarSha256: shipped });
  }

  for (const b of builds) {
    const table = audit(b.app);
    const kinds = Object.keys(table);
    console.log(`\n${b.label}: ${kinds.map((k) => k + ' x' + table[k].length).join(', ')}`);
    const want = b.label === 'arm64' ? 'arm64' : 'x86_64';
    const wrong = kinds.filter((k) => k !== want);
    if (wrong.length) throw Error(`${b.label} bundle has mixed architectures: ${wrong.map((k) => k + ' -> ' + table[k].join(', ')).join(' | ')}`);
  }

  console.log('\nversion ' + template.version + '  built: ' + builds.map((b) => b.label).join(' + '));
  console.log(JSON.stringify({
    template: template.template,
    asar: archive.asar,
    builds: builds.map(({ label, app, appAsarSha256 }) => ({ label, app, appAsarSha256, signature: 'verified' })),
    output: opts.out,
  }, null, 2));
}

main();
