import { useState } from 'react';
import type { Ctx } from '../App';
import { computeStats, DAY } from '../lib/domain';
import { fmtDate } from '../ui';

export default function Stats({ ctx }: { ctx: Ctx }) {
  const [range, setRange] = useState<'recent' | 'all'>('recent');
  const now = Date.now();
  const s = computeStats(ctx.jobs, now, range);
  const max = Math.max(1, ...s.weekly);
  const pct = (n: number) => (s.total ? Math.round((n / s.total) * 100) : 0);
  const funnel = [
    ['Applied', s.total, 'var(--st-applied)'], ['Got a reply', s.replied, 'var(--st-screening)'],
    ['Interview', s.interviews, 'var(--st-interview)'], ['Offer', s.offers, 'var(--st-offer)'],
  ] as const;

  return (
    <>
      <header className="page-head">
        <h1 className="title">Stats</h1>
        <div className="segmented" role="group" aria-label="Time range" style={{ flex: '0 1 300px' }}>
          <button aria-pressed={range === 'recent'} onClick={() => setRange('recent')}>Last 8 weeks</button>
          <button aria-pressed={range === 'all'} onClick={() => setRange('all')}>All time</button>
        </div>
      </header>

      <div className="kpis">
        <div className="card kpi"><span className="small muted">Applications</span><b>{s.total}</b><span className="small muted">{range === 'recent' ? `${(s.total / 8).toFixed(1)} per week` : 'in total'}</span></div>
        <div className="card kpi"><span className="small muted">Response rate</span><b>{Math.round(s.responseRate * 100)}%</b><span className="small muted">any reply from the company</span></div>
        <div className="card kpi"><span className="small muted">Interviews</span><b>{s.interviews}</b><span className="small muted">applications that got one</span></div>
        <div className="card kpi"><span className="small muted">Days to first reply</span><b>{s.avgReplyDays === null ? '—' : s.avgReplyDays.toFixed(1)}</b><span className="small muted">on average</span></div>
      </div>

      <div className="stats-grid">
      <div className="col">
      <section className="card pad section">
        <div className="section-head"><h2 className="h3">Applications per week</h2><span className="small muted">last 8 weeks</span></div>
        <div className="bars" role="img" aria-label={`Applications per week, oldest first: ${s.weekly.join(', ')}`}>
          {s.weekly.map((n, i) => <div key={i}><span>{n}</span><i style={{ height: `${(n / max) * 100}px` }} /></div>)}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }} className="small muted">
          <span>{fmtDate(now - 8 * 7 * DAY, { day: 'numeric', month: 'short' })}</span><span>Last 7 days</span>
        </div>
      </section>

      </div>
      <div className="col">
      <section className="card pad section">
        <h2 className="h3">How far applications get</h2>
        {funnel.map(([label, n, color]) => (
          <div key={label} className="section" style={{ gap: 5 }}>
            <div className="section-head small"><span style={{ fontWeight: 500 }}>{label}</span><span className="muted">{n} · {pct(n)}%</span></div>
            <div className="meter"><i style={{ width: `${Math.max(pct(n), n ? 3 : 0)}%`, background: color }} /></div>
          </div>
        ))}
      </section>

      <section className="card list">
        {([['Still active', s.outcomes.active, 'var(--st-applied)'], ['Rejected', s.outcomes.rejected, 'var(--st-rejected)'], [`Ghosted (no reply ${ctx.settings.ghostDays}+ days)`, s.outcomes.ghosted, 'var(--st-ghosted)']] as const).map(([label, n, color]) => (
          <div key={label} className="row" style={{ minHeight: 48 }}>
            <span className="dot" style={{ background: color }} /><span className="row-main" style={{ fontSize: 14 }}>{label}</span><b>{n}</b>
          </div>
        ))}
      </section>
      </div>
      </div>
    </>
  );
}
