(()=>{
 const raw=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window),infos=new WeakMap(),loops=new Map();let serial=0;
 const state={loops,raw,active:false,frames:[],longTasks:[],frame:0};
 window.requestAnimationFrame=cb=>{
  let info=infos.get(cb);if(!info){info={id:++serial,location:(new Error().stack||'').split('\n').slice(2,4).join(' '),calls:0,total:0,max:0};infos.set(cb,info);loops.set(info.id,info)}
  return raw(now=>{const from=performance.now();try{cb(now)}finally{if(state.active){const ms=performance.now()-from;info.calls++;info.total+=ms;info.max=Math.max(info.max,ms)}}});
 };
 try{new PerformanceObserver(list=>{if(state.active)state.longTasks.push(...list.getEntries().map(x=>({duration:x.duration,startTime:x.startTime})))}).observe({type:'longtask',buffered:false})}catch{}
 window.__motionProbe={start(){for(const x of loops.values()){x.calls=0;x.total=0;x.max=0}state.frames=[];state.longTasks=[];state.active=true;let last=0;function sample(now){if(!state.active)return;if(last)state.frames.push(now-last);last=now;state.frame=raw(sample)}state.frame=raw(sample)},stop(){state.active=false;cancel(state.frame);const f=state.frames.slice().sort((a,b)=>a-b),sum=f.reduce((a,b)=>a+b,0);return {frames:f.length,meanFrameMs:+(sum/Math.max(1,f.length)).toFixed(2),p95FrameMs:+(f[Math.floor(f.length*.95)]||0).toFixed(2),over33ms:f.filter(x=>x>33.5).length,longTasks:state.longTasks,loops:[...loops.values()].filter(x=>x.calls).sort((a,b)=>b.total-a.total).slice(0,10).map(x=>({...x,total:+x.total.toFixed(2),max:+x.max.toFixed(2)}))}}};
})();
// Test-only environment controls: production code sees normal media/visibility APIs.
(()=>{
 const match=window.matchMedia.bind(window),listeners=new Set(),hidden=Object.getOwnPropertyDescriptor(Document.prototype,'hidden')?.get;
 if(hidden)Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__motionHidden??hidden.call(document)});
 window.matchMedia=query=>{
  const media=match(query);if(query!=='(prefers-reduced-motion: reduce)')return media;
  return new Proxy(media,{get(target,key){if(key==='matches')return window.__motionReduced??target.matches;if(key==='addEventListener')return(type,fn)=>{if(type==='change')listeners.add(fn);target.addEventListener(type,fn)};if(key==='removeEventListener')return(type,fn)=>{listeners.delete(fn);target.removeEventListener(type,fn)};const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value}});
 };
 window.addEventListener('greywire:motion-policy',()=>{for(const fn of listeners)fn({matches:window.matchMedia('(prefers-reduced-motion: reduce)').matches})});
})();
