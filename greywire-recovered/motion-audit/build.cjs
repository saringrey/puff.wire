const fs=require('fs'),path=require('path'),crypto=require('crypto'),asar=require('../../peak-desktop/node_modules/@electron/asar'),esbuild=require('../../peak-desktop/node_modules/esbuild'),ts=require('../../peak-desktop/node_modules/typescript');
const dir=__dirname,baseline=path.join(dir,'before-app.asar'),stage=path.join(dir,'stage'),html=asar.extractFile(baseline,'dist/index.html').toString(),entry='dist/'+html.match(/src="\.\/(.*?)"/)[1],css='dist/'+html.match(/href="\.\/(.*?)"/)[1];
let code=esbuild.transformSync(asar.extractFile(baseline,entry).toString(),{minify:false}).code;
function change(name,fn){const tree=ts.createSourceFile('renderer.js',code,99,true),node=tree.statements.find(n=>(ts.isFunctionDeclaration(n)||ts.isClassDeclaration(n))&&n.name?.text===name);if(!node)throw Error('Missing '+name);const old=code.slice(node.pos,node.end),next=fn(old);if(old===next)throw Error('No change '+name);code=code.slice(0,node.pos)+'\n'+next+code.slice(node.end)}
function replace(s,a,b){if(!s.includes(a))throw Error('Missing boundary '+a.slice(0,100));return s.replace(a,b)}
for(const name of ['GlyphTide','_i','AM','CM','r2'])change(name,()=> '');
let plasma=fs.readFileSync(path.join(dir,'background-ascii-plasma.tsx'),'utf8').replace('export interface','interface').replace('export function','function');
// Shared fieldValue/RAMP/bucket constants already belong to the current renderer.
plasma=plasma.slice(plasma.indexOf('function GlyphTide'));
code+='\n'+esbuild.transformSync(plasma,{loader:'tsx',jsxFactory:'R.createElement'}).code;
code+='\n'+esbuild.transformSync(fs.readFileSync(path.join(dir,'MotionRuntime.jsx'),'utf8'),{loader:'jsx',jsxFactory:'R.createElement',jsxFragment:'R.Fragment'}).code;
change('Aj',s=>replace(s,'function Aj() {','function Aj() {\n useMotionPolicy();').replace('className: `relative z-10 flex h-full flex-col transition-[opacity,transform,filter]','className: `motion-shell relative z-10 flex h-full flex-col transition-[opacity,transform,filter]'));
change('HD',s=>{
 s=replace(s,'c += (a - c) * i, f += (l - f) * i,','const now=performance.now(), dt=Math.min(.05,(now-(t._motionLast||now-16.67))/1000);t._motionLast=now;const ease=motionReduced()?1:1-Math.exp(-dt/.06);c += (a - c) * ease, f += (l - f) * ease,');
 return replace(s,'d || (d = requestAnimationFrame(g))','d || (t._motionLast=performance.now()-16.67,d = requestAnimationFrame(g))');
});
change('MonoIntroView',s=>replace(s,'t ? "300ms" : "1600ms"','t ? "240ms" : "900ms"'));
change('cj',s=>{
 const a=s.indexOf('  start() {'),b=s.indexOf('  paint(',a);if(a<0||b<0)throw Error('Stage start boundary');
 s=s.slice(0,a)+`  start() {
    const loop=()=>{this.raf=0;if(this.disposed||document.hidden)return;if(this.onReady||this.canvas.style.opacity!=="0")this.frame();this.raf=requestAnimationFrame(loop)};
    this._motionVisibility=()=>{cancelAnimationFrame(this.raf);this.raf=0;this._motionLast=0;if(!document.hidden&&!this.disposed)this.raf=requestAnimationFrame(loop)};
    document.addEventListener("visibilitychange",this._motionVisibility);this.raf=requestAnimationFrame(loop);
  }
`+s.slice(b);
 s=replace(s,'this.ringColor.lerp(this.ringTarget, 0.08), this.ringI += (this.ringITarget - this.ringI) * 0.08;',`const dt=this._motionLast?Math.min(.05,(e-this._motionLast)/1000):1/60;this._motionLast=e;
    if(i.reduced){const key=[i.progress.toFixed(3),i.hold.toFixed(2),i.exitAt,this.photoId,this.ringTarget.getHex(),this.ringITarget].join("|");if(key===this._motionReducedKey&&!this.onReady&&this.photoKey)return;this._motionReducedKey=key;this.ringColor.copy(this.ringTarget);this.ringI=this.ringITarget}
    const ease=1-Math.exp(-dt/.20);this.ringColor.lerp(this.ringTarget,ease);this.ringI+=(this.ringITarget-this.ringI)*ease;`);
 s=replace(s,'  resize() {','  resize() {\n this._motionReducedKey="";this._motionLast=0;');
 s=replace(s,'const A = new Ll();','const A = this._motionQuaternion || (this._motionQuaternion = new Ll());');
 s=replace(s,'d.vx *= 0.94, d.vy = d.vy * 0.94 + 9,','d.vx *= Math.pow(0.94,f*60), d.vy = d.vy * Math.pow(0.94,f*60) + 9*f*60,');
 s=replace(s,'_ = S * S * (3 - 2 * S)','_ = i.reduced ? 0 : S * S * (3 - 2 * S)');
 s=replace(s,'this.disposed = true, cancelAnimationFrame(this.raf),','this.disposed = true, document.removeEventListener("visibilitychange",this._motionVisibility), cancelAnimationFrame(this.raf),');
 return s;
});
change('gj',s=>{
 s=replace(s,'}, 900);','}, 180);');
 s=replace(s,'1 - Math.pow(1 - 0.08, ot * 60)','1 - Math.pow(1 - 0.16, ot * 60)');
 s=replace(s,'return ee = requestAnimationFrame(Se), () => cancelAnimationFrame(ee);',`const visibility=()=>{cancelAnimationFrame(ee);ee=0;ae=performance.now();if(!document.hidden)ee=requestAnimationFrame(Se)};document.addEventListener("visibilitychange",visibility);visibility();return()=>{document.removeEventListener("visibilitychange",visibility);cancelAnimationFrame(ee)};`);
 s=replace(s,'it.current ? 400 : 1700','it.current ? 280 : 960');
 const start=s.indexOf('ne.current?.animate('),end=s.indexOf(', c("tiers")',start);if(start<0||end<0)throw Error('Release flash boundary');
 s=s.slice(0,start)+'ne.current?.animate([{opacity:0.45},{opacity:0}],{duration:it.current?180:520,easing:"cubic-bezier(.18,.8,.22,1)"})'+s.slice(end);
 s=replace(s,'let ee = 0, ae = performance.now(), Te = 0;','let ee = 0, ae = performance.now(), Te = 0; const motionLines=new WeakMap();');
 s=replace(s,'de.querySelectorAll("[data-line]").forEach','(motionLines.get(de)||(motionLines.set(de,[...de.querySelectorAll("[data-line]")]),motionLines.get(de))).forEach');
 s=replace(s,'Le.cx += (Le.x - Le.cx) * (Ue ? 1 : 0.2), Le.cy += (Le.y - Le.cy) * (Ue ? 1 : 0.2)', 'Le.cx += (Le.x - Le.cx) * (Ue ? 1 : 1-Math.exp(-ot/.06)), Le.cy += (Le.y - Le.cy) * (Ue ? 1 : 1-Math.exp(-ot/.06))');
 s=replace(s,'window.addEventListener("pointerup", Se),','window.addEventListener("pointerup", Se), window.addEventListener("pointercancel",Se),window.addEventListener("blur",Se),');
 s=replace(s,'window.removeEventListener("pointerup", Se),','window.removeEventListener("pointerup", Se),window.removeEventListener("pointercancel",Se),window.removeEventListener("blur",Se),');
 return s;
});
change('e5',s=>{
 s=replace(s,'  RM(y, L);','  R.useEffect(()=>{if(x||!S)return;const id=setTimeout(()=>_(false),motionReduced()?0:280);return()=>clearTimeout(id)},[x,S]);\n  RM(y, L);');
 return replace(s,'H.target === H.currentTarget && !x && _(false);','H.target === H.currentTarget && H.propertyName === "grid-template-rows" && !x && _(false);');
});
change('BD',s=>{
 s=replace(s,'  if (R.useEffect(() => {',`  const [motionPresent,setMotionPresent]=R.useState(false),motionFocus=R.useRef(null);
  R.useEffect(()=>{if(e){setMotionPresent(true);return}if(!motionPresent)return;const id=setTimeout(()=>{setMotionPresent(false);if(document.activeElement===document.body||document.activeElement?.closest('[aria-label="Command palette"]'))motionFocus.current?.isConnected&&motionFocus.current.focus()},motionReduced()?0:150);return()=>clearTimeout(id)},[e,motionPresent]);
  R.useEffect(()=>{if(!e)return;const id=requestAnimationFrame(()=>c.current?.closest('[role="dialog"]')?.querySelector('[role="option"][aria-selected="true"]')?.scrollIntoView({block:"nearest"}));return()=>cancelAnimationFrame(id)},[a,e]);
  if (R.useEffect(() => {`);
 s=replace(s,'x.preventDefault(), t((S) => !S);','x.preventDefault();if(!e)motionFocus.current=document.activeElement;t((S) => !S);');
 s=replace(s,'g.key === "Escape" ? t(false)',`g.key === "Tab" ? (()=>{g.preventDefault();const nodes=[...g.currentTarget.querySelectorAll('input,button[role="option"][aria-selected="true"]')];const index=nodes.indexOf(document.activeElement);nodes[(index+(g.shiftKey?-1:1)+nodes.length)%nodes.length]?.focus()})() : g.key === "Escape" ? t(false)`);
 s=replace(s,'role: "option", "aria-selected": x === a,','role: "option", tabIndex:x===a?0:-1, "aria-selected": x === a,');
 s=replace(s,'!e) return null;','!e && !motionPresent) return null;');
 s=replace(s,'className: "no-drag fixed inset-0 z-40','"data-state":e?"open":"closed", "aria-hidden":!e||undefined, inert:!e?"":undefined, className: "motion-overlay no-drag fixed inset-0 z-40');
 s=replace(s,'role: "dialog", "aria-label": "Command palette", className: "glass','role: "dialog", "aria-modal":true, "aria-label": "Command palette", className: "motion-command glass');
 return s;
});
const motionCss=fs.readFileSync(path.join(dir,'motion.css'),'utf8');
// System reduced-motion must apply inside the shadow intro after its older CSS rules, too.
change('xj',s=>replace(s,'a.appendChild(l);','l.textContent += '+JSON.stringify(motionCss)+'; a.appendChild(l);'));
esbuild.transformSync(code,{loader:'js'});
fs.rmSync(stage,{recursive:true,force:true});fs.mkdirSync(stage,{recursive:true});asar.extractAll(baseline,stage);
const styles=asar.extractFile(baseline,css).toString()+'\n'+motionCss,hash=s=>crypto.createHash('sha256').update(s).digest('hex').slice(0,10),jsName='index-motion-'+hash(code)+'.js',cssName='index-motion-'+hash(styles)+'.css';
fs.writeFileSync(path.join(stage,'dist/assets',jsName),code);fs.writeFileSync(path.join(stage,'dist/assets',cssName),styles);fs.writeFileSync(path.join(stage,'dist/index.html'),html.replace(path.basename(entry),jsName).replace(path.basename(css),cssName));
asar.createPackage(stage,path.join(dir,'app.asar')).then(()=>console.log('Built audited motion: '+jsName));
