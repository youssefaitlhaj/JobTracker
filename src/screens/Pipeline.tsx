import { useState } from 'react';
import type { Ctx } from '../App';
import { patchJob } from '../data';
import { CLOSED, DAY, logActivity, moveStage, nextStep, salaryText, STEP_RANK, type Job, type NextStep, type Stage } from '../lib/domain';
import { ago, fmtDate, fmtTime, go, Icon, monogram, STAGE_COLOR } from '../ui';

const OPEN: Stage[] = ['Saved', 'Applied', 'Screening', 'Interview', 'Offer'];
type Row = { job: Job; step: NextStep };
type View = 'board' | 'list';

function stepText({ job, step }: Row, now: number): string {
  switch (step.kind) {
    case 'due': return job.stage === 'Interview' ? 'Check in today' : 'Follow up today';
    case 'ghost': return `No reply in ${Math.floor((now - step.at!) / DAY)} days`;
    case 'interview': return `Interview ${fmtDate(step.at!)}, ${fmtTime(step.at!)}`;
    case 'offer': return 'Decide on the offer';
    case 'saved': return 'Not applied yet';
    case 'closed': return job.stage === 'Ghosted' ? 'No reply' : 'Rejected';
    case 'wait': {
      if (step.at === null) return 'Waiting';
      const d = Math.ceil((step.at - now) / DAY);
      return d <= 1 ? 'Nudge tomorrow' : `Nudge in ${d} days`;
    }
  }
}
const tone = (k: NextStep['kind']) => (k === 'due' || k === 'ghost' ? 'due' : k === 'interview' || k === 'offer' ? 'soon' : '');

/** One quick action per next step, so the list can be worked through without opening each job. */
function action(ctx: Ctx, { job, step }: Row): { label: string; run: () => void } | null {
  const save = (p: Partial<Job>) => patchJob(ctx.uid, job.id, p);
  const now = Date.now();
  if (step.kind === 'due') return { label: 'I followed up', run: () => save(logActivity(job, job.contact.name ? `Followed up with ${job.contact.name}` : 'Followed up', now)) };
  if (step.kind === 'ghost') return { label: 'Mark ghosted', run: () => save(moveStage(job, 'Ghosted', now)) };
  if (step.kind === 'saved') return { label: 'Mark applied', run: () => save(moveStage(job, 'Applied', now)) };
  if (step.kind === 'interview') return { label: 'Open prep', run: () => go(`/job/${job.id}`) };
  return null;
}

export default function Pipeline({ ctx }: { ctx: Ctx }) {
  const now = Date.now();
  const [q, setQ] = useState('');
  const [view, setView] = useState<View>(() => (localStorage.getItem('pipelineView') === 'list' ? 'list' : 'board'));
  const pick = (v: View) => { setView(v); localStorage.setItem('pipelineView', v); };
  const needle = q.trim().toLowerCase();
  const rows: Row[] = ctx.jobs
    .filter((j) => !needle || `${j.company} ${j.role}`.toLowerCase().includes(needle))
    .map((job) => ({ job, step: nextStep(job, ctx.settings, now) }))
    .sort((a, b) => STEP_RANK[a.step.kind] - STEP_RANK[b.step.kind] || (a.step.at ?? Infinity) - (b.step.at ?? Infinity));
  const active = ctx.jobs.filter((j) => !CLOSED.includes(j.stage)).length;
  const due = rows.filter((r) => tone(r.step.kind) === 'due').length;
  const next = rows.find((r) => r.step.kind === 'interview');

  return (
    <>
      <div className="pipe-desk">
        <header className="pipe-head">
          <div>
            <h1 className="title">Pipeline</h1>
            <p className="small muted">
              {[`${active} active`, due && `${due} need you`, next && `next interview ${fmtDate(next.step.at!)}`].filter(Boolean).join(' · ')}
            </p>
          </div>
          <div className="pipe-tools">
            <label className="search"><Icon.search /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company or role" aria-label="Search applications" /></label>
            <div className="segmented" role="group" aria-label="View">
              <button aria-pressed={view === 'board'} onClick={() => pick('board')}>Board</button>
              <button aria-pressed={view === 'list'} onClick={() => pick('list')}>List</button>
            </div>
            <a className="btn primary" href="#/add"><Icon.plus />Add job</a>
          </div>
        </header>
        <Funnel jobs={ctx.jobs} />
        {view === 'board' ? <Board ctx={ctx} rows={rows} now={now} /> : <List ctx={ctx} rows={rows} now={now} />}
      </div>
      <Phone ctx={ctx} rows={rows} now={now} active={active} />
    </>
  );
}

