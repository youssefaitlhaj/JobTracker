import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isBlocked, safeGet } from './_fetch.ts';

test('blocks internal addresses in every IPv4/IPv6 spelling', () => {
  for (const ip of [
    '127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0',
    '::1', '::', '::ffff:127.0.0.1', '::ffff:7f00:1', '::7f00:1', '64:ff9b::7f00:1', '2002:7f00:1::',
    'fd00::1', 'fe80::1', 'not-an-ip',
  ]) assert.equal(isBlocked(ip), true, ip);
  for (const ip of ['93.184.216.34', '2606:4700:4700::1111', '::ffff:93.184.216.34']) assert.equal(isBlocked(ip), false, ip);
});

test('refuses literal and DNS-resolved internal hosts before connecting', async () => {
  for (const u of ['http://127.0.0.1/', 'http://[::ffff:127.0.0.1]/', 'http://[64:ff9b::a9fe:a9fe]/', 'http://localhost:9/']) {
    await assert.rejects(safeGet(new URL(u)), /not allowed/, u);
  }
  await assert.rejects(safeGet(new URL('file:///etc/passwd')), /Only http/);
});
