/**
 * Firmware (a chapter in Settings): shows the version the Peak reports and opens Puffco's own updater
 * (puffco.app) in a sandboxed window. grey.wire never supplies firmware itself. While Puffco's window is open, grey.wire
 * lets go of the Bluetooth connection and won't reconnect until it closes.
 */
import { useState } from 'react';
import { create } from 'zustand';
import { desktop } from '../../services/desktop';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { CtaButton } from '../ui/motion';

const useUpdater = create<{ open: boolean }>(() => ({ open: false }));

// Hold grey.wire's connection while Puffco Connect has the device.
const connect = usePuffcoStore.getState().connect;
usePuffcoStore.setState({
  connect: async (...args: Parameters<typeof connect>) => {
    if (useUpdater.getState().open) {
      usePuffcoStore.setState({ notice: 'Close Puffco Connect before reconnecting grey.wire.' });
      return;
    }
    return connect(...args);
  },
});
desktop.onFirmwareUpdaterState((s) => useUpdater.setState({ open: s.open }));
void desktop
  .firmwareUpdaterState()
  .then((s) => useUpdater.setState({ open: s.open }))
  .catch(() => undefined);

/** The firmware chapter in Settings: the version the Peak reports and the way to Puffco's updater. */
export function FirmwarePanel() {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const telemetry = usePuffcoStore((s) => s.telemetry);
  const busy = usePuffcoStore((s) => s.busy);
  const connection = usePuffcoStore((s) => s.connection);
  const updaterOpen = useUpdater((s) => s.open);
  const active = !!telemetry && telemetry.phase !== 'IDLE';
  const pending = connection === 'CONNECTING' || connection === 'SCANNING';

  const launch = async (): Promise<void> => {
    if (opening || active || pending || busy) return;
    setOpening(true);
    setError('');
    // Reserve the connection before any asynchronous work, including command-palette actions.
    useUpdater.setState({ open: true });
    try {
      if (!updaterOpen) await usePuffcoStore.getState().disconnect();
      const s = await desktop.openFirmwareUpdater();
      useUpdater.setState({ open: s.open });
    } catch (e) {
      // A failed focus/open must not clear a live updater's reservation.
      const s = await desktop.firmwareUpdaterState().catch(() => ({ open: false }));
      useUpdater.setState({ open: s.open });
      setError(e instanceof Error ? e.message : 'Could not open Puffco Connect.');
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="firmware-panel">
      <div className="firmware-version">
        <span>Reported version</span>
        <strong>{telemetry?.firmware || 'Connect your Peak to read it'}</strong>
      </div>
      <ol>
        <li>Keep your Peak charged and nearby.</li>
        <li>grey.wire lets go of the Peak while Puffco Connect is open.</li>
        <li>
          In Puffco Connect, choose <strong>Menu → Device Settings → Firmware.</strong>
        </li>
      </ol>
      {updaterOpen && (
        <p className="firmware-status" role="status">
          Puffco Connect is open. Close its window when finished, then reconnect grey.wire.
        </p>
      )}
      {active && (
        <p className="firmware-error" role="status">
          Finish the current heating session before updating.
        </p>
      )}
      {pending && (
        <p className="firmware-error" role="status">
          Wait for the current connection attempt to finish.
        </p>
      )}
      {error && (
        <p className="firmware-error" role="alert">
          {error}
        </p>
      )}
      <div className="chapter-actions">
        <CtaButton disabled={!desktop.canUpdateFirmware || opening || active || pending || busy} busy={opening} onClick={() => void launch()}>
          {opening ? 'Opening Puffco Connect' : updaterOpen ? 'Return to Puffco Connect ↗' : 'Open official updater ↗'}
        </CtaButton>
      </div>
      <p className="firmware-footnote">
        {desktop.canUpdateFirmware
          ? 'Opens puffco.app in a separate window. Close other Puffco apps before pairing, and keep that window open until Puffco confirms the update is complete.'
          : 'The updater opens from the grey.wire desktop app.'}
      </p>
    </div>
  );
}
