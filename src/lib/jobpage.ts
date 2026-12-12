// Pulls company, role, location and salary out of a job posting's HTML.
// Most job boards embed schema.org JobPosting JSON-LD; Open Graph tags are the fallback.

export interface JobInfo { company: string; role: string; location: string; salary: string; salaryPeriod: 'hour' | 'month' | 'year' | '' }

const PERIODS: Record<string, JobInfo['salaryPeriod']> = { HOUR: 'hour', MONTH: 'month', YEAR: 'year', ANNUAL: 'year', YEARLY: 'year' };

const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|#39|lt|gt|nbsp);/gi, (_, e: string) => {
    const k = e.toLowerCase();
    if (k[0] === '#') return String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
    return ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' } as Record<string, string>)[k];
  }).trim();

const stripTags = (s: string) => decode(s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '));

function meta(html: string, key: string): string {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, 'i');
  const tag = html.match(re)?.[0];
  return tag ? decode(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? '') : '';
}

function findPosting(node: unknown): Record<string, any> | null {
  if (Array.isArray(node)) {
    for (const n of node) { const hit = findPosting(n); if (hit) return hit; }
    return null;
  }
  if (!node || typeof node !== 'object') return null;
  const o = node as Record<string, any>;
  const type = o['@type'];
  if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) return o;
  return o['@graph'] ? findPosting(o['@graph']) : null;
}

function placeOf(p: Record<string, any>): string {
  const remote = /TELECOMMUTE/i.test(String(p.jobLocationType ?? ''));
  const locs = [p.jobLocation].flat().filter(Boolean);
  const names = locs.map((l: any) => {
    const a = l.address ?? {};
    return typeof a === 'string' ? a : a.addressLocality || a.addressRegion || (typeof a.addressCountry === 'string' ? a.addressCountry : a.addressCountry?.name) || '';
  }).filter(Boolean);
  const place = [...new Set(names)].slice(0, 2).join(' / ');
  return remote ? (place ? `Remote · ${place}` : 'Remote') : place;
}

function salaryOf(p: Record<string, any>): Pick<JobInfo, 'salary' | 'salaryPeriod'> {
  const none = { salary: '', salaryPeriod: '' as const };
  const b = p.baseSalary ?? p.estimatedSalary;
  if (!b || typeof b !== 'object') return none;
  const v = b.value ?? {};
  const cur = b.currency ?? v.currency ?? '';
  const fmt = (n: unknown) => (typeof n === 'number' || /^\d+(\.\d+)?$/.test(String(n)) ? Number(n).toLocaleString('en') : '');
  const lo = fmt(v.minValue ?? v.value), hi = fmt(v.maxValue);
  if (!lo) return none;
  const unit = String(v.unitText ?? b.unitText ?? '').toUpperCase();
  const period = PERIODS[unit] ?? '';
  // A unit we can't store as a period (week, day) stays in the text.
  const extra = unit && !period ? ` / ${unit.toLowerCase()}` : '';
  return { salary: `${cur ? cur + ' ' : ''}${lo}${hi && hi !== lo ? ` – ${hi}` : ''}${extra}`, salaryPeriod: period };
}

export function parseJobPage(html: string): JobInfo {
  const info: JobInfo = { company: '', role: '', location: '', salary: '', salaryPeriod: '' };
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const p = findPosting(data);
    if (!p) continue;
    info.role = stripTags(String(p.title ?? ''));
    const org = p.hiringOrganization;
    info.company = stripTags(String((typeof org === 'string' ? org : org?.name) ?? ''));
    info.location = placeOf(p);
    Object.assign(info, salaryOf(p));
    break;
  }
  if (!info.role || !info.company) {
    const title = meta(html, 'og:title') || stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
    const clean = title.split(/\s+[|·]\s+/)[0];
    const at = clean.match(/^(.+?)\s+(?:at|@|chez)\s+(.+)$/i);
    const hiring = clean.match(/^(.+?)\s+hiring\s+(.+?)(?:\s+in\s+.+)?$/i); // LinkedIn: "Acme hiring Frontend Engineer in Lisbon"
    if (!info.role) info.role = hiring ? hiring[2] : at ? at[1] : clean;
    if (!info.company) info.company = hiring ? hiring[1] : at ? at[2] : meta(html, 'og:site_name');
  }
  return info;
}
