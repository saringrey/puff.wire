const fs=require('fs'),path=require('path'),crypto=require('crypto');
const asar=require('../../peak-desktop/node_modules/@electron/asar'),esbuild=require('../../peak-desktop/node_modules/esbuild'),ts=require('../../peak-desktop/node_modules/typescript');
const dir=__dirname,baseline=path.join(dir,'before-app.asar'),stage=path.join(dir,'stage');
const html=asar.extractFile(baseline,'dist/index.html').toString(),entry='dist/'+html.match(/src="\.\/(.*?)"/)[1],css='dist/'+html.match(/href="\.\/(.*?)"/)[1];
let code=esbuild.transformSync(asar.extractFile(baseline,entry).toString(),{minify:false}).code;
function exact(from,to){if(!code.includes(from))throw Error('Missing boundary: '+from.slice(0,90));code=code.replace(from,to)}
function changeFunction(name,fn){const tree=ts.createSourceFile('r.js',code,99,true);const n=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);if(!n)throw Error(name);code=code.slice(0,n.pos)+'\n'+fn(code.slice(n.pos,n.end))+code.slice(n.end)}
// Keep the current photographic artwork, stores and all feature handlers.
changeFunction('dj',s=>s.slice(0,s.indexOf('  return h.jsxs("div", { ref: T'))+'  return h.jsx(MonoIntroView, {s:l,t,n,M:T,P:I,F:N,I:L,G:le,$:Q,d:m,p:v,v:b,Y:mt,_:A,b:_,St:$t,ot:Z,Le:Qe,Me:Fe,mt:Et,qt:xt,A:M,l:d,bootData:s,bootMs:a});\n}');
changeFunction('fj',()=> '');
const compiled=esbuild.transformSync(fs.readFileSync(path.join(dir,'IntroView.jsx'),'utf8').replace(/\b(?:ns|Ri|lb|ab|Hi|Rc|OB)\b/g,x=>({ns:'ns',Ri:'Qn',lb:'wb',ab:'_b',Hi:'Gi',Rc:'Nc',OB:'fj'}[x])),{loader:'jsx',jsxFactory:'R.createElement',jsxFragment:'R.Fragment'}).code;
const plasma=esbuild.transformSync(fs.readFileSync(path.join(dir,'components/ui/background-ascii-plasma.tsx'),'utf8').replace('export interface','interface').replace('export function','function'),{loader:'tsx',jsxFactory:'R.createElement'}).code;
code+='\n'+plasma+'\n'+compiled;
// A connected device is required before the first step is complete.
exact('ge(X === "allow" ? P.allowNote : P.declineNote), TD(P.id, X, ge);','ge(""); if (P.id !== "bluetooth") TD(P.id, X, ge);');
exact('Et = R.useCallback((P, X) => {','Et = R.useCallback(async (P, X) => {');
exact('    const se = { ...ne.current, [P.id]: X };',`    if (P.id === "bluetooth") {
      if (X !== "allow") return;
      const note = text => S(pe => ({...pe, bluetooth:text}));
      note("Connecting…");
      try {
        await Ne.getState().connect();
        const state = Ne.getState();
        if (!["CONNECTED","HEATING","READY"].includes(state.connection) || !state.telemetry) { note(state.error || "Connect your Peak Pro to continue."); return; }
      } catch { note("Couldn’t connect. Try again."); return; }
    }
    const se = { ...ne.current, [P.id]: X };`);
