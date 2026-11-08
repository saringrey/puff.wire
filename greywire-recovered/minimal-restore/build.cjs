const fs=require('fs'),path=require('path'),crypto=require('crypto');
const asar=require('../../peak-desktop/node_modules/@electron/asar'),esbuild=require('../../peak-desktop/node_modules/esbuild'),ts=require('../../peak-desktop/node_modules/typescript');
const dir=__dirname,source=path.join(dir,'../monochrome'),baseline=path.join(dir,'before-app.asar'),stage=path.join(dir,'stage');
const html=asar.extractFile(baseline,'dist/index.html').toString(),entry='dist/'+html.match(/src="\.\/(.*?)"/)[1],css='dist/'+html.match(/href="\.\/(.*?)"/)[1];
let code=esbuild.transformSync(asar.extractFile(baseline,entry).toString(),{minify:false}).code;
function exact(from,to){if(!code.includes(from))throw Error('Missing boundary: '+from.slice(0,90));code=code.replace(from,to)}
function changeFunction(name,fn){const tree=ts.createSourceFile('r.js',code,99,true),n=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);if(!n)throw Error(name);const old=code.slice(n.pos,n.end),next=fn(old);if(next===old)throw Error('No edit: '+name);code=code.slice(0,n.pos)+'\n'+next+code.slice(n.end)}
function rename(s,map){const tree=ts.createSourceFile('module.js',s,99,true),edits=[];function visit(n){if(ts.isIdentifier(n)&&Object.hasOwn(map,n.text))edits.push([n.getStart(tree),n.end,map[n.text]]);ts.forEachChild(n,visit)}visit(tree);for(const [a,b,v]of edits.sort((a,b)=>b[0]-a[0]))s=s.slice(0,a)+v+s.slice(b);return s}
function compile(file,map={}){return rename(esbuild.transformSync(fs.readFileSync(path.join(source,file),'utf8'),{loader:file.endsWith('tsx')?'tsx':'jsx',jsxFactory:'R.createElement',jsxFragment:'R.Fragment'}).code,map)}
// Restore the distilled presentation; retain the current lightning/globe stage and FX canvas.
changeFunction('gj',s=>s.slice(0,s.indexOf('  return h.jsxs("div", { ref: T'))+'  return h.jsx(MonoIntroView, {s:l,t,n,M:T,P:L,F:k,I:D,G:ne,$:K,d:p,p:g,v:b,Y:Pt,_:A,b:_,St:nt,ot:vt,Le:Tt,Me:dt,mt:gt,qt:Ze,A:M,l:f,bootData:s,bootMs:a,FX:W});\n}');
changeFunction('vj',()=> '');
let intro=compile('IntroView.jsx',{ns:'Tr',Ri:'_i',lb:'k1',ab:'P1',sj:'uj',Rc:'Dc'});
intro=intro.replace('bootMs })','bootMs, FX })'); // formatted compiler parameters are multiline; handle explicitly below.
intro=intro.replace('bootMs\n})','bootMs,\nFX\n})').replace('bootMs })','bootMs, FX })');
// Add the current lightning FX overlay with the existing ref, without changing its implementation.
intro=intro.replace('bootMs\n', 'bootMs, FX\n');
if(!intro.includes('FX'))throw Error('FX prop binding missing');
intro=intro.replace('R.createElement("canvas", { ref: P,', 'R.createElement("canvas", { ref: FX, "aria-hidden": true, style: {position:"absolute",inset:0,zIndex:25,width:"100%",height:"100%",pointerEvents:"none"} }), R.createElement("canvas", { ref: P,');
if(!intro.includes('ref: FX'))throw Error('FX canvas binding missing');
const plasma=fs.readFileSync(path.join(source,'components/ui/background-ascii-plasma.tsx'),'utf8').replace('export interface','interface').replace('export function','function');
code+='\n'+esbuild.transformSync(plasma,{loader:'tsx',jsxFactory:'R.createElement'}).code+'\n'+intro;
code+='\n'+compile('StatusStrip.jsx',{Ne:'Ie',Ie:'je',gL:'oL',yL:'cL',bL:'fL'});
code+='\n'+compile('ProfileLighting.jsx',{ps:'ms',Ne:'Ie',Ie:'je',At:'Mt',it:'qe',hr:'pr',Vo:'jo'});
// Require an actual connection on the first setup card.
exact('gt = R.useCallback((ee, ae) => {','gt = R.useCallback(async (ee, ae) => {');
exact('    const Te = { ...O.current, [ee.id]: ae };',`    if(ee.id==="bluetooth") {
 if(ae!=="allow")return;
 const note=text=>S(prev=>({...prev,bluetooth:text}));note("Connecting…");
 try{await Ie.getState().connect();const state=Ie.getState();if(!["CONNECTED","HEATING","READY"].includes(state.connection)||!state.telemetry){note(state.error||"Connect your Peak Pro to continue.");return}}catch{note("Couldn’t connect. Try again.");return}
 }
 const Te = { ...O.current, [ee.id]: ae };`);
