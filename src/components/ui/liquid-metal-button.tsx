import { liquidMetalFragmentShader, ShaderMount } from '@paper-design/shaders';
import { Sparkles } from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Liquid metal button (after the 21st.dev component sarin supplied): a chrome rim drawn by
 * Paper's liquid-metal shader around a black halftone pill. Adapted for the app: the width follows
 * the label, it takes an icon, a size and `disabled`, and the shader idles slower to save GPU.
 * Each one is a WebGL canvas, so it is used for primary actions; other buttons get the CSS rim.
 */
interface LiquidMetalButtonProps {
  label?: ReactNode;
  icon?: ReactNode;
  onClick?: () => void;
  viewMode?: 'text' | 'icon';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
  title?: string;
}

const HEIGHT = { sm: 34, md: 42, lg: 50 } as const;
const IDLE_SPEED = 0.35;

let styleAdded = false;
function addStyle(): void {
  if (styleAdded || document.getElementById('shader-canvas-style-exploded')) return;
  styleAdded = true;
  const style = document.createElement('style');
  style.id = 'shader-canvas-style-exploded';
  style.textContent = `
    .shader-container-exploded canvas {
      width: 100% !important; height: 100% !important; display: block !important;
      position: absolute !important; top: 0 !important; left: 0 !important; border-radius: 100px !important;
    }
    @keyframes ripple-animation {
      0% { transform: translate(-50%, -50%) scale(0); opacity: 0.6; }
      100% { transform: translate(-50%, -50%) scale(4); opacity: 0; }
    }`;
  document.head.appendChild(style);
}

