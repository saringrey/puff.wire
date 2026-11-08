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
        <span className="text-[12.5px] text-ink-dim">{label}</span>
        <span className="num text-[13px] text-ink">{display}</span>
      </div>
      <RadixSlider.Root
        className="relative flex h-4 w-full touch-none items-center select-none"
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v!)}
        aria-label={label}
      >
        <RadixSlider.Track className="relative h-[3px] grow rounded-full bg-white/10">
          <RadixSlider.Range className="absolute h-full rounded-full bg-accent" />
        </RadixSlider.Track>
        <RadixSlider.Thumb className="block h-3.5 w-3.5 rounded-full border border-accent bg-void shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-accent)_20%,transparent)] focus-visible:outline-2 focus-visible:outline-accent" />
      </RadixSlider.Root>
    </div>
  );
}
