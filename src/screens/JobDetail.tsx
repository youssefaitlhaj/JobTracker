import { useState } from 'react';
import type { Ctx } from '../App';
import { patchJob, removeJob } from '../data';
import { DAY, endOfDay, logActivity, moveStage, nextFollowUp, salaryText, STAGES, type Interview, type Job } from '../lib/domain';
import { fmtDate, fmtTime, go, Icon, monogram, STAGE_COLOR, toDateInput } from '../ui';

const INTERVIEW_TYPES = ['Phone screen', 'Technical', 'Behavioral', 'Onsite', 'Final', 'Other'];
const EARLY = ['Saved', 'Applied', 'Screening'];

/** Only http(s) links are rendered, so a pasted "javascript:" URL can't run. */
export const safeUrl = (u: string) => (/^https?:\/\//i.test(u.trim()) ? u.trim() : '');

export default function JobDetail({ ctx, job }: { ctx: Ctx; job: Job }) {
  const save = (patch: Partial<Job>) => patchJob(ctx.uid, job.id, patch);
  const now = Date.now();
  const due = nextFollowUp(job, ctx.settings, now);
  const [log, setLog] = useState('');
  const [adding, setAdding] = useState(false);
  const url = safeUrl(job.url);
  const linkedin = safeUrl(job.contact.linkedin);
  const facts: [string, string][] = [
    ['Applied', job.appliedAt ? fmtDate(job.appliedAt, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not yet'],
    ['Salary', salaryText(job) || '—'], ['Location', job.location || '—'], ['CV sent', job.cv || '—'],
  ];

  function setFollowUp(value: string) {
    if (!value) return save({ followUpAt: null });
    save({ followUpAt: new Date(`${value}T09:00`).toISOString() });
  }

  return (
    <>
      <div className="bar">
        <a className="link-btn" href="#/" onClick={(e) => { if (history.length > 1) { e.preventDefault(); history.back(); } }}><Icon.back />Back</a>
        <a className="link-btn" href={`#/edit/${job.id}`}>Edit</a>
      </div>

      <header style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <span className="mono lg">{monogram(job.company)}</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em' }}>{job.company}</h1>
          <span style={{ fontSize: 15, color: 'var(--ink-2)' }}>{job.role}</span>
          {url && <a href={url} target="_blank" rel="noopener noreferrer" className="small" style={{ color: 'var(--accent-ink)', fontWeight: 500 }}>View job posting ↗</a>}
        </div>
      </header>

      <div className="detail-grid">
        <div className="col">
          <section className="section" aria-label="Stage">
            <span className="label">Stage</span>
            <div className="stage-grid">
              {STAGES.map((s) => {
                const on = s === job.stage;
                return (
                  <button key={s} className="stage-btn" aria-pressed={on}
                    style={on ? { background: STAGE_COLOR[s], borderColor: STAGE_COLOR[s] } : undefined}
                    onClick={() => !on && save(moveStage(job, s, now))}>{s}</button>
                );
              })}
            </div>
          </section>

          {due !== null && due <= endOfDay(now) && (
            <section className="nudge">
              <div className="section" style={{ gap: 2 }}>
                <strong>Follow up today</strong>
                <span className="small">
                  No update since {fmtDate(job.lastActivityAt)}.{job.contact.name ? ` A short note to ${job.contact.name} usually gets a status update.` : ''}
                </span>
              </div>
              <div className="btns">
                <button className="btn dark" onClick={() => save(logActivity(job, job.contact.name ? `Followed up with ${job.contact.name}` : 'Followed up', now))}>I followed up</button>
                <button className="btn" onClick={() => save({ followUpAt: new Date(now + 3 * DAY).toISOString() })}>Snooze 3 days</button>
              </div>
            </section>
          )}
          {due !== null && due > endOfDay(now) && (
            <label className="card row" style={{ minHeight: 52 }}>
              <span className="muted"><Icon.bell /></span>
              <span className="row-main" style={{ fontSize: 14 }}>Next nudge</span>
              <input type="date" value={toDateInput(new Date(due).toISOString())} min={toDateInput(new Date(now + DAY).toISOString())}
                onChange={(e) => setFollowUp(e.target.value)} style={{ border: 0, background: 'transparent', color: 'var(--accent-ink)', fontWeight: 500 }} />
            </label>
          )}

          <section className="card facts">
            {facts.map(([k, v]) => <div key={k}><span className="small muted">{k}</span><span>{v}</span></div>)}
          </section>

          <section className="section">
            <h2 className="label">Interviews</h2>
            {job.interviews.length > 0 && (
              <div className="card list">
                {[...job.interviews].sort((a, b) => a.at.localeCompare(b.at)).map((iv) => (
                  <div key={iv.at + iv.type} className="row">
                    <span className="mono tint-accent"><Icon.calendar /></span>
                    <span className="row-main">
                      <span className="row-title">{iv.type} · {fmtDate(iv.at)}, {fmtTime(iv.at)}</span>
                      {iv.notes && <span className="small muted" style={{ whiteSpace: 'pre-wrap' }}>{iv.notes}</span>}
                    </span>
                    <button className="link-btn" style={{ color: 'var(--danger)', fontSize: 13 }}
                      onClick={() => save({ interviews: job.interviews.filter((x) => x !== iv) })}>Remove</button>
                  </div>
                ))}
              </div>
            )}
            {adding
              ? <AddInterview onCancel={() => setAdding(false)} onAdd={(iv) => {
                  // Scheduling an interview moves an earlier-stage job to Interview.
                  const moved = EARLY.includes(job.stage) ? moveStage(job, 'Interview', now) : {};
                  save({ ...moved, interviews: [...job.interviews, iv],
                    ...logActivity({ ...job, ...moved }, `Interview scheduled: ${iv.type}, ${fmtDate(iv.at)}`, now) });
                  setAdding(false);
                }} />
              : <button className="btn dashed" onClick={() => setAdding(true)}>+ Add interview</button>}
          </section>
        </div>

        <div className="col">
          {(job.contact.name || job.contact.email) && (
            <section className="section">
              <h2 className="label">Contact</h2>
              <div className="card row">
                <span className="mono tint-teal" style={{ borderRadius: 18 }}>{monogram(job.contact.name || job.contact.email)}</span>
                <span className="row-main">
                  <span className="row-title">{job.contact.name || job.contact.email}</span>
                  {job.contact.title && <span className="row-sub">{job.contact.title}</span>}
                </span>
                {job.contact.email && <a className="icon-btn" href={`mailto:${encodeURIComponent(job.contact.email)}`} aria-label={`Email ${job.contact.name || job.contact.email}`}><Icon.mail /></a>}
                {linkedin && <a className="icon-btn" href={linkedin} target="_blank" rel="noopener noreferrer" aria-label="Open LinkedIn profile">in</a>}
              </div>
            </section>
          )}

          {job.notes && (
            <section className="section">
              <h2 className="label">Notes</h2>
              <div className="card pad" style={{ fontSize: 14, lineHeight: 1.5, whiteSpace: 'pre-wrap', color: 'var(--ink-2)' }}>{job.notes}</div>
            </section>
          )}

          <section className="section">
            <h2 className="label">Activity</h2>
            <form className="url-row" onSubmit={(e) => { e.preventDefault(); if (log.trim()) { save(logActivity(job, log.trim(), Date.now())); setLog(''); } }}>
              <label className="sr-only" htmlFor="log">Log an update</label>
              <input id="log" value={log} onChange={(e) => setLog(e.target.value)} placeholder="Log an update, e.g. Recruiter replied" style={{ background: 'var(--surface)' }} />
              <button className="btn" disabled={!log.trim()}>Log</button>
            </form>
            <div className="card list timeline">
              {job.activity.map((a, i) => (
                <div key={i} className="row">
                  <span className="dot" style={{ background: a.stage ? STAGE_COLOR[a.stage] : 'var(--ink)' }} />
                  <span className="row-main" style={{ fontSize: 14 }}>{a.text}</span>
                  <span className="small muted">{fmtDate(a.at, { day: 'numeric', month: 'short' })}</span>
                </div>
              ))}
              <div className="row">
                <span className="dot" style={{ background: STAGE_COLOR.Saved }} />
                <span className="row-main" style={{ fontSize: 14 }}>Added to JobTracker</span>
                <span className="small muted">{fmtDate(job.createdAt, { day: 'numeric', month: 'short' })}</span>
              </div>
            </div>
          </section>

          <button className="btn danger" onClick={() => {
            if (confirm(`Delete ${job.company} – ${job.role}? This can't be undone.`)) { removeJob(ctx.uid, job.id); go('/'); }
          }}>Delete application</button>
        </div>
      </div>
    </>
  );
}

function AddInterview({ onAdd, onCancel }: { onAdd: (iv: Interview) => void; onCancel: () => void }) {
  const [at, setAt] = useState('');
  const [type, setType] = useState(INTERVIEW_TYPES[0]);
  const [notes, setNotes] = useState('');
  return (
    <form className="card form list" onSubmit={(e) => { e.preventDefault(); if (at) onAdd({ at: new Date(at).toISOString(), type, notes: notes.trim() }); }}>
      <label className="field"><span>When</span><input type="datetime-local" required value={at} onChange={(e) => setAt(e.target.value)} /></label>
      <div className="field" style={{ alignItems: 'flex-start', paddingTop: 12, paddingBottom: 12 }}>
        <span style={{ paddingTop: 7 }}>Type</span>
        <div className="chip-row" role="group" aria-label="Interview type">
          {INTERVIEW_TYPES.map((t) => <button type="button" key={t} className="chip" aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>)}
        </div>
      </div>
      <label className="field"><span>Prep notes</span><input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Who, what to prepare" /></label>
      <div className="btns pad"><button type="button" className="btn" onClick={onCancel}>Cancel</button><button className="btn primary">Add interview</button></div>
    </form>
  );
}
