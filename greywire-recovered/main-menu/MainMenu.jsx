// Runtime bindings are recovered from the original greyWIRE renderer.
// Device actions, stores, shortcuts, and Radix tab behavior remain shared.

// ── Motion helpers (shared with SessionPanel.jsx; both files share one scope) ──
function gwReducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Slides one indicator element under whichever child matches `selector`.
// Placement is synchronous on attribute change, so it starts moving in the same frame as the click.
function useGwIndicator(selector) {
  const listRef = k.useRef(null);
  const indicatorRef = k.useRef(null);
  k.useLayoutEffect(() => {
    const list = listRef.current, indicator = indicatorRef.current;
    if (!list || !indicator) return;
    let frame = 0;
    const place = () => {
      const active = list.querySelector(selector);
      if (!active || active.offsetWidth === 0) {
        indicator.removeAttribute("data-ready");
        indicator.style.opacity = "0";
        return;
      }
      indicator.style.setProperty("--gw-x", `${active.offsetLeft}px`);
      indicator.style.setProperty("--gw-y", `${active.offsetTop}px`);
      indicator.style.setProperty("--gw-w", `${active.offsetWidth}px`);
      indicator.style.setProperty("--gw-h", `${active.offsetHeight}px`);
      indicator.style.opacity = "1";
      // First placement (or after being hidden) snaps; later moves animate.
      if (!indicator.hasAttribute("data-ready")) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => requestAnimationFrame(() => indicator.setAttribute("data-ready", "")));
      }
    };
    place();
    const mutations = new MutationObserver(place);
    mutations.observe(list, { subtree: true, attributes: true, attributeFilter: ["data-state", "aria-checked"] });
    const sizes = new ResizeObserver(place);
    sizes.observe(list);
    document.fonts?.ready.then(place);
    return () => { cancelAnimationFrame(frame); mutations.disconnect(); sizes.disconnect(); };
  }, [selector]);
  return [listRef, indicatorRef];
}

// Eases a number toward its latest value so ~120 ms telemetry steps read as continuous motion.
// Re-renders only this text node, and only when the rounded value changes.
function GwNumber({ value, duration = 420 }) {
  const [shown, setShown] = k.useState(value == null ? null : Math.round(value));
  const state = k.useRef({ current: value, frame: 0 });
  k.useEffect(() => {
    const s = state.current;
    cancelAnimationFrame(s.frame);
    if (value == null || s.current == null || gwReducedMotion()) {
      s.current = value;
      setShown(value == null ? null : Math.round(value));
      return;
    }
    const from = s.current, start = performance.now();
    const step = now => {
      const p = Math.min(1, (now - start) / duration);
      s.current = from + (value - from) * (1 - Math.pow(1 - p, 3));
      setShown(Math.round(s.current));
      if (p < 1) s.frame = requestAnimationFrame(step);
    };
    s.frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(s.frame);
  }, [value, duration]);
  return shown ?? "—";
}

// When a state change swaps out the button the user just pressed, keep keyboard focus in the group.
function useGwFocusKeeper(ref, key) {
  // Read during render, before commit removes the old buttons.
  const before = !!ref.current && ref.current.contains(document.activeElement);
  k.useLayoutEffect(() => {
    if (!before || !ref.current || ref.current.contains(document.activeElement)) return;
    ref.current.querySelector("button:not(:disabled)")?.focus({ preventScroll: true });
  }, [key]);
}

function GwSpinner() {
  return <span className="gw-spinner" aria-hidden="true" />;
}

