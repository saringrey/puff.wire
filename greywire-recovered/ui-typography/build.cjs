const fs=require('fs'),path=require('path'),asar=require('../../peak-desktop/node_modules/@electron/asar'),postcss=require('../../peak-desktop/node_modules/postcss'),ts=require('../../peak-desktop/node_modules/typescript');
const dir=__dirname,approved=path.join(dir,'approved'),stage=path.join(dir,'stage');const changes={sizes:0,hover:0,press:0},findings=[];
function normalize(css,scope="setup"){const root=postcss.parse(css);root.walkDecls(d=>{if(d.parent.type==='atrule'&&d.parent.name==='font-face')return;
 if(d.prop==='font-size'||d.prop==='font'){const before=d.value;d.value=d.value.replace(/([\d.]+)px/g,(m,n)=>{changes.sizes++;return Math.max(12,Number(n))/16+'rem'});if(before!==d.value)findings.push({scope,selector:d.parent.selector,line:d.source.start.line,property:d.prop,before,after:d.value});}
 if(d.prop==='line-height'&&/^[\d.]+px$/.test(d.value)&&d.parent.selector==='.chapter-rail-plus')d.value='1';
 if(d.prop==='letter-spacing'&&/^[\d.]+px$/.test(d.value))d.value=parseFloat(d.value)/13.5+'em';
 if(d.prop==='transition'&&/^all\b/.test(d.value))d.value=d.value.replace(/^all/,'opacity');
 if(d.prop==='user-select'||d.prop==='-webkit-user-select'){if(d.parent.selector==='body')d.value='text'}
 if(d.prop==='font-synthesis'&&d.value==='none')d.remove();
 if(d.prop==='-webkit-font-smoothing'||d.prop==='-moz-osx-font-smoothing')d.remove();
 });
 root.walkRules(r=>{if(!r.selector.includes(':hover'))return;let p=r.parent,guard=false;while(p){if(p.type==='atrule'&&p.name==='media'&&/hover\s*:\s*hover/.test(p.params))guard=true;p=p.parent}if(guard)return;const parts=postcss.list.comma(r.selector),hover=parts.filter(x=>x.includes(':hover')),rest=parts.filter(x=>!x.includes(':hover'));const copy=r.clone({selector:hover.join(',')});const media=postcss.atRule({name:'media',params:'(hover: hover)'});media.append(copy);r.before(media);if(rest.length)r.selector=rest.join(',');else r.remove();changes.hover++;});
 root.walkRules(r=>{if(!r.selector.includes(':active')||!r.nodes.some(d=>d.type==='decl'&&/^(transform|scale|translate)$/.test(d.prop)))return;const media=postcss.atRule({name:'media',params:'(prefers-reduced-motion: no-preference)'});const copy=r.clone();copy.selector=postcss.list.comma(copy.selector).map(s=>s.replace(':active',':not(:disabled):active')).join(',');media.append(copy);r.replaceWith(media);changes.press++;});
 return root.toString();}
fs.rmSync(stage,{recursive:true,force:true});asar.extractAll(path.join(dir,'before-app.asar'),stage);
// Restore the newer approved renderer only; retain every captured native and dependency file.
fs.cpSync(path.join(approved,'dist'),path.join(stage,'dist'),{recursive:true});
let html=fs.readFileSync(path.join(stage,'dist/index.html'),'utf8').replace('<html lang="en">','<html lang="en" dir="ltr">');const entry='dist/'+html.match(/src="\.\/(.*?)"/)[1],css='dist/'+html.match(/href="\.\/(.*?)"/)[1];let code=fs.readFileSync(path.join(stage,entry),'utf8');const polish=fs.readFileSync(path.join(dir,'polish.css'),'utf8');
const tree=ts.createSourceFile('r.js',code,99,true),edits=[];const xj=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='xj');if(!xj)throw Error('Setup injector missing');let setup=code.slice(xj.pos,xj.end);const boundary='a.appendChild(l);';if(!setup.includes(boundary))throw Error('Setup boundary changed');
// Resolve the complete captured setup stylesheet from literal-only concatenation.
let base;for(const n of tree.statements)if(ts.isVariableStatement(n))for(const d of n.declarationList.declarations)if(d.name.text==='k5')base=d.initializer.text;
const start=setup.indexOf('l.textContent = '),end=setup.indexOf('a.appendChild(l);');
const vm=require('vm'),context={k5:base,l:{textContent:''}};vm.runInNewContext(setup.slice(start,end),context,{timeout:1000});
setup=setup.slice(0,start)+'l.textContent = '+JSON.stringify(normalize(context.l.textContent)+'\n'+polish)+'; '+setup.slice(end);
edits.push([xj.pos,xj.end,setup]);
const permission=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='MonoPermission');let body=code.slice(permission.pos,permission.end);body=body.replace('if (s) ref.current?.animate','if (s && !matchMedia("(prefers-reduced-motion: reduce)").matches) ref.current?.animate');edits.push([permission.pos,permission.end,body]);
for(const [start,end,next]of edits.sort((a,b)=>b[0]-a[0]))code=code.slice(0,start)+next+code.slice(end);
fs.writeFileSync(path.join(stage,entry),code);fs.writeFileSync(path.join(stage,css),normalize(fs.readFileSync(path.join(stage,css),'utf8'),'renderer')+'\n'+polish);fs.writeFileSync(path.join(stage,'dist/index.html'),html);fs.writeFileSync(path.join(dir,'build-report.json'),JSON.stringify({entry,css,changes,findings},null,2));asar.createPackage(stage,path.join(dir,'app.asar')).then(()=>console.log('Built restored, polished renderer',changes));
