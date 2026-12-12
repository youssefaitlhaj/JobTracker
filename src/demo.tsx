// Dev-only preview with sample data (`npm run dev`, open /?demo). Lazy-loaded behind import.meta.env.DEV.
// Writes go to Firestore and are refused (no signed-in user); this is for looking, not for clicking Save.
import type { User } from 'firebase/auth';
import { Shell } from './App';
import { blankJob, DAY, DEFAULT_SETTINGS, type Job, type Stage } from './lib/domain';

const now = Date.now();
const iso = (daysAgo: number) => new Date(now - daysAgo * DAY).toISOString();

const job = (id: string, company: string, role: string, stage: Stage, days: number, extra: Partial<Job> = {}): Job => ({
  ...blankJob(now), id, company, role, stage, location: 'Remote', appliedAt: stage === 'Saved' ? null : iso(days + 1),
  lastActivityAt: iso(days), createdAt: iso(days + 2), stageDates: { Applied: iso(days + 1), [stage]: iso(days) },
  activity: [{ at: iso(days), text: `Moved to ${stage}`, stage }, { at: iso(days + 1), text: 'Applied', stage: 'Applied' }],
  ...extra,
});

const jobs: Job[] = [
  job('1', 'Fieldnote', 'Senior Frontend Engineer', 'Offer', 2, { salary: '€70k – €80k' }),
  job('2', 'Northwind Labs', 'Frontend Engineer', 'Interview', 5, {
    location: 'Hybrid · Lisbon', interviews: [{ at: new Date(now + 3 * DAY).toISOString(), type: 'Technical', notes: 'With Ana, eng lead' }],
  }),
  job('3', 'Kestrel Studio', 'UI Engineer', 'Interview', 6, { interviews: [{ at: iso(4), type: 'Onsite', notes: '' }] }),
  job('4', 'Mosaic Analytics', 'Full-stack Developer', 'Screening', 4, { location: 'Berlin' }),
  job('5', 'Orbit Pay', 'Frontend Engineer', 'Applied', 8, {
    salary: '€55k – €65k', cv: 'Frontend CV v3', location: 'Remote · EU', url: 'https://example.com/job',
    contact: { name: 'Sam Reyes', title: 'Talent Partner', email: 'sam@orbitpay.example', linkedin: '' },
    notes: 'Team works on the checkout SDK. React + TypeScript.',
  }),
  job('6', 'Lumen Health', 'React Developer', 'Applied', 9, { location: 'Hybrid · Paris', cv: 'General CV v2' }),
  job('7', 'Atlas Freight', 'Software Engineer', 'Applied', 3, { salary: '€32', salaryPeriod: 'hour' }),
  job('8', 'Parcel & Pine', 'UI Developer', 'Applied', 23),
  job('9', 'Tidewater', 'React Native Developer', 'Saved', 2, { location: 'Amsterdam' }),
  job('10', 'Helix Cloud', 'Frontend Engineer', 'Rejected', 12),
];

const user = { uid: 'demo', displayName: 'Demo User', email: 'demo@example.com', photoURL: null, getIdToken: async () => '' } as unknown as User;

export default function Demo() {
  return <Shell ctx={{ uid: 'demo', user, jobs, settings: DEFAULT_SETTINGS, pushOn: true }} />;
}
