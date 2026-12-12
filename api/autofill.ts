// POST /api/autofill { url } -> { company, role, location, salary }
// Fetches a job posting server-side (browsers can't, because of CORS) and parses it.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { admin, json } from './_admin.js';
import { parseJobPage } from '../src/lib/jobpage.js';

const MAX_BYTES = 3_000_000;

function isPrivate(ip: string): boolean {
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a, b] = v4.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6);
}

// Refuse links that point at internal addresses, so this can't be used to probe Vercel's network.
// shortcut: DNS is checked before fetch, not pinned for it (rebinding window); fine behind sign-in, revisit if opened to others.
async function assertPublic(u: URL) {
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('Only http(s) links are supported');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  if (!addrs.length || addrs.some(isPrivate)) throw new Error('That address is not allowed');
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export async function POST(req: Request) {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!token) return json({ error: 'Sign in first' }, 401);
  try {
    await admin().auth.verifyIdToken(token);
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
    let res: Response | undefined;
    for (let hop = 0; hop < 5; hop++) {
      await assertPublic(url);
      res = await fetch(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; JobTracker/1.0)', accept: 'text/html,application/xhtml+xml', 'accept-language': 'en' },
      });
      const next = res.status >= 300 && res.status < 400 && res.headers.get('location');
      if (!next) break;
      url = new URL(next, url); // each hop is re-checked
    }
    if (!res || !res.ok) return json({ error: `The job page answered ${res?.status ?? 'nothing'}. Fill the details in by hand.` }, 502);
    return json(parseJobPage(await readCapped(res)));
  } catch (e) {
    const msg = e instanceof Error && e.name === 'TimeoutError' ? 'The job page took too long to answer' : e instanceof Error ? e.message : 'Could not read that page';
    return json({ error: msg }, 422);
  }
}
