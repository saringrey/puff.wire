import { Download, ImageUp, Info, Play, RotateCcw, Upload, X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { useIntro } from '../../intro/useIntro';
import { COLORWAY, COLORWAYS } from '../../lib/colorways';
import { AMBIENT_PRESETS, BUILT_IN_PRESETS } from '../../lighting/presets';
import { desktop } from '../../services/desktop';
import { useBridgeStatus } from '../../services/desktopSync';
import { EVENT_LABEL, SESSION_EVENTS, type SessionEvent } from '../../services/events';
import { blobs } from '../../services/idb';
import { playEvent, setCustomSound } from '../../services/soundManager';
import { applyTheme, downloadTheme, parseTheme } from '../../services/themeEngine';
import { useLighting } from '../../store/useLighting';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { DEFAULT_DITHER, DEFAULT_PALETTE, resolveColorway, useSettings, type AtomizerBadge, type Glassware, type SoundPack, type TempUnit } from '../../store/useSettings';
import { BACKGROUND_CHANGED } from '../background/DitherCanvas';
import { ColorField } from '../lighting/ColorField';
import { PresetOrb, previewHandlers } from '../lighting/PresetGallery';
import { FirmwarePanel } from '../shell/FirmwareEntry';
import { ATOMIZER_LABEL, GLASS_LABEL } from '../telemetry/NameplateBadge';
import { Chapters, type Chapter } from '../ui/chapters';
import { Button, inputClass, Switch } from '../ui/controls';
import { BracketButton, GwSegmented } from '../ui/motion';
import { Slider } from '../ui/Slider';
import { Tip } from '../ui/Tip';

const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
const selectClass = `${inputClass} py-1.5 max-w-[190px]`;

function Note({ tone = 'dim', children }: { tone?: 'dim' | 'bad' | 'ok'; children: ReactNode }) {
  const c = tone === 'bad' ? 'text-ember' : tone === 'ok' ? 'text-ok' : 'text-ink-dim';
  return <p className={`mt-2 text-[12px] ${c}`}>{children}</p>;
}

/** One setting: its name and a line on what it does on the left, the control on the right. */
function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="ch-row">
      <div className="ch-row-label">
        <span>{label}</span>
        {hint && <span>{hint}</span>}
      </div>
      <div className="ch-row-control">{children}</div>
    </div>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <div className="ch-rows">{children}</div>;
}

function YourPeak() {
  const s = useSettings();
  const t = usePuffcoStore((st) => st.telemetry);
  return (
    <Rows>
      <Row label="Nickname" hint={t ? `On the device: ${t.deviceName}${t.serial ? ` · ${t.serial}` : ''}` : 'Blank uses the device’s own name.'}>
        <input className={`${inputClass} w-[190px] py-1.5`} value={s.nickname} maxLength={24} placeholder={t?.deviceName ?? 'Peak Pro'} onChange={(e) => s.set('nickname', e.target.value)} aria-label="Nickname" />
      </Row>
      <Row label="Units">
        <GwSegmented<TempUnit> label="Temperature unit" value={s.unit} onChange={(v) => s.set('unit', v)} options={[{ value: 'F', label: '°F' }, { value: 'C', label: '°C' }]} />
      </Row>
      <Row label="Reconnect automatically" hint="Retries for 30 s if Bluetooth drops.">
        <Switch label="Reconnect automatically" checked={s.autoReconnect} onChange={(v) => s.set('autoReconnect', v)} />
      </Row>
      <Row label="Clean reminder" hint={s.cleanEvery ? `A nudge after ${s.cleanEvery} dabs.` : 'Off'}>
        <select className={selectClass} value={s.cleanEvery} onChange={(e) => s.set('cleanEvery', Number(e.target.value))} aria-label="Clean reminder">
          {[0, 20, 30, 40, 60, 80, 100].map((n) => (
            <option key={n} value={n}>
              {n ? `Every ${n} dabs` : 'Off'}
            </option>
          ))}
        </select>
      </Row>
    </Rows>
  );
}

