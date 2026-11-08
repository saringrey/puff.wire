import { desktop } from '../services/desktop';
import { useLighting, useLightRuntime } from '../store/useLighting';
import { paletteFromImage } from './palette';

const POLL_MS = 4000;

/**
 * Album colours: while music sync (or Autopilot) runs with album colours on, ask Spotify or Apple
 * Music what is playing every few seconds; when the cover changes, take its three strongest
 * colours for bass, mids and highs. The lights change with every song.
 */
export function startNowPlaying(): () => void {
  let lastArt: string | null = null;
  let busy = false;
  const poll = async () => {
    const L = useLighting.getState();
    const wanted = desktop.isMac && ((L.audio.albumColors && (L.source === 'audio' || L.source === 'autopilot')) || L.source === 'album');
    if (!wanted || busy) return;
    busy = true;
    try {
      const np = await desktop.nowPlaying();
      const R = useLightRuntime.getState();
      if (!np) {
        if (R.nowPlaying) R.set({ nowPlaying: null });
        return;
      }
      let palette = R.nowPlaying?.palette ?? null;
      if (np.art && np.art !== lastArt) {
        lastArt = np.art;
        palette = await paletteFromImage(np.art, 3).catch(() => null);
        if (palette && useLighting.getState().audio.albumColors && useLighting.getState().source !== 'album') {
          const [bass, mid, high] = palette as [string, string, string];
          useLighting.getState().setAudio({ bass, mid, high });
        }
      }
      R.set({ nowPlaying: { title: np.title, artist: np.artist, app: np.app, art: np.art, palette } });
    } finally {
      busy = false;
    }
  };
  void poll();
  const id = setInterval(() => void poll(), POLL_MS);
  // Picking the Album art source should not wait up to four seconds for the first cover.
  const unsub = useLighting.subscribe((s, prev) => {
    if (s.source !== prev.source && s.source === 'album') void poll();
  });
  return () => (clearInterval(id), unsub());
}
