const monoLightingTarget=ps(()=>({slot:null}));
const monoLightingKeys=['source','presetId','customId','showId','showFollowsSession','brightness','hardwareMode','hardwareColor','audio','autopilot','pad','album','transitionMs'];
function monoCaptureLighting(){
 const state=it.getState(),settings={};
 for(const key of monoLightingKeys)settings[key]=state[key];
 const result={kind:'lighting',settings,customPreset:state.customPresets.find(x=>x.id===state.customId)??null,show:state.shows.find(x=>x.id===state.showId)??null};
 return JSON.parse(JSON.stringify(result));
}
function monoLoadLighting(scene){
 const state=it.getState(),settings=typeof scene==='string'?{source:'preset',presetId:scene}:scene?.settings;
 if(!settings)return;
 const extra={};
 if(scene.customPreset)extra.customPresets=[...state.customPresets.filter(x=>x.id!==scene.customPreset.id),scene.customPreset];
 if(scene.show)extra.shows=[...state.shows.filter(x=>x.id!==scene.show.id),scene.show];
 it.setState({...settings,...extra});
 const next=it.getState();
 if(next.source!=='audio'&&hr.running)hr.stop();
 if(next.source!=='screen'&&Vo.running)Vo.stop();
 const start=next.source==='audio'&&!hr.running?hr.start(next.audio.input,next.audio.deviceId||undefined):next.source==='screen'&&!Vo.running?Vo.start():null;
 start?.catch(()=>Ne.setState({notice:'Open Lighting Studio to allow this lighting source.'}));
}
function monoInstallProfileLighting(){
 let previous=null,applied=null;
 const update=()=>{
  const session=Ne.getState().session,slot=session&&session.kind!=='swab'?session.slot:null;
  const scene=slot!==null?At.getState().profileScenes[slot]:null;
  const key=scene?`${slot}|${session.startedAt}|${JSON.stringify(scene)}`:null;
  if(key===applied)return;
  applied=key;
  if(!scene){if(previous){const restore=previous;previous=null;monoLoadLighting(restore)}return}
  previous??=monoCaptureLighting();monoLoadLighting(scene);
 };
 const a=Ne.subscribe(update),b=At.subscribe(update);update();return()=>{a();b()};
}
function monoCustomizeLighting(slot){
 monoLightingTarget.setState({slot});
 const scene=At.getState().profileScenes[slot];
 if(scene)monoLoadLighting(scene);
 window.dispatchEvent(new CustomEvent('greywire:customize-lighting'));
}
function HeatProfileApply(){
 const target=monoLightingTarget(s=>s.slot),favorite=At(s=>s.favoriteSlot),profiles=Ne(s=>s.telemetry?.profiles),drafts=Ne(s=>s.drafts),links=At(s=>s.profileScenes);
 const options=profiles?.length?profiles:[0,1,2,3].map(slot=>({slot,name:`Profile ${slot+1}`}));
 const desired=target??favorite,slot=options.some(p=>p.slot===desired)?desired:options[0].slot;
 const [saved,setSaved]=R.useState(false);
 const lighting=it();
 R.useEffect(()=>setSaved(false),[slot,lighting]);
 const apply=()=>{At.getState().setProfileScene(slot,monoCaptureLighting());setSaved(true)};
 return <section className="mono-profile-apply" aria-label="Apply lighting to a heat profile">
  <label htmlFor="lighting-heat-profile">Heat profile</label>
  <div className="mono-profile-apply-row"><select id="lighting-heat-profile" value={slot} onChange={e=>monoLightingTarget.setState({slot:Number(e.target.value)})}>{options.map(p=><option key={p.slot} value={p.slot}>{drafts[p.slot]?.name??p.name}</option>)}</select><button type="button" onClick={apply}>Apply to heat profile</button></div>
  <div className="mono-profile-link-state"><span role="status">{saved?'Applied.':links[slot]?'Lighting linked.':''}</span>{links[slot]&&<button type="button" onClick={()=>{At.getState().setProfileScene(slot,null);setSaved(false)}}>Unlink</button>}</div>
 </section>;
}
