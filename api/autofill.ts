// POST /api/autofill { url } -> { company, role, location, salary }
// Fetches a job posting server-side (browsers can't, because of CORS) and parses it.
import { admin, json } from './_admin.js';
import { safeGet } from './_fetch.js';
import { parseJobPage } from '../src/lib/jobpage.js';

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!token) return json({ error: 'Sign in first' }, 401);
  let auth;
  try {
    auth = admin().auth;
  } catch (e) {
    console.error(e);
    return json({ error: 'Autofill is not set up on the server yet (FIREBASE_SERVICE_ACCOUNT is missing).' }, 500);
  }
  try {
    await auth.verifyIdToken(token);
  } catch {
    return json({ error: 'Your session expired. Sign in again.' }, 401);
  }

  let url: URL;
  try {
    url = new URL(String(((await req.json()) as { url?: unknown }).url));
  } catch {
    return json({ error: 'That is not a valid link' }, 400);
  }

  try {
    let res = await safeGet(url);
    for (let hop = 0; hop < 4 && res.location; hop++) {
      url = new URL(res.location, url); // safeGet re-checks every hop
      res = await safeGet(url);
    }
    if (res.status < 200 || res.status >= 300) return json({ error: `The job page answered ${res.status}. Fill the details in by hand.` }, 502);
    return json(parseJobPage(res.body));
  } catch (e) {
    const msg = e instanceof Error && e.name === 'TimeoutError' ? 'The job page took too long to answer' : e instanceof Error ? e.message : 'Could not read that page';
    return json({ error: msg }, 422);
  }
}
