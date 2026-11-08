const fs = require('fs'), path = require('path'), { app, BrowserWindow } = require('electron');
const dir = __dirname;
// The product's own rig mark (bulb ring, neck, slotted base), same geometry as the menu-bar glyph.
const GLYPH = [
  '......######......',
  '.....########.....',
  '....##......##....',
  '...##........##...',
  '...##........##...',
  '...##........##...',
  '....##......##....',
  '.....########.....',
  '.......####.......',
  '.......####.......',
  '.....########.....',
  '....##########....',
  '...############...',
  '..##############..',
  '..##############..',
  '..##############..',
  '..##############..',
  '..##..........##..',
  '..##..........##..',
  '..##############..',
  '...############...',
  '....##########....',
];
const SIZES = [['icon_16x16.png', 16], ['icon_16x16@2x.png', 32], ['icon_32x32.png', 32], ['icon_32x32@2x.png', 64], ['icon_128x128.png', 128], ['icon_128x128@2x.png', 256], ['icon_256x256.png', 256], ['icon_256x256@2x.png', 512], ['icon_512x512.png', 512], ['icon_512x512@2x.png', 1024]];
app.setPath('userData', '/private/tmp/puffwire-icon-profile-' + Date.now());
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 64, height: 64 });
  await win.loadURL('about:blank');
  const out = path.join(dir, 'puffwire.iconset');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const [name, S] of SIZES) {
    const url = await win.webContents.executeJavaScript(`(() => {
      const S = ${S}, glyph = ${JSON.stringify(GLYPH)};
      const c = document.createElement('canvas'); c.width = S; c.height = S;
      const x = c.getContext('2d');
      const r = S * 0.2237;
      const tile = new Path2D(); tile.roundRect(0, 0, S, S, r);
      const g = x.createLinearGradient(0, 0, 0, S);
      g.addColorStop(0, '#0b0d0f'); g.addColorStop(1, '#050607');
      x.fillStyle = g; x.fill(tile);
      x.save(); x.clip(tile);
      x.strokeStyle = 'rgba(245,247,248,0.08)'; x.lineWidth = Math.max(1, S / 512);
      const rim = new Path2D(); rim.roundRect(x.lineWidth / 2, x.lineWidth / 2, S - x.lineWidth, S - x.lineWidth, r);
      x.stroke(rim); x.restore();
      const m = document.createElement('canvas'); m.width = 18; m.height = 22;
      const mx = m.getContext('2d'); mx.fillStyle = '#f5f7f8';
      glyph.forEach((row, y) => [...row].forEach((v, i) => { if (v === '#') mx.fillRect(i, y, 1, 1); }));
      const h = Math.round(S * 22 / 32), w = Math.round(S * 18 / 32);
      x.imageSmoothingEnabled = false;
      x.drawImage(m, Math.round((S - w) / 2), Math.round((S - h) / 2), w, h);
      return c.toDataURL('image/png');
    })()`);
    fs.writeFileSync(path.join(out, name), Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log('Iconset written:', SIZES.map(s => s[0]).join(', '));
  win.destroy(); app.exit(0);
});