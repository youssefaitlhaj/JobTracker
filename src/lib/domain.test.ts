import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankJob, computeStats, DAY, dayKey, salaryText, DEFAULT_SETTINGS, digestText, endOfDay, moveStage, nextFollowUp, nextStep, startOfDay, todayItems, type Job } from './domain.ts';

const NOW = Date.parse('2026-12-12T10:00:00Z');
const iso = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString();
const job = (over: Partial<Job>): Job => ({ ...blankJob(NOW), id: over.company ?? 'x', company: 'Acme', role: 'Dev', ...over });

test('applied job is due for follow-up after appliedDays of silence', () => {
  const fresh = job({ lastActivityAt: iso(3) });
  const stale = job({ company: 'Old', lastActivityAt: iso(8) });
  assert.equal(nextFollowUp(fresh, DEFAULT_SETTINGS, NOW), NOW - 3 * DAY + 7 * DAY);
  const items = todayItems([fresh, stale], DEFAULT_SETTINGS, NOW);
  assert.deepEqual(items.map((i) => [i.job.company, i.kind]), [['Old', 'followup']]);
});

test('snooze date overrides the rule; saved and closed jobs are never chased', () => {
  const snoozed = job({ lastActivityAt: iso(10), followUpAt: new Date(NOW + 3 * DAY).toISOString() });
  assert.equal(todayItems([snoozed], DEFAULT_SETTINGS, NOW).length, 0);
  assert.equal(nextFollowUp(job({ stage: 'Saved', lastActivityAt: iso(30) }), DEFAULT_SETTINGS, NOW), null);
  assert.equal(todayItems([job({ stage: 'Rejected', lastActivityAt: iso(30) })], DEFAULT_SETTINGS, NOW).length, 0);
});

test('interview: upcoming shows in Today, past one triggers check-in after interviewDays', () => {
  const upcoming = job({ stage: 'Interview', lastActivityAt: iso(5), interviews: [{ at: new Date(NOW + 2 * DAY).toISOString(), type: 'Technical', notes: '' }] });
  assert.deepEqual(todayItems([upcoming], DEFAULT_SETTINGS, NOW).map((i) => i.kind), ['interview']);
  const past = job({ stage: 'Interview', lastActivityAt: iso(10), interviews: [{ at: iso(3), type: 'Onsite', notes: '' }] });
  assert.deepEqual(todayItems([past], DEFAULT_SETTINGS, NOW).map((i) => i.kind), ['followup']);
});

test('long silence suggests ghosted instead of another nudge', () => {
  const items = todayItems([job({ lastActivityAt: iso(22) })], DEFAULT_SETTINGS, NOW);
  assert.deepEqual(items.map((i) => i.kind), ['ghost']);
});

test('moveStage records first date, activity and resets the clock', () => {
  const j = job({ lastActivityAt: iso(8), followUpAt: iso(1), stageDates: { Applied: iso(8) } });
  const p = moveStage(j, 'Screening', NOW);
  assert.equal(p.stageDates!.Screening, new Date(NOW).toISOString());
  assert.equal(p.stageDates!.Applied, iso(8));
  assert.equal(p.followUpAt, null);
  assert.equal(p.activity![0].text, 'Moved to Screening');
});

test('stats: response rate, reply time and weekly buckets', () => {
  const a = job({ appliedAt: iso(10), stageDates: { Applied: iso(10), Screening: iso(4) } });
  const b = job({ appliedAt: iso(2) });
  const s = computeStats([a, b], NOW, 'recent');
  assert.equal(s.total, 2);
  assert.equal(s.responseRate, 0.5);
  assert.equal(s.avgReplyDays, 6);
  assert.equal(s.weekly[7], 1);
  assert.equal(s.weekly[6], 1);
});

