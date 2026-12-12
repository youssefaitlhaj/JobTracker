import { useState } from 'react';
import type { Ctx } from '../App';
import { saveSettings } from '../data';
import { enablePush, logOut } from '../firebase';
import { salaryText, type Job, type Settings } from '../lib/domain';
import { useTheme, type ThemePref } from '../theme';

const RULES: [keyof Settings, string, string, number, number][] = [
  ['appliedDays', 'After applying', 'Nudge if no reply', 1, 30],
  ['interviewDays', 'After an interview', 'Check in on next steps', 1, 14],
  ['ghostDays', 'Suggest “Ghosted”', 'After this much silence', 7, 60],
];

export default function SettingsScreen({ ctx }: { ctx: Ctx }) {
  const { settings, uid, user } = ctx;
  const [pushError, setPushError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (patch: Partial<Settings>) => saveSettings(uid, { ...settings, ...patch });
  const pushOn = settings.push && ctx.pushOn;
  const [theme, setTheme] = useTheme();

  async function togglePush() {
    setPushError('');
    if (pushOn) return update({ push: false });
    setBusy(true);
    try { await enablePush(uid); await update({ push: true }); } catch (e) { setPushError(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  }

  return (
    <>
      <h1 className="title">Settings</h1>

      <section className="card pad" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {user.photoURL
          ? <img src={user.photoURL} alt="" width="44" height="44" style={{ borderRadius: 22 }} referrerPolicy="no-referrer" />
          : <span className="mono" style={{ width: 44, height: 44, borderRadius: 22 }}>{(user.displayName ?? '?')[0]}</span>}
        <span className="row-main">
          <span className="row-title">{user.displayName ?? 'Your account'}</span>
          <span className="row-sub">{user.email} · signed in with Google</span>
        </span>
      </section>

      <section className="section">
        <h2 className="label">Appearance</h2>
        <div className="segmented" role="group" aria-label="Theme">
          {(['system', 'light', 'dark'] as ThemePref[]).map((t) => (
            <button key={t} aria-pressed={theme === t} onClick={() => setTheme(t)}>{t === 'system' ? 'Automatic' : t === 'light' ? 'Light' : 'Dark'}</button>
          ))}
        </div>
        <p className="small muted">Automatic follows your phone or computer. Saved on this device.</p>
      </section>

      <section className="section">
        <h2 className="label">Follow-up reminders</h2>
        <div className="card list">
          {RULES.map(([k, label, hint, min, max]) => {
            const v = settings[k] as number;
            return (
              <div key={k} className="row">
                <span className="row-main"><span style={{ fontSize: 15 }}>{label}</span><span className="small muted">{hint}</span></span>
                <div className="stepper">
                  <button aria-label={`${label}: one day fewer`} disabled={v <= min} onClick={() => update({ [k]: v - 1 })}>−</button>
                  <span aria-live="polite">{v} d</span>
                  <button aria-label={`${label}: one day more`} disabled={v >= max} onClick={() => update({ [k]: v + 1 })}>+</button>
                </div>
              </div>
            );
          })}
        </div>
        <p className="small muted">You can still set a custom date on any single job.</p>
      </section>

      <section className="section">
        <h2 className="label">Notifications</h2>
        <div className="card row">
          <span className="row-main">
            <span style={{ fontSize: 15 }}>Daily push reminder</span>
            <span className="small muted">Once a morning, only when something needs you</span>
          </span>
          <button className="switch" role="switch" aria-checked={pushOn} aria-label="Daily push reminder" disabled={busy} onClick={togglePush} />
        </div>
        {pushError && <p className="error" role="alert">{pushError}</p>}
      </section>

      <section className="section">
        <h2 className="label">Your data</h2>
        <div className="card list">
          <button className="row" style={{ width: '100%', border: 0, background: 'none', fontSize: 15 }} onClick={() => download('jobtracker.csv', toCsv(ctx.jobs), 'text/csv')}>
            <span className="row-main" style={{ textAlign: 'left' }}>Export as CSV (spreadsheet)</span><span className="small muted">{ctx.jobs.length} jobs</span>
          </button>
          <button className="row" style={{ width: '100%', border: 0, background: 'none', fontSize: 15 }} onClick={() => download('jobtracker-backup.json', JSON.stringify(ctx.jobs, null, 2), 'application/json')}>
            <span className="row-main" style={{ textAlign: 'left' }}>Export full backup (JSON)</span><span className="small muted">includes notes</span>
          </button>
        </div>
      </section>

      <button className="btn big danger" onClick={() => { localStorage.removeItem('onboarded'); logOut(); }}>Sign out</button>
    </>
  );
}

function toCsv(jobs: Job[]): string {
  const cols: [string, (j: Job) => string][] = [
    ['Company', (j) => j.company], ['Role', (j) => j.role], ['Stage', (j) => j.stage],
    ['Applied', (j) => j.appliedAt?.slice(0, 10) ?? ''], ['Last update', (j) => j.lastActivityAt.slice(0, 10)],
    ['Location', (j) => j.location], ['Salary', (j) => salaryText(j)], ['CV', (j) => j.cv],
    ['Contact', (j) => j.contact.name], ['Contact email', (j) => j.contact.email], ['Link', (j) => j.url], ['Notes', (j) => j.notes],
  ];
  // Quote every cell; prefix formula-like values so spreadsheets don't execute them.
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  return [cols.map(([h]) => cell(h)).join(','), ...jobs.map((j) => cols.map(([, f]) => cell(f(j))).join(','))].join('\r\n');
}

function download(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
