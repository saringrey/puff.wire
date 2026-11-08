import { Monitor, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ambilight, type EdgeColors } from '../../lighting/ambilight';
import { toHex } from '../../lighting/color';
import { useLighting } from '../../store/useLighting';
import { CtaButton } from '../ui/motion';

/** Screen ambilight: the rig takes on the colours at the edges of your display. */
export function AmbilightEngine() {
  const set = useLighting((s) => s.set);
  const [running, setRunning] = useState(ambilight.running);
  const [error, setError] = useState<string | null>(null);
  const [edges, setEdges] = useState<EdgeColors | null>(null);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setEdges(ambilight.latest), 250);
    return () => clearInterval(id);
  }, [running]);

  const start = async () => {
    setError(null);
    try {
      await ambilight.start();
      set('source', 'screen');
      setRunning(true);
    } catch (e) {
      setError(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'macOS blocked screen capture. Allow grey.wire under System Settings → Privacy & Security → Screen & System Audio Recording, then reopen the app.'
          : e instanceof Error
            ? e.message
            : String(e),
      );
    }
  };

  const swatch = (label: string, c: EdgeColors[keyof EdgeColors] | undefined, zone: string) => (
    <div className="flex items-center gap-3">
      <span className="h-8 w-8 rounded-full border border-line" style={{ background: c ? toHex(c) : 'transparent' }} />
      <span className="text-[12.5px]">
        <span className="block text-ink">{label}</span>
        <span className="block text-ink-dim">{zone}</span>
      </span>
    </div>
  );

  return (
    <div>
      <div className="chapter-actions !mt-0">
        {running ? (
          <CtaButton color="#ff5a6a" icon={<Square size={11} fill="currentColor" />} onClick={() => (ambilight.stop(), setRunning(false))}>
            Stop sampling
          </CtaButton>
        ) : (
          <CtaButton icon={<Monitor size={14} />} onClick={() => void start()}>
            Sample my screen
          </CtaButton>
        )}
      </div>
      <p className="mt-3 text-[11.5px] text-ink-faint">About 10 frames a second, downscaled to 64×36 and never saved.</p>
      {error && <p className="mt-3 rounded-xl border border-ember/40 bg-ember/10 px-3 py-2 text-[12.5px] text-ember">{error}</p>}
      <div className="mt-5 grid grid-cols-2 gap-4">
        {swatch('Bottom edge', edges?.bottom, 'Base ring')}
        {swatch('Left and right', edges?.sides, 'Battery ring')}
        {swatch('Top edge', edges?.top, 'Under-glass')}
        {swatch('Whole screen', edges?.average, 'Logo')}
      </div>
    </div>
  );
}
