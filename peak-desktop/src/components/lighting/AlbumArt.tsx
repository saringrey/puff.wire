import { Disc3 } from 'lucide-react';
import { desktop } from '../../services/desktop';
import { useLighting, useLightRuntime, type AlbumSettings } from '../../store/useLighting';
import { Segmented } from '../ui/controls';
import { Slider } from '../ui/Slider';

const MOTIONS: Array<{ value: AlbumSettings['motion']; label: string }> = [
  { value: 'flow', label: 'Flow' },
  { value: 'breathe', label: 'Breathe' },
  { value: 'swap', label: 'Swap' },
];

/**
 * Album art: the cover of what Spotify or Apple Music is playing, its two strongest colours, and
 * how the Peak moves between them. The colours change with every song.
 */
export function AlbumArt() {
  const np = useLightRuntime((s) => s.nowPlaying);
  const album = useLighting((s) => s.album);
  const setAlbum = useLighting.getState().setAlbum;
  const pair = np?.palette?.slice(0, 2) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4 rounded-2xl border border-line bg-black/25 p-3">
        {np?.art ? (
          <img src={np.art} alt="" className="h-24 w-24 shrink-0 rounded-xl object-cover shadow-[0_10px_30px_rgba(0,0,0,0.5)]" />
        ) : (
          <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border border-line text-ink-faint">
            <Disc3 size={28} className="animate-[spin_6s_linear_infinite]" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] text-ink">{np ? np.title : 'Nothing playing'}</div>
          <div className="truncate text-[12px] text-ink-faint">
            {np ? `${np.artist} · ${np.app}` : desktop.isMac ? 'Play something in Spotify or Apple Music.' : 'Album art works in the Mac app.'}
          </div>
          {pair && (
            <div className="mt-3 flex items-center gap-2">
              {pair.map((c, i) => (
                <span key={`${c}-${i}`} className="flex items-center gap-1.5 font-mono text-[11px] text-ink-dim uppercase">
                  <span className="h-5 w-5 rounded-full border border-white/20" style={{ background: c }} />
                  {c}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      {pair && <div className="album-sweep h-2 rounded-full" style={{ backgroundImage: `linear-gradient(90deg, ${pair[0]}, ${pair[1] ?? pair[0]}, ${pair[0]})`, animationDuration: `${6 / album.speed}s` }} aria-hidden />}
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12.5px] text-ink-dim">Motion</span>
        <Segmented size="sm" label="Album art motion" value={album.motion} options={MOTIONS} onChange={(v) => setAlbum({ motion: v })} />
      </div>
      <Slider label="Speed" value={album.speed} min={0.2} max={3} step={0.1} display={`${album.speed.toFixed(1)}×`} onChange={(v) => setAlbum({ speed: v })} />
    </div>
  );
}
