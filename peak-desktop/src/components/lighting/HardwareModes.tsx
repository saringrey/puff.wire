import { useEffect, useRef } from 'react';
import { hex } from '../../lighting/color';
import type { LightMode } from '../../services/types';
import { useLighting } from '../../store/useLighting';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { Button, Segmented } from '../ui/controls';
import { ColorField } from './ColorField';

const MODES: Array<{ value: LightMode; label: string; hint: string }> = [
  { value: 'lantern', label: 'Lantern', hint: 'A steady glow in one colour.' },
  { value: 'pulse', label: 'Pulse', hint: 'The Peak breathes the colour.' },
  { value: 'disco', label: 'Disco', hint: 'A slow rainbow party.' },
  { value: 'stealth', label: 'Stealth', hint: 'All lights off.' },
];

/** Simple lighting modes on the Peak's lantern. They run while the app is connected. */
export function HardwareModes() {
  const mode = useLighting((s) => s.hardwareMode);
  const color = useLighting((s) => s.hardwareColor);
  const set = useLighting((s) => s.set);
  const connected = usePuffcoStore((s) => s.telemetry !== null);
  const apply = (m = mode, c = color) => void usePuffcoStore.getState().setLight(m, hex(c));

  // Send colour changes to the Peak as you pick them (debounced, so dragging the picker doesn't flood Bluetooth).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    if (!connected || mode === 'stealth' || mode === 'disco') return;
    const id = setTimeout(() => apply(mode, color), 150);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [color]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4">
        <Segmented<LightMode> label="Device mode" value={mode} options={MODES} onChange={(m) => (set('hardwareMode', m), apply(m))} />
        {mode !== 'stealth' && mode !== 'disco' && <ColorField label="Device colour" size={34} value={color} onChange={(c) => set('hardwareColor', c)} />}
        <Button onClick={() => apply()} disabled={!connected}>
          Send again
        </Button>
      </div>
      <p className="mt-3 text-[12.5px] text-ink-dim">
        {MODES.find((m) => m.value === mode)?.hint} The rig and the Peak follow your picks straight away. The Peak lets go of these lights when the app disconnects; for a colour that stays, use Set on Peak on a profile in Session.
        {!connected && ' Connect first to send them.'}
      </p>
    </div>
  );
}
