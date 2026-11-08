const fs = require('fs'), path = require('path'), asar = require('../../peak-desktop/node_modules/@electron/asar'), esbuild = require('../../peak-desktop/node_modules/esbuild');
const dir = __dirname, base = path.join(dir, 'baseline'), stage = path.join(dir, 'stage');
fs.rmSync(stage, { recursive: true, force: true });
fs.cpSync(base, stage, { recursive: true });
const entry = 'dist/assets/index-motion-a4d6bf46fd.js', cssFile = 'dist/assets/index-motion-c99ee46ffd.css';
let code = fs.readFileSync(path.join(stage, entry), 'utf8');
const rep = (from, to, count = 1) => {
  const n = code.split(from).length - 1;
  if (n !== count) throw Error(`expected ${count} of ${JSON.stringify(from.slice(0, 60))}, found ${n}`);
  code = code.split(from).join(to);
};
const slice = (start, end, next) => {
  const a = code.indexOf(start); if (a < 0) throw Error('start missing ' + start);
  const b = code.indexOf(end, a); if (b < 0) throw Error('end missing ' + end);
  code = code.slice(0, a) + next + code.slice(b + end.length);
};

// --- Splash: no centre control. Press anywhere, hold to charge, cue at centre bottom.
slice('s === "gate" && R.createElement("div", { className: "mono-gate gw-gate',
  '"gw-gate-freedom" }, "three clicks", R.createElement("br"), "to freedom"))',
  's === "gate" && R.createElement("div", { className: "mono-gate gw-gate absolute inset-0 z-30" }, R.createElement("h1", { className: "gw-gate-head" }, R.createElement("span", null, "free"), R.createElement("span", null, "your"), R.createElement("span", null, "peak")), R.createElement("p", { className: "gw-press-cue" }, "press&hold"))');
slice('s === "hold" && !splash &&', '}, "hold"))))',
  's === "hold" && !splash && /* @__PURE__ */ R.createElement(R.Fragment, null, /* @__PURE__ */ R.createElement("p", { className: "sr-only" }, "Press and hold anywhere, or Space or Enter, to unlock."), R.createElement("div", { className: "gw-press-layer absolute inset-0 z-30 pointer-events-none" }, /* @__PURE__ */ R.createElement("p", { className: "gw-press-cue" }, "press&hold"), /* @__PURE__ */ R.createElement("span", { className: "gw-press-meter", "aria-hidden": "true" })))');
// One continuous press: the gate advances AND begins charging, so there is no dead click.
rep('mg(Ue) || (Q.current === "hold" && n === "setup" && (J.current = true, se.current ??= an.hold()), Q.current === "tiers" && n === "splash" && dt());',
  'mg(Ue) || (Q.current === "gate" && n === "setup" ? (vt(), J.current = true, se.current ??= an.hold()) : (Q.current === "hold" && n === "setup" && (J.current = true, se.current ??= an.hold()), Q.current === "tiers" && n === "splash" && dt()));');
// The chained rig has to be visible while you decide to free it.
rep('Ze = l === "hold" || l === "tiers" || l === "exit"', 'Ze = l === "gate" || l === "hold" || l === "tiers" || l === "exit"');

// --- Freedom copy: off the main screen, onto the permission steps only.
rep('R.createElement("p", { "data-line": true, className: "font-mega text-[28px] uppercase gw-freedom-right" }, "three clicks to freedom"), ', '');
rep('s === "tiers" && !splash && Hi[d].kind !== "ready" && /* @__PURE__ */ R.createElement("nav", { "aria-label": "Setup steps", className: "mono-steps" }',
  's === "tiers" && Hi[d] && Hi[d].kind === "perm" && /* @__PURE__ */ R.createElement("p", { className: "gw-freedom-code", "aria-hidden": "true" }, "three clicks", R.createElement("br"), "to freedom"), s === "tiers" && !splash && Hi[d].kind !== "ready" && /* @__PURE__ */ R.createElement("nav", { "aria-label": "Setup steps", className: "mono-steps" }');

// --- Permission copy: lowercase, and the simulator drops to plain text under the button.
slice('const titles = { bluetooth:', 'album: "Light up your covers" };',
  'const titles = { bluetooth: "device access", audio: "audio reactivity", alerts: "dab ready notification", music: "move with your music", album: "light up your covers" };');
rep('R.createElement("button", { type: "button", className: "no-drag mono-decline", onClick: () => c("sim") }, "Try simulator")',
  'R.createElement("button", { type: "button", className: "no-drag gw-plain-text", onClick: () => c("sim") }, "simulator")');

