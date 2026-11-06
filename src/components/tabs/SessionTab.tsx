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
import { useMemo, useRef, useState, type CSSProperties } from "react";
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
import { megaText, Scramble } from "../ui/ascii";
import {
  Button,
  Group,
  inputClass,
  Segmented,
  Stat,
  Switch,
} from "../ui/controls";
import {
  BracketButton,
  CtaButton,
  GwSegmented,
  RevealLines,
  tick,
  useGwFocusKeeper,
  useGwNow,
} from "../ui/motion";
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
function ProfileLighting({
  slot,
  scene,
}: {
  slot: number;
  scene: string | null;
}) {
  const plan = useSessionPlan.getState();
  const color = useProfileColor(slot)!;
  const connected = usePuffcoStore((s) => s.telemetry !== null);
  const lamp = usePuffcoStore((s) => s.telemetry?.profileLamps?.[slot] ?? null);
  const [saving, setSaving] = useState(false);
  const onPeak =
    lamp?.kind === "solid"
      ? `#${lamp.rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`
      : null;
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
              <span
                className="mr-1 inline-block h-2.5 w-2.5 translate-y-px rounded-full"
                style={{ background: onPeak }}
              />
              {same ? "this colour" : onPeak}
            </>
          ) : lamp.kind === "mood" ? (
            lamp.fromPuffcoApp ? (
              "a Puffco app mood"
            ) : (
              "an animated mood"
            )
          ) : (
            "unknown"
          )}
        </div>
        <Button
          size="sm"
          disabled={!connected || saving || same}
          onClick={() => void save()}
          title={
            lamp?.kind === "mood"
              ? "Replaces the animated mood on this profile"
              : undefined
          }
        >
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

const PHASE: Record<"IDLE" | "PREHEAT" | "ACTIVE" | "FADE", string> = {
  IDLE: "Standing by",
  PREHEAT: "Heating up",
  ACTIVE: "At temperature",
  FADE: "Winding down",
};

/** The four profiles as cards. Picking one sets what the session, editor and lighting work on. */
function ProfileStrip({
  slot,
  onSelect,
}: {
  slot: number;
  onSelect: (s: number) => void;
}) {
  const t = usePuffcoStore((s) => s.telemetry);
  const drafts = usePuffcoStore((s) => s.drafts);
  const unit = useSettings((s) => s.unit);
  const favorite = useSessionPlan((s) => s.favoriteSlot);
  useSessionPlan((s) => s.profileColors); // re-render when a colour changes
  return (
    <div className="session-profiles" aria-label="Session profiles">
      {t ? (
        t.profiles.map((x) => {
          const shown = drafts[x.slot] ?? x;
          const color = profileColor(x.slot);
          return (
            <button
              key={x.slot}
              type="button"
              className="no-drag session-profile"
              aria-pressed={slot === x.slot}
              onClick={() => onSelect(x.slot)}
              onMouseEnter={tick}
              style={{ "--profile-color": color } as CSSProperties}
            >
              <span
                className="session-profile-dot"
                style={{ background: color }}
              />
              <span className="session-profile-copy">
                <span className="session-profile-name">{shown.name}</span>
                <span className="session-muted num">
                  {deg(shown.tempF, unit)} · {shown.durationS}s
                </span>
              </span>
              {favorite === x.slot && (
                <Star
                  size={12}
                  fill="currentColor"
                  aria-label="Favourite profile"
                />
              )}
            </button>
          );
        })
      ) : (
        <p className="session-muted">
          Connect your Peak Pro to choose a profile.
        </p>
      )}
    </div>
  );
}

