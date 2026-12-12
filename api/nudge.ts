// Daily push reminder. Private: only Vercel Schedules can call it (see "daily-nudge" in vercel.json).
import { handleSchedule } from '@vercel/schedules';
import { FieldValue } from 'firebase-admin/firestore';
import { admin } from './_admin.js';
import { dayKey, DEFAULT_SETTINGS, digestText, endOfDay, todayItems, type Job, type Settings } from '../src/lib/domain.js';

// The user's zone for "today". Keep in step with schedules.daily-nudge.timezone in vercel.json.
const TIME_ZONE = 'Europe/Paris';

const DEAD_TOKEN = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

export const POST = handleSchedule(async (meta) => {
  const { db, messaging } = admin();
  const now = Date.now();
  const day = dayKey(now, TIME_ZONE);
  const users = await db.collection('users').get();
  let sent = 0;

  for (const user of users.docs) {
    const d = user.data();
    const settings: Settings = { ...DEFAULT_SETTINGS, ...d.settings };
    const tokens: string[] = d.fcmTokens ?? [];
    // lastDigest makes a repeated delivery of the same run a no-op.
    if (!settings.push || !tokens.length || d.lastDigest === day) continue;

    const jobs = (await user.ref.collection('jobs').get()).docs.map((x) => ({ id: x.id, ...x.data() }) as Job);
    const items = todayItems(jobs, settings, now, TIME_ZONE).filter((i) => i.kind !== 'interview' || i.at <= endOfDay(now, TIME_ZONE));
    if (!items.length) continue;

    const { title, body } = digestText(items);
    const res = await messaging.sendEachForMulticast({
      tokens,
      data: { title, body, url: '/' },
      webpush: { headers: { Urgency: 'high', TTL: String(12 * 3600) } },
    });
    const dead = tokens.filter((_, i) => DEAD_TOKEN.has(res.responses[i].error?.code ?? ''));
    await user.ref.update({ lastDigest: day, ...(dead.length ? { fcmTokens: FieldValue.arrayRemove(...dead) } : {}) });
    sent += res.successCount;
  }
  console.log(`${meta.name} ${meta.executionId}: ${sent} notifications sent`);
});
