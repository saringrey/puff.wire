const fs=require('fs'),path=require('path'),assert=require('assert/strict'),asar=require('../../peak-desktop/node_modules/@electron/asar'),ts=require('../../peak-desktop/node_modules/typescript'),esbuild=require('../../peak-desktop/node_modules/esbuild');
function read(name){const a=path.join(__dirname,name),h=asar.extractFile(a,'dist/index.html').toString();return esbuild.transformSync(asar.extractFile(a,'dist/'+h.match(/src="\.\/(.*?)"/)[1]).toString(),{minify:false}).code}
function declarations(s){return new Map(ts.createSourceFile('r.js',s,99,true).statements.filter(n=>ts.isFunctionDeclaration(n)||ts.isClassDeclaration(n)).map(n=>[n.name?.text,s.slice(n.pos,n.end).trim()]))}
function shorten(s){const copy=require('./copy.cjs'),tree=ts.createSourceFile('r.js',s,99,true),edits=[];function visit(n){if(ts.isStringLiteral(n)&&Object.hasOwn(copy,n.text))edits.push([n.getStart(tree),n.end,JSON.stringify(copy[n.text])]);ts.forEachChild(n,visit)}visit(tree);for(const [a,b,v]of edits.sort((a,b)=>b[0]-a[0]))s=s.slice(0,a)+v+s.slice(b);return esbuild.transformSync(s,{minify:false}).code.trim()}
const a=declarations(read('before-app.asar')),code=read('app.asar'),b=declarations(code),allowed=['gj','vj','xj','Aj','EM','mL','_5','II','o5','F3','ZI','lb','pn'];let count=0;
for(const [name,body]of a){if(allowed.includes(name))continue;assert.equal(b.get(name),shorten(body),'Unexpected change: '+name);count++}
for(const text of ['Music visual preset','openFirmwareUpdater','MonoIntroView','GlyphTide','Apply to heat profile','Customize lighting','monoInstallProfileLighting','Connect your Peak Pro to continue.'])assert(code.includes(text),'Missing '+text);
assert(!/h.jsx\(ZN, \{ pattern: "horizon"/.test(code));
assert.equal(b.get('cj'),a.get('cj'),'New lightning stage changed');
assert(code.includes('chapters: c'),'Studio chapter navigation lost');
console.log(`PASS: ${count} existing functions/classes preserved except text. Allowed changes: setup, typography, slim metrics, detail switch, background, globe and profile lighting.`);
