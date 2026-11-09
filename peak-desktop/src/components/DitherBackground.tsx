import { useEffect, useRef } from 'react';
import { DITHER_CONFIG } from '../engine/ditherConfig';
import { DitherEngine } from '../engine/ditherEngine';
import { isReducedMotion, useSettings } from '../store/useSettings';

interface Props {
  /** 0 = idle, 1 = heating. Raises ripple intensity and shifts the tint to amber. */
  heat: number;
}

/** Full-window, mouse-reactive Canvas2D dither layer (z-0). */
export function DitherBackground({ heat }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<DitherEngine | null>(null);
  const background = useSettings((s) => s.background);
  const motion = useSettings((s) => s.motion);
  const off = background === 'off';
  const still = background === 'still' || isReducedMotion(motion);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const engine = new DitherEngine(canvas, DITHER_CONFIG);
    engineRef.current = engine;

    // Resizing re-samples the source, so coalesce bursts of resize events into one per frame.
    let pending = 0;
    const resizeNow = () => engine.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
    const onResize = () => {
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(resizeNow);
    };
    const onMove = (e: MouseEvent) => engine.setPointer(e.clientX, e.clientY);
    const onLeave = () => engine.clearPointer();

    resizeNow();
    window.addEventListener('resize', onResize);
    window.addEventListener('mousemove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      engine.stop();
      cancelAnimationFrame(pending);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setHeat(heat);
  }, [heat]);

  // Off: fade the canvas out, then stop rendering entirely. Still: one frame, no loop.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setStill(still);
    if (!off) {
      engine.start();
      return;
    }
    const t = setTimeout(() => engine.stop(), 700);
    return () => clearTimeout(t);
  }, [off, still]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full transition-opacity duration-700 ease-(--ease-out) ${off ? 'opacity-0' : 'opacity-100'}`}
    />
  );
}