/** How many applications reached each stage (or went past it). */
function Funnel({ jobs }: { jobs: Job[] }) {
  const reached = (s: Stage) => jobs.filter((j) => OPEN.slice(OPEN.indexOf(s)).some((t) => j.stage === t || j.stageDates[t])).length;
  const total = jobs.length || 1;
  return (
    <section className="funnel" aria-label="How far applications get">
      {OPEN.map((s, i) => {
        const n = i === 0 ? jobs.length : reached(s);
        return (
          <div key={s}>
            <span className="funnel-label" style={{ color: STAGE_COLOR[s] }}><span className="dot" style={{ background: STAGE_COLOR[s] }} />{i === 0 ? 'Tracked' : s}</span>
            <span><b>{n}</b> <span className="small muted">{i === 0 ? 'in total' : `${Math.round((n / total) * 100)}%`}</span></span>
            <div className="thin"><i style={{ width: `${(n / total) * 100}%`, background: STAGE_COLOR[s] }} /></div>
          </div>
        );
      })}
    </section>
  );
}

function Card({ row, now, closed }: { row: Row; now: number; closed?: boolean }) {
  const { job, step } = row;
  const t = tone(step.kind);
  const tags = [job.location, salaryText(job)].filter(Boolean);
  return (
    <a href={`#/job/${job.id}`} className={`card board-card${t === 'due' ? ' due' : ''}${closed ? ' closed' : ''}`} draggable
      onDragStart={(e) => e.dataTransfer.setData('text/plain', job.id)}>
      <span className="who">
        {!closed && <span className="mono">{monogram(job.company)}</span>}
        <span className="row-main"><span className="row-title" style={{ fontSize: 14 }}>{job.company}</span><span className="row-sub" style={{ fontSize: 12 }}>{job.role}</span></span>
      </span>
      {!closed && tags.length > 0 && <span className="tags">{tags.map((x) => <span key={x} className="tag">{x}</span>)}</span>}
      <span className={`step ${t}`}><span>{stepText(row, now)}</span><span>{ago(job.lastActivityAt, now)}</span></span>
      {step.progress !== null && !closed && <span className="thin"><i style={{ width: `${step.progress * 100}%`, background: t === 'due' ? 'var(--warn)' : 'var(--accent-ink)' }} /></span>}
    </a>
  );
}

