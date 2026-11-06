import { Command, CornerDownLeft } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useIntro } from '../../intro/useIntro';
import { BUILT_IN_PRESETS } from '../../lighting/presets';
import { useLighting } from '../../store/useLighting';
import { profileColor, useSessionPlan } from '../../store/useSessionPlan';
import { usePuffcoStore } from '../../store/usePuffcoStore';
import { TABS, type TabId } from './Header';

interface Action {
  id: string;
  label: string;
  group: string;
  hint?: string;
  dot?: string;
  run: () => void;
}

function isTyping(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/** The actions the palette and keyboard shortcuts share. */
function useActions(setTab: (t: TabId) => void): Action[] {
  const profiles = usePuffcoStore((s) => s.telemetry?.profiles ?? null);
  const live = usePuffcoStore((s) => s.session !== null);
  return useMemo(() => {
    const P = usePuffcoStore.getState;
    const list: Action[] = [];
    (profiles ?? []).forEach((p, i) =>
      list.push({ id: `heat-${i}`, group: 'Heat', label: `Heat ${p.name}`, hint: `${Math.round(p.tempF)}°F`, dot: profileColor(i), run: () => void P().runProfile(i) }),
    );
    if (live) {
      list.push({ id: 'stop', group: 'Heat', label: 'Stop heating', hint: 'Space', run: () => void P().stopSession() });
      list.push({ id: 'boost', group: 'Heat', label: 'Boost', hint: 'B', run: () => void P().boost() });
    }
    list.push({ id: 'swab', group: 'Heat', label: 'Warm to swab', hint: 'W', run: () => void P().warmSwab() });
    TABS.forEach((t, i) => list.push({ id: `tab-${t.id}`, group: 'Go to', label: t.label, hint: String(i + 1), run: () => setTab(t.id) }));
    BUILT_IN_PRESETS.forEach((p) =>
      list.push({
        id: `preset-${p.id}`,
        group: 'Lights',
        label: p.name,
        dot: p.swatch[0],
        run: () => {
          const L = useLighting.getState();
          L.set('presetId', p.id);
          L.set('source', 'preset');
        },
      }),
    );
    list.push({ id: 'lights-off', group: 'Lights', label: 'Lights off', run: () => useLighting.getState().set('source', 'off') });
    list.push({ id: 'connect', group: 'App', label: 'Connect to my Peak', run: () => void P().connect() });
    list.push({ id: 'replay-setup', group: 'App', label: 'Replay setup and intro', run: () => useIntro.getState().replay('setup') });
    list.push({ id: 'replay-welcome', group: 'App', label: 'Preview welcome screen', run: () => useIntro.getState().replay('splash') });
    return list;
  }, [profiles, live, setTab]);
}

/** ⌘K palette plus single-key shortcuts: 1–4 tabs, Space heat/stop, B boost, W swab. */
export function CommandPalette({ setTab }: { setTab: (t: TabId) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const actions = useActions(setTab);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? actions.filter((a) => `${a.group} ${a.label}`.toLowerCase().includes(needle)) : actions;
  }, [actions, q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
        return;
      }
      if (open || isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const P = usePuffcoStore.getState();
      if (e.key >= '1' && e.key <= '4') setTab(TABS[Number(e.key) - 1]!.id);
      else if (e.key === ' ') {
        // Space on a focused control should still press that control; tabs are the exception.
        const el = e.target as HTMLElement;
        if (el.closest('button, [role="switch"], [role="slider"], [role="radio"], [role="option"], a') && el.getAttribute('role') !== 'tab') return;
        e.preventDefault();
        if (P.session) void P.stopSession();
        else void P.runProfile(useSessionPlan.getState().favoriteSlot);
      } else if (e.key === 'b' && P.session) void P.boost();
      else if (e.key === 'w') void P.warmSwab();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setTab]);

  useEffect(() => {
    if (open) {
      setQ('');
      setSel(0);
    }
  }, [open]);
  useEffect(() => setSel(0), [q]);

  if (!open) return null;

  const run = (a: Action | undefined) => {
    if (!a) return;
    setOpen(false);
    a.run();
  };

  let lastGroup = '';
  return (
    <div className="no-drag fixed inset-0 z-40 flex items-start justify-center bg-black/50 pt-[14vh]" onMouseDown={() => setOpen(false)}>
      <div
        role="dialog"
        aria-label="Command palette"
        className="glass w-[520px] overflow-hidden rounded-2xl shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
          else if (e.key === 'ArrowDown') (e.preventDefault(), setSel((s) => Math.min(s + 1, shown.length - 1)));
          else if (e.key === 'ArrowUp') (e.preventDefault(), setSel((s) => Math.max(s - 1, 0)));
          else if (e.key === 'Enter') run(shown[sel]);
        }}
      >
        <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
          <Command size={15} className="text-ink-dim" />
          <input
            ref={input}
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Heat a profile, switch tabs, pick a light…"
            aria-label="Search actions"
            className="flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-faint"
          />
        </div>
        <ul className="max-h-[52vh] overflow-y-auto p-1.5" role="listbox">
          {shown.length === 0 && <li className="px-3 py-3 text-[13px] text-ink-dim">Nothing matches.</li>}
          {shown.map((a, i) => {
            const header = a.group !== lastGroup ? a.group : null;
            lastGroup = a.group;
            return (
              <li key={a.id}>
                {header && <div className="px-3 pt-2 pb-1 text-[10.5px] tracking-[0.14em] text-ink-faint uppercase">{header}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === sel}
                  onMouseEnter={() => setSel(i)}
                  onClick={() => run(a)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px] ${i === sel ? 'bg-white/[0.09] text-ink' : 'text-ink-dim'}`}
                >
                  {a.dot ? <span className="h-2.5 w-2.5 rounded-full" style={{ background: a.dot }} /> : <span className="w-2.5" />}
                  <span className="flex-1">{a.label}</span>
                  {a.hint && <span className="text-[11px] text-ink-faint">{a.hint}</span>}
                  {i === sel && <CornerDownLeft size={12} className="text-ink-faint" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