function Rig() {
  const s = useSettings();
  const t = usePuffcoStore((st) => st.telemetry);
  const detected = resolveColorway('auto', t?.model, t?.deviceName, s.lastColorway);
  return (
    <Rows>
      <Row label="Colourway" hint={s.dockFinish === 'auto' ? `Detected: ${COLORWAY[detected].label}` : COLORWAY[s.dockFinish].label}>
        <div className="flex max-w-[260px] flex-wrap justify-end gap-1.5">
          <button
            type="button"
            aria-pressed={s.dockFinish === 'auto'}
            onClick={() => s.set('dockFinish', 'auto')}
            className={`no-drag h-7 rounded-full border px-2.5 text-[11px] ${s.dockFinish === 'auto' ? 'border-accent/70 text-ink' : 'border-line text-ink-dim'}`}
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
              className={`no-drag h-7 w-7 rounded-full border border-white/20 ${s.dockFinish === c ? 'ring-2 ring-accent ring-offset-1 ring-offset-black' : ''}`}
              style={{ background: `linear-gradient(135deg, ${COLORWAY[c].body[1]}, ${COLORWAY[c].body[2]})` }}
            />
          ))}
        </div>
      </Row>
      <Row label="Glass" hint="Shown on the Device tab.">
        <select className={selectClass} value={s.glassware} onChange={(e) => s.set('glassware', e.target.value as Glassware)} aria-label="Glassware">
          {(Object.keys(GLASS_LABEL) as Glassware[]).map((g) => (
            <option key={g} value={g}>
              {GLASS_LABEL[g]}
            </option>
          ))}
        </select>
      </Row>
      <Row label="Atomizer">
        <select className={selectClass} value={s.atomizerBadge} onChange={(e) => s.set('atomizerBadge', e.target.value as AtomizerBadge)} aria-label="Atomizer badge">
          {(Object.keys(ATOMIZER_LABEL) as AtomizerBadge[]).map((a) => (
            <option key={a} value={a}>
              {ATOMIZER_LABEL[a]}
            </option>
          ))}
        </select>
      </Row>
    </Rows>
  );
}