/** Kanban: drag a card to another column to change its stage. */
function Board({ ctx, rows, now }: { ctx: Ctx; rows: Row[]; now: number }) {
  const [over, setOver] = useState<Stage | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  function drop(stage: Stage, id: string) {
    setOver(null);
    const job = ctx.jobs.find((j) => j.id === id);
    if (job && job.stage !== stage) patchJob(ctx.uid, id, moveStage(job, stage, Date.now()));
  }
  const zone = (stage: Stage) => ({
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(stage); },
    onDragLeave: () => setOver(null),
    onDrop: (e: React.DragEvent) => drop(stage, e.dataTransfer.getData('text/plain')),
  });
  const closed = rows.filter((r) => CLOSED.includes(r.job.stage));
  const avgDays = (rs: Row[], s: Stage) =>
    rs.length ? Math.round(rs.reduce((n, r) => n + (now - Date.parse(r.job.stageDates[s] ?? r.job.lastActivityAt)), 0) / rs.length / DAY) : null;

  return (
    <div className="board">
      {OPEN.map((stage) => {
        const col = rows.filter((r) => r.job.stage === stage);
        const avg = avgDays(col, stage);
        return (
          <section key={stage} className={`column${over === stage ? ' over' : ''}`} aria-label={stage} {...zone(stage)}>
            <div className="column-head" style={{ borderColor: STAGE_COLOR[stage] }}>
              {stage}<span className="muted" style={{ fontWeight: 400 }}>{col.length}</span>
              {avg !== null && <span className="avg" title="Average days in this stage">avg {avg}d</span>}
            </div>
            {col.map((r) => <Card key={r.job.id} row={r} now={now} />)}
          </section>
        );
      })}
      {showClosed ? (
        <section className="column closed-col" aria-label="Closed">
          <div className="column-head" style={{ borderColor: 'var(--st-ghosted)' }}>
            Closed<span className="muted" style={{ fontWeight: 400 }}>{closed.length}</span>
            <button className="link-btn avg" style={{ minHeight: 24, fontSize: 12 }} onClick={() => setShowClosed(false)}>Hide</button>
          </div>
          {CLOSED.map((stage) => (
            <div key={stage} className={`closed-zone${over === stage ? ' over' : ''}`} {...zone(stage)}>
              <span className="small" style={{ color: STAGE_COLOR[stage], fontWeight: 600 }}>{stage}</span>
              {closed.filter((r) => r.job.stage === stage).map((r) => <Card key={r.job.id} row={r} now={now} closed />)}
            </div>
          ))}
        </section>
      ) : (
        <button className="closed-toggle" onClick={() => setShowClosed(true)} onDragEnter={() => setShowClosed(true)}
          aria-label={`Show closed applications (${closed.length})`}>Closed · {closed.length}</button>
      )}
    </div>
  );
}

/** Table sorted by what needs you first, with one quick action per row. */
function List({ ctx, rows, now }: { ctx: Ctx; rows: Row[]; now: number }) {
  const [f, setF] = useState<Stage | 'All' | 'Closed'>('All');
  const isClosed = (r: Row) => CLOSED.includes(r.job.stage);
  const match = (r: Row, k: typeof f) => (k === 'All' ? !isClosed(r) : k === 'Closed' ? isClosed(r) : r.job.stage === k);
  const shown = rows.filter((r) => match(r, f));
  return (
    <>
      <div className="chip-row" role="group" aria-label="Filter by stage">
        {(['All', ...OPEN, 'Closed'] as const).map((k) => (
          <button key={k} className="chip" aria-pressed={f === k} onClick={() => setF(k)}>
            {k !== 'All' && <span className="dot" style={{ background: k === 'Closed' ? 'var(--st-ghosted)' : STAGE_COLOR[k], marginRight: 6, display: 'inline-block' }} />}
            {k} <span className="muted">{rows.filter((r) => match(r, k)).length}</span>
          </button>
        ))}
      </div>
      <section className="card pipe-table" aria-label="Applications">
        <div className="pipe-tr pipe-th"><span>Company</span><span>Stage</span><span>Next step</span><span>Last update</span><span /></div>
        {shown.map((r) => {
          const a = action(ctx, r);
          const t = tone(r.step.kind);
          return (
            <div key={r.job.id} className={`pipe-tr${t === 'due' ? ' due' : ''}`}>
              <a href={`#/job/${r.job.id}`} className="who row-link">
                <span className="mono">{monogram(r.job.company)}</span>
                <span className="row-main"><span className="row-title" style={{ fontSize: 14 }}>{r.job.company}</span><span className="row-sub" style={{ fontSize: 12 }}>{[r.job.role, r.job.location].filter(Boolean).join(' · ')}</span></span>
              </a>
              <span className="stage-tag" style={{ color: STAGE_COLOR[r.job.stage] }}><span className="dot" style={{ background: STAGE_COLOR[r.job.stage] }} />{r.job.stage}</span>
              <span className={`step ${t}`} style={{ fontSize: 13 }}>{stepText(r, now)}</span>
              <span className="small muted">{ago(r.job.lastActivityAt, now)}</span>
              <span style={{ display: 'flex', justifyContent: 'flex-end' }}>{a && <button className={`btn${t === 'due' ? ' dark' : ''}`} style={{ minHeight: 32, fontSize: 13 }} onClick={a.run}>{a.label}</button>}</span>
            </div>
          );
        })}
        {!shown.length && <p className="small muted" style={{ padding: 20, textAlign: 'center' }}>Nothing here.</p>}
      </section>
    </>
  );
}

