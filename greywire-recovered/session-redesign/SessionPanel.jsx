// Recovered runtime bindings come from the installed greyWIRE 1.0 renderer.
// Keep device commands and stores intact; only replace the Session presentation.
// Motion helpers (useGwIndicator, GwNumber, useGwFocusKeeper, gwReducedMotion) live in main-menu/MainMenu.jsx.

// Ticks while a session runs so elapsed time advances once a second, not only when telemetry lands.
function useGwNow(active) {
  const [now, setNow] = k.useState(() => Date.now());
  k.useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

// Segmented control with a sliding thumb and arrow-key roving focus (radio group pattern).
function GwSegmented({ label, value, options, onChange }) {
  const [listRef, thumbRef] = useGwIndicator('[role="radio"][aria-checked="true"]');
  const enabled = options.filter(o => !o.disabled);
  const onKeyDown = event => {
    const index = enabled.findIndex(o => o.value === value);
    const next = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: enabled.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const option = enabled[(next + enabled.length) % enabled.length];
    onChange(option.value);
    listRef.current?.querySelector(`[data-value="${option.value}"]`)?.focus();
  };
  return <div ref={listRef} role="radiogroup" aria-label={label} className="no-drag gw-segmented" onKeyDown={onKeyDown}>
    <span ref={thumbRef} className="gw-segmented-thumb" aria-hidden="true" />
    {options.map(option => <button key={option.value} type="button" role="radio" data-value={option.value}
      aria-checked={value === option.value} tabIndex={value === option.value ? 0 : -1} disabled={option.disabled}
      onClick={() => onChange(option.value)} className="gw-segmented-option">{option.label}</button>)}
  </div>;
}

function SessionProfileStrip({ slot, onSelect }) {
  const telemetry = ee(s => s.telemetry);
  const drafts = ee(s => s.drafts);
  const unit = te(s => s.unit);
  const favorite = Ie(s => s.favoriteSlot);
  const colors = Ie(s => s.profileColors);
  return <div className="session-profiles" aria-label="Session profiles">
    {telemetry ? telemetry.profiles.map(profile => {
      const draft = drafts[profile.slot] ?? profile;
      const color = colors[profile.slot] ?? Ed(profile.slot);
      return <button key={profile.slot} type="button" className="session-profile"
        aria-pressed={slot === profile.slot} onClick={() => onSelect(profile.slot)} style={{ "--profile-color": color }}>
        <span className="session-profile-dot" style={{ background: color }} />
        <span className="session-profile-copy"><span className="session-profile-name">{draft.name}</span>
          <span className="session-muted num">{Rr(draft.tempF, unit)} · {draft.durationS}s</span></span>
        {favorite === profile.slot && <Ek size={12} fill="currentColor" aria-label="Favourite profile" />}
      </button>;
    }) : <p className="session-muted">Connect your Peak Pro or start the simulator to choose a profile.</p>}
  </div>;
}

function kT({ slot }) {
  const telemetry = ee(s => s.telemetry);
  const session = ee(s => s.session);
  const busy = ee(s => s.busy);
  const drafts = ee(s => s.drafts);
  const history = ee(s => s.history);
  const unit = te(s => s.unit);
  const visualizer = te(s => s.visualizer);
  const activeCurveId = Ie(s => s.activeCurveId);
  const customCurves = Ie(s => s.customCurves);
  const vapor = Ie(s => s.vapor);
  const [details, setDetails] = k.useState(false);
  const [detailsMounted, setDetailsMounted] = k.useState(false);
  const actionsRef = k.useRef(null);
  const actions = ee.getState();
  const curve = k.useMemo(() => Ie.getState().curves().find(c => c.id === activeCurveId) ?? null, [activeCurveId, customCurves]);
  const profile = telemetry ? drafts[slot] ?? telemetry.profiles[slot] : null;
  const effective = profile ? Cd(profile, (vapor[slot] === "cloud" && telemetry.chamber !== "3DXL") ? "standard" : vapor[slot] ?? "standard") : null;
  const live = !!session && !!telemetry && telemetry.phase !== "IDLE";
  const now = useGwNow(live);
  const average = session?.nAtTemp ? session.sumAtTemp / session.nAtTemp : null;
  const phase = !telemetry ? "Not connected" : live ? hT[telemetry.phase] : "Ready when you are";
  useGwFocusKeeper(actionsRef, live);
  const toggleDetails = () => { setDetailsMounted(true); setDetails(open => !open); };
  return <section className="session-live" aria-label="Live session">
    <div className="session-stage">
      <div className="session-visual">
        <div className="session-visual-canvas">{k.createElement(bT)}</div>
        <label className="session-visual-select"><span>Visualizer</span>
          <select aria-label="Visualizer" value={visualizer} onChange={e => te.getState().set("visualizer", e.target.value)}>
            {wT.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      </div>
      <div className="session-focus">
        <span key={phase} className="session-eyebrow gw-swap">{phase}</span>
        <h1 key={live ? `live-${session.name}` : `idle-${profile?.name}`} className="gw-rise">{live ? session.name : profile?.name ?? "Your next session"}</h1>
        {effective && <div className="session-target num">
          <span>{Rr(live ? telemetry.targetF ?? effective.tempF : curve ? curve.stages[0].tempF : effective.tempF, unit)}</span>
          <span className="session-target-divider" />
          <span>{live ? Ld(telemetry.totalTimeS ?? effective.durationS) : curve ? `${El(curve)}s` : `${effective.durationS}s`}</span>
        </div>}
        <span className="session-muted session-mode">{live && session.curve ? session.curve.name : curve ? `${curve.name} · next session` : "Flat hold"}</span>
        <div ref={actionsRef} key={live ? "live" : "idle"} className="session-actions gw-rise" style={{ "--gw-delay": "60ms" }}>
          {live ? <>
            <Ce variant="primary" icon={<wl size={14} fill="currentColor" />} onClick={() => actions.stopSession()} disabled={busy}>Stop session</Ce>
            {session.kind !== "swab" && <Ce icon={<ff size={14} />} onClick={() => actions.boost()} disabled={busy || telemetry.phase === "FADE" || !!session.curve}>Boost</Ce>}
          </> : <>
            <Ce variant="primary" icon={<uf size={15} />} onClick={() => actions.runProfile(slot)} disabled={!profile || busy}>Start session</Ce>
            <Ce variant="ghost" icon={<Qv size={14} />} onClick={() => actions.warmSwab()} disabled={!telemetry || busy}>Warm swab</Ce>
          </>}
        </div>
      </div>
    </div>
    <div className={`session-readings ${live ? "session-readings-live" : ""}`}>
      <Pr label="Elapsed" value={live ? Ld(Math.max(0, (now - session.startedAt) / 1000)) : "—"} />
      <Pr label="Remaining" value={live ? Ld(telemetry.timeRemainingS) : "—"} />
      <Pr label="Draws" value={live ? session.draws : "—"} />
      <button type="button" className="session-text-button" aria-expanded={details} aria-controls="session-details" onClick={toggleDetails}>
        <span key={details ? "hide" : "show"} className="gw-swap">{details ? "Hide details" : "Session details"}</span>
        <span className="gw-plus" data-open={details} aria-hidden="true" />
      </button>
    </div>
    <div className="session-details-shell" data-open={details} aria-hidden={!details} {...(details ? {} : { inert: "" })}
      onTransitionEnd={event => { if (event.target === event.currentTarget && !details) setDetailsMounted(false); }}>
      <div className="session-details-clip">
        <div id="session-details" className="session-details">
          {detailsMounted && <>
            <div className="session-details-stats"><Pr label="Peak" value={session?.peakF ? Rr(session.peakF, unit) : "—"} /><Pr label="Average" value={average ? Rr(average, unit) : "—"} /></div>
            <div>{k.createElement(cT)}</div>
            {k.createElement(dT, { history, unit, windowS: 60, height: 76 })}
          </>}
        </div>
      </div>
    </div>
  </section>;
}

function RT() {
  const favorite = Ie(s => s.favoriteSlot);
  const [slot, setSlot] = k.useState(favorite);
  const [view, setView] = k.useState("session");
  const activeCurveId = Ie(s => s.activeCurveId);
  return <div className="session-workspace">
    <SessionProfileStrip slot={slot} onSelect={setSlot} />
    <div className="session-toolbar">
      <GwSegmented label="Session tools" value={view} onChange={setView} options={[
        { value: "session", label: "Session" }, { value: "edit", label: "Edit profile" },
        { value: "curves", label: "Heat curves" }, { value: "history", label: "History" }
      ]} />
      {activeCurveId && view !== "curves" && <button type="button" className="session-curve-indicator gw-swap" onClick={() => setView("curves")}>Curve enabled <span aria-hidden="true">↗</span></button>}
    </div>
    <div key={view} className="session-content gw-view">
      {view === "session" && k.createElement(kT, { slot })}
      {view === "edit" && <div className="session-editor"><ET slot={slot} onSelect={setSlot} /><div className="session-editor-options"><CT />
        <button type="button" className="session-text-button" onClick={() => Ie.getState().setFavorite(slot)}><Ek size={13} fill={slot === favorite ? "currentColor" : "none"} className={slot === favorite ? "gw-pop" : undefined} />{slot === favorite ? "Favourite profile" : "Make favourite"}</button>
      </div></div>}
      {view === "curves" && <div className="session-curves"><Jt title="Heat curves"><_T /></Jt><details className="session-help"><summary>How to shape a curve</summary><p>Drag each point to change its temperature. Drag stage edges to change timing. Editing a built-in curve creates your own copy.</p></details></div>}
      {view === "history" && <div className="session-history"><PT /></div>}
    </div>
  </div>;
}
