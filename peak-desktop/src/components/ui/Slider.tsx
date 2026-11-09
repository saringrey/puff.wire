import * as RadixSlider from '@radix-ui/react-slider';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display: string;
  onChange: (v: number) => void;
}

export function Slider({ label, value, min, max, step = 1, display, onChange }: Props) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[12px] text-ink-dim">{label}</span>
        <span className="num text-[13px] text-ink">{display}</span>
      </div>
      <RadixSlider.Root
        className="group relative flex h-4 w-full touch-none items-center select-none"
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v!)}
        aria-label={label}
      >
        <RadixSlider.Track className="relative h-[3px] grow rounded-full bg-white/10 transition-[height] duration-200 ease-(--ease-out) group-hover:h-[4px]">
          <RadixSlider.Range className="absolute h-full rounded-full bg-gradient-to-r from-brass-dim to-brass" />
        </RadixSlider.Track>
        <RadixSlider.Thumb className="block h-3.5 w-3.5 rounded-full border border-brass bg-void shadow-[0_0_0_3px_rgb(216_180_106_/_0.15)] transition-[transform,box-shadow] duration-200 ease-(--ease-out) hover:shadow-[0_0_0_5px_rgb(216_180_106_/_0.2)] focus-visible:outline-2 focus-visible:outline-brass active:scale-115 active:shadow-[0_0_0_7px_rgb(216_180_106_/_0.22)]" />
      </RadixSlider.Root>
    </div>
  );
}
