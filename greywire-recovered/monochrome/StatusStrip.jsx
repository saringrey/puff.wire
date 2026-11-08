function MonoMetrics() {
 const t=Ne(s=>s.telemetry), verbose=Ie(s=>s.verboseTelemetry===true);
 if(verbose) return <section className="menu-metrics mono-metrics-verbose" aria-label="Device details"><BatteryDetails/><ChamberDetails/><UsageDetails/></section>;
 return <dl className="mono-status-strip" aria-label="Device details">
  <div><dt>Battery</dt><dd>{t?.batteryPct!=null?`${Math.round(t.batteryPct)}%`:'—'}{t?.charging&&<span className="mono-charging" aria-label="Charging">↗</span>}</dd></div>
  <div><dt>Chamber</dt><dd>{t?.chamber==='NONE'?'None':t?.chamber==='STANDARD'?'Standard':t?.chamber??'—'}</dd></div>
  <div><dt>Usage</dt><dd>{t?.dabs!=null?<>{t.dabs.toLocaleString()}<span className="mono-status-unit">dabs</span></>:'—'}</dd></div>
 </dl>;
}
const BatteryDetails=gL,ChamberDetails=yL,UsageDetails=bL;
function MonoDetailToggle() {
 const enabled=Ie(s=>s.verboseTelemetry===true),set=Ie(s=>s.set);
 return <div className="mono-detail-toggle"><label htmlFor="verbose-telemetry">Detailed telemetry</label><button id="verbose-telemetry" type="button" role="switch" aria-label="Detailed telemetry" aria-checked={enabled} onClick={()=>set('verboseTelemetry',!enabled)}><span/></button></div>;
}
