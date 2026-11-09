const fs = require('fs'), path = require('path'), asar = require('../../peak-desktop/node_modules/@electron/asar');
const dir = __dirname, base = path.join(dir, 'baseline'), stage = path.join(dir, 'stage');
fs.rmSync(stage, { recursive: true, force: true });
fs.cpSync(base, stage, { recursive: true });
const entry = 'dist/assets/index-motion-a4d6bf46fd.js', mainFile = 'dist-electron/main.js';
let code = fs.readFileSync(path.join(stage, entry), 'utf8');
let main = fs.readFileSync(path.join(stage, mainFile), 'utf8');
const repCode = (from, to, count = 1) => {
  const n = code.split(from).length - 1;
  if (n !== count) throw Error(`renderer: expected ${count} of ${JSON.stringify(from.slice(0, 50))}, found ${n}`);
  code = code.split(from).join(to);
};
const repMain = (from, to, count = 1) => {
  const n = main.split(from).length - 1;
  if (n !== count) throw Error(`main: expected ${count} of ${JSON.stringify(from.slice(0, 50))}, found ${n}`);
  main = main.split(from).join(to);
};

// --- Window frame. hiddenInset is a macOS style; on Windows it would leave no caption buttons at all,
// so Windows gets the native overlay controls instead of a frameless window nobody can close.
repMain("    titleBarStyle: 'hiddenInset',\n        trafficLightPosition: { x: 18, y: 20 },",
`    ...(process.platform === 'darwin'
            ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 20 } }
            : process.platform === 'win32'
                ? { titleBarStyle: 'hidden', titleBarOverlay: { color: '#05060a', symbolColor: '#eef1f7', height: 32 } }
                : {}),`);

// --- Tray. setTitle only draws on macOS, so the same state has to live in the tooltip elsewhere.
repMain("    tray.setTitle(state.title, { fontType: 'monospacedDigit' });",
`    if (process.platform === 'darwin')
        tray.setTitle(state.title, { fontType: 'monospacedDigit' });
    else
        tray.setToolTip(['puff.wire', state.title, state.status].filter(Boolean).join(' - '));`);

// --- Screen share audio. Loopback is macOS 13+; asking for it with the picker disabled just fails on Windows.
repMain("            callback(request.audioRequested ? { video: screen, audio: 'loopback' } : { video: screen });",
`            const withAudio = request.audioRequested && process.platform === 'darwin';
            callback(withAudio ? { video: screen, audio: 'loopback' } : { video: screen });`);

// --- Platform copy in the renderer. Ht.isMac is already exposed by the preload bridge.
repCode('rail: "Mac", word: "MAC"', 'rail: Ht.isMac ? "Mac" : "System", word: "MAC"');
repCode('title: ["On your", "Mac"]', 'title: Ht.isMac ? ["On your", "Mac"] : ["On this", "system"]');
repCode('body: "Connect to your Peak Pro. macOS asks once."',
  'body: "Connect to your Peak Pro. " + (Ht.isMac ? "macOS asks once." : "Windows may ask once.")');
repCode('label: "Menu bar"', 'label: Ht.isMac ? "Menu bar" : "System tray"', 2);
repCode('h.jsx(pn, { label: "Live Dock icon", hint: "A pixel Peak that mirrors the lights.", children: h.jsx(Un, { label: "Live Dock icon", checked: n.dockIcon, onChange: (e) => n.set("dockIcon", e) }) }), ',
  'Ht.isMac && h.jsx(pn, { label: "Live Dock icon", hint: "A pixel Peak that mirrors the lights.", children: h.jsx(Un, { label: "Live Dock icon", checked: n.dockIcon, onChange: (e) => n.set("dockIcon", e) }) }), ');

fs.writeFileSync(path.join(stage, entry), code);
fs.writeFileSync(path.join(stage, mainFile), main);
asar.createPackage(stage, path.join(dir, 'app.asar')).then(() => console.log('Built win-port layer'));
