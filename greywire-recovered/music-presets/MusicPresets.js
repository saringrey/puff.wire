// Restored from the music-preset release in greyWIRE-AppleSilicon.zip.
// Keep this module scoped: recovered builds use different minified identifiers.
const greywireMusic = ((Ee, je, Ie, $e, hi, uo, Mn, pi, gi) => {
const my = [{ id: "classic", name: "Classic", style: "bands", bass: "#f59e0b", mid: "#8fa6d8", high: "#ffffff", beatFlash: true }, { id: "neon-pulse", name: "Neon Pulse", style: "pulse", bass: "#ff2d95", mid: "#7c4dff", high: "#00e5ff", beatFlash: true }, { id: "club", name: "Club Strobe", style: "strobe", bass: "#ff1744", mid: "#e0e0ff", high: "#ffffff", beatFlash: true }, { id: "prism", name: "Prism", style: "rainbow", bass: "#ff0000", mid: "#00ff00", high: "#0000ff", beatFlash: true }, { id: "vu", name: "VU Meter", style: "meter", bass: "#1a237e", mid: "#00e676", high: "#ff1744", beatFlash: false }, { id: "spectrum", name: "Spectrum", style: "spectrum", bass: "#ff3d00", mid: "#00e5ff", high: "#d500f9", beatFlash: true }, { id: "ocean", name: "Ocean Wave", style: "wave", bass: "#0a3d91", mid: "#0a84ff", high: "#7ffcff", beatFlash: false }, { id: "campfire", name: "Campfire", style: "ember", bass: "#ff3d00", mid: "#ff9100", high: "#ffd180", beatFlash: false }, { id: "synthwave", name: "Synthwave", style: "bands", bass: "#ff00aa", mid: "#7c4dff", high: "#00e5ff", beatFlash: true }, { id: "toxic", name: "Toxic", style: "wave", bass: "#1b5e20", mid: "#39ff14", high: "#eaff00", beatFlash: true }, { id: "vapor", name: "Vapor", style: "pulse", bass: "#b388ff", mid: "#ff80ab", high: "#84ffff", beatFlash: false }, { id: "ice", name: "Ice Strobe", style: "strobe", bass: "#2979ff", mid: "#80d8ff", high: "#ffffff", beatFlash: true }], Yu = (t) => Math.max(0, Math.min(255, t)), qu = ["#1a237e", "#00b8d4", "#00e676", "#ffd600", "#ff1744"].map(Ee);
class gy {
  beatGlow = 0;
  hue = 0;
  phase = 0;
  lastNow = 0;
  demoBeat = -1;
  render(r, o, s) {
    const a = this.compute(r, o, s);
    return je((l) => [Yu(a[l][0]), Yu(a[l][1]), Yu(a[l][2])]);
  }
  compute(r, o, s) {
    const a = this.lastNow ? Math.min(0.1, (s - this.lastNow) / 1e3) : 0;
    this.lastNow = s, o.beat && (this.beatGlow = 1, this.hue = (this.hue + 47) % 360), this.beatGlow *= 0.85;
    const l = r.beatFlash ? this.beatGlow : 0, u = Ee(r.bass), f = Ee(r.mid), h = Ee(r.high);
    switch (this.phase += a * (0.6 + o.level * 3), r.style) {
      case "pulse": {
        const m = $e(u, h, Math.min(1, o.high * 1.2)), v = Math.min(1, 0.08 + o.bass * 1.1 + l * 0.5);
        return je(() => Ie(m, v));
      }
      case "rainbow":
        return je((m, v) => Ie(hi((this.hue + v * 25) % 360, 1, 0.5), Math.min(1, 0.2 + o.level * 1.2 + l * 0.4)));
      case "strobe": {
        const m = $e(f, [255, 255, 255], 0.6);
        return je((v) => Ie(v === "base" ? u : m, this.beatGlow > 0.55 ? 1 : this.beatGlow * 0.25));
      }
      case "meter": {
        const m = (v) => uo(qu, Math.min(0.999, v) * (qu.length - 1) / qu.length);
        return { base: m(o.bass), mid: m(o.level), glass: m(o.mid), logo: m(o.high) };
      }
      case "wave": {
        this.phase += l * 0.08;
        const m = Math.min(1, 0.25 + o.level * 1.1 + l * 0.3);
        return je((v, x) => Ie(uo([u, f, h], this.phase * 0.35 - x * 0.12), m));
      }
      case "ember": {
        const m = s / 1e3, v = (x) => 0.55 + 0.45 * Mn(m * (3 + o.level * 6) + x * 3.7, x);
        return { base: Ie($e(u, f, o.bass), Math.min(1, (0.35 + o.bass) * v(0) + l * 0.3)), mid: Ie($e(u, f, 0.5 + o.mid * 0.5), Math.min(1, (0.25 + o.mid) * v(1))), glass: Ie($e(f, h, o.high), Math.min(1, (0.15 + o.level) * v(2))), logo: Ie(h, Math.min(1, 0.1 + o.high * 1.4 * v(3) + l * 0.4)) };
      }
      case "spectrum": {
        const m = o.bass + o.mid + o.high + 1e-6, v = (o.mid * 0.5 + o.high) / m, x = v < 0.5 ? $e(u, f, v * 2) : $e(f, h, v * 2 - 1), w = Math.min(1, 0.15 + o.level * 1.2 + l * 0.4);
        return je((y, E) => $e(Ie(x, w), [255, 255, 255], l * 0.25 * (E === 3 ? 1 : 0.3)));
      }
      default:
        return { base: Ie(u, Math.min(1, o.bass * 1.2 + l * 0.5)), mid: Ie($e(u, f, 0.5), o.level), glass: Ie(f, Math.min(1, o.mid * 1.3)), logo: $e(Ie(h, o.high * 1.5), [255, 255, 255], l * 0.3) };
    }
  }
  demo(r) {
    const o = r / 1e3, s = 60 / 124, a = Math.floor(o / s), l = o % s / s, u = a % 16 < 12 ? 1 : 0.55, f = Math.exp(-l * 6) * 0.95 * u, h = Math.exp(-((l + 0.5) % 1 * 14)) * 0.7 + 0.1 * Mn(o * 9, 2), m = 0.35 + 0.3 * Mn(o * 0.9, 1) + 0.15 * f, v = a !== this.demoBeat && u === 1;
    return this.demoBeat = a, { bass: f, mid: m, high: h, level: Math.min(1, (f + m + h) / 2), beat: v, spectrum: new Float32Array(0) };
  }
}
function s_(t) {
  return my.find((r) => r.style === t.style && r.bass === t.bass && r.mid === t.mid && r.high === t.high && r.beatFlash === t.beatFlash) ?? null;
}
function vy(t, r) {
  let o = 0, s = 0, a = 0, l = 0, u = 0;
  const f = pi.map((x) => {
    const w = t[x], y = Math.max(w[0], w[1], w[2]) / 255, E = y * y + 1e-6;
    return o += w[0] * E, s += w[1] * E, a += w[2] * E, l += E, u = Math.max(u, y), Math.round(255 * y * r);
  }), h = [o / l, s / l, a / l], m = Math.max(h[0], h[1], h[2], 1), v = u * 255 / m;
  return { rgb: [h[0] * v, h[1] * v, h[2] * v], brightness: f, master: r };
}

const Fa = (t, r = 1) => `rgba(${t[0] | 0},${t[1] | 0},${t[2] | 0},${r})`;
function $_({ preset: t, active: r }) {
  const o = k.useRef(new gy()), s = gi((l, u, f, h) => {
    const m = o.current.render(t, o.current.demo(h * 1e3), h * 1e3), v = vy(m, 1), x = Math.sqrt(Math.max(...v.brightness) / 255), w = l.createLinearGradient(0, 0, u, f);
    w.addColorStop(0, t.bass + "30"), w.addColorStop(0.5, t.mid + "30"), w.addColorStop(1, t.high + "30"), l.fillStyle = w, l.fillRect(0, 0, u, f);
    const y = l.createRadialGradient(u / 2, f * 0.42, 0, u / 2, f * 0.42, u * 0.75);
    y.addColorStop(0, Fa(v.rgb, 0.95 * x)), y.addColorStop(0.55, Fa(v.rgb, 0.3 * x)), y.addColorStop(1, Fa(v.rgb, 0)), l.fillStyle = y, l.fillRect(0, 0, u, f), pi.forEach((E, C) => {
      const S = m[E];
      l.fillStyle = Fa(S, 0.35 + 0.65 * (Math.max(S[0], S[1], S[2]) / 255)), l.beginPath(), l.arc(u / 2 + (C - 1.5) * 9, f - 7, 2.5, 0, Math.PI * 2), l.fill();
    });
  }), a = () => {
    const { style: l, bass: u, mid: f, high: h, beatFlash: m } = t;
    ve.getState().setAudio({ style: l, bass: u, mid: f, high: h, beatFlash: m, albumColors: false });
  };
  return d.jsxs("button", { type: "button", role: "radio", "aria-checked": r, onClick: a, className: `no-drag group relative overflow-hidden rounded-xl border bg-black/50 text-left transition ${r ? "border-accent/70 ring-1 ring-accent/40" : "border-line hover:border-line-strong"}`, children: [d.jsx("canvas", { ref: s, style: { display: "block", height: 50, width: "100%" }, className: "block h-[50px] w-full", "aria-hidden": true }), d.jsx("span", { className: `block truncate px-2 pt-1 pb-1.5 text-[11px] leading-none ${r ? "text-ink" : "text-ink-dim group-hover:text-ink"}`, children: t.name })] });
}
function B_() {
  const t = ve((o) => o.audio), r = s_(t);
  return d.jsxs("div", { children: [d.jsxs("div", { className: "mb-1.5 flex items-baseline justify-between", children: [d.jsx("span", { className: "text-[11px] tracking-[0.14em] text-ink-faint uppercase", children: "Visual presets" }), d.jsx("span", { className: "text-[11px] text-ink-faint", children: r ? r.name : "Custom colours" })] }), d.jsx("div", { className: "grid grid-cols-6 gap-1.5", style: { display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 6 }, role: "radiogroup", "aria-label": "Music visual preset", children: my.map((o) => d.jsx($_, { preset: o, active: r?.id === o.id }, o.id)) })] });
}

const engine = new gy();
return { presets: my, engine, Picker: B_ };
})(be, De, $e, Je, ui, ts, io, Sl, Rl);
