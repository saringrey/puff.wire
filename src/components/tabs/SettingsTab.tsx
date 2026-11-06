import { Download, ImageUp, Info, Play, RotateCcw, Upload, X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { COLORWAY, COLORWAYS } from '../../lib/colorways';
import { desktop } from '../../services/desktop';
import { useBridgeStatus } from '../../services/desktopSync';
import { EVENT_LABEL, SESSION_EVENTS, type SessionEvent } from '../../services/events';
import { blobs } from '../../services/idb';
import { playEvent, setCustomSound } from '../../services/soundManager';
import { applyTheme, downloadTheme, parseTheme } from '../../services/themeEngine';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { DEFAULT_DITHER, DEFAULT_PALETTE, resolveColorway, useSettings, type AtomizerBadge, type Glassware, type SoundPack, type TempUnit } from '../../store/useSettings';
import { BACKGROUND_CHANGED } from '../background/DitherCanvas';
import { ColorField } from '../lighting/ColorField';
import { ATOMIZER_LABEL, GLASS_LABEL } from '../telemetry/NameplateBadge';
import { useIntro } from '../../intro/useIntro';
import { Button, Column, Group, inputClass, Row, Segmented, Switch } from '../ui/controls';
import { BracketButton } from '../ui/motion';
import { Slider } from '../ui/Slider';
import { Tip } from '../ui/Tip';
import { Scramble } from '../ui/ascii';

const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
const selectClass = `${inputClass} py-1.5 max-w-[170px]`;

function Note({ tone = 'dim', children }: { tone?: 'dim' | 'bad' | 'ok'; children: ReactNode }) {
  const c = tone === 'bad' ? 'text-ember' : tone === 'ok' ? 'text-ok' : 'text-ink-dim';
  return <p className={`mt-1.5 text-[12px] ${c}`}>{children}</p>;
}

function Device() {
  const s = useSettings();
  const t = usePuffcoStore((st) => st.telemetry);
  const detected = resolveColorway('auto', t?.model, t?.deviceName, s.lastColorway);
  return (
    <Group title="Device">
      <Row label="Units">
        <Segmented<TempUnit> label="Temperature unit" size="sm" value={s.unit} onChange={(v) => s.set('unit', v)} options={[{ value: 'F', label: '°F' }, { value: 'C', label: '°C' }]} />
      </Row>
      <Row label="Reconnect automatically" hint="Retries for 30 s if Bluetooth drops.">
        <Switch label="Reconnect automatically" checked={s.autoReconnect} onChange={(v) => s.set('autoReconnect', v)} />
      </Row>
      <Row label="Nickname" hint={t ? `On the device: ${t.deviceName}` : 'Blank uses the device’s own name.'}>
        <input className={`${inputClass} w-[170px] py-1.5`} value={s.nickname} maxLength={24} placeholder={t?.deviceName ?? 'Peak Pro'} onChange={(e) => s.set('nickname', e.target.value)} aria-label="Nickname" />
      </Row>
      <Row label="Serial" hint={t?.serial ? 'Read from the device' : 'Shown when the device reports it'}>
        <span className="font-mono text-[12px] text-ink">{t?.serial ?? '--'}</span>
      </Row>
      <Row label="Colourway" hint={s.dockFinish === 'auto' ? `Detected: ${COLORWAY[detected].label}` : 'Used for the rig and Dock icon'}>
        <div className="flex max-w-[226px] flex-wrap justify-end gap-1.5">
          <button
            type="button"
            onClick={() => s.set('dockFinish', 'auto')}
            className={`no-drag h-6 rounded-full border px-2 text-[11px] ${s.dockFinish === 'auto' ? 'border-accent/70 text-ink' : 'border-line text-ink-dim'}`}
          >
            Auto
          </button>
          {COLORWAYS.map((c) => (
            <button
              key={c}
              type="button"
              title={COLORWAY[c].label}
              aria-label={COLORWAY[c].label}
              aria-pressed={s.dockFinish === c}
              onClick={() => s.set('dockFinish', c)}
              className={`no-drag h-6 w-6 rounded-full border border-white/20 ${s.dockFinish === c ? 'ring-2 ring-accent ring-offset-1 ring-offset-black' : ''}`}
              style={{ background: `linear-gradient(135deg, ${COLORWAY[c].body[1]}, ${COLORWAY[c].body[2]})` }}
            />
          ))}
        </div>
      </Row>
      <Row label="Glass and atomizer">
        <div className="flex gap-1.5">
          <select className={selectClass} value={s.glassware} onChange={(e) => s.set('glassware', e.target.value as Glassware)} aria-label="Glassware">
            {(Object.keys(GLASS_LABEL) as Glassware[]).map((g) => (
              <option key={g} value={g}>
                {GLASS_LABEL[g]}
              </option>
            ))}
          </select>
          <select className={selectClass} value={s.atomizerBadge} onChange={(e) => s.set('atomizerBadge', e.target.value as AtomizerBadge)} aria-label="Atomizer badge">
            {(Object.keys(ATOMIZER_LABEL) as AtomizerBadge[]).map((a) => (
              <option key={a} value={a}>
                {ATOMIZER_LABEL[a]}
              </option>
            ))}
          </select>
        </div>
      </Row>
      <Row label="Clean reminder" hint={s.cleanEvery ? `After ${s.cleanEvery} dabs` : 'Off'}>
        <select className={selectClass} value={s.cleanEvery} onChange={(e) => s.set('cleanEvery', Number(e.target.value))} aria-label="Clean reminder">
          {[0, 20, 30, 40, 60, 80, 100].map((n) => (
            <option key={n} value={n}>
              {n ? `Every ${n} dabs` : 'Off'}
            </option>
          ))}
        </select>
      </Row>
    </Group>
  );
}

function Mac() {
  const s = useSettings();
  return (
    <Group title="Mac">
      <Row label="Menu bar" hint="Temperature, battery, heat and stop.">
        <Switch label="Menu bar" checked={s.menuBar} onChange={(v) => s.set('menuBar', v)} />
      </Row>
      <Row label="Global shortcuts" hint="⌘⌥H heat, ⌘⌥B boost, ⌘⌥S swab.">
        <Switch label="Global shortcuts" checked={s.hotkeys} onChange={(v) => s.set('hotkeys', v)} />
      </Row>
      <Row label="Live Dock icon" hint="Pixel Peak that mirrors the lights.">
        <Switch label="Live Dock icon" checked={s.dockIcon} onChange={(v) => s.set('dockIcon', v)} />
      </Row>
      <Row label="Notifications" hint="Ready and done, when the app is behind.">
        <Switch label="Notifications" checked={s.notify} onChange={(v) => s.set('notify', v)} />
      </Row>
      <Row label="Power saver" hint="Calmer animation to save battery.">
        <select className={selectClass} value={s.powerSaver} onChange={(e) => s.set('powerSaver', e.target.value as typeof s.powerSaver)} aria-label="Power saver">
          <option value="battery">On battery</option>
          <option value="always">Always</option>
          <option value="off">Never</option>
        </select>
      </Row>
      {!desktop.available && <Note>Menu bar, shortcuts and Dock work in the Mac app, not in a browser preview.</Note>}
    </Group>
  );
}

function Look() {
  const s = useSettings();
  const themeFile = useRef<HTMLInputElement>(null);
  const photoFile = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);

  const importTheme = async (f: File) => {
    try {
      const theme = parseTheme(await f.text());
      applyTheme(theme);
      setMsg({ tone: 'ok', text: `Applied “${theme.themeName}”${theme.ledChoreography ? ' with its light show' : ''}.` });
    } catch (e) {
      setMsg({ tone: 'bad', text: e instanceof Error ? e.message : String(e) });
    }
  };
  const uploadPhoto = async (f: File) => {
    if (!f.type.startsWith('image/')) return setMsg({ tone: 'bad', text: 'Choose an image file.' });
    if (f.size > MAX_PHOTO_BYTES) return setMsg({ tone: 'bad', text: 'That photo is over 25 MB.' });
    await blobs.set('background', f);
    s.set('customBackground', true);
    window.dispatchEvent(new Event(BACKGROUND_CHANGED));
    setMsg({ tone: 'ok', text: 'Background updated.' });
  };
  const resetPhoto = async () => {
    await blobs.del('background');
    s.set('customBackground', false);
    window.dispatchEvent(new Event(BACKGROUND_CHANGED));
  };
  const dither = (patch: Partial<typeof s.dither>) => s.set('dither', { ...s.dither, ...patch });

  return (
    <Group title="Look">
      <Row label="Theme">
        <div className="flex items-center gap-1">
          <input className={`${inputClass} w-[130px] py-1.5`} value={s.themeName} maxLength={32} onChange={(e) => s.set('themeName', e.target.value)} aria-label="Theme name" />
          <Button size="sm" variant="ghost" aria-label="Import .pufftheme" title="Import .pufftheme" onClick={() => themeFile.current?.click()}>
            <Upload size={13} />
          </Button>
          <Button size="sm" variant="ghost" aria-label="Export .pufftheme" title="Export .pufftheme" onClick={downloadTheme}>
            <Download size={13} />
          </Button>
          <input
            ref={themeFile}
            type="file"
            accept=".pufftheme,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importTheme(f);
              e.target.value = '';
            }}
          />
        </div>
      </Row>
      <Row label="Background photo" hint={s.customBackground ? 'Your photo' : 'Night sky'}>
        <div className="flex gap-1">
          <Button size="sm" icon={<ImageUp size={13} />} onClick={() => photoFile.current?.click()}>
            Choose
          </Button>
          {s.customBackground && (
            <Button size="sm" variant="ghost" aria-label="Use the original photo" title="Use the original photo" onClick={() => void resetPhoto()}>
              <RotateCcw size={13} />
            </Button>
          )}
          <input
            ref={photoFile}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void uploadPhoto(f);
              e.target.value = '';
            }}
          />
        </div>
      </Row>
      <Row label="Accent and tint">
        <div className="flex items-center gap-2">
          <ColorField label="Accent" value={s.palette.accent} onChange={(v) => s.set('palette', { ...s.palette, accent: v })} />
          <ColorField label="Background tint" value={s.dither.tint} onChange={(v) => dither({ tint: v })} />
        </div>
      </Row>
      <Row label="Motion">
        <Segmented
          label="Background motion"
          size="sm"
          value={s.dither.animStyle}
          onChange={(v) => dither({ animStyle: v })}
          options={[
            { value: 'ripple', label: 'Ripple' },
            { value: 'wave', label: 'Wave' },
            { value: 'pulse', label: 'Pulse' },
          ]}
        />
      </Row>
      <div className="space-y-3 border-b border-line py-3">
        <Slider label="Tint strength" value={s.dither.tintOpacity} min={0} max={100} display={`${s.dither.tintOpacity}%`} onChange={(v) => dither({ tintOpacity: v })} />
        <Slider label="Contrast" value={s.dither.contrast} min={50} max={200} step={5} display={`${s.dither.contrast}%`} onChange={(v) => dither({ contrast: v })} />
        <Slider label="Softness" value={s.dither.bgBlur} min={0} max={30} display={`${s.dither.bgBlur}px`} onChange={(v) => dither({ bgBlur: v })} />
      </div>
      <Row label="Match the profile" hint="Idle: violet for low temps, amber for high. Heating: the profile’s colour.">
        <Switch label="Match the profile" checked={s.profileMorph} onChange={(v) => s.set('profileMorph', v)} />
      </Row>
      <Row label="Reset look">
        <Button size="sm" variant="ghost" onClick={() => (s.set('palette', DEFAULT_PALETTE), s.set('dither', DEFAULT_DITHER), s.set('themeName', 'Night Field'))}>
          Restore defaults
        </Button>
      </Row>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
    </Group>
  );
}