/** The session card: visualiser, what runs next (or now), the controls and live readings. */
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
  const vapor = useSessionPlan((s) => s.vapor);
  const color = useProfileColor(slot);
  const [details, setDetails] = useState(false);
  const [detailsMounted, setDetailsMounted] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);
  const store = usePuffcoStore.getState();

  const curve = useMemo(
    () =>
      useSessionPlan
        .getState()
        .curves()
        .find((c) => c.id === activeCurveId) ?? null,
    [activeCurveId, customCurves],
  );
  const profile = t ? (drafts[slot] ?? t.profiles[slot] ?? null) : null;
  const level: VaporLevel =
    vapor[slot] === "cloud" && t?.chamber !== "3DXL"
      ? "standard"
      : (vapor[slot] ?? "standard");
  const effective = profile ? effectiveProfile(profile, level) : null;
  const live = !!session && !!t && t.phase !== "IDLE";
  const now = useGwNow(live);
  const avg =
    session && session.nAtTemp ? session.sumAtTemp / session.nAtTemp : null;
  const phase = !t
    ? "Not connected"
    : live
      ? PHASE[t.phase]
      : "Ready when you are";
  useGwFocusKeeper(actionsRef, live);

  let mode = "Flat hold";
  if (live && session?.curve) {
    mode = session.curve.name;
    if (session.atTempAt) {
      const el = (now - session.atTempAt) / 1000;
      mode += ` · stage ${Math.min(session.curve.stages.length, stageAt(session.curve, el) + 1)} of ${session.curve.stages.length}`;
    }
  } else if (curve) {
    mode = `${curve.name} · next session`;
  }

  const toggleDetails = () => {
    setDetailsMounted(true);
    setDetails((open) => !open);
  };

  return (
    <section className="session-live" aria-label="Live session">
      <div className="session-stage">
        <div className="session-visual">
          <div className="session-visual-canvas">
            <Stage />
          </div>
          <label className="session-visual-select">
            <span>Visualizer</span>
            <select
              className="no-drag"
              aria-label="Visualizer"
              value={visualizer}
              onChange={(e) =>
                setSetting("visualizer", e.target.value as Visualizer)
              }
            >
              {VISUALIZERS.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="session-focus">
          <span key={phase} className="session-eyebrow gw-swap">
            [{phase}]
          </span>
          <h1 key={live ? `live-${session?.name}` : `idle-${profile?.name}`}>
            <RevealLines
              lines={[
                <span key="name" className="gw-caret">
                  <Scramble text={live ? session!.name : (profile?.name ?? "Your next session")} />
                </span>,
              ]}
            />
          </h1>
          {effective && t && (
            <div className="session-target num">
              <span>
                {megaText(
                  deg(
                    live
                      ? (t.targetF ?? effective.tempF)
                      : curve
                        ? curve.stages[0]!.tempF
                        : effective.tempF,
                    unit,
                  ),
                )}
              </span>
              <span className="session-target-divider" />
              <span>
                {megaText(
                  live
                    ? formatClock(t.totalTimeS ?? effective.durationS)
                    : curve
                      ? `${totalDuration(curve)}s`
                      : `${effective.durationS}s`,
                )}
              </span>
            </div>
          )}
          <span className="session-muted session-mode">{mode}</span>
          <div
            ref={actionsRef}
            key={live ? "live" : "idle"}
            className="session-actions gw-rise"
            style={{ "--gw-delay": "60ms" } as CSSProperties}
          >
            {live ? (
              <>
                <CtaButton
                  icon={<Square size={12} fill="currentColor" />}
                  onClick={() => void store.stopSession()}
                  disabled={busy}
                  busy={busy}
                >
                  Stop session
                </CtaButton>
                {session?.kind !== "swab" && (
                  <BracketButton
                    onClick={() => void store.boost()}
                    disabled={busy || t?.phase === "FADE" || !!session?.curve}
                  >
                    <Zap size={13} aria-hidden /> Boost
                  </BracketButton>
                )}
              </>
            ) : (
              <>
                <CtaButton
                  color={color}
                  icon={<Flame size={14} />}
                  onClick={() => void store.runProfile(slot)}
                  disabled={!profile || busy}
                  busy={busy}
                >
                  Start session
                </CtaButton>
                <BracketButton
                  onClick={() => void store.warmSwab()}
                  disabled={!t || busy}
                >
                  <Droplets size={13} aria-hidden /> Warm swab
                </BracketButton>
              </>
            )}
          </div>
        </div>
      </div>
      <div
        className={`session-readings ${live ? "session-readings-live" : ""}`}
      >
        <Stat
          label="Elapsed"
          value={
            live && session
              ? formatClock(Math.max(0, (now - session.startedAt) / 1000))
              : "--"
          }
        />
        <Stat
          label="Remaining"
          value={live ? formatClock(t?.timeRemainingS) : "--"}
        />
        <Stat label="Draws" value={live && session ? session.draws : "--"} />
        <button
          type="button"
          className="no-drag session-text-button"
          aria-expanded={details}
          aria-controls="session-details"
          onClick={toggleDetails}
        >
          <span key={details ? "hide" : "show"} className="gw-swap">
            {details ? "Hide details" : "Session details"}
          </span>
          <span className="gw-plus" data-open={details} aria-hidden="true" />
        </button>
      </div>
      <div
        className="session-details-shell"
        data-open={details}
        aria-hidden={!details}
        {...(details ? {} : { inert: "" })}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && !details)
            setDetailsMounted(false);
        }}
      >
        <div className="session-details-clip">
          <div id="session-details" className="session-details">
            {detailsMounted && (
              <>
                <div className="session-details-stats">
                  <Stat
                    label="Peak"
                    value={session?.peakF ? deg(session.peakF, unit) : "--"}
                  />
                  <Stat label="Average" value={avg ? deg(avg, unit) : "--"} />
                </div>
                <div>
                  <DrawMeter />
                </div>
                <HeatChart
                  history={history}
                  unit={unit}
                  windowS={60}
                  height={76}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The selected profile's editor. With `list`, also the list of all four (used where there's no profile strip). */
function Profiles({
  slot,
  onSelect,
  list = true,
}: {
  slot: number;
  onSelect: (s: number) => void;
  list?: boolean;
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
      {list && (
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
                        <span className="ml-2 text-[11px] text-heat">
                          edited
                        </span>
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
      )}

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
type View = "session" | "edit" | "curves" | "history";

/**
 * Sessions: four profile cards, then one panel that is the live session, the profile editor, heat
 * curves or history.
 */
export function SessionTab() {
  const favorite = useSessionPlan((s) => s.favoriteSlot);
  const activeCurveId = useSessionPlan((s) => s.activeCurveId);
  const [slot, setSlot] = useState(favorite);
  const [view, setView] = useState<View>("session");

  return (
    <div className="session-workspace">
      <ProfileStrip slot={slot} onSelect={setSlot} />
      <div className="session-toolbar">
        <GwSegmented<View>
          label="Session tools"
          value={view}
          onChange={setView}
          options={[
            { value: "session", label: "Session" },
            { value: "edit", label: "Edit profile" },
            { value: "curves", label: "Heat curves" },
            { value: "history", label: "History" },
          ]}
        />
        {activeCurveId && view !== "curves" && (
          <button
            type="button"
            className="no-drag session-curve-indicator gw-swap"
            onClick={() => setView("curves")}
          >
            [Curve enabled] <span aria-hidden="true">↗</span>
          </button>
        )}
      </div>
      <div key={view} className="session-content gw-view">
        {view === "session" && <Live slot={slot} />}
        {view === "edit" && (
          <div className="session-editor">
            <Profiles slot={slot} onSelect={setSlot} list={false} />
            <div className="session-editor-options">
              <AutoBoost />
              <button
                type="button"
                className="no-drag session-text-button"
                onClick={() => useSessionPlan.getState().setFavorite(slot)}
              >
                <Star
                  size={13}
                  fill={slot === favorite ? "currentColor" : "none"}
                  className={slot === favorite ? "gw-pop" : undefined}
                />
                {slot === favorite ? "Favourite profile" : "Make favourite"}
              </button>
            </div>
          </div>
        )}
        {view === "curves" && (
          <div className="session-curves">
            <Group title="Heat curves">
              <Curves />
            </Group>
            <details className="session-help">
              <summary>How to shape a curve</summary>
              <p>
                Drag each plateau to change its temperature and each stage edge
                to change its timing. The app streams each new setpoint to the
                Peak while it runs. Editing a built-in curve makes your own
                copy.
              </p>
            </details>
          </div>
        )}
        {view === "history" && (
          <div className="session-history">
            <History />
          </div>
        )}
      </div>
    </div>
  );
}
