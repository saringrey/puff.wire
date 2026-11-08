import { usePuffcoStore } from '../../store/usePuffcoStore';
import { useSettings, type AtomizerBadge, type Glassware } from '../../store/useSettings';

/** Minimal line glyphs for the installed glass. */
export function GlassGlyph({ kind, size = 18 }: { kind: Glassware; size?: number }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>
      {kind === 'stock' && <path {...common} d="M9 2h2v4c3 .5 4.5 2.5 4.5 5S13 16 10 16s-5.5-2.5-5.5-5S6 6.5 9 6V2zM8 16v2h4v-2" />}
      {kind === 'recycler' && <path {...common} d="M10 2v4M7 6h6l1 5-4 4-4-4 1-5zM14 11c2.5 0 3 3 0 4M6 11c-2.5 0-3 3 0 4M8 18h4" />}
      {kind === 'drytop' && <path {...common} d="M10 2v3M6 5h8l-2 8H8L6 5zM8 13v5h4v-5" />}
      {kind === 'chugger' && <path {...common} d="M8 2h4v3M5 5h10v6c0 3-2 5-5 5s-5-2-5-5V5zM8 16v2h4v-2" />}
      {kind === 'none' && <circle {...common} cx="10" cy="10" r="6" strokeDasharray="2 2" />}
    </svg>
  );
}

export const GLASS_LABEL: Record<Glassware, string> = {
  stock: 'Stock glass',
  recycler: 'Recycler',
  drytop: 'Dry top',
  chugger: 'Chugger',
  none: 'No glass',
};

export const ATOMIZER_LABEL: Record<AtomizerBadge, string> = {
  auto: 'Detected',
  '3dxl-gold': '3DXL Gold',
  pearl: 'Pearl',
  'standard-3d': 'Standard 3D',
};

/** Header plate: rig nickname, serial tag and glass/atomizer badges. */
export function NameplateBadge() {
  const nickname = useSettings((s) => s.nickname);
  const serialTag = useSettings((s) => s.serialTag);
  const glass = useSettings((s) => s.glassware);
  const atomizer = useSettings((s) => s.atomizerBadge);
  const chamber = usePuffcoStore((s) => s.telemetry?.chamber ?? null);
  const serial = usePuffcoStore((s) => s.telemetry?.serial ?? null);
  const deviceName = usePuffcoStore((s) => s.telemetry?.deviceName ?? null);
  const atomizerText = atomizer === 'auto' ? (chamber === 'NONE' ? 'No chamber' : chamber === 'STANDARD' ? 'Standard' : chamber) : ATOMIZER_LABEL[atomizer];

  return (
    <div className="flex items-center gap-3">
      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-line-strong bg-white/[0.04] text-accent" title={GLASS_LABEL[glass]}>
        <GlassGlyph kind={glass} />
      </span>
      <div className="leading-tight">
        <div className="font-display text-[13px] font-medium text-ink">{nickname || deviceName || 'Peak Pro'}</div>
        <div className="font-mono text-[10.5px] text-ink-dim" title={serial ? 'Serial read from the device' : undefined}>
          {serialTag || serial || (deviceName ? 'Serial not reported' : 'Not connected')}
          {atomizerText && <span className="ml-2 text-accent">{atomizerText}</span>}
        </div>
      </div>
    </div>
  );
}
