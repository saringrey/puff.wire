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
// Cage: fewer fragments on an aligned lat/long grid, tall bars read as chains.
rep(`for (let m = -78; m <= 78; m += 13) {
      const g = FF.degToRad(m), x = Math.max(6, Math.round(Math.cos(g) * 2 * Math.PI * 10 / 1.85)), b = Math.random() * Math.PI;
      for (let S = 0; S < x; S++) {
        const _ = b + S / x * Math.PI * 2;
        d.push(new fe(Math.cos(g) * Math.cos(_), Math.sin(g), Math.cos(g) * Math.sin(_)));
      }
    }
    this.tiles = new tj(new Il(1.55, 1.55, 0.08), f, d.length);`,
    `for (let m = -60; m <= 60; m += 30) {
      const g = FF.degToRad(m), x = 12;
      for (let S = 0; S < x; S++) {
        const _ = S / x * Math.PI * 2;
        d.push(new fe(Math.cos(g) * Math.cos(_), Math.sin(g), Math.cos(g) * Math.sin(_)));
      }
    }
    this.tiles = new tj(new Il(0.5, 2.6, 0.08), f, d.length);`);
// White lightning.
rep('rgba(139,92,246,', 'rgba(245,247,248,', 2);
rep('rgba(150,186,255,', 'rgba(245,247,248,', 1);
rep('rgba(214,226,255,', 'rgba(245,247,248,', 1);
rep('rgba(222,232,255,', 'rgba(245,247,248,', 1);
// Gate: headline left, start core centre, freedom right; no sound toggle.
rep('s === "gate" && /* @__PURE__ */ R.createElement("div", { className: "mono-gate absolute inset-0 z-30" }, R.createElement("h1", { className: "mono-gate-stack" }, R.createElement("span", { className: "text-chrome font-mega mono-gate-word" }, "FREE"), R.createElement("span", { className: "text-chrome font-mega mono-gate-word" }, "YOUR"), R.createElement("span", { className: "text-chrome font-mega mono-gate-word" }, "PEAK")), R.createElement(MonoOrb, { label: "Start", onClick: ot, size: 110 }))',
    's === "gate" && R.createElement("div", { className: "mono-gate gw-gate absolute inset-0 z-30" }, R.createElement("h1", { className: "gw-gate-head" }, R.createElement("span", null, "free"), R.createElement("span", null, "your"), R.createElement("span", null, "peak")), R.createElement("button", { type: "button", className: "gw-hold-btn no-drag", onClick: ot, "aria-label": "Start setup" }, R.createElement("span", { className: "gw-hold-fill" }), R.createElement("span", { className: "gw-hold-label" }, "start")), R.createElement("p", { className: "gw-gate-freedom" }, "three clicks", R.createElement("br"), "to freedom"))');
rep('s === "gate" && /* @__PURE__ */ R.createElement("div", { className: "absolute bottom-6 left-6 z-30" }, /* @__PURE__ */ R.createElement(MonoSound, { on: b, onToggle: St2 })), ', '');
// Hold: centre press-hold core that fills with charge.
rep('s === "hold" && !splash && /* @__PURE__ */ R.createElement("p", { className: "sr-only" }, "Hold the globe, Space or Enter to unlock.")',
    's === "hold" && !splash && /* @__PURE__ */ R.createElement(R.Fragment, null, /* @__PURE__ */ R.createElement("p", { className: "sr-only" }, "Hold the centre button, Space or Enter to unlock."), R.createElement("div", { className: "absolute inset-0 z-30 grid place-items-center pointer-events-none" }, R.createElement("div", { role: "button", tabIndex: 0, className: "gw-hold-btn no-drag pointer-events-auto", "aria-label": "Hold to unlock" }, R.createElement("span", { className: "gw-hold-fill" }), R.createElement("span", { className: "gw-hold-label" }, "hold"))))');
rep('H.current && (H.current.style.transform = `scaleX(${ye.current})`), ye.current >= 1 && Z());',
    'H.current && (H.current.style.transform = `scaleX(${ye.current})`), T.current && T.current.style.setProperty("--gw-charge", ye.current.toFixed(3)), ye.current >= 1 && Z());');
// Freedom copy: three clicks, right side.
rep('"four clicks to freedom"', '"three clicks to freedom"');
rep('uppercase gw-freedom-left', 'uppercase gw-freedom-right');
// Three permission clicks: device, audio (music+album), alerts.
slice('Hi = [{ kind: "hero"', 'rail: "GO" }]',
  'Hi = [{ kind: "hero", word: ru, rail: "START" }, { kind: "perm", id: "bluetooth", word: "DEVICE", rail: "BT", color: "#a9c1ff", title: ["Device access", "permission"], body: "Connect to your Peak Pro. macOS asks once.", allow: "Allow Bluetooth", decline: "Not now", allowNote: "Bluetooth on. Press the Peak button to connect.", declineNote: "Connect from the top bar.", side: "left" }, { kind: "perm", id: "audio", word: "AUDIO", rail: "AUDIO", color: W2, title: ["Audio", "reactivity"], body: "Let the lights follow your music and album covers.", allow: "Allow audio", decline: "Not now", allowNote: "Audio reactivity on.", declineNote: "Off. Enable in Lighting Studio.", side: "right" }, { kind: "perm", id: "alerts", word: "ALERTS", rail: "ALERT", color: "#5fd3a0", title: ["Tell me when", "it\\u2019s ready"], body: "Ready, done and unplug alerts.", allow: "Allow notifications", decline: "Not now", allowNote: "Notifications on.", declineNote: "Off. Enable in Settings.", side: "left" }, { kind: "ready", word: "READY", rail: "GO" }]');