// Enforce a white ring independently of previously saved accents.
exact('W2 = gM().accent','W2 = "#ffffff"');
exact('l.textContent = A5','l.textContent = A5 + '+JSON.stringify('\n'+fs.readFileSync(path.join(dir,'mono.css'),'utf8')));
// White fragments remain luminous even on the dark side of the globe.
exact('new ZB({ color: "#30333c", metalness: 1, roughness: 0.1, envMapIntensity: 1.4 })','new Kc({ color: "#ffffff", toneMapped: false })');
exact('x < 2.2','x < 2.8');exact('1 - Math.exp(-y * 2.6)','1 - Math.exp(-y * 3.8)');
exact('10.2 + i.hold * 0.9 * _.speed + A * 26 * _.speed','10.2 - i.hold * 0.75 + A * 48 * _.speed');
exact('this.dummy.position.y += Math.cos(t * 6 + S * 1.7) * M','this.dummy.position.y += Math.cos(t * 6 + S * 1.7) * M - A * A * 12');
exact('1 - A * 1.05','1 - A * 0.98');
exact('p * 26','p * 39');exact('d.rz), this.device.scale','d.rz + p * 0.7 * s), this.device.scale');
// Reduced motion releases the shell immediately and avoids the camera flight.
exact('const x = i.shatterAt ? (e - i.shatterAt) / 1e3 : 0;','const x = i.shatterAt ? (i.reduced ? 3 : (e - i.shatterAt) / 1e3) : 0;');
exact('p = m * m * (3 - 2 * m)','p = i.reduced ? 0 : m * m * (3 - 2 * m)');
exact('Te.current ? 400 : 1500','Te.current ? 400 : 1700');
// Remove the old dither image and purple shader. Plasma becomes the sole backdrop.
changeFunction('wj',s=>{
 const tree=ts.createSourceFile('x.js',s,99,true),edits=[];
 function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(tree)==='h.jsx'&&['J3','nD'].includes(n.arguments[0]?.getText(tree))){edits.push([n.getStart(tree),n.end,n.arguments[0].getText(tree)==='J3'?'h.jsx(GlyphTide, { cellSize: 14 })':'null']);return}ts.forEachChild(n,visit)}visit(tree);
 if(edits.length!==2)throw Error('Background boundaries changed');for(const [a,b,v]of edits.sort((a,b)=>b[0]-a[0]))s=s.slice(0,a)+v+s.slice(b);return s.replace('scale-[0.97] opacity-0 blur-sm','scale-[0.90] opacity-0 blur-xl');
});
// Give every display glyph an explicit advance; no negative tracking between runs.
changeFunction('SM',()=>`function SM(n,e) {
 let offset=0;
 return e.split(/(\\s+)/).filter(Boolean).map((word,j)=>{
  if (/^\\s+$/.test(word)) { offset+=word.length; return word; }
  const chars=Array.from(word).map(ch=>{const i=offset++;return h.jsx("span",{className:"mono-glyph",style:{display:"inline-block",width:(bM.has(ch)?0.82:(ch===" "?UD+2:yv(ch)+2)/16)+"em",letterSpacing:0,textAlign:"left"},children:n[i]??ch},i)});
  return h.jsx("span",{className:"mono-word",style:{display:"inline-block",whiteSpace:"nowrap"},children:chars},j);
 });
}`);
// Replace both online and offline dashboard panels with the same slim strip.
changeFunction('ML',s=>{
 const tree=ts.createSourceFile('x.js',s,99,true),edits=[];
 function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(tree)==='h.jsx'&&n.arguments[0]?.getText(tree)==='"section"'&&n.arguments[1]?.getText(tree).includes('className: "menu-metrics gw-stagger"')){edits.push([n.getStart(tree),n.end,'h.jsx(MonoMetrics, {})']);return}ts.forEachChild(n,visit)}visit(tree);
 if(edits.length!==1)throw Error('Metrics boundary changed');const [a,b,v]=edits[0];return s.slice(0,a)+v+s.slice(b);
});
// The persisted setting defaults to false, including on existing profiles.
exact('unit: "F", lastColorway: null, lastSeen: null,','unit: "F", verboseTelemetry: false, lastColorway: null, lastSeen: null,');
changeFunction('x5',s=>s.replace('children: [h.jsx(hn, { label: "Units"','children: [h.jsx(MonoDetailToggle, {}), h.jsx(hn, { label: "Units"'));
code+='\n'+esbuild.transformSync(fs.readFileSync(path.join(dir,'StatusStrip.jsx'),'utf8'),{loader:'jsx',jsxFactory:'R.createElement',jsxFragment:'R.Fragment'}).code;
// Stop stacking dark veils over the ASCII field; keep a single quiet vignette.
changeFunction('wj',s=>{
 const tree=ts.createSourceFile('x.js',s,99,true),edits=[];
 function visit(n){if(ts.isCallExpression(n)&&n.expression.getText(tree)==='h.jsx'&&n.arguments[0]?.getText(tree)==='"div"'){const props=n.arguments[1]?.getText(tree)||'';if(props.includes('pointer-events-none fixed')&&(props.includes('bg-[#030305]')||props.includes('h-[45%]')||props.includes('transition-opacity duration-1000'))){edits.push([n.getStart(tree),n.end,'null']);return}}ts.forEachChild(n,visit)}visit(tree);
 if(edits.length!==3)throw Error('Background veil boundaries changed');for(const [a,b,v]of edits.sort((a,b)=>b[0]-a[0]))s=s.slice(0,a)+v+s.slice(b);return s;
});
// Link any current lighting source to a heat profile, with a direct Session shortcut.
code+='\n'+esbuild.transformSync(fs.readFileSync(path.join(dir,'ProfileLighting.jsx'),'utf8'),{loader:'jsx',jsxFactory:'R.createElement',jsxFragment:'R.Fragment'}).code;
changeFunction('II',s=>{
 const marker='h.jsx(NI, {})';if(!s.includes(marker))throw Error('Studio controls changed');return s.replace(marker,marker+', h.jsx(HeatProfileApply, {})');
});
changeFunction('o5',s=>{
 const marker='children: [h.jsx(jD, { label: "Session tools"';if(!s.includes(marker))throw Error('Session toolbar changed');
 return s.replace(marker,'children: [h.jsx("button", {type:"button", className:"no-drag mono-customize-lighting", onClick:()=>monoCustomizeLighting(t), children:"Customize lighting"}), h.jsx(jD, { label: "Session tools"');
});
changeFunction('wj',s=>s.replace('  return vj(),','  R.useEffect(()=>{const open=()=>e("lighting");window.addEventListener("greywire:customize-lighting",open);return()=>window.removeEventListener("greywire:customize-lighting",open)},[]);\n  return vj(),'));
changeFunction('j3',s=>{
 const start=s.indexOf('  let t = null, i = null;'),end=s.indexOf('  let s = false;',start);
 if(start<0||end<0)throw Error('Profile lighting lifecycle changed');
 return s.slice(0,start)+'  n.push(monoInstallProfileLighting());\n'+s.slice(end);
});
// Keep the legacy preset selector compatible with saved lighting snapshots.
changeFunction('ZI',s=>s.replace('value: e ?? ""','value: typeof e === "object" && e ? "__saved_lighting__" : e ?? ""').replace('children: [h.jsx("option", { value: "", children: "While heating: just the profile colour" })','children: [typeof e === "object" && e && h.jsx("option",{value:"__saved_lighting__",children:"Custom lighting from Studio"}), h.jsx("option", { value: "", children: "While heating: just the profile colour" })'));
// Distill existing labels and descriptions without changing feature handlers.
exact('lines: [h.jsx(Qn, { text: "Ready when" }, "a"), h.jsx("span", { className: "gw-caret", children: h.jsx(Qn, { text: "you are" }) }, "b")]', 'lines: [h.jsx("span", { className: "gw-caret", children: h.jsx(Qn, { text: "Ready." }) }, "ready")]');
const copy=require('../concise-ui/copy.cjs'), copyTree=ts.createSourceFile('r.js',code,99,true),copyEdits=[];
function shorten(n){if(ts.isStringLiteral(n)&&Object.hasOwn(copy,n.text))copyEdits.push([n.getStart(copyTree),n.end,JSON.stringify(copy[n.text])]);ts.forEachChild(n,shorten)}shorten(copyTree);
for(const [a,b,v]of copyEdits.sort((a,b)=>b[0]-a[0]))code=code.slice(0,a)+v+code.slice(b);
console.log('Shortened '+copyEdits.length+' existing text labels.');
esbuild.transformSync(code,{loader:'js'});
fs.mkdirSync(stage,{recursive:true});asar.extractAll(baseline,stage);
const styles=asar.extractFile(baseline,css).toString()+'\n'+fs.readFileSync(path.join(dir,'mono.css'),'utf8');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex').slice(0,10),jsName='index-mono-'+hash(code)+'.js',cssName='index-mono-'+hash(styles)+'.css';
fs.writeFileSync(path.join(stage,'dist/assets',jsName),code);fs.writeFileSync(path.join(stage,'dist/assets',cssName),styles);
fs.writeFileSync(path.join(stage,'dist/index.html'),html.replace(path.basename(entry),jsName).replace(path.basename(css),cssName));
asar.createPackage(stage,path.join(dir,'app.asar')).then(()=>console.log('Built monochrome app: '+jsName));
