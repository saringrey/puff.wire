/** A round colour well backed by the native picker. */
export function ColorField({ value, onChange, label, size = 28 }: { value: string; onChange: (v: string) => void; label: string; size?: number }) {
  return (
    <label
      className="no-drag relative inline-block shrink-0 cursor-pointer rounded-full border border-line-strong shadow-[inset_0_0_0_2px_rgba(0,0,0,0.35)]"
      style={{ width: size, height: size, background: value }}
      title={`${label}: ${value}`}
    >
      <span className="sr-only">{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
    </label>
  );
}
