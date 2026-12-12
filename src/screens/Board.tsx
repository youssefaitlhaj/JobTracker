import { useState } from 'react';
import type { Ctx } from '../App';
import { patchJob } from '../data';
import { moveStage, STAGES, todayItems, type Stage } from '../lib/domain';
import { ago, STAGE_COLOR } from '../ui';

/** Desktop Kanban: drag a card to another column to change its stage. */
export default function Board({ ctx }: { ctx: Ctx }) {
  const [over, setOver] = useState<Stage | null>(null);
  const now = Date.now();
  const due = new Set(todayItems(ctx.jobs, ctx.settings, now).filter((t) => t.kind !== 'interview').map((t) => t.job.id));

  function drop(stage: Stage, id: string) {
    setOver(null);
    const job = ctx.jobs.find((j) => j.id === id);
    if (job && job.stage !== stage) patchJob(ctx.uid, id, moveStage(job, stage, Date.now()));
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="title" style={{ fontSize: 26 }}>Pipeline</h1>
          <p className="small muted">Drag a card to change its stage. {due.size ? `${due.size} need a follow-up.` : ''}</p>
        </div>
        <a className="btn primary" href="#/add">+ Add job</a>
      </header>
      <div className="board">
        {STAGES.map((stage) => {
          const jobs = ctx.jobs.filter((j) => j.stage === stage).sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
          return (
            <section key={stage} className={`column${over === stage ? ' over' : ''}`} aria-label={stage}
              onDragOver={(e) => { e.preventDefault(); setOver(stage); }} onDragLeave={() => setOver(null)}
              onDrop={(e) => drop(stage, e.dataTransfer.getData('text/plain'))}>
              <div className="column-head"><span className="dot" style={{ background: STAGE_COLOR[stage] }} />{stage}<span className="muted" style={{ fontWeight: 400 }}>{jobs.length}</span></div>
              {jobs.map((j) => (
                <a key={j.id} href={`#/job/${j.id}`} className="card board-card" draggable
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', j.id)}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{j.company}</span>
                  <span className="small muted">{j.role}</span>
                  <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }} className="small muted">
                    <span>{[ago(j.lastActivityAt, now), j.location].filter(Boolean).join(' · ')}</span>
                    {due.has(j.id) && <span className="badge">Follow up</span>}
                  </span>
                </a>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
