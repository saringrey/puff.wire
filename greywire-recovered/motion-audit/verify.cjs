const fs=require('fs'),path=require('path'),assert=require('assert/strict'),asar=require('../../peak-desktop/node_modules/@electron/asar'),ts=require('../../peak-desktop/node_modules/typescript'),esbuild=require('../../peak-desktop/node_modules/esbuild');
function renderer(name){const p=path.join(__dirname,name),h=asar.extractFile(p,'dist/index.html').toString();return esbuild.transformSync(asar.extractFile(p,'dist/'+h.match(/src="\.\/(.*?)"/)[1]).toString(),{minify:false}).code}
function declarations(s){return new Map(ts.createSourceFile('r.js',s,99,true).statements.filter(n=>ts.isFunctionDeclaration(n)||ts.isClassDeclaration(n)).map(n=>[n.name?.text,s.slice(n.pos,n.end).trim()]))}
const before=declarations(renderer('before-app.asar')),code=renderer('app.asar'),after=declarations(code),allowed=['GlyphTide','_i','AM','CM','r2','Aj','HD','MonoIntroView','cj','gj','xj','e5','BD'];let unchanged=0;
for(const [name,body]of before){if(allowed.includes(name))continue;assert.equal(after.get(name),body,'Unexpected functional change: '+name);unchanged++}
for(const marker of ['Apply to heat profile','Customize lighting','Detailed telemetry','monoInstallProfileLighting','useMotionPolicy','motion-chapters','MotionChapterContent','pointercancel'])assert(code.includes(marker),'Missing '+marker);
assert(!code.includes('__motionProbe')&&!code.includes('__quality'),'Test instrumentation leaked into production');
assert(!after.get('_i').includes('requestAnimationFrame'),'Display text has a scramble loop');
assert(!after.get('r2').includes('chapter-leave'),'Outgoing chapter controls are duplicated');
assert(after.get('GlyphTide').includes('drawImage'),'Glyph atlas missing');
assert(after.get('GlyphTide').includes('previous[i] === appearance'),'Incremental glyph cache missing');
assert(after.get('GlyphTide').includes('media.addEventListener'),'Live motion preference missing');
for(const name of ['Ie','qe','Mt'])assert(code.includes(name+'.getState()'));
// Native device, Bluetooth, firmware and music plumbing are untouched in the archive.
const original=path.join(__dirname,'before-app.asar'),built=path.join(__dirname,'app.asar');let nativeFiles=0;
for(const f of asar.listPackage(original).filter(f=>/\/dist-electron\/.*\.(?:js|cjs)$/.test(f))){const rel=f.replace(/^\//,'');assert(asar.extractFile(original,rel).equals(asar.extractFile(built,rel)),'Native implementation changed: '+rel);nativeFiles++}
console.log(`PASS: ${unchanged} existing functions/classes and ${nativeFiles} native files unchanged. Only the audited motion paths changed; minimal UI and profile-lighting features retained.`);