export function LiquidMetalButton({
  label = 'Get Started',
  icon,
  onClick,
  viewMode = 'text',
  size = 'md',
  disabled = false,
  className,
  title,
  'aria-label': ariaLabel,
}: LiquidMetalButtonProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [ripples, setRipples] = useState<Array<{ x: number; y: number; id: number }>>([]);
  const shaderRef = useRef<HTMLDivElement>(null);
  // biome-ignore lint/suspicious/noExplicitAny: External library without types
  const shaderMount = useRef<any>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rippleId = useRef(0);
  const h = HEIGHT[size];

  useEffect(() => {
    addStyle();
    if (!shaderRef.current) return;
    try {
      shaderMount.current = new ShaderMount(
        shaderRef.current,
        liquidMetalFragmentShader,
        {
          u_repetition: 4,
          u_softness: 0.5,
          u_shiftRed: 0.3,
          u_shiftBlue: 0.3,
          u_distortion: 0,
          u_contour: 0,
          u_angle: 45,
          u_scale: 8,
          // Full-canvas fill: the circle shape (1) only covers part of a wide pill.
          u_shape: viewMode === "icon" ? 1 : 0,
          u_offsetX: 0.1,
          u_offsetY: -0.1,
        },
        undefined,
        disabled ? 0 : IDLE_SPEED,
      );
    } catch (error) {
      console.error('Liquid metal shader failed to load:', error);
    }
    return () => {
      shaderMount.current?.dispose?.();
      shaderMount.current?.destroy?.();
      shaderMount.current = null;
    };
  }, []);

  useEffect(() => {
    shaderMount.current?.setSpeed?.(disabled ? 0 : isHovered ? 1 : IDLE_SPEED);
  }, [disabled, isHovered]);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled) return;
    shaderMount.current?.setSpeed?.(2.4);
    setTimeout(() => shaderMount.current?.setSpeed?.(isHovered ? 1 : IDLE_SPEED), 300);
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const ripple = { x: e.clientX - rect.left, y: e.clientY - rect.top, id: rippleId.current++ };
      setRipples((prev) => [...prev, ripple]);
      setTimeout(() => setRipples((prev) => prev.filter((r) => r.id !== ripple.id)), 600);
    }
    onClick?.();
  };

  const shadow = isPressed
    ? '0px 0px 0px 1px rgba(0, 0, 0, 0.5), 0px 1px 2px 0px rgba(0, 0, 0, 0.3)'
    : isHovered
      ? '0px 0px 0px 1px rgba(0, 0, 0, 0.4), 0px 12px 6px 0px rgba(0, 0, 0, 0.05), 0px 8px 5px 0px rgba(0, 0, 0, 0.1), 0px 4px 4px 0px rgba(0, 0, 0, 0.15), 0px 1px 2px 0px rgba(0, 0, 0, 0.2)'
      : '0px 0px 0px 1px rgba(0, 0, 0, 0.3), 0px 36px 14px 0px rgba(0, 0, 0, 0.02), 0px 20px 12px 0px rgba(0, 0, 0, 0.08), 0px 9px 9px 0px rgba(0, 0, 0, 0.12), 0px 2px 5px 0px rgba(0, 0, 0, 0.15)';
  const press = isPressed ? 'translateY(1px) scale(0.98)' : 'translateY(0) scale(1)';
  const ease = 'all 0.8s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.15s cubic-bezier(0.4, 0, 0.2, 1)';

  return (
    <div
      className={cn('no-drag relative inline-flex shrink-0 select-none', disabled && 'opacity-40', className)}
      style={{ height: h, minWidth: viewMode === 'icon' ? h : 142 * (h / 46) }}
    >
      {/* Chrome rim */}
      <div className="absolute inset-0 rounded-full" style={{ boxShadow: shadow, transition: ease, transform: press }}>
        <div ref={shaderRef} className="shader-container-exploded absolute inset-0 overflow-hidden rounded-full" />
      </div>
      {/* Black halftone pill */}
      <div
        className="absolute inset-[2px] rounded-full"
        style={{
          background:
            'radial-gradient(rgba(255,255,255,0.075) 0.8px, transparent 1.1px) 0 0 / 4px 4px, linear-gradient(180deg, #202020 0%, #000000 100%)',
          boxShadow: isPressed ? 'inset 0px 2px 4px rgba(0, 0, 0, 0.4), inset 0px 1px 2px rgba(0, 0, 0, 0.3)' : 'none',
          transition: ease,
          transform: press,
        }}
      />
      {/* Label: in the flow, so it sets the width */}
      <span
        className={cn(
          'pointer-events-none relative z-30 flex w-full items-center justify-center gap-2 font-mono font-semibold tracking-[0.14em] whitespace-nowrap uppercase text-[#ececec]',
          viewMode === 'icon' ? 'px-0' : size === 'sm' ? 'px-5 text-[11px]' : size === 'lg' ? 'px-8 text-[13px]' : 'px-6 text-[12px]',
        )}
        style={{ textShadow: '0px 1px 2px rgba(0, 0, 0, 0.5)', transition: ease, transform: press }}
      >
        {viewMode === 'icon' ? (icon ?? <Sparkles size={16} />) : (
          <>
            {icon}
            {label}
          </>
        )}
      </span>
      <button
        ref={buttonRef}
        type="button"
        title={title}
        disabled={disabled}
        onClick={handleClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => (setIsHovered(false), setIsPressed(false))}
        onMouseDown={() => setIsPressed(true)}
        onMouseUp={() => setIsPressed(false)}
        className="absolute inset-0 z-40 cursor-pointer overflow-hidden rounded-full border-none bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:cursor-not-allowed"
        aria-label={ariaLabel ?? (typeof label === 'string' ? label : undefined)}
      >
        {ripples.map((ripple) => (
          <span
            key={ripple.id}
            style={{
              position: 'absolute',
              left: `${ripple.x}px`,
              top: `${ripple.y}px`,
              width: '20px',
              height: '20px',
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(255, 255, 255, 0.4) 0%, rgba(255, 255, 255, 0) 70%)',
              pointerEvents: 'none',
              animation: 'ripple-animation 0.6s ease-out',
            }}
          />
        ))}
      </button>
    </div>
  );
}