function SoundChip({ e }: { e: SessionEvent }) {
  const pack = useSettings((s) => s.soundPack);
  const file = useSettings((s) => s.customSounds[e]);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center justify-between gap-1 rounded-lg px-2 py-1 hover:bg-white/[0.04]">
      <span className="min-w-0 truncate text-[12px] text-ink" title={pack === 'custom' ? (file ?? 'No file') : undefined}>
        {EVENT_LABEL[e]}
      </span>
      <span className="flex shrink-0 items-center">
        {pack === 'custom' && (
          <>
            <button type="button" className="no-drag px-1 text-[11px] text-ink-dim hover:text-ink" onClick={() => input.current?.click()}>
              {file ? 'Replace' : 'File'}
            </button>
            {file && (
              <button type="button" aria-label="Remove sound" className="no-drag px-1 text-ink-dim hover:text-ink" onClick={() => void setCustomSound(e, null)}>
                <X size={12} />
              </button>
            )}
            <input
              ref={input}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                if (f) void setCustomSound(e, f);
                ev.target.value = '';
              }}
            />
          </>
        )}
        <button type="button" aria-label={`Play ${EVENT_LABEL[e]}`} disabled={pack === 'off'} className="no-drag p-1 text-ink-dim hover:text-ink disabled:opacity-30" onClick={() => playEvent(e)}>
          <Play size={12} />
        </button>
      </span>
    </div>
  );
}

