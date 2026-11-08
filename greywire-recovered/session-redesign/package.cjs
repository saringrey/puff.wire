const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const asar = require('../../peak-desktop/node_modules/@electron/asar');
const root = path.resolve(__dirname, '..');
const original = path.join(__dirname, 'original-app.asar');
// Restore the production entry point after an isolated fixture preview.
fs.writeFileSync(path.join(root,'dist/index.html'), asar.extractFile(original,'dist/index.html'));
const files = asar.listPackage(original).map(file => path.join(root,file));
const output = path.join(__dirname,'updated-app.asar');
asar.createPackageFromFiles(root,output,files).then(() => {
  const hash = crypto.createHash('sha256').update(asar.getRawHeader(output).headerString).digest('hex');
  fs.writeFileSync(path.join(__dirname,'updated-asar-hash.txt'),hash+'\n');
  console.log(`Packaged ${files.length} original application paths. Integrity: ${hash}`);
});
