// Shared policy for decorative UI motion; device lighting retains its own cadence.
function motionReduced() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
function useMotionPolicy() {
 R.useEffect(()=>{
  const media=matchMedia('(prefers-reduced-motion: reduce)'),root=document.documentElement;
  const update=()=>{root.dataset.motion=media.matches?'reduced':'full';root.classList.toggle('gw-own-cursor',!media.matches&&matchMedia('(pointer: fine)').matches);root.toggleAttribute('data-motion-paused',document.hidden)};
  update();media.addEventListener('change',update);document.addEventListener('visibilitychange',update);
  return()=>{media.removeEventListener('change',update);document.removeEventListener('visibilitychange',update);delete root.dataset.motion;root.removeAttribute('data-motion-paused')};
 },[]);
}
function _i({text:n,play:e=true}) {
 const ref=R.useRef(null),text=MM(ref)?n.toUpperCase():n;
 return h.jsxs(R.Fragment,{children:[h.jsx('span',{ref,'aria-hidden':true,className:e?'motion-type':undefined,children:EM(text,text)}),h.jsx('span',{className:'sr-only',children:n})]});
}
function CM({value:n,duration:e=180}) {
 const ref=R.useRef(null),state=R.useRef({current:n,frame:0});
 R.useLayoutEffect(()=>{
  const node=ref.current,s=state.current;cancelAnimationFrame(s.frame);if(!node)return;
  const show=value=>{node.textContent=value==null?'--':String(Math.round(value))};
  if(n==null||s.current==null||motionReduced()||document.hidden){s.current=n;show(n);return}
  const from=s.current,start=performance.now();show(from);
  const step=now=>{const p=motionReduced()?1:Math.min(1,(now-start)/Math.min(e,240));s.current=from+(n-from)*(1-Math.pow(1-p,3));show(s.current);if(p<1)s.frame=requestAnimationFrame(step)};
  s.frame=requestAnimationFrame(step);return()=>cancelAnimationFrame(s.frame);
 },[n,e]);
 return h.jsx('span',{ref,style:{fontVariantNumeric:'tabular-nums',fontSize:'inherit',lineHeight:'inherit',letterSpacing:'inherit',color:'inherit',margin:0},children:n==null?'--':Math.round(n)});
}
function AM(selector) {
 const listRef=R.useRef(null),indicatorRef=R.useRef(null);
 R.useLayoutEffect(()=>{
  const list=listRef.current,indicator=indicatorRef.current;if(!list||!indicator)return;
  let frame=0,settle=0,disposed=false,last='';
  const place=()=>{
   frame=0;if(disposed)return;const selected=list.querySelector(selector);
   if(!selected||!selected.offsetWidth){indicator.removeAttribute('data-ready');indicator.style.opacity='0';last='';return}
   // Read layout together; write only when the target geometry actually changed.
   const x=selected.offsetLeft,y=selected.offsetTop,w=selected.offsetWidth,h=selected.offsetHeight,key=`${x},${y},${w},${h}`;
   if(key===last)return;last=key;
   indicator.style.setProperty('--gw-x',`${x}px`);indicator.style.setProperty('--gw-y',`${y}px`);indicator.style.setProperty('--gw-w',`${w}px`);indicator.style.setProperty('--gw-h',`${h}px`);indicator.style.opacity='1';
   if(!indicator.hasAttribute('data-ready'))settle=requestAnimationFrame(()=>{if(!disposed)indicator.setAttribute('data-ready','')});
  };
  const queue=()=>{if(!frame&&!disposed)frame=requestAnimationFrame(place)};
  place();const mutations=new MutationObserver(queue),sizes=new ResizeObserver(queue);
  mutations.observe(list,{subtree:true,attributes:true,attributeFilter:['data-state','aria-checked']});sizes.observe(list);
  document.fonts?.ready.then(queue);
  return()=>{disposed=true;cancelAnimationFrame(frame);cancelAnimationFrame(settle);mutations.disconnect();sizes.disconnect()};
 },[selector]);return [listRef,indicatorRef];
}
function r2({label,chapters,value,onChange,aside,className=''}) {
 const index=Math.max(0,chapters.findIndex(chapter=>chapter.id===value)),root=R.useRef(null),rail=R.useRef(null),wheel=R.useRef({sum:0,last:0,stepped:false}),previous=R.useRef({index,dir:1});
 if(previous.current.index!==index)previous.current={index,dir:index<previous.current.index?-1:1};
 const go=to=>{const next=Math.max(0,Math.min(chapters.length-1,to));if(next!==index){eo();onChange(chapters[next].id)}};
 const onWheel=event=>{
  if(!root.current||Math.abs(event.deltaY)<Math.abs(event.deltaX)||AI(event.target,event.deltaY,root.current))return;
  const state=wheel.current;if(event.timeStamp-state.last>220){state.sum=0;state.stepped=false}state.last=event.timeStamp;
  if(!state.stepped){state.sum+=event.deltaY;if(Math.abs(state.sum)>36){state.stepped=true;go(index+Math.sign(state.sum))}}
 };
 const onKeyDown=event=>{
  if(event.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
  const inRail=rail.current?.contains(event.target),dir=event.key==='PageDown'||inRail&&['ArrowDown','ArrowRight'].includes(event.key)?1:event.key==='PageUp'||inRail&&['ArrowUp','ArrowLeft'].includes(event.key)?-1:0;
  if(dir){event.preventDefault();go(index+dir);if(inRail)requestAnimationFrame(()=>rail.current?.querySelector('[aria-current=step]')?.focus())}
 };
 const chapter=chapters[index];
 return <div ref={root} className={`chapters motion-chapters ${aside?'chapters-with-aside':''} ${className}`} onWheel={onWheel} onKeyDown={onKeyDown}>
  <nav ref={rail} className="chapter-rail" aria-label={label}>{chapters.map((item,i)=><div className="chapter-rail-item" key={item.id}><button type="button" className="no-drag" aria-current={i===index?'step':undefined} tabIndex={i===index?0:-1} onMouseEnter={eo} onClick={()=>go(i)}>{item.rail}{item.live&&<i aria-label="live"/>}</button></div>)}</nav>
  <div className="chapter-stage"><section key={chapter.id} className="chapter chapter-enter" data-dir={previous.current.dir} aria-label={chapter.eyebrow}><MotionChapterContent chapter={chapter} index={index} count={chapters.length} entering={true}/></section></div>
  {aside&&<div className="chapter-aside">{aside}</div>}
 </div>;
}
const MotionChapterContent=lb;
