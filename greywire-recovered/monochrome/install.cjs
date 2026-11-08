const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto'),asar=require('../../peak-desktop/node_modules/@electron/asar');
const dir=__dirname,app='/Applications/grey.wire.app',target=path.join(app,'Contents/Resources/app.asar'),plist=path.join(app,'Contents/Info.plist');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
if(hash(target)!==hash(path.join(dir,'before-lighting-app.asar')))throw Error('Installed app changed; refusing overwrite.');
cp.execFileSync(process.execPath,[path.join(dir,'verify.cjs')],{stdio:'inherit'});
cp.spawnSync('/usr/bin/osascript',['-e','tell application id "dev.greywire.app" to quit']);
if(hash(target)!==hash(path.join(dir,'before-lighting-app.asar')))throw Error('App changed before install.');
const source=path.join(dir,'app.asar');fs.copyFileSync(source,target);
try {
const integrity=crypto.createHash('sha256').update(asar.getRawHeader(source).headerString).digest('hex');
cp.execFileSync('/usr/libexec/PlistBuddy',['-c',`Set :ElectronAsarIntegrity:Resources/app.asar:hash ${integrity}`,plist]);
cp.execFileSync('/usr/bin/codesign',['--force','--deep','--sign','-',app],{stdio:'inherit'});
cp.execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',app],{stdio:'inherit'});
if(hash(source)!==hash(target))throw Error('Archive differs after install.');
console.log('Installed monochrome grey.wire; original archive and plist retained.');
}catch(e){fs.copyFileSync(path.join(dir,'before-lighting-app.asar'),target);fs.copyFileSync(path.join(dir,'before-lighting-Info.plist'),plist);cp.spawnSync('/usr/bin/codesign',['--force','--deep','--sign','-',app]);throw e;}
