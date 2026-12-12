import { useState } from 'react';
import type { Ctx } from '../App';
import { createJob, patchJob } from '../data';
import { blankJob, SALARY_PERIODS, type Contact, type Job, type Stage } from '../lib/domain';
import type { JobInfo } from '../lib/jobpage';
import { Combo, fmtDate, go, Icon, toDateInput } from '../ui';

type Text = 'company' | 'role' | 'location' | 'salary' | 'url' | 'cv' | 'notes';
const PERIOD_LABEL = { hour: 'Hour', month: 'Month', year: 'Year' } as const;

/** Add a new job (no `job`) or edit an existing one. */
export default function JobForm({ ctx, job }: { ctx: Ctx; job?: Job }) {
  const [draft, setDraft] = useState<Job>(() => job ?? { id: '', ...blankJob(Date.now()) });
  const [applied, setApplied] = useState(toDateInput(draft.appliedAt ?? new Date().toISOString()));
  const [filled, setFilled] = useState<Set<string>>(new Set());
  const [state, setState] = useState<{ busy?: boolean; error?: string; ok?: string }>({});
  const set = (k: Text, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const setContact = (k: keyof Contact, v: string) => setDraft((d) => ({ ...d, contact: { ...d.contact, [k]: v } }));
  const cvs = [...new Set(ctx.jobs.map((j) => j.cv).filter(Boolean))];
  const isNew = !job;

  async function autofill() {
    if (!/^https?:\/\//i.test(draft.url.trim())) return setState({ error: 'Paste a full link starting with https://' });
    setState({ busy: true });
    try {
      const res = await fetch('/api/autofill', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${await ctx.user.getIdToken()}` },
        body: JSON.stringify({ url: draft.url.trim() }),
      });
      if (res.status === 404) throw new Error('Autofill runs on the deployed site (or `vercel dev`), not plain `vite`.');
      const data = (await res.json()) as JobInfo & { error?: string };
      if (!res.ok) throw new Error(data.error || `Autofill failed (${res.status})`);
      const got = (['company', 'role', 'location', 'salary'] as const).filter((k) => data[k]);
      if (!got.length) throw new Error('Could not read details from that page. Fill them in below.');
      setDraft((d) => ({ ...d, ...Object.fromEntries(got.map((k) => [k, data[k]])), salaryPeriod: data.salaryPeriod || d.salaryPeriod }));
      setFilled(new Set(got));
      setState({ ok: `Filled ${got.length} field${got.length > 1 ? 's' : ''} from the posting. Check them before saving.` });
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : String(e) });
    }
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    const appliedAt = draft.stage === 'Saved' ? null : new Date(`${applied}T12:00`).toISOString();
    const fields = {
      company: draft.company.trim(), role: draft.role.trim(), url: draft.url.trim(), location: draft.location.trim(),
      salary: draft.salary.trim(), salaryPeriod: draft.salaryPeriod, cv: draft.cv.trim(), notes: draft.notes.trim(), contact: draft.contact,
    };
    if (job) {
      patchJob(ctx.uid, job.id, { ...fields, appliedAt: job.stage === 'Saved' ? job.appliedAt : appliedAt });
      return go(`/job/${job.id}`);
    }
    const now = new Date().toISOString();
    const stage: Stage = draft.stage;
    const at = appliedAt ?? now;
    const id = createJob(ctx.uid, {
      ...blankJob(Date.now()), ...fields, stage, appliedAt,
      stageDates: { [stage]: at },
      activity: [{ at, text: stage === 'Saved' ? 'Saved for later' : 'Applied', stage }],
      lastActivityAt: at,
    });
    go(`/job/${id}`);
  }

  const edit = (k: Text, v: string) => { set(k, v); setFilled((f) => { const n = new Set(f); n.delete(k); return n; }); };
  const field = (k: Text, label: string, placeholder: string, required = false) => (
    <label className="field">
      <span>{label}</span>
      <input className={filled.has(k) ? 'filled' : undefined} value={draft[k]} required={required} placeholder={placeholder}
        onChange={(e) => edit(k, e.target.value)} />
    </label>
  );
  const nudgeOn = Date.parse(`${applied}T12:00`) + ctx.settings.appliedDays * 864e5;

  return (
    <form onSubmit={save} className="section" style={{ gap: 18 }}>
      <div className="bar">
        <a className="link-btn" href={job ? `#/job/${job.id}` : '#/'}>Cancel</a>
        <h1 style={{ fontSize: 16, fontWeight: 600 }}>{isNew ? 'New application' : 'Edit application'}</h1>
        <button className="link-btn" style={{ fontWeight: 600 }}>Save</button>
      </div>

      <div className="form-grid">
        <div className="col">
          <section className="card pad section">
            <label htmlFor="url" style={{ fontSize: 14, fontWeight: 600 }}>{isNew ? 'Paste the job link' : 'Job link'}</label>
            <div className="url-row">
              <input id="url" type="url" inputMode="url" value={draft.url} onChange={(e) => set('url', e.target.value)} placeholder="https://…" />
              <button type="button" className="btn primary" onClick={autofill} disabled={state.busy || !draft.url.trim()}>{state.busy ? 'Reading…' : 'Autofill'}</button>
            </div>
            {state.error && <p className="error" role="alert">{state.error}</p>}
            {state.ok && <p className="success" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Icon.check />{state.ok}</p>}
            {!state.error && !state.ok && <p className="small muted">Works with most job boards and company career pages.</p>}
          </section>

          <section className="card form list">
            {field('company', 'Company', 'Acme Inc.', true)}
            {field('role', 'Role', 'Frontend Engineer', true)}
            {field('location', 'Location', 'Remote, hybrid, city')}
            {/* div, not label: the period buttons must not become part of the input's name */}
            <div className="field salary">
              <label htmlFor="salary">Salary</label>
              <input id="salary" className={filled.has('salary') ? 'filled' : undefined} value={draft.salary} placeholder="e.g. €55k – €65k"
                onChange={(e) => edit('salary', e.target.value)} />
              <span className="segmented mini" role="group" aria-label="Salary per">
                {SALARY_PERIODS.map((p) => (
                  <button type="button" key={p} aria-pressed={draft.salaryPeriod === p} onClick={() => setDraft((d) => ({ ...d, salaryPeriod: p }))}>{PERIOD_LABEL[p]}</button>
                ))}
              </span>
            </div>
          </section>

          {isNew && (
            <section className="section">
              <span className="label">Stage</span>
              <div className="segmented" role="group" aria-label="Stage">
                {(['Applied', 'Saved'] as Stage[]).map((s) => (
                  <button type="button" key={s} aria-pressed={draft.stage === s} onClick={() => setDraft((d) => ({ ...d, stage: s }))}>
                    {s === 'Saved' ? 'Saved, not applied' : 'Applied'}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="card form list">
            {draft.stage !== 'Saved' && (
              <label className="field"><span>Applied on</span>
                <input type="date" required value={applied} max={toDateInput(new Date().toISOString())} onChange={(e) => setApplied(e.target.value)} />
              </label>
            )}
            <label className="field">
              <span>CV sent</span>
              <Combo value={draft.cv} onChange={(v) => set('cv', v)} options={cvs} placeholder="e.g. Frontend CV v3" />
            </label>
          </section>
        </div>

        <div className="col">
          <section className="section">
            <span className="label">Contact (optional)</span>
            <div className="card form list">
              <label className="field"><span>Name</span><input value={draft.contact.name} onChange={(e) => setContact('name', e.target.value)} placeholder="Recruiter or hiring manager" /></label>
              <label className="field"><span>Title</span><input value={draft.contact.title} onChange={(e) => setContact('title', e.target.value)} placeholder="Talent Partner" /></label>
              <label className="field"><span>Email</span><input type="email" value={draft.contact.email} onChange={(e) => setContact('email', e.target.value)} placeholder="name@company.com" /></label>
              <label className="field"><span>LinkedIn</span><input type="url" value={draft.contact.linkedin} onChange={(e) => setContact('linkedin', e.target.value)} placeholder="https://linkedin.com/in/…" /></label>
            </div>
          </section>

          <section className="section">
            <label className="label" htmlFor="notes">Notes</label>
            <textarea id="notes" className="note" value={draft.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Why this role, who referred you, anything to remember…" />
          </section>

          {isNew && (
            <p className="small muted" style={{ display: 'flex', gap: 10, lineHeight: 1.45 }}>
              <Icon.bell />
              {draft.stage === 'Saved'
                ? 'Saved jobs get no follow-up reminders until you mark them as Applied.'
                : `You’ll be reminded to follow up on ${fmtDate(nudgeOn)} if nothing changes.`}
            </p>
          )}
          <button className="btn big primary">{isNew ? 'Save application' : 'Save changes'}</button>
        </div>
      </div>
    </form>
  );
}
