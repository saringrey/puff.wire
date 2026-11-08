// Presentation only: keep the recovered controls, stores and source lifecycle.
function iT() {
  const Rig = fy, Slider = ut, Output = tT, Tip = kf, Info = ox, Sleep = rT, Toggle = gt;
  const source = ve(x => x.source), brightness = ve(x => x.brightness);
  const transition = ve(x => x.transitionMs), ambientPreset = ve(x => x.ambientPresetId);
  const set = ve(x => x.set), ambient = Oe(x => x.ambient);
  const art = te(x => x.ambientArt), idle = te(x => x.ambientAfterMin), setting = te(x => x.set);
  const connected = ee(x => x.telemetry !== null);
  k.useEffect(() => {
    if (source !== "audio" && kn.running) kn.stop();
    if (source !== "screen" && uo.running) uo.stop();
    if (source === "hardware") {
      const state = ve.getState();
      ee.getState().setLight(state.hardwareMode, be(state.hardwareColor));
    }
  }, [source]);
  k.useEffect(() => () => Oe.getState().set({ preview: null }), []);
  const editor = sT[source];
  const groups = [
    ["Scenes & creation", ["preset", "custom", "show", "pad", "autopilot"]],
    ["Sync", ["audio", "album", "screen"]],
    ["Device", ["hardware", "off"]]
  ];
  return <div className="studio-workspace">
    <aside className="studio-preview" aria-label="Lighting preview and output">
      <div className="studio-rig">
        <Rig labels={true} className="h-full" />
        {ambient && <p className="studio-ambient-note">Desk art. Move the mouse to wake.</p>}
      </div>
      <Slider label="Brightness" value={Math.round(brightness * 100)} min={5} max={100} step={1}
        display={`${Math.round(brightness * 100)}%`} onChange={x => set("brightness", x / 100)} />
      <p className="studio-output"><Output connected={connected} source={source} /> <Tip content="The Peak Pro shows one colour at a time plus a brightness per zone. Four-colour designs blend to one hue on the device; the preview shows the design."><Info size={12} className="cursor-help" /></Tip></p>
      <details className="studio-utilities">
        <summary>Timing & desk art <span>{transition ? `${(transition / 1000).toFixed(1)} s fade` : "Cut"}{art ? " · Desk art on" : ""}</span></summary>
        <div className="studio-utility-body">
          <Slider label="Crossfade" value={transition} min={0} max={3000} step={100}
            display={transition ? `${(transition / 1000).toFixed(1)} s` : "Cut"} onChange={x => set("transitionMs", x)} />
          <Sleep />
          <Jt title="Desk art" action={<Toggle label="Ambient desk art" checked={art} onChange={x => setting("ambientArt", x)} />}>
            <p className="text-[11.5px] text-ink-dim">A calm scene after {idle} idle minutes.</p>
            {art && <div className="studio-utility-body">
              <Slider label="Idle time" value={idle} min={1} max={30} step={1} display={`${idle} min`} onChange={x => setting("ambientAfterMin", x)} />
              <div className="studio-swatches">{c5.map(id => {
                const preset = Bt.find(x => x.id === id);
                return preset ? <button key={id} type="button" title={preset.name} aria-label={preset.name} aria-pressed={id === ambientPreset}
                  {...Rf("preset", id)} onClick={() => set("ambientPresetId", id)}
                  className={`no-drag h-7 w-7 rounded-full ${id === ambientPreset ? "ring-2 ring-accent ring-offset-2 ring-offset-black" : "opacity-80 hover:opacity-100"}`}
                  style={{ background: `linear-gradient(135deg, ${preset.swatch.join(",")})` }} /> : null;
              })}</div>
            </div>}
          </Jt>
        </div>
      </details>
    </aside>
    <section className="studio-editor" aria-label="Lighting controls">
      <header className="studio-editor-header">
        <label htmlFor="studio-source">Light source</label>
        <select id="studio-source" className="no-drag" value={source} onChange={e => set("source", e.target.value)}>
          {groups.map(([label, ids]) => <optgroup key={label} label={label}>{ids.map(id => {
            const option = oT.find(x => x.id === id);
            return <option key={id} value={id}>{option.label}</option>;
          })}</optgroup>)}
        </select>
      </header>
      <div className="studio-editor-body" key={source}>
        {editor ? <Jt title={editor.title}><p className="studio-editor-hint">{editor.hint}</p>{editor.body}</Jt>
          : <p className="studio-editor-hint">The app is leaving the Peak’s lights alone.</p>}
      </div>
    </section>
  </div>;
}

function KT() {
  const [category, select] = k.useState("device");
  const categories = [
    { id: "device", label: "Device & battery", hint: "Connection, rig and charging", body: <><BT /><GT /><p className="settings-footnote">Not possible on the Peak Pro: button macros (it does not report presses), custom haptic patterns, and live power, duty or coil resistance.</p></> },
    { id: "look", label: "Appearance", hint: "Theme, photo and motion", body: <VT /> },
    { id: "sounds", label: "Sounds", hint: "Packs, volume and custom files", body: <WT /> },
    { id: "mac", label: "Mac", hint: "Shortcuts, Dock and notifications", body: <UT /> },
    { id: "watch", label: "Apple Watch bridge", hint: "Bridge status and port", body: <XT /> }
  ];
  return <div className="settings-workspace">
    <nav className="settings-categories" aria-label="Settings categories">
      <h1>Settings</h1>
      {categories.map(item => <button key={item.id} type="button" className="no-drag" aria-current={category === item.id ? "page" : undefined}
        aria-controls={`settings-${item.id}`} onClick={() => select(item.id)}><span>{item.label}</span><small>{item.hint}</small></button>)}
    </nav>
    <div className="settings-content">
      {categories.map(item => <section key={item.id} id={`settings-${item.id}`} hidden={category !== item.id} aria-label={item.label}>{item.body}</section>)}
    </div>
  </div>;
}
