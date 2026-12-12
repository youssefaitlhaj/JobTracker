// Fetching user-supplied URLs without reaching internal networks (SSRF guard).
// The address check runs inside the socket's DNS lookup, so the IP that is checked is the
// IP that is connected to (no rebinding window), and it re-runs on every redirect hop.
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';

const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) blocked.addSubnet(net, prefix, 'ipv4');
for (const [net, prefix] of [
  ['::', 96], // unspecified, loopback, IPv4-compatible
  ['64:ff9b::', 96], ['64:ff9b:1::', 48], // NAT64
  ['2002::', 16], // 6to4
  ['100::', 64], ['2001::', 32], ['2001:db8::', 32], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
] as const) blocked.addSubnet(net, prefix, 'ipv6');
// IPv4-mapped IPv6 (::ffff:a.b.c.d) is matched against the IPv4 rules by BlockList itself.

export function isBlocked(ip: string): boolean {
  const v = isIP(ip);
  return v === 0 || blocked.check(ip, v === 4 ? 'ipv4' : 'ipv6');
}

const notAllowed = () => Object.assign(new Error('That address is not allowed'), { code: 'EBLOCKED' });

// Node's lookup signature is heavily overloaded; this matches what http(s).request calls.
function guardedLookup(host: string, opts: { all?: boolean }, cb: (...args: any[]) => void) {
  dnsLookup(host, { ...opts, all: true }, (err, addrs) => {
    const list = addrs as unknown as LookupAddress[];
    if (err) return cb(err);
    if (!list.length || list.some((a) => isBlocked(a.address))) return cb(notAllowed());
    if (opts.all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
}

export interface Fetched { status: number; location?: string; body: string }

/** One GET, no redirect following, body capped at maxBytes, total time capped at timeoutMs. */
export function safeGet(u: URL, { maxBytes = 3_000_000, timeoutMs = 8000 } = {}): Promise<Fetched> {
  return new Promise((resolve, reject) => {
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return reject(new Error('Only http(s) links are supported'));
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (isIP(host) && isBlocked(host)) return reject(notAllowed()); // literals skip DNS lookup
    const req = (u.protocol === 'https:' ? https : http).request(u, {
      lookup: guardedLookup as never,
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; JobTracker/1.0)', accept: 'text/html,application/xhtml+xml', 'accept-language': 'en' },
    }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        res.resume();
        return done(() => resolve({ status, location: res.headers.location, body: '' }));
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (c: Buffer) => { chunks.push(c); size += c.length; if (size >= maxBytes) res.destroy(); });
      res.on('close', () => done(() => resolve({ status, body: Buffer.concat(chunks).toString('utf8') })));
      res.on('error', (e) => done(() => reject(e)));
    });
    const timer = setTimeout(() => req.destroy(Object.assign(new Error('The job page took too long to answer'), { name: 'TimeoutError' })), timeoutMs);
    const done = (f: () => void) => { clearTimeout(timer); f(); };
    req.on('error', (e) => done(() => reject(e)));
    req.end();
  });
}