// ── Header ──
function T5() {
  const connection = ee(s => s.connection);
  const battery = ee(s => s.telemetry?.batteryPct ?? null);
  const pending = connection === "SCANNING" || connection === "CONNECTING";
  const linked = connection !== "DISCONNECTED";
  const status = _5[connection];
  const pulsing = pending || connection === "HEATING";
  return <header className={`drag menu-header ${Xe.isMac ? "menu-header-mac" : ""}`}>
    <span className="menu-brand">puff<span>.wire</span></span>
    <span className="menu-header-divider" aria-hidden="true" />
    <div className="menu-device-identity">{k.createElement(d5)}</div>
    <div className="menu-header-spacer" />
    <FirmwareEntry />
    <div className="menu-status" role="status" data-state={connection.toLowerCase()}>
      <span className={`menu-status-dot ${status.dot.replace("animate-pulse", "")} ${pulsing ? "menu-status-dot-live" : ""}`} aria-hidden="true" />
      <span key={status.label} className="gw-swap">{status.label}</span>
      {battery !== null && <span className="menu-status-battery num"><GwNumber value={battery} />%</span>}
    </div>
    <button type="button" className="no-drag menu-button menu-header-connect" disabled={pending} aria-busy={pending || undefined}
      onClick={() => linked ? ee.getState().disconnect() : ee.getState().connect()}>
      {pending ? <GwSpinner /> : k.createElement(linked ? wk : Ja, {size: 14})}
      <span key={pending ? "p" : linked ? "l" : "u"} className="gw-swap">{pending ? "Connecting…" : linked ? "Disconnect" : "Connect"}</span>
    </button>
  </header>;
}

// ── Section tabs ──
function P5() {
  const [listRef, indicatorRef] = useGwIndicator('[role="tab"][data-state="active"]');
  return <nav className="menu-navigation" aria-label="Main navigation">
    <Fb ref={listRef} aria-label="Sections" className="no-drag menu-tabs">
      <span ref={indicatorRef} className="menu-tab-indicator" aria-hidden="true" />
      {Sf.map((tab, index) => <$b key={tab.id} value={tab.id} title={`${tab.label} (${index + 1})`} className="menu-tab">
        {k.createElement(tab.icon, {size: 16, "aria-hidden": true})}<span>{tab.label}</span>
        <kbd aria-hidden="true">{index + 1}</kbd>
      </$b>)}
    </Fb>
  </nav>;
}

// Live session progress: heating toward target, then time at temperature.
// The track is always laid out while connected so starting a session never shifts the hero.
function GwSessionProgress({ telemetry, live }) {
  const heating = telemetry.phase === "PREHEAT";
  const total = telemetry.totalTimeS, remaining = telemetry.timeRemainingS;
  let value = null;
  if (live && heating && telemetry.targetF && telemetry.tempF != null) value = telemetry.tempF / telemetry.targetF;
  else if (live && !heating && total && remaining != null) value = 1 - remaining / total;
  const shown = value != null;
  value = shown ? Math.max(0, Math.min(1, value)) : 0;
  return <div className={`menu-progress ${heating ? "menu-progress-heat" : ""}`} data-shown={shown}
    {...(shown ? { role: "progressbar", "aria-label": heating ? "Heating progress" : "Session progress", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(value * 100) } : { "aria-hidden": true })}>
    <span style={{ transform: `scaleX(${value})` }} />
  </div>;
}

