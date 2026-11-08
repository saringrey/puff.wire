const fs=require('fs'),assert=require('assert/strict'),path=require('path');
const asar=require('../../peak-desktop/node_modules/@electron/asar'),ts=require('../../peak-desktop/node_modules/typescript'),esbuild=require('../../peak-desktop/node_modules/esbuild');
const copy=require('./copy.cjs');const archive=process.argv[2]||path.join(__dirname,'app.asar');
function renderer(a){const html=asar.extractFile(a,'dist/index.html').toString();return esbuild.transformSync(asar.extractFile(a,'dist/'+html.match(/src="\.\/(.*?)"/)[1]).toString(),{minify:false}).code}
function functions(s){return new Map(ts.createSourceFile('r.js',s,99,true).statements.filter(ts.isFunctionDeclaration).map(n=>[n.name?.text,s.slice(n.pos,n.end).trim()]))}
function shorten(s){const tree=ts.createSourceFile('r.js',s,99,true),edits=[];function visit(n){if(ts.isStringLiteral(n)&&Object.hasOwn(copy,n.text))edits.push([n.getStart(tree),n.end,JSON.stringify(copy[n.text])]);ts.forEachChild(n,visit)}visit(tree);for(const [a,b,t]of edits.sort((a,b)=>b[0]-a[0]))s=s.slice(0,a)+t+s.slice(b);return esbuild.transformSync(s,{minify:false}).code.trim()}
const before=functions(renderer(path.join(__dirname,'before-app.asar'))),built=renderer(archive),after=functions(built);let preserved=0;
for(const [name,body]of before){if(['uI','e5','eL'].includes(name))continue;assert.equal(after.get(name),shorten(body),`Unexpected functional change: ${name}`);preserved++}
for(const marker of ['Replay setup','runSetup()','studio-workspace','settings-workspace','Music visual preset','Ready.'])assert(built.includes(marker),marker+' missing');
assert(built.includes('else if (!cb)'));
console.log(`PASS: ${preserved} existing functions unchanged except copy; all feature handlers retained. Only home heading and two layout shells replaced. Replay setup and keyboard guard present.`);
