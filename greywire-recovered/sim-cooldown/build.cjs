const fs = require('fs'), path = require('path'), asar = require('../../peak-desktop/node_modules/@electron/asar'), esbuild = require('../../peak-desktop/node_modules/esbuild');
const dir = __dirname, base = path.join(dir, 'baseline'), stage = path.join(dir, 'stage');
fs.rmSync(stage, { recursive: true, force: true });
fs.cpSync(base, stage, { recursive: true });
const entry = 'dist/assets/index-motion-a4d6bf46fd.js', cssFile = 'dist/assets/index-motion-c99ee46ffd.css';
let code = fs.readFileSync(path.join(stage, entry), 'utf8');
const rep = (from, to, count = 1) => {
  const n = code.split(from).length - 1;
  if (n !== count) throw Error(`expected ${count} of ${JSON.stringify(from.slice(0, 70))}, found ${n}`);
  code = code.split(from).join(to);
};
// 1. Remove the top-center wordmark but keep the drag region.
rep('R.createElement("header", { className: "drag mono-intro-header" }, /* @__PURE__ */ R.createElement("span", { className: "font-mega" }, /* @__PURE__ */ R.createElement(MonoWord, { text: "puff.wire" })))',
    'R.createElement("header", { className: "drag mono-intro-header" })');
// 2. Split the hero wordmark so the model sits between puff and wire.
rep('R.createElement(MonoWord, { text: tier.word })',
    'tier.kind === "hero" ? R.createElement("span", { className: "gw-split" }, R.createElement("span", null, "puff"), R.createElement("span", null, "wire")) : R.createElement(MonoWord, { text: tier.word })');
// 3. Freedom copy to the left of the model, new wording.
rep('{ "data-line": true, className: "font-mega text-[28px] uppercase" }, "four to freedom"',
    '{ "data-line": true, className: "font-mega text-[28px] uppercase gw-freedom-left" }, "four clicks to freedom"');
// 4. Shorter scroll cue.
rep('"Scroll to begin", R.createElement(ScrollArrow)', '"Scroll", R.createElement(ScrollArrow)');
// 5. Free navigation through every setup tier.
rep('const e = Hi.findIndex((t) => t.kind === "perm" && !n[t.id]);\n  return e === -1 ? Hi.length - 1 : e;', 'return Hi.length - 1;');
// 6. Bluetooth tier: simulator + connect-later, real connect unchanged.
rep('if (ee.id === "bluetooth") {\n      if (ae !== "allow") return;',
    'if (ee.id === "bluetooth") {\n      if (ae === "sim") { await gwStartSim(); }\n      if (ae === "allow") {');
rep('note("Couldn\\u2019t connect. Try again.");\n        return;\n      }\n    }',
    'note("Couldn\\u2019t connect. Try again.");\n        return;\n      }\n      }\n    }');
rep('n.id !== "bluetooth" && /* @__PURE__ */ R.createElement("button", { type: "button", className: "no-drag mono-decline", onClick: () => c("decline") }, "Off")',
    'n.id !== "bluetooth" ? /* @__PURE__ */ R.createElement("button", { type: "button", className: "no-drag mono-decline", onClick: () => c("decline") }, "Off") : /* @__PURE__ */ R.createElement(R.Fragment, null, /* @__PURE__ */ R.createElement("button", { type: "button", className: "no-drag mono-decline", onClick: () => c("decline") }, "Connect later"), /* @__PURE__ */ R.createElement("button", { type: "button", className: "no-drag mono-decline", onClick: () => c("sim") }, "Try simulator"))');
// 7. Driver factory honours simulator mode.
rep('function E3() {\n  const n = globalThis.__GREYWIRE_TEST_DRIVER__;\n  return n ? n() : new T3();\n}',
    'function E3() {\n  const n = globalThis.__GREYWIRE_TEST_DRIVER__;\n  if (n) return n();\n  return gwSim ? (gwSimDriver = new GwSimDriver()) : new T3();\n}');
// 8. Battery chapter: low-battery warning + threshold.
rep('e && h.jsx(Pv, { tone: e.tone, children: e.text })] })] });',
    'e && h.jsx(Pv, { tone: e.tone, children: e.text })] }), h.jsx(pn, { label: "Low-battery warning", hint: "Warn before heating under the charge limit.", children: h.jsx(Un, { label: "Low-battery warning", checked: n.batteryWarn !== false, onChange: (s) => n.set("batteryWarn", s) }) }), n.batteryWarn !== false && h.jsx("div", { className: "ch-block", children: h.jsx(An, { label: "Warn below", value: n.batteryWarnPct ?? 20, min: 5, max: 40, step: 5, display: `${n.batteryWarnPct ?? 20}%`, onChange: (s) => n.set("batteryWarnPct", s) }) })] });');
// 9. Notifications chapter: cooldown reminder + delay.
rep('onChange: (e) => n.set("powerSaver", e), options: [{ value: "battery", label: "On battery" }, { value: "always", label: "Always" }, { value: "off", label: "Never" }] }) }), h.jsx(A5, {})] })',
    'onChange: (e) => n.set("powerSaver", e), options: [{ value: "battery", label: "On battery" }, { value: "always", label: "Always" }, { value: "off", label: "Never" }] }) }), h.jsx(pn, { label: "Cooldown reminder", hint: "A nudge after a session; not a safe-to-touch signal.", children: h.jsx(Un, { label: "Cooldown reminder", checked: n.cooldownReminder !== false, onChange: (e) => n.set("cooldownReminder", e) }) }), n.cooldownReminder !== false && h.jsx("div", { className: "ch-block", children: h.jsx(An, { label: "Remind after", value: n.cooldownReminderS ?? 60, min: 30, max: 300, step: 30, display: `${n.cooldownReminderS ?? 60}s`, onChange: (e) => n.set("cooldownReminderS", e) }) }), h.jsx(A5, {})] })');
// 10. Inject layer CSS into the setup shadow stylesheet and the main stylesheet.
const simCss = fs.readFileSync(path.join(dir, 'sim.css'), 'utf8');
rep('a.appendChild(l);', 'l.textContent += ' + JSON.stringify(simCss) + '; a.appendChild(l);');
code += '\n' + esbuild.transformSync(fs.readFileSync(path.join(dir, 'Sim.jsx'), 'utf8'), { loader: 'jsx', jsxFactory: 'R.createElement' }).code;
fs.writeFileSync(path.join(stage, entry), code);
fs.appendFileSync(path.join(stage, cssFile), '\n' + simCss);
asar.createPackage(stage, path.join(dir, 'app.asar')).then(() => console.log('Built sim-cooldown layer'));