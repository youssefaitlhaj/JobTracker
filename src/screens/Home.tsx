import { useState } from 'react';
import type { Ctx } from '../App';
import { patchJob } from '../data';
import { CLOSED, DAY, logActivity, moveStage, nextFollowUp, STAGES, todayItems, type Job, type Stage, type TodayItem } from '../lib/domain';
import { ago, fmtDate, fmtTime, Icon, monogram, STAGE_COLOR } from '../ui';

const ORDER: Stage[] = ['Offer', 'Interview', 'Screening', 'Applied', 'Saved', 'Rejected', 'Ghosted'];
type Filter = 'All' | Stage | 'Closed';

export default function Home({ ctx }: { ctx: Ctx }) {
  const { jobs, settings, user } = ctx;
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('All');
  const now = Date.now();
  const today = todayItems(jobs, settings, now);
  const dueIds = new Set(today.filter((t) => t.kind === 'followup').map((t) => t.job.id));

  const needle = q.trim().toLowerCase();
  const shown = jobs.filter((j) =>
    (filter === 'All' || j.stage === filter || (filter === 'Closed' && CLOSED.includes(j.stage))) &&
    (!needle || `${j.company} ${j.role} ${j.location}`.toLowerCase().includes(needle)));
  const groups = ORDER.map((stage) => ({
    stage,
    jobs: shown.filter((j) => j.stage === stage).sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt)),
  })).filter((g) => g.jobs.length);
  const active = jobs.filter((j) => !CLOSED.includes(j.stage)).length;
  const filters: Filter[] = ['All', ...STAGES.filter((s) => !CLOSED.includes(s)), 'Closed'];

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">{fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="title">Today</h1>
        </div>
        <a href="#/settings" aria-label="Settings and account" className="mono" style={{ borderRadius: 20, width: 40, height: 40, background: 'var(--accent-tint)', color: 'var(--accent)' }}>
          {monogram(user.displayName ?? user.email ?? '?').slice(0, 1)}
        </a>
      </header>

      <label className="search">
        <Icon.search />
        <span className="sr-only">Search applications</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company or role" />
      </label>

      {jobs.length === 0 ? (
        <div className="empty">
          <b style={{ color: 'var(--ink)' }}>No applications yet</b>
          Paste a job link and JobTracker fills in the details.
          <a className="btn primary" href="#/add">Add your first job</a>
        </div>
      ) : (
        <>
          {!needle && filter === 'All' && (
            <section className="section">
              <div className="section-head"><h2 className="h2">Needs you today</h2><span className="small muted">{today.length} items</span></div>
              {today.length === 0
                ? <div className="empty">All caught up. Nothing to chase today.</div>
                : today.map((t) => <TodayCard key={`${t.kind}-${t.job.id}-${t.at}`} item={t} ctx={ctx} />)}
            </section>
          )}

          <section className="section">
            <div className="section-head"><h2 className="h2">Applications</h2><span className="small muted">{active} active</span></div>
            <div className="chips" role="group" aria-label="Filter by stage">
              {filters.map((f) => <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}
            </div>
            {groups.map((g) => (
              <div key={g.stage} className="section" style={{ gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 2px 2px' }}>
                  <span className="dot" style={{ background: STAGE_COLOR[g.stage] }} />
                  <span className="small" style={{ fontWeight: 600, color: STAGE_COLOR[g.stage] }}>{g.stage}</span>
                  <span className="small muted">{g.jobs.length}</span>
                </div>
                <div className="card list">
                  {g.jobs.map((j) => <JobRow key={j.id} job={j} due={dueIds.has(j.id)} />)}
                </div>
              </div>
            ))}
            {groups.length === 0 && <div className="empty">No applications match{needle ? ` “${q}”` : ' this filter'}.</div>}
          </section>
        </>
      )}
    </>
  );
}

function JobRow({ job, due }: { job: Job; due: boolean }) {
  return (
    <a className="row" href={`#/job/${job.id}`}>
      <span className="mono">{monogram(job.company)}</span>
      <span className="row-main">
        <span className="row-title">{job.company}</span>
        <span className="row-sub">{[job.role, job.location].filter(Boolean).join(' · ')}</span>
      </span>
      <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3 }}>
        <span className="small muted">{ago(job.lastActivityAt)}</span>
        {due && <span className="badge">Follow up</span>}
      </span>
    </a>
  );
}

function TodayCard({ item, ctx }: { item: TodayItem; ctx: Ctx }) {
  const { job, kind, at } = item;
  const now = Date.now();
  const save = (patch: Partial<Job>) => patchJob(ctx.uid, job.id, patch);
  const snooze = (days: number) => save({ followUpAt: new Date(now + days * DAY).toISOString() });
  const days = Math.round((now - Date.parse(job.lastActivityAt)) / DAY);
  const iv = kind === 'interview' ? job.interviews.find((i) => Date.parse(i.at) === at) : undefined;
  const contact = job.contact.name ? `Contact: ${job.contact.name}.` : 'No contact saved.';

  const view =
    kind === 'interview' ? {
      tag: `Interview · ${fmtDate(at)}, ${fmtTime(at)}`, color: 'var(--accent)', tint: 'var(--accent-tint)', icon: <Icon.calendar />,
      detail: [iv?.type, iv?.notes].filter(Boolean).join(' · ') || job.role,
    } : kind === 'ghost' ? {
      tag: `No reply in ${days} days`, color: 'var(--muted)', tint: 'var(--well)', icon: <Icon.nudge />,
      detail: 'Mark this application as ghosted?',
    } : {
      tag: job.stage === 'Interview' ? 'Check in after your interview' : `Follow up · last update ${days} days ago`,
      color: 'var(--warn)', tint: 'var(--warn-tint)', icon: <Icon.nudge />,
      detail: `${job.role}. ${contact}`,
    };
  // Due date already passed by more than a day: say so, it's easy to miss.
  const late = kind === 'followup' && nextFollowUp(job, ctx.settings, now)! < now - DAY;

  return (
    <div className="card pad section">
      <a href={`#/job/${job.id}`} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span className="mono" style={{ background: view.tint, color: view.color }}>{view.icon}</span>
        <span className="row-main">
          <span style={{ fontSize: 12, fontWeight: 600, color: view.color }}>{view.tag}{late ? ' · overdue' : ''}</span>
          <span className="row-title">{job.company}</span>
          <span className="small muted">{view.detail}</span>
        </span>
      </a>
      <div className="btns">
        {kind === 'interview' && <a className="btn dark" href={`#/job/${job.id}`}>Open prep</a>}
        {kind === 'followup' && <>
          <button className="btn dark" onClick={() => save(logActivity(job, job.contact.name ? `Followed up with ${job.contact.name}` : 'Followed up', now))}>I followed up</button>
          <button className="btn" onClick={() => snooze(3)}>Snooze 3 days</button>
        </>}
        {kind === 'ghost' && <>
          <button className="btn dark" onClick={() => save(moveStage(job, 'Ghosted', now))}>Mark ghosted</button>
          <button className="btn" onClick={() => snooze(ctx.settings.appliedDays)}>Keep waiting</button>
        </>}
      </div>
    </div>
  );
}
