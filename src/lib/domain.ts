// Pure job-tracking rules shared by the app (src/) and the push cron (api/).
// No imports, no runtime-only TS syntax: Node runs it directly in tests.

export const STAGES = ['Saved', 'Applied', 'Screening', 'Interview', 'Offer', 'Rejected', 'Ghosted'] as const;
export type Stage = (typeof STAGES)[number];

export const CLOSED: readonly Stage[] = ['Rejected', 'Ghosted'];
const CHASE: readonly Stage[] = ['Applied', 'Screening', 'Interview'];
const REPLY: readonly Stage[] = ['Screening', 'Interview', 'Offer', 'Rejected'];

export type SalaryPeriod = 'hour' | 'month' | 'year';
export const SALARY_PERIODS: readonly SalaryPeriod[] = ['hour', 'month', 'year'];

export interface Contact { name: string; title: string; email: string; linkedin: string }
export interface Interview { at: string; type: string; notes: string }
export interface Activity { at: string; text: string; stage?: Stage }

export interface Job {
  id: string;
  company: string;
  role: string;
  url: string;
  location: string;
  salary: string; // amount or range as typed, e.g. "€55k – €65k"
  salaryPeriod: SalaryPeriod;
  cv: string;
  notes: string;
  stage: Stage;
  appliedAt: string | null;
  contact: Contact;
  interviews: Interview[];
  activity: Activity[]; // newest first
  stageDates: Partial<Record<Stage, string>>; // first time each stage was reached
  lastActivityAt: string;
  followUpAt: string | null; // snooze or custom date; overrides the automatic rule
  createdAt: string;
}

export interface Settings { appliedDays: number; interviewDays: number; ghostDays: number; push: boolean }
export const DEFAULT_SETTINGS: Settings = { appliedDays: 7, interviewDays: 3, ghostDays: 21, push: true };

/** "€55k – €65k / year". Text that already names a unit (older entries) is shown as is. */
export const salaryText = (j: Pick<Job, 'salary' | 'salaryPeriod'>) =>
  !j.salary ? '' : j.salary.includes('/') ? j.salary : `${j.salary} / ${j.salaryPeriod}`;

export const DAY = 864e5;
const ms = (iso: string) => Date.parse(iso);

// Day boundaries. Without timeZone they use the device's zone (the app on the phone);
// the server passes the user's IANA zone, since it runs in UTC.

/** Wall-clock fields of instant t in timeZone. */
function wall(t: number, timeZone: string) {
  const p: Record<string, number> = {};
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  });
  for (const { type, value } of fmt.formatToParts(t)) if (type !== 'literal') p[type] = Number(value);
  return p;
}

/** Instant at the given wall-clock time on t's calendar day in timeZone (handles DST shifts). */
function atWallTime(t: number, timeZone: string, h: number, m: number, sec: number, msec: number): number {
  const w = wall(t, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, h, m, sec, msec);
  const offsetAt = (x: number) => { const v = wall(x, timeZone); return Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second) - Math.floor(x / 1000) * 1000; };
  const guess = asUtc - offsetAt(t);
  return asUtc - offsetAt(guess); // re-read the offset at the target, in case DST changed during the day
}

