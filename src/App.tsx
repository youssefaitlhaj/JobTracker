import { useState } from 'react';
import type { User } from 'firebase/auth';
import { useUser, useUserData, type UserData } from './data';
import { Icon, useRoute } from './ui';
import Onboarding from './screens/Onboarding';
import Home from './screens/Home';
import JobDetail from './screens/JobDetail';
import JobForm from './screens/JobForm';
import Stats from './screens/Stats';
import SettingsScreen from './screens/Settings';
import Board from './screens/Board';
import type { Job } from './lib/domain';

export interface Ctx extends UserData { uid: string; user: User; jobs: Job[] }

export default function App() {
  const user = useUser();
  if (user === undefined) return <div className="splash">Loading…</div>;
  if (!user) return <Onboarding />;
  return <SignedIn user={user} />;
}

function SignedIn({ user }: { user: User }) {
  const data = useUserData(user.uid);
  const route = useRoute();
  const [onboarded, setOnboarded] = useState(() => localStorage.getItem('onboarded') === '1');
  if (!onboarded) {
    return <Onboarding uid={user.uid} done={() => { localStorage.setItem('onboarded', '1'); setOnboarded(true); }} />;
  }
  if (!data.jobs) return <div className="splash">Loading your applications…</div>;

  const ctx: Ctx = { ...data, jobs: data.jobs, uid: user.uid, user };
  const [page = '', id] = route;
  const job = id ? ctx.jobs.find((j) => j.id === id) : undefined;
  const missing = <div className="empty">This application no longer exists. <a className="btn" href="#/">Back to Today</a></div>;
  const screen =
    page === 'job' ? (job ? <JobDetail ctx={ctx} job={job} /> : missing)
    : page === 'edit' ? (job ? <JobForm ctx={ctx} job={job} /> : missing)
    : page === 'add' ? <JobForm ctx={ctx} />
    : page === 'stats' ? <Stats ctx={ctx} />
    : page === 'settings' ? <SettingsScreen ctx={ctx} />
    : page === 'board' ? <Board ctx={ctx} />
    : <Home ctx={ctx} />;

  const here = (p: string) => (p === page || (p === '' && page === 'job') ? 'page' : undefined);
  return (
    <div className="shell">
      <nav className="sidebar" aria-label="Main">
        <div className="brand"><img src="/icon-192.png" alt="" />JobTracker</div>
        <a className="side-link" href="#/" aria-current={here('')}>Today</a>
        <a className="side-link" href="#/board" aria-current={here('board')}>Pipeline board</a>
        <a className="side-link" href="#/stats" aria-current={here('stats')}>Stats</a>
        <a className="side-link" href="#/settings" aria-current={here('settings')}>Settings</a>
        <a className="btn primary side-add" href="#/add">+ Add job</a>
      </nav>
      <main className={page === 'board' ? 'main wide' : 'main'}>{screen}</main>
      <nav className="tabbar" aria-label="Main">
        <a className="tab" href="#/" aria-current={here('')}><Icon.home />Home</a>
        <a className="tab" href="#/add" aria-current={here('add')}><span className="tab-add"><Icon.plus /></span>Add</a>
        <a className="tab" href="#/stats" aria-current={here('stats')}><Icon.stats />Stats</a>
        <a className="tab" href="#/settings" aria-current={here('settings')}><Icon.settings />Settings</a>
      </nav>
    </div>
  );
}
