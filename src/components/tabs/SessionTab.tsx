import {
  Copy,
  Download,
  Droplets,
  Flame,
  Plus,
  Square,
  Star,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { useMemo, useState } from "react";
import { stageAt, totalDuration, type HeatCurve } from "../../lib/curves";
import { formatClock } from "../../lib/format";
import { hex } from "../../lighting/color";
import { BUILT_IN_PRESETS } from "../../lighting/presets";
import { downloadLogCsv } from "../../services/extras";
import { LIMITS } from "../../services/types";
import {
  BOOST,
  effectiveProfile,
  toUnit,
  usePuffcoStore,
} from "../../store/usePuffcoStore";
import {
  profileColor,
  useProfileColor,
  useSessionPlan,
  VAPOR_OFFSETS,
  type VaporLevel,
} from "../../store/useSessionPlan";
import {
  useSettings,
  type TempUnit,
  type Visualizer,
} from "../../store/useSettings";
import { ColorField } from "../lighting/ColorField";
import { CurveDesigner } from "../thermal/CurveDesigner";
import { DrawMeter } from "../thermal/DrawMeter";
import { HeatCurve as HeatChart } from "../thermal/HeatCurveChart";
import {
  Button,
  Column,
  Group,
  inputClass,
  Segmented,
  Stat,
  Switch,
} from "../ui/controls";
import { Slider } from "../ui/Slider";
import { AsciiHourglass } from "../visualizers/AsciiHourglass";
import { ChamberDial } from "../visualizers/ChamberDial";
import { MonospaceClock } from "../visualizers/MonospaceClock";
import { SpectrumWave } from "../visualizers/SpectrumWave";
import { ThermalColumn } from "../visualizers/ThermalColumn";

const VISUALIZERS: Array<{ value: Visualizer; label: string }> = [
  { value: "dial", label: "Dial" },
  { value: "hourglass", label: "Hourglass" },
  { value: "column", label: "Column" },
  { value: "spectrum", label: "Spectrum" },
  { value: "clock", label: "Clock" },
];

const deg = (f: number, unit: TempUnit) =>
  `${Math.round(toUnit(f, unit))}°${unit}`;

function Stage() {
  const v = useSettings((s) => s.visualizer);
  const unit = useSettings((s) => s.unit);
  const t = usePuffcoStore((s) => s.telemetry);
  const connection = usePuffcoStore((s) => s.connection);
  switch (v) {
    case "hourglass":
      return <AsciiHourglass />;
    case "column":
      return <ThermalColumn />;
    case "spectrum":
      return <SpectrumWave />;
    case "clock":
      return <MonospaceClock />;
    default:
      return (
        <ChamberDial
          tempF={t?.tempF ?? null}
          targetF={t?.targetF ?? null}
          phase={t?.phase ?? null}
          connection={connection}
          unit={unit}
          timeRemainingS={t?.timeRemainingS ?? null}
          totalTimeS={t?.totalTimeS ?? null}
        />
      );
  }
}

/**
 * Per-profile lighting. "Set on Peak" writes the profile colour into the profile on the Peak
 * (`/u/app/hc/N/colr`, a CBOR lamp), so the device glows that way whenever the profile is selected
 * or heating, even with the app closed. It is a button, not automatic, because it replaces any
 * animated mood made in the Puffco app. Optionally the app also streams a scene while it heats.
 */
function ProfileLighting({ slot, scene }: { slot: number; scene: string | null }) {
  const plan = useSessionPlan.getState();
  const color = useProfileColor(slot)!;
  const connected = usePuffcoStore((s) => s.telemetry !== null);
  const lamp = usePuffcoStore((s) => s.telemetry?.profileLamps?.[slot] ?? null);
  const [saving, setSaving] = useState(false);
  const onPeak = lamp?.kind === "solid" ? `#${lamp.rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}` : null;
  const same = onPeak !== null && onPeak.toLowerCase() === color.toLowerCase();

  const save = async () => {
    setSaving(true);
    await usePuffcoStore.getState().setProfileLight(slot, hex(color));
    setSaving(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1 text-[12px] leading-snug text-ink-dim">
          <span className="text-ink-faint">On the Peak: </span>
          {!connected || !lamp ? (
            "connect to see"
          ) : onPeak ? (
            <>
              <span className="mr-1 inline-block h-2.5 w-2.5 translate-y-px rounded-full" style={{ background: onPeak }} />
              {same ? "this colour" : onPeak}
            </>
          ) : lamp.kind === "mood" ? (
            lamp.fromPuffcoApp ? "a Puffco app mood" : "an animated mood"
          ) : (
            "unknown"
          )}
        </div>
        <Button size="sm" disabled={!connected || saving || same} onClick={() => void save()} title={lamp?.kind === "mood" ? "Replaces the animated mood on this profile" : undefined}>
          {saving ? "Sending…" : same ? "On the Peak" : "Set on Peak"}
        </Button>
      </div>
      <select
        className={`${inputClass} w-full py-1.5`}
        value={scene ?? ""}
        onChange={(e) => plan.setProfileScene(slot, e.target.value || null)}
        aria-label="Lighting scene the app streams while this profile heats"
      >
        <option value="">While heating: just the profile colour</option>
        {BUILT_IN_PRESETS.map((x) => (
          <option key={x.id} value={x.id}>
            While heating, stream: {x.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Left column: the visualiser, what is running, controls and live numbers. */
function Live({ slot }: { slot: number }) {
  const t = usePuffcoStore((s) => s.telemetry);
  const session = usePuffcoStore((s) => s.session);
  const busy = usePuffcoStore((s) => s.busy);
  const drafts = usePuffcoStore((s) => s.drafts);
  const history = usePuffcoStore((s) => s.history);
  const unit = useSettings((s) => s.unit);
  const visualizer = useSettings((s) => s.visualizer);
  const setSetting = useSettings((s) => s.set);
  const activeCurveId = useSessionPlan((s) => s.activeCurveId);
  const customCurves = useSessionPlan((s) => s.customCurves);
  const store = usePuffcoStore.getState();

  const curve = useMemo(
    () =>
      useSessionPlan
        .getState()
        .curves()
        .find((c) => c.id === activeCurveId) ?? null,
    [activeCurveId, customCurves],
  );
  const profile = t ? (drafts[slot] ?? t.profiles[slot]) : null;
  const live = !!session && t?.phase !== "IDLE";
  const avg =
    session && session.nAtTemp ? session.sumAtTemp / session.nAtTemp : null;

  let line = "Connect a Peak Pro, or start the simulator, to run a session.";
  if (t && live && session) {
    const parts = [session.name];
    if (session.curve && session.atTempAt) {
      const el = (Date.now() - session.atTempAt) / 1000;
      parts.push(
        `stage ${Math.min(session.curve.stages.length, stageAt(session.curve, el) + 1)} of ${session.curve.stages.length}`,
      );
    }
    if (session.kind !== "swab")
      parts.push(`${session.draws} ${session.draws === 1 ? "draw" : "draws"}`);
    if (session.boosts)
      parts.push(`${session.boosts} boost${session.boosts > 1 ? "s" : ""}`);
    line = parts.join(" · ");
  } else if (t && profile) {
    line = curve
      ? `${profile.name} runs ${curve.name}: ${curve.stages.map((s) => deg(s.tempF, unit)).join(" → ")} over ${totalDuration(curve)}s.`
      : `${profile.name} holds ${deg(profile.tempF, unit)} for ${profile.durationS}s.`;
  }

  return (
    <Column className="items-center">
      <Segmented
        label="Visualizer"
        size="sm"
        value={visualizer}
        options={VISUALIZERS}
        onChange={(v) => setSetting("visualizer", v)}
      />
      <div className="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden [&>*]:max-h-full">
        <Stage />
      </div>
      <p className="max-w-[48ch] text-center text-[13px] text-ink-dim">
        {line}
      </p>
      <div className="flex flex-wrap justify-center gap-2.5">
        {live ? (
          <>
            <Button
              variant="primary"
              icon={<Square size={13} fill="currentColor" />}
              onClick={() => void store.stopSession()}
              disabled={busy}
            >
              Stop
            </Button>
            {session?.kind !== "swab" && (
              <Button
                icon={<Zap size={15} />}
                onClick={() => void store.boost()}
                disabled={busy || t?.phase === "FADE" || !!session?.curve}
              >
                Boost
              </Button>
            )}
          </>
        ) : (
          <>
            <Button
              variant="primary"
              icon={<Flame size={15} />}
              onClick={() => void store.runProfile(slot)}
              disabled={!t || busy}
            >
              Start {profile?.name ?? "session"}
            </Button>
            <Button
              icon={<Droplets size={15} />}
              onClick={() => void store.warmSwab()}
              disabled={!t || busy}
            >
              Warm swab
            </Button>
          </>
        )}
      </div>
      <div className="w-full shrink-0 border-t border-line pt-3">
        <div className="grid grid-cols-4 gap-3">
          <Stat
            label="Elapsed"
            value={
              session
                ? formatClock((Date.now() - session.startedAt) / 1000)
                : "--"
            }
          />
          <Stat
            label="Left"
            value={
              t?.timeRemainingS != null && session
                ? formatClock(t.timeRemainingS)
                : "--"
            }
          />
          <Stat
            label="Peak"
            value={session?.peakF ? deg(session.peakF, unit) : "--"}
          />
          <Stat label="Avg" value={avg ? deg(avg, unit) : "--"} />
        </div>
        <div className="mt-3">
          <DrawMeter />
        </div>
        <div className="mt-2">
          <HeatChart history={history} unit={unit} windowS={60} height={84} />
        </div>
      </div>
    </Column>
  );
}

/** Middle column: the four device slots, the selected one's editor, and options. */
function Profiles({
  slot,
  onSelect,
}: {
  slot: number;
  onSelect: (s: number) => void;
}) {
  const t = usePuffcoStore((s) => s.telemetry);
  const drafts = usePuffcoStore((s) => s.drafts);
  const busy = usePuffcoStore((s) => s.busy);
  const unit = useSettings((s) => s.unit);
  const vapor = useSessionPlan((s) => s.vapor);
  const favorite = useSessionPlan((s) => s.favoriteSlot);
  useSessionPlan((s) => s.profileColors); // re-render when a colour changes
  const scenes = useSessionPlan((s) => s.profileScenes);
  const plan = useSessionPlan.getState();
  const store = usePuffcoStore.getState();

  if (!t)
    return (
      <p className="text-[13px] text-ink-dim">
        Profiles appear here once a device is connected.
      </p>
    );

  const levelOf = (n: number): VaporLevel => {
    const l = vapor[n] ?? "standard";
    return l === "cloud" && t.chamber !== "3DXL" ? "standard" : l;
  };
  // A draft only counts as an edit if pushing it would change what the device holds.
  const edited = (n: number): boolean => {
    const d = drafts[n];
    const dev = t.profiles[n];
    if (!d || !dev) return false;
    const e = effectiveProfile(d, levelOf(n));
    return (
      d.name !== dev.name ||
      ((e.tempF !== dev.tempF || e.durationS !== dev.durationS) &&
        (d.tempF !== dev.tempF || d.durationS !== dev.durationS))
    );
  };
  const p = drafts[slot] ?? t.profiles[slot];
  const level = vapor[slot] ?? "standard";
  const eff = p ? effectiveProfile(p, levelOf(slot)) : null;

  return (
    <>
      <Group title="Profiles">
        <ul className="space-y-0.5">
          {t.profiles.map((x) => {
            const shown = drafts[x.slot] ?? x;
            const on = x.slot === slot;
            return (
              <li key={x.slot}>
                <button
                  type="button"
                  onClick={() => onSelect(x.slot)}
                  className={`no-drag flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${on ? "bg-white/[0.08]" : "hover:bg-white/[0.04]"}`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: profileColor(x.slot) }}
                    aria-hidden
                  />
                  <span className="flex-1 truncate text-[13.5px] text-ink">
                    {shown.name}
                    {edited(x.slot) && (
                      <span className="ml-2 text-[11px] text-heat">edited</span>
                    )}
                  </span>
                  <span className="num text-[12.5px] text-ink-dim">
                    {deg(shown.tempF, unit)} · {shown.durationS}s
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={
                      x.slot === favorite
                        ? "Favourite profile"
                        : "Make favourite"
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      plan.setFavorite(x.slot);
                    }}
                    onKeyDown={(e) =>
                      e.key === "Enter" && plan.setFavorite(x.slot)
                    }
                    className={
                      x.slot === favorite
                        ? "text-accent"
                        : "text-ink-faint hover:text-ink-dim"
                    }
                  >
                    <Star
                      size={13}
                      fill={x.slot === favorite ? "currentColor" : "none"}
                    />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Group>

      {p && (
        <Group title="Edit profile">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <ColorField
                label="Profile colour: the app glows this colour while it heats, and Set on Peak puts it on the device"
                value={profileColor(slot)}
                onChange={(v) => plan.setProfileColor(slot, v)}
                size={32}
              />
              <input
                className={`${inputClass} min-w-0 flex-1`}
                value={p.name}
                maxLength={24}
                aria-label="Profile name"
                onChange={(e) =>
                  store.editProfile(slot, { name: e.target.value })
                }
              />
            </div>
            <Slider
              label="Temperature"
              value={p.tempF}
              min={LIMITS.tempMinF}
              max={LIMITS.tempMaxF}
              step={5}
              display={deg(p.tempF, unit)}
              onChange={(v) => store.editProfile(slot, { tempF: v })}
            />
            <Slider
              label="Duration"
              value={p.durationS}
              min={LIMITS.durationMinS}
              max={LIMITS.durationMaxS}
              step={5}
              display={`${p.durationS}s`}
              onChange={(v) => store.editProfile(slot, { durationS: v })}
            />
            <div>
              <Segmented<VaporLevel>
                label="Vapor level"
                size="sm"
                value={level}
                onChange={(v) => plan.setVapor(slot, v)}
                options={(Object.keys(VAPOR_OFFSETS) as VaporLevel[]).map(
                  (v) => ({
                    value: v,
                    label: VAPOR_OFFSETS[v].label,
                    disabled: v === "cloud" && t.chamber !== "3DXL",
                  }),
                )}
              />
              {eff && (
                <p className="mt-1.5 text-[11.5px] text-ink-faint">
                  Runs at {deg(eff.tempF, unit)} for {eff.durationS}s.
                </p>
              )}
            </div>
            <ProfileLighting slot={slot} scene={scenes[slot] ?? null} />
            <Button
              size="sm"
              icon={<Upload size={13} />}
              disabled={!edited(slot) || busy}
              onClick={() => void store.saveProfile(slot)}
            >
              Save to device
            </Button>
          </div>
        </Group>
      )}
    </>
  );
}

/** Session-wide option: one automatic boost near the end. */
function AutoBoost() {
  const unit = useSettings((s) => s.unit);
  const autoBoost = useSessionPlan((s) => s.autoBoostAtS);
  const plan = useSessionPlan.getState();
  return (
    <Group title="Options">
      <label className="flex items-center justify-between gap-3 text-[12.5px]">
        <span>
          <span className="text-ink">Auto-boost</span>
          <span className="block text-ink-dim">
            +{unit === "F" ? BOOST.tempF : Math.round((BOOST.tempF * 5) / 9)}° +
            {BOOST.durationS}s once
            {autoBoost !== null ? `, ${autoBoost}s before the end` : ""}
          </span>
        </span>
        <Switch
          label="Auto-boost"
          checked={autoBoost !== null}
          onChange={(on) => plan.setAutoBoost(on ? 15 : null)}
        />
      </label>
      {autoBoost !== null && (
        <div className="mt-3">
          <Slider
            label="Boost with this much left"
            value={autoBoost}
            min={5}
            max={40}
            step={5}
            display={`${autoBoost}s`}
            onChange={(v) => plan.setAutoBoost(v)}
          />
        </div>
      )}
    </Group>
  );
}

function newCurveFrom(base: HeatCurve | null, name: string): HeatCurve {
  return {
    id: `curve-${Date.now().toString(36)}`,
    name,
    interp: base?.interp ?? "linear_ramp",
    stages: base
      ? base.stages.map((s) => ({ ...s }))
      : [
          { tempF: 480, durationS: 20 },
          { tempF: 520, durationS: 25 },
        ],
  };
}

function Curves() {
  const unit = useSettings((s) => s.unit);
  const activeId = useSessionPlan((s) => s.activeCurveId);
  const custom = useSessionPlan((s) => s.customCurves);
  const plan = useSessionPlan.getState();
  const all = useMemo(() => plan.curves(), [custom]); // eslint-disable-line react-hooks/exhaustive-deps
  const [editingId, setEditingId] = useState<string>(activeId ?? all[0]!.id);
  const editing = all.find((c) => c.id === editingId) ?? all[0]!;

  const onChange = (c: HeatCurve) => {
    if (c.builtIn) {
      // Built-ins stay as shipped; the first edit makes a personal copy.
      const copy = {
        ...newCurveFrom(c, `${c.name} (mine)`),
        interp: c.interp,
        stages: c.stages,
      };
      plan.saveCurve(copy);
      setEditingId(copy.id);
      if (activeId === c.id) plan.setActiveCurve(copy.id);
    } else plan.saveCurve(c);
  };
  const chip = (on: boolean, armed: boolean) =>
    `no-drag rounded-full border px-3 py-1 text-[12px] transition ${armed ? "border-accent/60 bg-accent/10 text-ink" : on ? "border-line-strong bg-white/[0.06] text-ink" : "border-line text-ink-dim hover:text-ink"}`;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => plan.setActiveCurve(null)}
          className={chip(false, activeId === null)}
        >
          Flat hold
        </button>
        {all.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setEditingId(c.id)}
            onDoubleClick={() => plan.setActiveCurve(c.id)}
            className={chip(c.id === editing.id, c.id === activeId)}
          >
            {c.name}
          </button>
        ))}
        <Button
          size="sm"
          variant="ghost"
          icon={<Plus size={13} />}
          onClick={() => {
            const c = newCurveFrom(null, `Curve ${custom.length + 1}`);
            plan.saveCurve(c);
            setEditingId(c.id);
          }}
        >
          New
        </Button>
      </div>
      <div className="mt-3">
        <CurveDesigner curve={editing} onChange={onChange} unit={unit} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Button
          size="sm"
          variant={editing.id === activeId ? "secondary" : "primary"}
          onClick={() =>
            plan.setActiveCurve(editing.id === activeId ? null : editing.id)
          }
        >
          {editing.id === activeId
            ? "Armed for next session"
            : "Use for next session"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={<Copy size={13} />}
          onClick={() => {
            const c = newCurveFrom(editing, `${editing.name} copy`);
            plan.saveCurve(c);
            setEditingId(c.id);
          }}
        >
          Duplicate
        </Button>
        {!editing.builtIn && (
          <Button
            size="sm"
            variant="ghost"
            icon={<Trash2 size={13} />}
            onClick={() => {
              plan.deleteCurve(editing.id);
              setEditingId(all[0]!.id);
            }}
          >
            Delete
          </Button>
        )}
      </div>
    </div>
  );
}

function when(ms: number): string {
  const d = new Date(ms);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function History() {
  const log = useSessionPlan((s) => s.log);
  const unit = useSettings((s) => s.unit);
  const [confirm, setConfirm] = useState(false);
  const mean = (xs: Array<number | null>) => {
    const v = xs.filter((x): x is number => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const week = log.filter((r) => Date.now() - r.startedAt < 7 * 86_400_000);
  const avgDraw = mean(log.map((r) => r.avgDraw));
  const avgStab = mean(log.map((r) => r.stability));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid grid-cols-4 gap-3">
        <Stat label="Sessions" value={log.length} />
        <Stat label="This week" value={week.length} />
        <Stat
          label="Avg draw"
          value={avgDraw !== null ? Math.round(avgDraw) : "--"}
        />
        <Stat
          label="Stability"
          value={avgStab !== null ? `${Math.round(avgStab)}%` : "--"}
        />
      </div>
      {log.length === 0 ? (
        <p className="mt-4 text-[12.5px] text-ink-dim">
          Finished sessions are logged here with temperatures, draws and
          stability.
        </p>
      ) : (
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="sticky top-0 bg-[#0b0c10] text-ink-faint">
              <tr>
                {["When", "Session", "Peak", "Draws", "Stable"].map((h) => (
                  <th key={h} className="py-1.5 pr-3 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="num">
              {log.map((r) => (
                <tr
                  key={r.id}
                  className={`border-t border-line ${r.completed ? "text-ink" : "text-ink-dim"}`}
                >
                  <td className="py-1.5 pr-3 whitespace-nowrap">
                    {when(r.startedAt)}
                  </td>
                  <td className="max-w-[150px] truncate py-1.5 pr-3">
                    {r.name}
                  </td>
                  <td className="py-1.5 pr-3">
                    {r.peakF ? deg(r.peakF, unit) : "--"}
                  </td>
                  <td className="py-1.5 pr-3">{r.draws}</td>
                  <td className="py-1.5 pr-3">
                    {r.stability !== null
                      ? `${Math.round(r.stability)}%`
                      : "--"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {log.length > 0 && (
        <div className="mt-2 flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            icon={<Download size={13} />}
            onClick={downloadLogCsv}
          >
            Export CSV
          </Button>
          {confirm ? (
            <>
              <span className="text-[12px] text-ink-dim">Delete all?</span>
              <Button
                size="sm"
                variant="danger"
                onClick={() => (
                  useSessionPlan.getState().clearLog(),
                  setConfirm(false)
                )}
              >
                Delete
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirm(false)}
              >
                Keep
              </Button>
            </>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              icon={<Trash2 size={13} />}
              onClick={() => setConfirm(true)}
            >
              Clear
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Session: run, shape and review heat sessions, in three columns that fit the window. */
export function SessionTab() {
  const favorite = useSessionPlan((s) => s.favoriteSlot);
  const [slot, setSlot] = useState(favorite);
  const [pane, setPane] = useState<"curves" | "history">("curves");

  return (
    <div className="mx-auto grid h-full max-w-[1400px] grid-cols-[minmax(300px,1fr)_340px_minmax(380px,1.15fr)] px-8 pt-2 pb-2 [&>*]:px-6 [&>*:first-child]:pl-0 [&>*:last-child]:pr-0 [&>*+*]:border-l [&>*+*]:border-line">
      <Live slot={slot} />
      <Column className="overflow-y-auto">
        <Profiles slot={slot} onSelect={setSlot} />
      </Column>
      <Column>
        <Segmented
          label="Curves or history"
          size="sm"
          value={pane}
          onChange={setPane}
          options={[
            { value: "curves", label: "Heat curves" },
            { value: "history", label: "History" },
          ]}
        />
        {pane === "curves" ? (
          <>
            <Group title="Shape a session in stages">
              <Curves />
              <p className="mt-3 text-[11.5px] leading-relaxed text-ink-faint">
                Drag plateaus for temperature and edges for time. The app
                streams each new setpoint to the Peak while it runs. Built-in
                curves make a copy when edited.
              </p>
            </Group>
            <AutoBoost />
          </>
        ) : (
          <History />
        )}
      </Column>
    </div>
  );
}