function Battery() {
  const s = useSettings();
  const [test, setTest] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const validUrl = /^https?:\/\/\S+$/i.test(s.dockWebhook);
  return (
    <Rows>
      <Row label="Dock mode" hint={`An alert to unplug at ${s.dockThreshold}%, to slow battery wear.`}>
        <Switch label="Dock mode" checked={s.dockMode} onChange={(v) => s.set('dockMode', v)} />
      </Row>
      {s.dockMode && (
        <div className="ch-block">
          <Slider label="Charge limit" value={s.dockThreshold} min={60} max={95} step={5} display={`${s.dockThreshold}%`} onChange={(v) => s.set('dockThreshold', v)} />
        </div>
      )}
      {s.dockMode && (
        <div className="ch-block">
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
    </Rows>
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
    <>
      <Rows>
        <Row label="Accent and tint" hint="The highlight colour, and the colour washed over the background.">
          <ColorField label="Accent" value={s.palette.accent} onChange={(v) => s.set('palette', { ...s.palette, accent: v })} />
          <ColorField label="Background tint" value={s.dither.tint} onChange={(v) => dither({ tint: v })} />
        </Row>
        <Row label="Background photo" hint={s.customBackground ? 'Your photo' : 'Night sky'}>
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
        </Row>
        <Row label="Match the profile" hint="Idle: violet for low temps, amber for high. Heating: the profile’s colour.">
          <Switch label="Match the profile" checked={s.profileMorph} onChange={(v) => s.set('profileMorph', v)} />
        </Row>
        <Row label="Theme" hint="Share a look as a .pufftheme file.">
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
        </Row>
      </Rows>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      <details className="ch-more mt-4">
        <summary>Background fine tune</summary>
        <div className="flex flex-col gap-3.5 pt-3">
          <div className="flex items-center justify-between gap-3 text-[12.5px] text-ink-dim">
            Motion
            <GwSegmented
              label="Background motion"
              value={s.dither.animStyle}
              onChange={(v) => dither({ animStyle: v })}
              options={[
                { value: 'ripple', label: 'Ripple' },
                { value: 'wave', label: 'Wave' },
                { value: 'pulse', label: 'Pulse' },
              ]}
            />
          </div>
          <Slider label="Tint strength" value={s.dither.tintOpacity} min={0} max={100} display={`${s.dither.tintOpacity}%`} onChange={(v) => dither({ tintOpacity: v })} />
          <Slider label="Contrast" value={s.dither.contrast} min={50} max={200} step={5} display={`${s.dither.contrast}%`} onChange={(v) => dither({ contrast: v })} />
          <Slider label="Softness" value={s.dither.bgBlur} min={0} max={30} display={`${s.dither.bgBlur}px`} onChange={(v) => dither({ bgBlur: v })} />
          <div>
            <BracketButton onClick={() => (s.set('palette', DEFAULT_PALETTE), s.set('dither', DEFAULT_DITHER), s.set('themeName', 'Night Field'))}>Restore the default look</BracketButton>
          </div>
        </div>
      </details>
    </>
  );
}

/** Light settings that hold whatever is playing: crossfades and the idle desk art. */
function Lights() {
  const transitionMs = useLighting((s) => s.transitionMs);
  const ambientPresetId = useLighting((s) => s.ambientPresetId);
  const setLight = useLighting((s) => s.set);
  const ambientArt = useSettings((s) => s.ambientArt);
  const ambientAfter = useSettings((s) => s.ambientAfterMin);
  const set = useSettings((s) => s.set);
  return (
    <Rows>
      <div className="ch-block">
        <Slider label="Crossfade between looks" value={transitionMs} min={0} max={3000} step={100} display={transitionMs ? `${(transitionMs / 1000).toFixed(1)} s` : 'Cut'} onChange={(v) => setLight('transitionMs', v)} />
      </div>
      <Row label="Desk art" hint={`A calm scene on the Peak after ${ambientAfter} idle minutes. Move the mouse to wake.`}>
        <Switch label="Ambient desk art" checked={ambientArt} onChange={(v) => set('ambientArt', v)} />
      </Row>
      {ambientArt && (
        <div className="ch-block">
          <Slider label="Idle time" value={ambientAfter} min={1} max={30} step={1} display={`${ambientAfter} min`} onChange={(v) => set('ambientAfterMin', v)} />
          <div className="mt-4 flex flex-wrap gap-3" role="radiogroup" aria-label="Desk art scene">
            {AMBIENT_PRESETS.map((id) => {
              const p = BUILT_IN_PRESETS.find((x) => x.id === id);
              if (!p) return null;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={id === ambientPresetId}
                  {...previewHandlers('preset', id)}
                  onClick={() => setLight('ambientPresetId', id)}
                  className="preset-tile no-drag w-[92px]"
                >
                  <PresetOrb preset={p} size={44} />
                  <span className="preset-tile-name">{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Rows>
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
    <Rows>
      <Row label="Sound pack" hint={pack === 'custom' ? 'Pick a file for each moment below.' : undefined}>
        <GwSegmented<SoundPack>
          label="Sound pack"
          value={pack}
          onChange={(v) => set('soundPack', v)}
          options={[
            { value: 'cyber', label: 'Cyber' },
            { value: 'retro', label: '90s' },
            { value: 'custom', label: 'Mine' },
            { value: 'off', label: 'Off' },
          ]}
        />
      </Row>
      {pack !== 'off' && (
        <div className="ch-block">
          <Slider label="Volume" value={Math.round(volume * 100)} min={0} max={100} display={`${Math.round(volume * 100)}%`} onChange={(v) => set('volume', v / 100)} />
        </div>
      )}
      {pack !== 'off' && (
        <div className="ch-block grid grid-cols-2 gap-x-2">
          {SESSION_EVENTS.map((e) => (
            <SoundChip key={e} e={e} />
          ))}
        </div>
      )}
    </Rows>
  );
}

function Watch() {
  const on = useSettings((s) => s.watchBridge);
  const port = useSettings((s) => s.watchPort);
  const set = useSettings((s) => s.set);
  const status = useBridgeStatus();
  const [draftPort, setDraftPort] = useState(String(port));
  return (
    <>
      <Row
        label="Apple Watch bridge"
        hint={
          on ? (
            status.error ? <span className="text-ember">{status.error}</span> : status.running ? <code className="font-mono text-ink">{status.addresses[0]}</code> : 'Starting…'
          ) : (
            'Streams the session to a watchOS app or Shortcut on your network.'
          )
        }
      >
        <Tip content="A LAN WebSocket that streams JSON: telemetry once a second and haptic cues (tap, double-tap, glide) for a watchOS app or Shortcut. No Watch app ships yet.">
          <Info size={13} className="cursor-help text-ink-faint" />
        </Tip>
        <Switch label="Watch bridge" checked={on} onChange={(v) => set('watchBridge', v)} />
      </Row>
      {on && (
        <Row label="Port">
          <input
            className={`${inputClass} num w-[90px] py-1`}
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
        </Row>
      )}
    </>
  );
}

function Mac() {
  const s = useSettings();
  return (
    <>
      <Rows>
        <Row label="Menu bar" hint="Temperature, battery, heat and stop.">
          <Switch label="Menu bar" checked={s.menuBar} onChange={(v) => s.set('menuBar', v)} />
        </Row>
        <Row label="Global shortcuts" hint="⌘⌥H heat, ⌘⌥B boost, ⌘⌥S swab.">
          <Switch label="Global shortcuts" checked={s.hotkeys} onChange={(v) => s.set('hotkeys', v)} />
        </Row>
        <Row label="Live Dock icon" hint="A pixel Peak that mirrors the lights.">
          <Switch label="Live Dock icon" checked={s.dockIcon} onChange={(v) => s.set('dockIcon', v)} />
        </Row>
        <Row label="Notifications" hint="Ready and done, when the app is behind.">
          <Switch label="Notifications" checked={s.notify} onChange={(v) => s.set('notify', v)} />
        </Row>
        <Row label="Power saver" hint="Calmer animation to save battery.">
          <GwSegmented<typeof s.powerSaver>
            label="Power saver"
            value={s.powerSaver}
            onChange={(v) => s.set('powerSaver', v)}
            options={[
              { value: 'battery', label: 'On battery' },
              { value: 'always', label: 'Always' },
              { value: 'off', label: 'Never' },
            ]}
          />
        </Row>
        <Watch />
      </Rows>
      {!desktop.available && <Note>Menu bar, shortcuts and Dock work in the Mac app, not in a browser preview.</Note>}
    </>
  );
}

/** Plays the startup intro again over the app, and the small print. */
function Startup() {
  const replay = useIntro((s) => s.replay);
  return (
    <>
      <div className="chapter-actions !mt-0">
        <BracketButton onClick={() => replay('setup')}>Replay setup</BracketButton>
        <BracketButton onClick={() => replay('splash')}>Welcome</BracketButton>
      </div>
      <p className="ch-note">Not possible on the Peak Pro: button macros (it does not report presses), custom haptic patterns, and live power, duty or coil resistance.</p>
      {/* The font's licence (CC BY-ND 3.0) asks for this credit. */}
      <p className="ch-note !mt-2">Display font: Code by Janos (FontStruct), CC BY-ND 3.0.</p>
    </>
  );
}

const CHAPTERS: Chapter[] = [
  { id: 'peak', rail: 'Your Peak', word: 'PEAK', eyebrow: 'Name, units and care', title: ['Your', 'Peak'], body: <YourPeak /> },
  { id: 'rig', rail: 'Rig', word: 'RIG', eyebrow: 'What it looks like', title: ['The rig'], hint: 'Colourway, glass and atomizer, for the photo on the Device tab and the Dock icon.', body: <Rig /> },
  { id: 'battery', rail: 'Battery', word: 'BATTERY', eyebrow: 'Charging habits', title: ['Battery'], body: <Battery /> },
  { id: 'look', rail: 'Look', word: 'LOOK', eyebrow: 'Colour and background', title: ['The look'], body: <Look /> },
  { id: 'lights', rail: 'Lights', word: 'LIGHTS', eyebrow: 'Fades and desk art', title: ['Lights'], hint: 'What plays on the Peak lives in Lighting Studio. These shape how it changes and rests.', body: <Lights /> },
  { id: 'sound', rail: 'Sound', word: 'SOUND', eyebrow: 'Session cues', title: ['Sound'], body: <Sounds /> },
  { id: 'mac', rail: 'Mac', word: 'MAC', eyebrow: 'Menu bar, Dock and Watch', title: ['On your', 'Mac'], body: <Mac /> },
  { id: 'firmware', rail: 'Firmware', word: 'FIRMWARE', eyebrow: 'Device care', title: ['Puffco', 'firmware'], hint: 'Puffco Connect checks for updates and installs the official firmware over Bluetooth. grey.wire never supplies firmware itself.', body: <FirmwarePanel /> },
  { id: 'startup', rail: 'Startup', word: 'STARTUP', eyebrow: 'Intro and about', title: ['Startup'], hint: 'Play the setup or the welcome again over the app.', body: <Startup /> },
];

let lastChapter = CHAPTERS[0]!.id;

/** Settings: one calm topic at a time, moved through like the setup's steps. */
export function SettingsTab() {
  const [at, setAt] = useState(lastChapter);
  return (
    <Chapters
      label="Settings"
      chapters={CHAPTERS}
      value={at}
      onChange={(id) => {
        lastChapter = id;
        setAt(id);
      }}
      className="chapters-centered mx-auto max-w-[1500px]"
    />
  );
}
