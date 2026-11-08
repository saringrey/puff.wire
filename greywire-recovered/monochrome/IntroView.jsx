const MonoWord=ns, MonoType=Ri, MonoOrb=lb, MonoSound=ab, MonoBoot=sj;
function MonoIntroView({s,t,n,M,P,F,I,G,$,d,p,v,Y,_,b,St,ot,Le,Me,mt,qt,A,l,bootData,bootMs}) {
 const splash=n==='splash';
 return <div ref={M} role="dialog" aria-modal="true" aria-label="Set up grey.wire" data-phase={s} className="intro mono-intro fixed inset-0 z-[100] overflow-hidden select-none" style={{'--exit-ms':t?'300ms':'1600ms'}}>
  <GlyphTide cellSize={14}/>
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">{Hi.map((tier,i)=><span key={tier.word} ref={el=>F.current[i]=el} className={`absolute top-[50%] left-0 w-full text-center font-mega leading-[0.8] whitespace-nowrap opacity-0 ${tier.kind==='hero'?'text-chrome':'text-outline-soft uppercase'}`} style={{fontSize:`min(20vw, ${150/tier.word.length}vw)`,display:tier.kind!=='hero'?'none':undefined}}><MonoWord text={tier.word}/></span>)}</div>
  <canvas ref={P} aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 h-full w-full" style={{opacity:qt&&!A?1:0,transition:'opacity 700ms'}}/>
  <div ref={G} aria-hidden="true" className="intro-flash pointer-events-none absolute inset-0 z-40 opacity-0"/>
  <div aria-hidden="true" className="unlock-wave"/><div aria-hidden="true" className="unlock-wave unlock-wave-two"/>
  <header className="drag mono-intro-header"><span className="font-mega"><MonoWord text="grey.wire"/></span></header>
  {s==='loading'&&<div className="absolute inset-0 z-30 grid place-items-center"><span className="text-chrome font-mega text-[72px] tabular-nums">{String(l).padStart(2,'0')}</span></div>}
  {s==='gate'&&<div className="mono-gate absolute inset-0 z-30"><span className="text-chrome font-mega mono-gate-word"><MonoWord text="FREE"/></span><MonoOrb label="Start" onClick={ot} size={110}/><span className="text-chrome font-mega mono-gate-word"><MonoWord text="YOUR PEAK"/></span></div>}
  {s==='hold'&&!splash&&<p className="sr-only">Hold the globe, Space or Enter to unlock.</p>}
  <div className={`absolute inset-0 z-30 ${s==='tiers'||s==='exit'?'':'pointer-events-none'}`}>
   {Hi.map((tier,i)=><section key={tier.word} ref={el=>I.current[i]=el} aria-hidden={d!==i} className="absolute inset-0 opacity-0">
    {tier.kind==='hero'&&splash&&<MonoBoot data={bootData} ms={bootMs}/>}
    {tier.kind==='hero'&&!splash&&<div className="absolute inset-x-0 bottom-9 flex flex-col items-center gap-3"><p data-line className="font-mega text-[28px] uppercase">four to freedom</p><button className="no-drag font-mono text-[11px] uppercase tracking-[0.14em]" onClick={()=>Le(1)}><span className="scroll-cue"/> Scroll to begin</button></div>}
    {tier.kind==='perm'&&<MonoPermission tier={tier} index={Rc.indexOf(tier)+1} choice={p[tier.id]} note={v[tier.id]} active={s==='tiers'&&d===i} nudge={d===i&&Y===i?_:0} onDecide={choice=>mt(tier,choice)}/>}
    {tier.kind==='ready'&&<><div className="mono-ready-copy"><h2 data-line className="font-mega uppercase">ready?</h2></div><div className="mono-ready-enter"><MonoOrb label="Enter" onClick={Me} size={124}/></div><div aria-hidden="true" className="mono-summary">{Rc.map(perm=><span key={perm.id}><MonoWord text={perm.word}/></span>)}</div></>}
   </section>)}
  </div>
  {s==='tiers'&&!splash&&Hi[d].kind!=='ready'&&<nav aria-label="Setup steps" className="mono-steps">{Hi.map((tier,i)=><button key={tier.rail} disabled={i>Y} aria-current={d===i?'step':undefined} onClick={()=>Le(i)}>{i===0?'○':i===5?'↗':String(i).padStart(2,'0')}</button>)}</nav>}
  {s==='gate'&&<div className="absolute bottom-6 left-6 z-30"><MonoSound on={b} onToggle={St}/></div>}
  <div ref={$} aria-hidden="true" className="intro-cursor pointer-events-none fixed top-0 left-0 z-50" data-mode="dot"><span/></div>
 </div>;
}
function MonoPermission({tier:n,index:e,choice:t,note:i,nudge:s,active:a,onDecide:c}) {
 const ref=R.useRef(null); const [busy,setBusy]=R.useState(false);
 R.useEffect(()=>{if(s)ref.current?.animate([{translate:'0'},{translate:'-6px'},{translate:'6px'},{translate:'0'}],{duration:260})},[s]);
 const titles={bluetooth:'Let grey.wire access your device',alerts:'Know when it’s ready',music:'Move with your music',album:'Light up your covers'};
 return <div ref={ref} className={`mono-permission mono-permission-${n.side}`}>
  <h2 data-line><MonoType text={titles[n.id]} play={a}/></h2>
  <div className="mono-permission-actions"><button type="button" className="mono-allow no-drag" aria-pressed={t==='allow'} disabled={busy} onClick={async()=>{if(busy)return;setBusy(true);try{await c('allow')}finally{setBusy(false)}}}>{busy?'Connecting…':t==='allow'?'✓':n.id==='bluetooth'?'Connect':'Allow'}</button>{n.id!=='bluetooth'&&<button type="button" className="no-drag mono-decline" onClick={()=>c('decline')}>Off</button>}</div>
  {i&&<p role="status" className="mono-error">{i}</p>}
 </div>;
}
