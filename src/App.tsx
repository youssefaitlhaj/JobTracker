import { lazy, Suspense, useState } from 'react';
import type { User } from 'firebase/auth';
import { useUser, useUserData, type UserData } from './data';
import { Icon, monogram, useRoute } from './ui';
import Onboarding from './screens/Onboarding';
import Home from './screens/Home';
import JobDetail from './screens/JobDetail';
import JobForm from './screens/JobForm';
import Stats from './screens/Stats';
import SettingsScreen from './screens/Settings';
import Pipeline from './screens/Pipeline';
import { todayItems, type Job } from './lib/domain';

export interface Ctx extends UserData { uid: string; user: User; jobs: Job[] }

// Dev only (`npm run dev`, then /?demo): sample data, no sign-in. Not included in production builds.
const Demo = import.meta.env.DEV && new URLSearchParams(location.search).has('demo') ? lazy(() => import('./demo')) : null;

export default function App() {
  const user = useUser();
  if (Demo) return <Suspense><Demo /></Suspense>;
  if (user === undefined) return <div className="splash">Loading…</div>;
  if (!user) return <Onboarding />;
  return <SignedIn user={user} />;
}

function SignedIn({ user }: { user: User }) {
  const data = useUserData(user.uid);
  const [onboarded, setOnboarded] = useState(() => localStorage.getItem('onboarded') === '1');
  if (!onboarded) {
    return <Onboarding uid={user.uid} done={() => { localStorage.setItem('onboarded', '1'); setOnboarded(true); }} />;
  }
  if (!data.jobs) return <div className="splash">Loading your applications…</div>;
  return <Shell ctx={{ ...data, jobs: data.jobs, uid: user.uid, user }} />;
}

export function Shell({ ctx }: { ctx: Ctx }) {
  const [page = '', id] = useRoute();
  const job = id ? ctx.jobs.find((j) => j.id === id) : undefined;
  const missing = <div className="empty">This application no longer exists. <a className="btn" href="#/">Back to Today</a></div>;
  const screen =
    page === 'job' ? (job ? <JobDetail ctx={ctx} job={job} /> : missing)
    : page === 'edit' ? (job ? <JobForm ctx={ctx} job={job} /> : missing)
    : page === 'add' ? <JobForm ctx={ctx} />
    : page === 'stats' ? <Stats ctx={ctx} />
    : page === 'settings' ? <SettingsScreen ctx={ctx} />
    : page === 'board' ? <Pipeline ctx={ctx} />
    : <Home ctx={ctx} />;

  const here = (p: string) => (p === page || (p === '' && page === 'job') ? 'page' : undefined);
  const due = todayItems(ctx.jobs, ctx.settings, Date.now()).length;
  const name = ctx.user.displayName ?? ctx.user.email ?? 'Account';
  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <div className="brand"><img src="/icon-192.png" alt="" />JobTracker</div>
        <a className="side-link" href="#/" aria-current={here('')}><Icon.home />Today{due > 0 && <span className="badge">{due}</span>}</a>
        <a className="side-link" href="#/board" aria-current={here('board')}><Icon.board />Pipeline</a>
        <a className="side-link" href="#/stats" aria-current={here('stats')}><Icon.stats />Stats</a>
        <a className="side-link" href="#/settings" aria-current={here('settings')}><Icon.settings />Settings</a>
        <a className="btn primary side-add" href="#/add"><Icon.plus />Add job</a>
        <a className="side-foot" href="#/settings">
          {ctx.user.photoURL ? <img src={ctx.user.photoURL} alt="" referrerPolicy="no-referrer" /> : <span className="mono">{monogram(name)}</span>}
          <span>{name}</span>
        </a>
      </nav>
      <main className={`main page-${page || 'home'}`}>{screen}</main>
      <nav className="tabbar" aria-label="Main">
        <a className="tab" href="#/" aria-current={here('')}><Icon.home />Home</a>
        <a className="tab" href="#/board" aria-current={here('board')}><Icon.board />Pipeline</a>
        <a className="tab" href="#/add" aria-current={here('add')}><span className="tab-add"><Icon.plus /></span>Add</a>
        <a className="tab" href="#/stats" aria-current={here('stats')}><Icon.stats />Stats</a>
        <a className="tab" href="#/settings" aria-current={here('settings')}><Icon.settings />Settings</a>
      </nav>
    </div>
  );
}
