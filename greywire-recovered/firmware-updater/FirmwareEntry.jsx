// This bridge opens Puffco's actual site. puff.wire never supplies firmware images.
const firmwareWindowState = go(() => ({ open: false }));
const firmwareOriginalConnect = ee.getState().connect;
ee.setState({ connect: async (...args) => {
  if (firmwareWindowState.getState().open) {
    ee.setState({ notice: "Close Puffco Connect before reconnecting puff.wire." });
    return;
  }
  return firmwareOriginalConnect(...args);
} });
window.desktop?.onFirmwareUpdaterState?.(state => firmwareWindowState.setState({ open: state.open }));
window.desktop?.firmwareUpdaterState?.().then(state => firmwareWindowState.setState({ open: state.open })).catch(() => {});

function FirmwareEntry() {
  const [visible, setVisible] = k.useState(false);
  const [opening, setOpening] = k.useState(false);
  const [error, setError] = k.useState("");
  const [reportedVersion, setReportedVersion] = k.useState(null);
  const dialogRef = k.useRef(null);
  const telemetry = ee(s => s.telemetry);
  const busy = ee(s => s.busy);
  const connection = ee(s => s.connection);
  const updaterOpen = firmwareWindowState(s => s.open);
  const desktop = window.desktop;
  const active = telemetry && telemetry.phase !== "IDLE";
  const pending = connection === "CONNECTING" || connection === "SCANNING";
  k.useEffect(() => {
    if (visible && !dialogRef.current.open) dialogRef.current.showModal();
    if (!visible && dialogRef.current.open) dialogRef.current.close();
  }, [visible]);
  const launch = async () => {
    if (opening || active || pending || busy) return;
    setOpening(true); setError("");
    // Reserve the connection before any asynchronous work, including command-palette actions.
    firmwareWindowState.setState({ open: true });
    try {
      if (!updaterOpen) await ee.getState().disconnect();
      const state = await desktop.openFirmwareUpdater();
      firmwareWindowState.setState({ open: state.open });
    } catch (e) {
      // A failed focus/open must not clear a live updater's connection reservation.
      const state = await desktop.firmwareUpdaterState().catch(() => ({ open: false }));
      firmwareWindowState.setState({ open: state.open });
      setError(e instanceof Error ? e.message : "Could not open Puffco Connect.");
    } finally { setOpening(false); }
  };
  return <>
    <button type="button" className="no-drag firmware-entry" onClick={() => {
      setReportedVersion(telemetry?.firmware ?? null); setError(""); setVisible(true);
    }}>Firmware</button>
    <dialog ref={dialogRef} className="firmware-dialog no-drag" aria-labelledby="firmware-title"
      onCancel={event => { event.preventDefault(); if (!opening) setVisible(false); }} onClose={() => setVisible(false)}>
      <div className="firmware-dialog-heading"><span className="firmware-kicker">DEVICE CARE</span>
        <button type="button" disabled={opening} className="firmware-close" aria-label="Close firmware panel" onClick={() => setVisible(false)}>×</button></div>
      <h2 id="firmware-title">Puffco firmware</h2>
      <div className="firmware-version"><span>Reported version</span><strong>{reportedVersion || "Connect your Peak to read it"}</strong></div>
      <p>Puffco Connect checks for updates and installs the official firmware over Bluetooth.</p>
      <ol><li>Keep your Peak charged and nearby.</li><li>puff.wire disconnects while Puffco Connect is open.</li><li>In Puffco Connect, choose <strong>Menu → Device Settings → Firmware.</strong></li></ol>
      {updaterOpen && <p className="firmware-status" role="status">Puffco Connect is open. Close its window when finished, then reconnect puff.wire.</p>}
      {active && <p className="firmware-error" role="status">Finish the current heating session before updating.</p>}
      {pending && <p className="firmware-error" role="status">Wait for the current connection attempt to finish.</p>}
      {error && <p className="firmware-error" role="alert">{error}</p>}
      <button type="button" className="menu-button menu-button-primary firmware-launch" disabled={!desktop?.openFirmwareUpdater || opening || active || pending || busy} onClick={launch}>
        {opening ? "Opening Puffco Connect…" : updaterOpen ? "Return to Puffco Connect ↗" : "Open official updater ↗"}
      </button>
      <p className="firmware-footnote">Opens puffco.app in a separate window. Close other Puffco apps before pairing. Keep this window open until Puffco confirms the update is complete.</p>
    </dialog>
  </>;
}