rep('if (ee.id !== "bluetooth") wD(ee.id, ae, Se);', 'if (ee.id === "audio") { wD("music", ae, Se); wD("album", ae, Se); } else if (ee.id !== "bluetooth") wD(ee.id, ae, Se);');
rep('i === 5 ? "\\u2197"', 'i === Hi.length - 1 ? "\\u2197"');
rep('const titles = { bluetooth: "Let puff.wire access your device", alerts:', 'const titles = { bluetooth: "Device access permission", audio: "Audio reactivity", alerts:');
// Ready: granted checkmarks.
rep('Dc.map((perm) => /* @__PURE__ */ R.createElement("span", { key: perm.id }, /* @__PURE__ */ R.createElement(MonoWord, { text: perm.word })))',
    'Dc.map((perm) => /* @__PURE__ */ R.createElement("span", { key: perm.id, className: p[perm.id] === "allow" ? "gw-on" : "gw-off", "aria-label": perm.word + (p[perm.id] === "allow" ? " granted" : " not granted") }, R.createElement("svg", { className: "gw-check", viewBox: "0 0 12 12", "aria-hidden": true }, R.createElement("path", { d: p[perm.id] === "allow" ? "M2 6.5 4.8 9 10 3" : "M2 6h8", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" })), R.createElement(MonoWord, { text: perm.word })))');
// Click-only sfx.
rep('onClick: e, onMouseEnter: () => an.tick(), "data-cursor": "grow"', 'onClick: e, "data-cursor": "grow"');
// Lighting studio: three categories, album beside listening, effects scroll.
slice('const LI = [{ id: "music"', 'sources: ["hardware", "off"] }];',
  'const LI = [{ id: "audio", rail: "Audio", word: "AUDIO", eyebrow: "Music and cover colours", title: ["Audio", "reactivity"], hint: "Start listening, then let the cover colours join in.", body: h.jsxs("div", { className: "gw-audio-grid", children: [h.jsx(cI, {}), h.jsxs("div", { className: "gw-audio-album", children: [h.jsx(mf, { source: "album", children: "Use album colours" }), h.jsx(UL, {})] })] }), sources: ["audio", "album"] }, { id: "effects", rail: "Effects", word: "EFFECTS", eyebrow: "Scroll the looks", title: ["Lighting", "effects"], hint: "Scenes, patterns, pads and screen edge in one scroll.", body: h.jsxs("div", { className: "gw-effects-scroll", children: [h.jsxs("section", { className: "gw-effect-group", children: [h.jsx("h3", {}, "Scenes"), h.jsx(SI, {})] }), h.jsxs("section", { className: "gw-effect-group", children: [h.jsx("h3", {}, "Autopilot"), h.jsx(mf, { source: "autopilot", children: "Start autopilot" }), h.jsx(uI, {})] }), h.jsxs("section", { className: "gw-effect-group", children: [h.jsx("h3", {}, "Make your own"), h.jsx(NI, {})] }), h.jsxs("section", { className: "gw-effect-group", children: [h.jsx("h3", {}, "Live pad"), h.jsx(mf, { source: "pad", children: "Play the pad" }), h.jsx(gI, {})] }), h.jsxs("section", { className: "gw-effect-group", children: [h.jsx("h3", {}, "Screen sync"), h.jsx(OL, {})] })] }), sources: ["preset", "autopilot", "custom", "show", "pad", "screen"] }, { id: "peak", rail: "Peak", word: "PEAK", eyebrow: "Built into the Peak", title: ["Peak", "modes"], hint: "Built-in lighting or off.", body: h.jsx(DI, {}), sources: ["hardware", "off"] }];');
// Layer CSS into shadow + main, runtime append.
const css = fs.readFileSync(path.join(dir, 'rework.css'), 'utf8');
rep('a.appendChild(l);', 'l.textContent += ' + JSON.stringify(css) + '; a.appendChild(l);');
code += '\n' + esbuild.transformSync(fs.readFileSync(path.join(dir, 'Rework.jsx'), 'utf8'), { loader: 'jsx', jsxFactory: 'R.createElement' }).code;
fs.writeFileSync(path.join(stage, entry), code);
fs.appendFileSync(path.join(stage, cssFile), '\n' + css);
asar.createPackage(stage, path.join(dir, 'app.asar')).then(() => console.log('Built free-rework layer'));