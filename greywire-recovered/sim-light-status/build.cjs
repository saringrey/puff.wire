/* Build the simulator light-status candidate from the installed win-port archive.
   Only the renderer simulator driver is patched; every other byte stays identical. */
const fs = require('fs'), path = require('path'), asar = require('../../peak-desktop/node_modules/@electron/asar');
const dir = __dirname, base = path.join(dir, 'baseline'), stage = path.join(dir, 'stage');
fs.rmSync(stage, { recursive: true, force: true });
fs.cpSync(base, stage, { recursive: true });

const html = fs.readFileSync(path.join(stage, 'dist/index.html'), 'utf8');
const entry = html.match(/src="\.\/(.*?)"/)[1];
const entryPath = path.join(stage, 'dist', entry);
let code = fs.readFileSync(entryPath, 'utf8');
const rep = (from, to, count = 1) => {
  const n = code.split(from).length - 1;
  if (n !== count) throw Error(`renderer: expected ${count} of ${JSON.stringify(from.slice(0, 70))}, found ${n}`);
  code = code.split(from).join(to);
};

// The simulator never reported light frames, so the Lighting Studio status stayed on
// "Waiting for the first light frame…" even while the preview ran. Emit the same
// LightStatus shape the hardware driver already uses; nothing else changes.
rep(`  emit() {
    this.h && this.h.onTelemetry(this.snap());
  }`,
`  emit() {
    this.h && this.h.onTelemetry(this.snap());
  }
  lightOk(detail) {
    this.h && this.h.onLightStatus && this.h.onLightStatus({ ok: true, detail, at: Date.now() });
  }`);

rep(`  async setLight() {
  }`,
`  async setLight(mode) {
    this.lightOk("Simulator light: " + mode);
  }`);

rep(`  async setProfileLight() {
  }`,
`  async setProfileLight() {
    this.lightOk("Simulator profile colour saved");
  }`);

rep(`  async streamLight() {
  }`,
`  async streamLight() {
    this.lightOk("Simulator preview");
  }`);

fs.writeFileSync(entryPath, code);
asar.createPackage(stage, path.join(dir, 'app.asar')).then(() => console.log('Built sim-light-status layer from ' + entry));