function Sounds() {
  const pack = useSettings((s) => s.soundPack);
  const volume = useSettings((s) => s.volume);
  const set = useSettings((s) => s.set);
  return (
    <Group title="Sounds">
      <Segmented<SoundPack>
        label="Sound pack"
        size="sm"
        value={pack}
        onChange={(v) => set('soundPack', v)}
        options={[
          { value: 'cyber', label: 'Cyber' },
          { value: 'retro', label: '90s' },
          { value: 'custom', label: 'My files' },
          { value: 'off', label: 'Off' },
        ]}
      />
      {pack !== 'off' && (
        <>
          <div className="mt-3">
            <Slider label="Volume" value={Math.round(volume * 100)} min={0} max={100} display={`${Math.round(volume * 100)}%`} onChange={(v) => set('volume', v / 100)} />
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-1">
            {SESSION_EVENTS.map((e) => (
              <SoundChip key={e} e={e} />
            ))}
          </div>
        </>
      )}
    </Group>
  );
}

function Battery() {
  const s = useSettings();
  const [test, setTest] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const validUrl = /^https?:\/\/\S+$/i.test(s.dockWebhook);
  return (
    <Group title="Battery" action={<Switch label="Dock mode" checked={s.dockMode} onChange={(v) => s.set('dockMode', v)} />}>
      <p className="text-[11.5px] text-ink-dim">Dock mode: alert to unplug at {s.dockThreshold}% to slow battery wear.</p>
      {s.dockMode && (
        <div className="mt-2.5 space-y-2.5">
          <Slider label="Charge limit" value={s.dockThreshold} min={60} max={95} step={5} display={`${s.dockThreshold}%`} onChange={(v) => s.set('dockThreshold', v)} />
          <div className="flex items-center gap-1.5">
            <input className={`${inputClass} min-w-0 flex-1 py-1.5`} placeholder="Webhook https://… (optional)" value={s.dockWebhook} onChange={(e) => s.set('dockWebhook', e.target.value.trim())} aria-label="Webhook URL" />
            <Button
              size="sm"
              disabled={!validUrl}
              onClick={() =>
                void desktop.postWebhook(s.dockWebhook, { event: 'test', threshold: s.dockThreshold }).then((r) =>
                  setTest(r.ok ? { tone: 'ok', text: `Sent. The server answered ${r.status}.` } : { tone: 'bad', text: r.error ?? `The server answered ${r.status}.` }),
                )
              }
            >
              Test
            </Button>
          </div>
          {test && <Note tone={test.tone}>{test.text}</Note>}
        </div>
      )}
    </Group>
  );
}