// ── Device overview ──
function Q5() {
  const telemetry = ee(s => s.telemetry);
  const connection = ee(s => s.connection);
  const session = ee(s => s.session);
  const busy = ee(s => s.busy);
  const unit = te(s => s.unit);
  const favorite = Ie(s => s.favoriteSlot);
  const actions = ee.getState();
  const actionsRef = k.useRef(null);
  const profile = telemetry ? telemetry.profiles[favorite] ?? telemetry.profiles[telemetry.activeSlot] : null;
  const color = gf(profile?.slot ?? null);
  const live = !!session && !!telemetry && telemetry.phase !== "IDLE";
  const pending = connection === "SCANNING" || connection === "CONNECTING";
  const temp = telemetry?.tempF != null ? Zt(telemetry.tempF, unit) : null;
  const format = value => `${Math.round(Zt(value, unit))}°${unit}`;
  const mode = telemetry ? live ? "live" : "ready" : "offline";
  const eyebrow = telemetry ? session?.kind === "swab" ? "Warming for a swab" : K5[telemetry.phase] : pending ? "Finding your Peak Pro" : "Peak Pro control";
  useGwFocusKeeper(actionsRef, mode);
  return <div className={`main-menu ${telemetry ? "main-menu-connected" : "main-menu-offline"}`}>
    <section className="menu-hero" aria-label="Device overview">
      <div className="menu-hero-copy">
        <p key={eyebrow} className="menu-eyebrow gw-swap">{eyebrow}</p>
        <div key={telemetry ? "t" : "w"} className="gw-rise">
          {telemetry ? <h1 className={`menu-temperature num ${live ? "menu-temperature-active" : ""}`}>
            <GwNumber key={unit} value={temp} /><span>°{unit}</span>
          </h1> : <h1 className="menu-welcome">Ready when<br />you are.</h1>}
        </div>
        {telemetry && <GwSessionProgress telemetry={telemetry} live={live} />}
        <p key={mode} className="menu-description gw-rise" style={{ "--gw-delay": "40ms" }}>{telemetry ? live && telemetry.targetF !== null ? `${session.name}, heading for ${format(telemetry.targetF)}.` : profile ? `${profile.name} · ${format(profile.tempF)} · ${profile.durationS} seconds` : "Your Peak Pro is ready." : "Wake your Peak Pro with one press of its button. Connect to bring your sessions and lights together."}</p>
        <div ref={actionsRef} key={`a-${mode}`} className="menu-actions gw-rise" style={{ "--gw-delay": "80ms" }}>
          {telemetry ? live ? <>
            <button className="no-drag menu-button menu-button-primary" type="button" onClick={() => actions.stopSession()} disabled={busy} aria-busy={busy || undefined}>{busy ? <GwSpinner /> : k.createElement(wl, {size: 15})}Stop session</button>
            {session.kind !== "swab" && <button className="no-drag menu-button" type="button" onClick={() => actions.boost()} disabled={busy || telemetry.phase === "FADE" || !!session.curve}>{k.createElement(ff, {size: 15})}Boost +{unit === "F" ? jr.tempF : Math.round(jr.tempF * 5 / 9)}° · +{jr.durationS}s</button>}
          </> : <>
            <button className="no-drag menu-button menu-button-primary" type="button" onClick={() => profile && actions.runProfile(profile.slot)} disabled={busy || !profile} aria-busy={busy || undefined} style={color ? {"--menu-action-color": color} : undefined}>{busy ? <GwSpinner /> : k.createElement(uf, {size: 16})}Heat {profile?.name ?? "profile"}</button>
            <button className="no-drag menu-button" type="button" onClick={() => actions.warmSwab()} disabled={busy}>{k.createElement(Qv, {size: 15})}Warm swab</button>
          </> : <button className="no-drag menu-button menu-button-primary" type="button" disabled={pending} aria-busy={pending || undefined} onClick={() => actions.connect()}>{pending ? <GwSpinner /> : k.createElement(Ja, {size: 16})}{pending ? "Connecting…" : "Connect your Peak Pro"}</button>}
        </div>
        <p key={`h-${mode}`} className="menu-hint gw-swap">{telemetry ? live ? "Space to stop · B to boost" : "Space to heat · W for warm swab" : "Bluetooth connection · No cable needed"}</p>
      </div>
      <div className={`menu-rig-stage ${live ? "menu-rig-stage-live" : ""} ${pending ? "menu-rig-stage-pending" : ""}`}>{k.createElement(fy, {className: "menu-rig"})}<span className="menu-rig-caption">{telemetry ? telemetry.deviceName : "Peak Pro"}</span></div>
    </section>
    <section key={telemetry ? "on" : "off"} className="menu-metrics gw-stagger" aria-label="Device details">
      {telemetry ? <>{k.createElement(H5)}{k.createElement(X5)}{k.createElement(q5)}</> : <>
        <div className="menu-offline-metric"><span>Battery</span><strong>—<small>%</small></strong><p>Charge level appears when connected.</p></div>
        <div className="menu-offline-metric"><span>Chamber</span><strong>—</strong><p>Your chamber is detected automatically.</p></div>
        <div className="menu-offline-metric"><span>Usage</span><strong>—</strong><p>Device stats appear when connected.</p></div>
      </>}
    </section>
  </div>;
}