exact('Se(ae === "allow" ? ee.allowNote : ee.declineNote), wD(ee.id, ae, Se);','Se(""); if(ee.id!=="bluetooth")wD(ee.id, ae, Se);');
exact('it.current ? 400 : 1500','it.current ? 400 : 1700');
exact('l.textContent = k5','l.textContent = k5 + '+JSON.stringify('\n'+fs.readFileSync(path.join(source,'mono.css'),'utf8')));
changeFunction('EM',()=>`function EM(n,e) {
 let offset=0;
 return e.split(/(\\s+)/).filter(Boolean).map((word,j)=>{
 if(/^\\s+$/.test(word)){offset+=word.length;return word}
 const chars=Array.from(word).map(ch=>{const i=offset++;return h.jsx("span",{className:"mono-glyph",style:{display:"inline-block",width:(SM.has(ch)?0.82:(ch===" "?PD+2:wv(ch)+2)/16)+"em",letterSpacing:0,textAlign:"left"},children:n[i]??ch},i)});
 return h.jsx("span",{className:"mono-word",style:{display:"inline-block",whiteSpace:"nowrap"},children:chars},j);
 });
}`);
changeFunction('mL',s=>{
 const tree=ts.createSourceFile('x.js',s,99,true),edits=[];
 function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(tree)==='h.jsx'&&n.arguments[0]?.getText(tree)==='"section"'&&n.arguments[1]?.getText(tree).includes('className: "menu-metrics gw-stagger"')){edits.push([n.getStart(tree),n.end,'h.jsx(MonoMetrics, {})']);return}ts.forEachChild(n,visit)}visit(tree);
 if(edits.length!==1)throw Error('Metrics boundary changed');const [a,b,v]=edits[0];return s.slice(0,a)+v+s.slice(b);
});
exact('unit: "F", lastColorway: null, lastSeen: null,','unit: "F", verboseTelemetry: false, lastColorway: null, lastSeen: null,');
changeFunction('_5',s=>s.replace('children: [','children: [h.jsx(MonoDetailToggle, {}),'));
changeFunction('Aj',s=>{
 const tree=ts.createSourceFile('x.js',s,99,true),edits=[];
 function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(tree)==='h.jsx'){
 const component=n.arguments[0]?.getText(tree),props=n.arguments[1]?.getText(tree)||'';
 if(['q3','ZN'].includes(component)){edits.push([n.getStart(tree),n.end,component==='q3'?'h.jsx(GlyphTide,{cellSize:14})':'null']);return}
 if(component==='"div"'&&props.includes('pointer-events-none fixed')&&(props.includes('bg-[#030305]')||props.includes('h-[45%]')||props.includes('transition-opacity duration-1000'))){edits.push([n.getStart(tree),n.end,'null']);return}
 }ts.forEachChild(n,visit)}visit(tree);
 if(edits.length!==5)throw Error('Backdrop boundary changed');for(const [a,b,v]of edits.sort((a,b)=>b[0]-a[0]))s=s.slice(0,a)+v+s.slice(b);
 return s.replace('  return bj(),','  R.useEffect(()=>{const open=()=>e("lighting");window.addEventListener("greywire:customize-lighting",open);return()=>window.removeEventListener("greywire:customize-lighting",open)},[]);\n  return bj(),').replace('scale-[0.97] opacity-0 blur-sm','scale-[0.90] opacity-0 blur-xl');
});
// Preserve the newer chapter-based Studio and Session; add back their profile-lighting actions.
changeFunction('II',s=>s.replace('h.jsx(PI, {})','h.jsx(PI, {}), h.jsx(HeatProfileApply, {})'));
changeFunction('o5',s=>s.replace('children: [h.jsx(ea, { label: "Session tools"','children: [h.jsx("button",{type:"button",className:"no-drag mono-customize-lighting",onClick:()=>monoCustomizeLighting(t),children:"Customize lighting"}), h.jsx(ea, { label: "Session tools"'));
changeFunction('F3',s=>{const a=s.indexOf('  let t = null, i = null;'),b=s.indexOf('  let s = false;',a);if(a<0||b<0)throw Error('Lifecycle boundary changed');return s.slice(0,a)+' n.push(monoInstallProfileLighting());\n'+s.slice(b)});
changeFunction('ZI',s=>s.replace('value: e ?? ""','value: typeof e === "object" && e ? "__saved_lighting__" : e ?? ""').replace('children: [h.jsx("option", { value: "", children: "While heating: just the profile colour" })','children: [typeof e === "object" && e && h.jsx("option",{value:"__saved_lighting__",children:"Custom lighting from Studio"}), h.jsx("option", { value: "", children: "While heating: just the profile colour" })'));
exact('lines: [h.jsx(_i, { text: "Ready when" }, "a"), h.jsx("span", { className: "gw-caret", children: h.jsx(_i, { text: "you are" }) }, "b")]', 'lines: [h.jsx("span", {className:"gw-caret",children:h.jsx(_i,{text:"Ready."})},"ready")]');
// Chapter navigation stays intact, while repeated headings and helper paragraphs recede.
changeFunction('lb',()=>`function lb({chapter:n,index:e,count:t,entering:i}) {
 return h.jsxs(h.Fragment,{children:[h.jsxs("h2",{className:"chapter-title ch-line",title:n.hint||undefined,style:{"--i":0},children:[h.jsx(_i,{text:n.rail||n.eyebrow,play:i}),n.status]}),h.jsx("div",{className:"chapter-body ch-line",style:{"--i":1},children:n.body})]});
}`);
changeFunction('pn',()=>`function pn({label:n,hint:e,children:t}) {return h.jsxs("div",{className:"ch-row",children:[h.jsx("div",{className:"ch-row-label",title:typeof e==="string"?e:undefined,children:h.jsx("span",{children:n})}),h.jsx("div",{className:"ch-row-control",children:t})]})}`);
const copy=require('./copy.cjs'),tree=ts.createSourceFile('r.js',code,99,true),edits=[];
function visit(n){if(ts.isStringLiteral(n)&&Object.hasOwn(copy,n.text))edits.push([n.getStart(tree),n.end,JSON.stringify(copy[n.text])]);ts.forEachChild(n,visit)}visit(tree);for(const [a,b,v]of edits.sort((a,b)=>b[0]-a[0]))code=code.slice(0,a)+v+code.slice(b);
esbuild.transformSync(code,{loader:'js'});fs.mkdirSync(stage,{recursive:true});asar.extractAll(baseline,stage);
const styles=asar.extractFile(baseline,css).toString()+'\n'+fs.readFileSync(path.join(source,'mono.css'),'utf8')+'\n'+fs.readFileSync(path.join(dir,'minimal.css'),'utf8'),hash=s=>crypto.createHash('sha256').update(s).digest('hex').slice(0,10),jsName='index-minimal-'+hash(code)+'.js',cssName='index-minimal-'+hash(styles)+'.css';
fs.writeFileSync(path.join(stage,'dist/assets',jsName),code);fs.writeFileSync(path.join(stage,'dist/assets',cssName),styles);fs.writeFileSync(path.join(stage,'dist/index.html'),html.replace(path.basename(entry),jsName).replace(path.basename(css),cssName));
asar.createPackage(stage,path.join(dir,'app.asar')).then(()=>console.log(`Restored minimal presentation on latest build; ${edits.length} copy edits: ${jsName}`));