/** Phone: one stage at a time, picked from tabs sized by how many jobs each holds. */
function Phone({ ctx, rows, now, active }: { ctx: Ctx; rows: Row[]; now: number; active: number }) {
  const [tab, setTab] = useState<Stage | 'Closed'>(() => rows.find((r) => tone(r.step.kind) === 'due')?.job.stage ?? 'Applied');
  const inTab = (r: Row) => (tab === 'Closed' ? CLOSED.includes(r.job.stage) : r.job.stage === tab);
  const count = (s: Stage) => rows.filter((r) => r.job.stage === s).length;
  const max = Math.max(1, ...OPEN.map(count));
  const closed = rows.filter((r) => CLOSED.includes(r.job.stage)).length;
  const shown = rows.filter(inTab);
  const HINT: Record<string, string> = { Saved: 'Not applied yet', Applied: 'Waiting on a reply', Screening: 'Talking to a recruiter', Interview: 'In interviews', Offer: 'Time to decide', Closed: 'Rejected or no reply' };

  return (
    <div className="pipe-phone">
      <header className="section-head"><h1 className="title">Pipeline</h1><span className="small muted">{active} active</span></header>
      <div className="stage-tabs" role="tablist" aria-label="Stages">
        {OPEN.map((s) => {
          const n = count(s), on = tab === s;
          return (
            <button key={s} role="tab" aria-selected={on} aria-label={`${s}, ${n}`} onClick={() => setTab(s)} style={{ flexGrow: on ? 1.6 : 1, color: on ? STAGE_COLOR[s] : undefined }}>
              <span>{s === 'Screening' ? 'Screen' : s === 'Interview' ? 'Interv.' : s} {n}</span>
              <i style={{ height: 6 + Math.round((n / max) * 24), background: STAGE_COLOR[s], opacity: on ? 1 : 0.3 }} />
            </button>
          );
        })}
      </div>
      <div className="section-head">
        <h2 className="h2" style={{ color: tab === 'Closed' ? 'var(--muted)' : STAGE_COLOR[tab] }}>{tab}</h2>
        <span className="small muted">{HINT[tab]}</span>
      </div>
      {shown.map((r) => {
        const i = OPEN.indexOf(r.job.stage);
        const nextStage = i >= 0 && i < OPEN.length - 1 ? OPEN[i + 1] : null;
        const t = tone(r.step.kind);
        return (
          <article key={r.job.id} className={`card phone-card${t === 'due' ? ' due' : ''}`}>
            <a href={`#/job/${r.job.id}`} className="who row-link">
              <span className="mono">{monogram(r.job.company)}</span>
              <span className="row-main"><span className="row-title">{r.job.company}</span><span className="row-sub">{[r.job.role, r.job.location].filter(Boolean).join(' · ')}</span></span>
              <span className="small muted">{ago(r.job.lastActivityAt, now)}</span>
            </a>
            <div className="phone-card-foot">
              <span className={`step ${t}`} style={{ fontSize: 13, flex: 1 }}>{stepText(r, now)}</span>
              {nextStage && (
                <button className="btn" style={{ minHeight: 34, fontSize: 13 }} aria-label={`Move ${r.job.company} to ${nextStage}`}
                  onClick={() => patchJob(ctx.uid, r.job.id, moveStage(r.job, nextStage, Date.now()))}>→ {nextStage}</button>
              )}
            </div>
          </article>
        );
      })}
      {!shown.length && <div className="empty">Nothing in {tab} right now.</div>}
      {closed > 0 && (
        <button className="link-btn" style={{ alignSelf: 'center', fontSize: 14 }} onClick={() => setTab(tab === 'Closed' ? 'Applied' : 'Closed')}>
          {tab === 'Closed' ? 'Back to active' : `Show closed (${closed})`}
        </button>
      )}
    </div>
  );
}