test('digest text for one and many items', () => {
  const one = todayItems([job({ company: 'Orbit Pay', lastActivityAt: iso(8) })], DEFAULT_SETTINGS, NOW);
  assert.equal(digestText(one).title, 'Time to follow up with Orbit Pay');
  const many = todayItems(['A', 'B', 'C', 'D', 'E'].map((c) => job({ company: c, lastActivityAt: iso(8) })), DEFAULT_SETTINGS, NOW);
  assert.deepEqual(digestText(many), { title: '5 things need you today', body: 'A, B, C and 2 more' });
});

test('day boundaries follow the given time zone, including DST days', () => {
  const TZ = 'Europe/Paris';
  // Winter (UTC+1): run at 08:00 Paris = 07:00Z.
  const run = Date.parse('2026-12-12T07:00:00Z');
  assert.equal(new Date(endOfDay(run, TZ)).toISOString(), '2026-12-12T22:59:59.999Z');
  assert.equal(new Date(startOfDay(run, TZ)).toISOString(), '2026-12-11T23:00:00.000Z');
  // DST starts 29 Mar 2026: the Paris day begins at UTC+1 and ends at UTC+2.
  const dst = Date.parse('2026-03-29T07:00:00Z');
  assert.equal(new Date(startOfDay(dst, TZ)).toISOString(), '2026-03-28T23:00:00.000Z');
  assert.equal(new Date(endOfDay(dst, TZ)).toISOString(), '2026-03-29T21:59:59.999Z');
  assert.equal(dayKey(run, TZ), '2026-12-12');
  assert.equal(dayKey(Date.parse('2026-12-12T23:30:00Z'), TZ), '2026-12-13');
});

test('due-today uses the Paris day, not the UTC day', () => {
  const TZ = 'Europe/Paris';
  const run = Date.parse('2026-12-12T07:00:00Z');
  const s = DEFAULT_SETTINGS;
  const dueAt = (isoDue: string) => job({ company: isoDue, lastActivityAt: new Date(Date.parse(isoDue) - s.appliedDays * DAY).toISOString() });
  const lateTonight = dueAt('2026-12-12T22:30:00Z'); // 23:30 Paris, today
  const afterMidnight = dueAt('2026-12-12T23:30:00Z'); // 00:30 Paris tomorrow (still the 12th in UTC)
  assert.deepEqual(todayItems([lateTonight, afterMidnight], s, run, TZ).map((i) => i.job.company), ['2026-12-12T22:30:00Z']);
});

test('salary text adds the period unless the text already has a unit', () => {
  assert.equal(salaryText({ salary: '€55k – €65k', salaryPeriod: 'year' }), '€55k – €65k / year');
  assert.equal(salaryText({ salary: '€25', salaryPeriod: 'hour' }), '€25 / hour');
  assert.equal(salaryText({ salary: 'EUR 55,000 / year', salaryPeriod: 'year' }), 'EUR 55,000 / year');
  assert.equal(salaryText({ salary: '', salaryPeriod: 'month' }), '');
});

test('nextStep says what each job waits on', () => {
  const kind = (j: Partial<Job>) => nextStep(job(j), DEFAULT_SETTINGS, NOW).kind;
  assert.equal(kind({ stage: 'Saved' }), 'saved');
  assert.equal(kind({ stage: 'Ghosted' }), 'closed');
  assert.equal(kind({ stage: 'Offer' }), 'offer');
  assert.equal(kind({ lastActivityAt: iso(8) }), 'due');
  assert.equal(kind({ lastActivityAt: iso(25) }), 'ghost');
  assert.equal(kind({ stage: 'Interview', interviews: [{ at: new Date(NOW + DAY).toISOString(), type: 'Technical', notes: '' }] }), 'interview');
  const wait = nextStep(job({ lastActivityAt: iso(3) }), DEFAULT_SETTINGS, NOW);
  assert.equal(wait.kind, 'wait');
  assert.ok(Math.abs((wait.progress ?? 0) - 3 / 7) < 1e-9);
});
