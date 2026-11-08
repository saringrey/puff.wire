import { useEffect, useRef, useState } from 'react';
import bundledPhoto from '../../assets/background.jpg';
import { DITHER_CONFIG, type DitherConfig } from '../../engine/ditherConfig';
import { DitherEngine } from '../../engine/ditherEngine';
import { blobs } from '../../services/idb';
import { usePowerSaver } from '../../services/extras';
import { morphFor } from '../../services/themeEngine';
import { useLightRuntime } from '../../store/useLighting';
import { useHeatTheme, usePuffcoStore } from '../../store/usePuffcoStore';
import { useSettings } from '../../store/useSettings';

/** Window event fired after a new background photo is stored. */
export const BACKGROUND_CHANGED = 'peak:background-changed';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load the background photo.'));
    img.src = src;
  });
}

/**
 * Full-window dither layer (z-0). Source is the user's photo; the look follows
 * the theme, morphs with the selected profile's temperature, heats up during
 * a session, and calms down in idle desk-art mode.
 */
export function DitherCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<DitherEngine | null>(null);
  const [ready, setReady] = useState(false);
  const [bgVersion, setBgVersion] = useState(0);
  const dither = useSettings((s) => s.dither);
  const palette = useSettings((s) => s.palette);
  const morphOn = useSettings((s) => s.profileMorph);
  const customBackground = useSettings((s) => s.customBackground);
  const connection = usePuffcoStore((s) => s.connection);
  const targetF = usePuffcoStore((s) => {
    const t = s.telemetry;
    return t ? (t.phase !== 'IDLE' ? t.targetF : (t.profiles[t.activeSlot]?.tempF ?? null)) : null;
  });
  const ambient = useLightRuntime((s) => s.ambient);
  const heatTheme = useHeatTheme();
  const saver = usePowerSaver((s) => s.active);

  // Mount once.
  useEffect(() => {
    const canvas = ref.current!;
    let engine: DitherEngine | null = null;
    let pending = 0;
    let disposed = false;
    const resizeNow = () => engine?.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
    const onResize = () => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(resizeNow);
    };
    const onMove = (e: MouseEvent) => engine?.setPointer(e.clientX, e.clientY);
    const onLeave = () => engine?.clearPointer();

    void loadImage(bundledPhoto).then((img) => {
      if (disposed) return;
      engine = new DitherEngine(canvas, configFrom(useSettings.getState().dither), img);
      engineRef.current = engine;
      resizeNow();
      engine.start();
      setReady(true);
    });
    window.addEventListener('resize', onResize);
    window.addEventListener('mousemove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      disposed = true;
      engine?.stop();
      cancelAnimationFrame(pending);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      engineRef.current = null;
    };
  }, []);

  // Power saver: a calmer 20 fps background.
  useEffect(() => {
    engineRef.current?.setMaxFps(saver ? 20 : Infinity);
  }, [saver, ready]);

  // Theme recipe overrides.
  useEffect(() => {
    engineRef.current?.setConfig(configFrom(dither));
  }, [dither, ready]);

  // Custom background photo.
  useEffect(() => {
    if (!ready) return;
    let url: string | null = null;
    void (async () => {
      const blob = customBackground ? await blobs.get('background') : undefined;
      url = blob ? URL.createObjectURL(blob) : null;
      const img = await loadImage(url ?? bundledPhoto).catch(() => null);
      if (img) engineRef.current?.setSource(img);
    })();
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [customBackground, ready, bgVersion]);

  // Settings announces a newly uploaded photo.
  useEffect(() => {
    const bump = () => setBgVersion((v) => v + 1);
    window.addEventListener(BACKGROUND_CHANGED, bump);
    return () => window.removeEventListener(BACKGROUND_CHANGED, bump);
  }, []);

  // Heat and morph.
  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    e.setHeat(connection === 'HEATING' ? 1 : connection === 'READY' ? 0.6 : 0);
    e.setHeatTint(heatTheme);
    const m = heatTheme
      ? { tint: heatTheme, intensity: 1.25, speed: 1.15 }
      : morphOn
        ? morphFor(targetF, { tint: dither.tint, accent: palette.accent })
        : { tint: dither.tint, intensity: 1, speed: 1 };
    e.setMorph(ambient ? { tint: m.tint, intensity: m.intensity * 0.6, speed: 0.35 } : m);
  }, [connection, targetF, morphOn, dither.tint, palette.accent, ambient, ready, heatTheme]);

  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-0 h-full w-full" />;
}

function configFrom(o: ReturnType<typeof useSettings.getState>['dither']): DitherConfig {
  return { ...DITHER_CONFIG, tint: o.tint, tintOpacity: o.tintOpacity, bgBlur: o.bgBlur, contrast: o.contrast, animStyle: o.animStyle };
}