const compact = { height: 32, padding: '0 8px' };

/** Plays the startup intro again over the app, for checking its animations without reinstalling. */
function Startup() {
  const replay = useIntro((s) => s.replay);
  return (
    <Group title="Startup">
      <Row label="Intro" hint="Plays it again over the app.">
        <div className="flex">
          <BracketButton style={compact} onClick={() => replay('setup')}>
            Replay setup
          </BracketButton>
          <BracketButton style={compact} onClick={() => replay('splash')}>
            Welcome
          </BracketButton>
        </div>
      </Row>
    </Group>
  );
}

function Watch() {
  const on = useSettings((s) => s.watchBridge);
  const port = useSettings((s) => s.watchPort);
  const set = useSettings((s) => s.set);
  const status = useBridgeStatus();
  const [draftPort, setDraftPort] = useState(String(port));
  return (
    <Group
      title={
        <span className="flex items-center gap-1.5">
          <span>
            <Scramble text="Apple Watch bridge" />
          </span>
          <Tip content="A LAN WebSocket that streams JSON: telemetry once a second and haptic cues (tap, double-tap, glide) for a watchOS app or Shortcut. No Watch app ships yet.">
            <Info size={11} className="cursor-help" />
          </Tip>
        </span>
      }
      action={<Switch label="Watch bridge" checked={on} onChange={(v) => set('watchBridge', v)} />}
    >
      <div className="flex items-center gap-2 text-[12px] text-ink-dim">
        Port
        <input
          className={`${inputClass} num w-[80px] py-1`}
          inputMode="numeric"
          value={draftPort}
          onChange={(e) => setDraftPort(e.target.value.replace(/\D/g, ''))}
          onBlur={() => {
            const n = Number(draftPort);
            if (n >= 1024 && n <= 65535) set('watchPort', n);
            else setDraftPort(String(port));
          }}
          aria-label="Port"
        />
        {on && (status.error ? <span className="text-ember">{status.error}</span> : status.running ? <code className="truncate font-mono text-ink">{status.addresses[0]}</code> : 'Starting…')}
      </div>
    </Group>
  );
}

/** Settings in three columns; nothing to scroll at the default window size. */
export function SettingsTab() {
  return (
    <div className="mx-auto grid h-full max-w-[1400px] grid-cols-3 px-8 pt-2 pb-2 [&>*]:px-6 [&>*:first-child]:pl-0 [&>*:last-child]:pr-0 [&>*+*]:border-l [&>*+*]:border-line">
      <Column className="overflow-y-auto">
        <Device />
        <Battery />
        <p className="text-[11px] leading-relaxed text-ink-faint">
          Not possible on the Peak Pro: button macros (it does not report presses), custom haptic patterns, and live power, duty or coil resistance.
        </p>
        {/* The font's licence (CC BY-ND 3.0) asks for this credit. */}
        <p className="text-[11px] leading-relaxed text-ink-faint">Display font: Code by Janos (FontStruct), CC BY-ND 3.0.</p>
      </Column>
      <Column className="overflow-y-auto">
        <Look />
        <Watch />
      </Column>
      <Column className="overflow-y-auto">
        <Sounds />
        <Mac />
        <Startup />
      </Column>
    </div>
  );
}