export function endOfDay(now: number, timeZone?: string): number {
  if (timeZone) return atWallTime(now, timeZone, 23, 59, 59, 999);
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

export function startOfDay(now: number, timeZone?: string): number {
  if (timeZone) return atWallTime(now, timeZone, 0, 0, 0, 0);
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Calendar date (YYYY-MM-DD) of instant t in timeZone. */
export const dayKey = (t: number, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(t);

export function blankJob(now: number): Omit<Job, 'id'> {
  const iso = new Date(now).toISOString();
  return {
    company: '', role: '', url: '', location: '', salary: '', salaryPeriod: 'year', cv: '', notes: '',
    stage: 'Applied', appliedAt: iso,
    contact: { name: '', title: '', email: '', linkedin: '' },
    interviews: [], activity: [], stageDates: {},
    lastActivityAt: iso, followUpAt: null, createdAt: iso,
  };
}

/** When the user should next chase this job, or null when nothing needs chasing. */
export function nextFollowUp(job: Job, s: Settings, now: number): number | null {
  if (!CHASE.includes(job.stage)) return null;
  if (job.followUpAt) return ms(job.followUpAt);
  if (job.stage === 'Interview') {
    const times = job.interviews.map((i) => ms(i.at)).filter(Number.isFinite);
    if (times.some((t) => t > now)) return null; // next interview is booked; nothing to chase
    return Math.max(ms(job.lastActivityAt), ...times) + s.interviewDays * DAY;
  }
  return ms(job.lastActivityAt) + s.appliedDays * DAY;
}

export interface TodayItem { job: Job; kind: 'interview' | 'followup' | 'ghost'; at: number }

/** What the Today list shows: interviews in the next 7 days, due follow-ups, ghost suggestions. */
export function todayItems(jobs: Job[], s: Settings, now: number, timeZone?: string): TodayItem[] {
  const items: TodayItem[] = [];
  const eod = endOfDay(now, timeZone);
  const sod = startOfDay(now, timeZone);
  for (const job of jobs) {
    if (CLOSED.includes(job.stage)) continue;
    for (const iv of job.interviews) {
      const at = ms(iv.at);
      if (at >= sod && at <= now + 7 * DAY) items.push({ job, kind: 'interview', at });
    }
    if (ghostly(job, s, now)) {
      items.push({ job, kind: 'ghost', at: ms(job.lastActivityAt) });
      continue;
    }
    const due = nextFollowUp(job, s, now);
    if (due !== null && due <= eod) items.push({ job, kind: 'followup', at: due });
  }
  const rank = { interview: 0, followup: 1, ghost: 2 };
  return items.sort((a, b) => rank[a.kind] - rank[b.kind] || a.at - b.at);
}

/** Long enough without a reply that Ghosted is worth suggesting. */
const ghostly = (job: Job, s: Settings, now: number) =>
  (job.stage === 'Applied' || job.stage === 'Screening') && !job.followUpAt && now - ms(job.lastActivityAt) >= s.ghostDays * DAY;

export interface NextStep {
  kind: 'due' | 'ghost' | 'interview' | 'offer' | 'wait' | 'saved' | 'closed';
  at: number | null; // interview time or next nudge
  progress: number | null; // 0–1 of the wait until the next nudge
}
export const STEP_RANK: Record<NextStep['kind'], number> = { due: 0, ghost: 1, interview: 2, offer: 3, wait: 4, saved: 5, closed: 6 };

/** What a job is waiting on, for the pipeline views. */
export function nextStep(job: Job, s: Settings, now: number, timeZone?: string): NextStep {
  if (CLOSED.includes(job.stage)) return { kind: 'closed', at: null, progress: null };
  if (job.stage === 'Saved') return { kind: 'saved', at: null, progress: null };
  if (job.stage === 'Offer') return { kind: 'offer', at: null, progress: null };
  const upcoming = job.interviews.map((i) => ms(i.at)).filter((t) => t > now).sort((a, b) => a - b)[0];
  if (upcoming !== undefined) return { kind: 'interview', at: upcoming, progress: null };
  if (ghostly(job, s, now)) return { kind: 'ghost', at: ms(job.lastActivityAt), progress: 1 };
  const due = nextFollowUp(job, s, now);
  if (due === null) return { kind: 'wait', at: null, progress: null };
  if (due <= endOfDay(now, timeZone)) return { kind: 'due', at: due, progress: 1 };
  const from = ms(job.lastActivityAt);
  return { kind: 'wait', at: due, progress: Math.min(1, Math.max(0, (now - from) / (due - from))) };
}

/** Text for the daily push notification. */
export function digestText(items: TodayItem[]): { title: string; body: string } {
  const one = items[0];
  if (items.length === 1) {
    const c = one.job.company;
    if (one.kind === 'interview') return { title: `Interview today: ${c}`, body: `${one.job.role}. Good luck!` };
    if (one.kind === 'ghost') return { title: `No reply from ${c} in a while`, body: 'Mark it as ghosted or keep waiting?' };
    return { title: `Time to follow up with ${c}`, body: `${one.job.role}: no update since your last step.` };
  }
  const names = [...new Set(items.map((i) => i.job.company))];
  const list = names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ');
  return { title: `${items.length} things need you today`, body: list };
}

/** The changes for moving a job to a stage, with its activity entry. */
export function moveStage(job: Job, stage: Stage, now: number): Partial<Job> {
  const iso = new Date(now).toISOString();
  return {
    stage,
    stageDates: { ...job.stageDates, [stage]: job.stageDates[stage] ?? iso },
    appliedAt: stage !== 'Saved' && !job.appliedAt ? iso : job.appliedAt,
    activity: [{ at: iso, text: `Moved to ${stage}`, stage }, ...job.activity],
    lastActivityAt: iso,
    followUpAt: null,
  };
}

/** Changes that log an event (a follow-up, a note) and restart the follow-up clock. */
export function logActivity(job: Job, text: string, now: number): Partial<Job> {
  const iso = new Date(now).toISOString();
  return { activity: [{ at: iso, text }, ...job.activity], lastActivityAt: iso, followUpAt: null };
}

export interface Stats {
  total: number;
  replied: number;
  responseRate: number;
  interviews: number;
  offers: number;
  avgReplyDays: number | null;
  weekly: number[]; // oldest first; last entry = the last 7 days
  outcomes: { active: number; rejected: number; ghosted: number };
}

export function computeStats(jobs: Job[], now: number, range: 'recent' | 'all'): Stats {
  const from = range === 'recent' ? now - 8 * 7 * DAY : -Infinity;
  const applied = jobs.filter((j) => j.appliedAt && ms(j.appliedAt) >= from);
  const replyAt = (j: Job) => Math.min(...REPLY.map((s) => (j.stageDates[s] ? ms(j.stageDates[s]!) : Infinity)));
  const replied = applied.filter((j) => Number.isFinite(replyAt(j)));
  const waits = replied.map((j) => (replyAt(j) - ms(j.appliedAt!)) / DAY);
  const weekly = Array(8).fill(0);
  for (const j of jobs) {
    if (!j.appliedAt) continue;
    const ago = Math.floor((now - ms(j.appliedAt)) / (7 * DAY));
    if (ago >= 0 && ago < 8) weekly[7 - ago]++;
  }
  return {
    total: applied.length,
    replied: replied.length,
    responseRate: applied.length ? replied.length / applied.length : 0,
    interviews: applied.filter((j) => j.stageDates.Interview).length,
    offers: applied.filter((j) => j.stageDates.Offer).length,
    avgReplyDays: waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : null,
    weekly,
    outcomes: {
      active: applied.filter((j) => !CLOSED.includes(j.stage)).length,
      rejected: applied.filter((j) => j.stage === 'Rejected').length,
      ghosted: applied.filter((j) => j.stage === 'Ghosted').length,
    },
  };
}