// --- Settings: the Sound category is gone and the cues are forced to the default pack.
rep('{ id: "sound", rail: "Sound", word: "SOUND", eyebrow: "Session cues", title: ["Sound"], body: h.jsx(T5, {}) }, ', '');
rep('function o2(n, e = je.getState().soundPack) {', 'function o2(n, e = "cyber") {');
rep('const { soundPack: n, volume: e } = je.getState();', 'const { soundPack: n, volume: e } = { soundPack: "cyber", volume: je.getState().volume };');

// --- New setting keys. Existing profiles have no value for them, so every read defaults.
rep('unit: "F", verboseTelemetry: false,',
  'unit: "F", verboseTelemetry: false, boostDeltaF: 10, boostHoldS: 15, swabTempF: 135, swabHoldS: 20, warnLeadS: 10, lightCeiling: 100, fieldDensity: 14, fieldFps: 0, telemetryPollMs: 300,');
rep('d.boost(qs.tempF, qs.durationS);', 'd.boost(je.getState().boostDeltaF ?? qs.tempF, je.getState().boostHoldS ?? qs.durationS);');
rep('setLiveTarget(mw.tempF)', 'setLiveTarget(je.getState().swabTempF ?? mw.tempF)');
rep('mw.durationS * 1e3', '(je.getState().swabHoldS ?? mw.durationS) * 1e3');
rep('d.timeRemainingS <= 10', 'd.timeRemainingS <= (je.getState().warnLeadS ?? 10)');
rep('Math.round(ur(e.master ?? 1, 0.02, 1) * 255)', 'Math.round(ur((e.master ?? 1) * ((je.getState().lightCeiling ?? 100) / 100), 0.02, 1) * 255)');
rep('setTimeout(e, this.t.phase === "IDLE" ? _3 : w3)', 'setTimeout(e, this.t.phase === "IDLE" ? (je.getState().telemetryPollMs ?? _3) : w3)');
rep('const fps = saving ? 20 : cursor.energy > 0.06 ? 60 : document.hasFocus() ? 30 : 20;',
  'const cap = je.getState().fieldFps | 0, fps = cap > 0 ? cap : saving ? 20 : cursor.energy > 0.06 ? 60 : document.hasFocus() ? 30 : 20;');
rep('R.createElement(GlyphTide, { cellSize: 14 })', 'R.createElement(GlyphTide, { cellSize: gwFieldDensity() })');
rep('h.jsx(GlyphTide, { cellSize: 14 })', 'h.jsx(GlyphTide, { cellSize: gwFieldDensity() })');

// --- Performance: the canvas box was read from layout on every arc and every frame.
rep('this.fx && (this.fx.width = Math.round(e * i)', 'this._W = e, this._H = t, this.fx && (this.fx.width = Math.round(e * i)');
rep('const t = this.canvas.clientWidth || window.innerWidth, i = this.canvas.clientHeight || window.innerHeight;',
  'const t = this._W || window.innerWidth, i = this._H || window.innerHeight;');
rep('const s = this.canvas.clientWidth || window.innerWidth, a = this.canvas.clientHeight || window.innerHeight, l = t ? (e - t) / 1e3 : -1, c = l >= 0 && l < 0.8;',
  'const s = this._W || window.innerWidth, a = this._H || window.innerHeight, l = t ? (e - t) / 1e3 : -1, c = l >= 0 && l < 0.8;');
rep('const f = this.canvas.clientWidth || window.innerWidth, d = Math.max(f, this.canvas.clientHeight || window.innerHeight)',
  'const f = this._W || window.innerWidth, d = Math.max(f, this._H || window.innerHeight)');
// Two fresh arrays per frame, even when nothing is arcing.
rep('if (this.arcs = this.arcs.filter((c) => c.until > e), this.sparks = this.sparks.filter((c) => e - c.at < c.life), this.input.reduced || !this.fxCtx || !this.tiles.visible) return;',
  'if (gwCompact(this, e), this.input.reduced || !this.fxCtx || !this.tiles.visible) return;');
// The core was projected twice per frame and again inside every arc.
rep('const s = this.tileData.length, [a, l] = this.core();', 'const s = this.tileData.length, [a, l, cz] = this.core();');
rep('m > this.core()[2] + 0.02', 'm > cz + 0.02');

// --- Layer CSS into shadow + main, then the runtime.
const css = fs.readFileSync(path.join(dir, 'grid.css'), 'utf8');
rep('a.appendChild(l);', 'l.textContent += ' + JSON.stringify(css) + '; a.appendChild(l);');
code += '\n' + esbuild.transformSync(fs.readFileSync(path.join(dir, 'Release.jsx'), 'utf8'), { loader: 'jsx', jsxFactory: 'R.createElement' }).code;
fs.writeFileSync(path.join(stage, entry), code);
fs.appendFileSync(path.join(stage, cssFile), '\n' + css);
asar.createPackage(stage, path.join(dir, 'app.asar')).then(() => console.log('Built release-grid layer'));
