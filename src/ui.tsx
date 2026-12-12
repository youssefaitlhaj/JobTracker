import { useEffect, useId, useState, type ReactNode } from 'react';
import type { Stage } from './lib/domain';

/** CSS variables, so stage colors switch with the theme. */
export const STAGE_COLOR: Record<Stage, string> = {
  Saved: 'var(--st-saved)', Applied: 'var(--st-applied)', Screening: 'var(--st-screening)', Interview: 'var(--st-interview)',
  Offer: 'var(--st-offer)', Rejected: 'var(--st-rejected)', Ghosted: 'var(--st-ghosted)',
};

/** Hash routes: #/, #/job/<id>, #/add, #/edit/<id>, #/stats, #/settings, #/board */
export function useRoute(): string[] {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const f = () => { setHash(location.hash); window.scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean);
}
export const go = (path: string) => { location.hash = path; };

export const monogram = (name: string) =>
  name.split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';

export function ago(iso: string | null, now = Date.now()): string {
  if (!iso) return '';
  const d = Math.floor((now - Date.parse(iso)) / 864e5);
  if (d < 1) return 'today';
  if (d < 7) return `${d}d`;
  if (d < 60) return `${Math.floor(d / 7)}w`;
  return `${Math.floor(d / 30)}mo`;
}

export const fmtDate = (t: number | string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Date(t).toLocaleDateString('en-GB', opts);
export const fmtTime = (t: number | string) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** yyyy-mm-dd in local time, for <input type="date">. */
export const toDateInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
};

const svg = (d: ReactNode, size = 22) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
export const Icon = {
  home: () => svg(<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />),
  plus: () => svg(<path d="M12 5v14M5 12h14" />, 18),
  stats: () => svg(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />),
  settings: () => svg(<><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></>),
  board: () => svg(<><rect x="3" y="4" width="5" height="16" rx="1" /><rect x="10" y="4" width="5" height="11" rx="1" /><rect x="17" y="4" width="4" height="7" rx="1" /></>),
  search: () => svg(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>, 18),
  back: () => svg(<path d="m15 18-6-6 6-6" />, 20),
  calendar: () => svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>, 18),
  nudge: () => svg(<><path d="M4 12a8 8 0 1 0 2.3-5.6" /><path d="M4 4v4h4" /></>, 18),
  mail: () => svg(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>, 18),
  bell: () => svg(<><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></>, 18),
  share: () => svg(<><path d="M12 3v12M8 7l4-4 4 4" /><path d="M6 11H5v10h14V11h-1" /></>, 24),
  check: () => svg(<path d="m5 12 5 5 9-10" />, 16),
};

/** Text input with a themed suggestion list (the native <datalist> popup can't be styled). */
export function Combo({ value, onChange, options, placeholder, className }: {
  value: string; onChange: (v: string) => void; options: string[]; placeholder?: string; className?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const q = value.trim().toLowerCase();
  const matches = options.filter((o) => o.toLowerCase().includes(q) && o !== value).slice(0, 8);
  const shown = open && matches.length > 0;
  const pick = (o: string) => { onChange(o); setOpen(false); setActive(-1); };

  return (
    <div className="combo">
      <input className={className} value={value} placeholder={placeholder} autoComplete="off"
        role="combobox" aria-expanded={shown} aria-controls={id} aria-autocomplete="list"
        aria-activedescendant={shown && active >= 0 ? `${id}-${active}` : undefined}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setActive((a) => (matches.length ? (a + step + matches.length) % matches.length : -1));
          } else if (e.key === 'Enter' && shown && active >= 0) {
            e.preventDefault();
            pick(matches[active]);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }} />
      {shown && (
        <ul className="combo-list" role="listbox" id={id}>
          {matches.map((o, i) => (
            // mousedown, not click: keeps focus in the input so blur doesn't close the list first
            <li key={o} id={`${id}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }}>{o}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
