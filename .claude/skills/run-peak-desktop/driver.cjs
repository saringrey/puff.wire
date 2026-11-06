#!/usr/bin/env node
// REPL driver for the grey.wire Electron app. One command per stdin line.
// Run under xvfb + tmux (see SKILL.md). Screenshots land in $SHOTS (default /tmp/peak-shots).
//
//   launch [web]        start Electron (or "web": Chromium against `vite preview` on :4173)
//   enter               get past the startup intro ([Skip setup] on a first run, else wait out the splash)
//   fake                connect to a stand-in Peak (fake-peak.js; the app has no simulator)
//   tab <name>          Device | Session | Lighting Studio | Settings
//   click <text>        click the button/tab/radio named <text> (exact match first, then partial)
//   hover <text>        hover the first button containing <text> (preset hover-preview)
//   key <combo>         keyboard, e.g. Space, b, w, 1, Control+k, Escape
//   type <text>         type into the focused element
//   ss <name>           screenshot -> $SHOTS/<name>.png
//   fit                 report any tab content taller than the window (the "no scroll" rule)
//   accent              print the current --color-accent (changes to the profile colour while heating)
//   eval <js>           evaluate JS in the renderer and print the result
//   wait <ms>
//   errors              print renderer errors collected so far
//   quit
const path = require('path');
const fs = require('fs');
const readline = require('readline');
const { _electron, chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../../..');
const SHOTS = process.env.SHOTS || '/tmp/peak-shots';
fs.mkdirSync(SHOTS, { recursive: true });

let app = null; // ElectronApplication or Browser
let win = null; // Page
const errors = [];
const log = (...a) => console.log('>', ...a);

const cmds = {
  async launch(mode) {
    if (mode === 'web') {
      app = await chromium.launch();
      win = await app.newPage({ viewport: { width: 1360, height: 860 } });
      await win.goto('http://127.0.0.1:4173/');
    } else {
      app = await _electron.launch({
        executablePath: path.join(ROOT, 'node_modules/electron/dist/electron'),
        // SwiftShader WebGL so the shader buttons and background render under xvfb.
        args: ['.', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
        cwd: ROOT,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '' },
      });
      win = await app.firstWindow();
    }
    win.on('pageerror', (e) => errors.push(String(e)));
    win.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await win.waitForLoadState('domcontentloaded');
    await win.waitForTimeout(1200);
    log('launched', mode || 'electron', await win.title(), JSON.stringify(win.viewportSize()));
  },
  async enter() {
    // The intro lives in an open shadow root (#greywire-intro); Playwright's locators reach into it.
    const skip = win.getByRole('button', { name: '[Skip setup]', exact: true });
    if (await skip.count()) await skip.first().click();
    await win.waitForFunction(() => !document.querySelector('#greywire-intro'), null, { timeout: 30000 });
    await win.waitForTimeout(600);
    log('intro closed');
  },
  async fake() {
    // No simulator ships in the app; hand createDriver() a stand-in, then connect as a user would.
    await win.evaluate(fs.readFileSync(path.join(__dirname, 'fake-peak.js'), 'utf8'));
    // Run after `enter`. The Device tab's "Connect your Peak Pro", or the header's Connect.
    const deviceBtn = win.getByRole('button', { name: 'Connect your Peak Pro' });
    if (await deviceBtn.count()) await deviceBtn.first().click({ timeout: 8000 });
    else await win.locator('header').getByRole('button', { name: /^connect/i }).first().click({ timeout: 8000 });
    await win.waitForTimeout(3000);
    log('serial', await win.evaluate(() => document.querySelector('header')?.innerText.split('\n').slice(0, 3).join(' | ')));
  },
  async tab(...name) {
    await win.getByRole('tab', { name: name.join(' ') }).click();
    await win.waitForTimeout(600);
    log('tab', name.join(' '));
  },
  async click(...t) {
    const name = t.join(' ');
    // Exact names first: "Disco" must not hit "Disconnect".
    for (const exact of [true, false])
      for (const role of ['button', 'tab', 'radio', 'option', 'switch']) {
        const l = win.getByRole(role, { name, exact });
        if (await l.count()) {
          await l.first().click();
          return log('clicked', role, name, exact ? '' : '(partial match)');
        }
      }
    await win.getByText(name).first().click();
    log('clicked text', name);
  },
  async hover(...t) {
    await win.getByRole('button', { name: t.join(' ') }).first().hover();
    await win.waitForTimeout(600);
    log('hovering', t.join(' '));
  },
  async key(k) {
    await win.keyboard.press(k);
    log('key', k);
  },
  async type(...t) {
    await win.keyboard.type(t.join(' '));
  },
  async ss(name = `shot-${Date.now()}`) {
    const file = path.join(SHOTS, `${name}.png`);
    await win.screenshot({ path: file });
    log('saved', file);
  },
  async fit() {
    // Content must end above the bottom tab bar and no column may need its own scrollbar.
    const r = await win.evaluate(() => {
      const main = document.querySelector('main').getBoundingClientRect();
      const out = [];
      document.querySelectorAll('main [role=tabpanel] *').forEach((e) => {
        const b = e.getBoundingClientRect();
        if (b.height && b.bottom > main.bottom + 1) out.push(`${e.tagName}.${String(e.className).slice(0, 40)} bottom=${Math.round(b.bottom)}`);
        if (e.scrollHeight > e.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) out.push(`scrolls: ${String(e.className).slice(0, 40)} ${e.scrollHeight}/${e.clientHeight}`);
      });
      return { contentBottom: Math.round(main.bottom), window: innerHeight, overflowing: out.slice(0, 8) };
    });
    log(r.overflowing.length ? 'OVERFLOW' : 'fits', JSON.stringify(r));
  },
  async accent() {
    log('accent', await win.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-accent')));
  },
  async eval(...js) {
    log(JSON.stringify(await win.evaluate(js.join(' '))));
  },
  async wait(ms = '1000') {
    await win.waitForTimeout(Number(ms));
  },
  async errors() {
    log('errors', JSON.stringify(errors));
  },
  async quit() {
    if (app) await app.close();
    process.exit(0);
  },
};

const rl = readline.createInterface({ input: process.stdin });
let queue = Promise.resolve();
rl.on('line', (line) => {
  const [c, ...args] = line.trim().split(/\s+/);
  if (!c) return;
  queue = queue.then(async () => {
    if (!cmds[c]) return log('unknown command', c);
    if (c !== 'launch' && c !== 'quit' && !win) return log('run launch first');
    try {
      await cmds[c](...args);
    } catch (e) {
      log('error', String(e.message || e).split('\n')[0]);
    }
  });
});
rl.on('close', () => queue.then(() => cmds.quit()));
console.log('peak driver ready. type: launch');
