import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseJobPage } from './jobpage.ts';

test('reads schema.org JobPosting JSON-LD', () => {
  const html = `<html><head><script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Frontend Engineer',
    hiringOrganization: { '@type': 'Organization', name: 'Orbit &amp; Pay' },
    jobLocationType: 'TELECOMMUTE',
    jobLocation: { address: { addressLocality: 'Lisbon' } },
    baseSalary: { currency: 'EUR', value: { minValue: 55000, maxValue: 65000, unitText: 'YEAR' } },
  })}</script></head></html>`;
  assert.deepEqual(parseJobPage(html), {
    role: 'Frontend Engineer', company: 'Orbit & Pay', location: 'Remote · Lisbon', salary: 'EUR 55,000 – 65,000', salaryPeriod: 'year',
  });
});

test('salary period: hourly and monthly map to a period, other units stay in the text', () => {
  const page = (unitText: string) => `<script type="application/ld+json">${JSON.stringify({
    '@type': 'JobPosting', title: 'Dev', hiringOrganization: 'Acme', baseSalary: { currency: 'EUR', value: { value: 30, unitText } },
  })}</script>`;
  assert.deepEqual([parseJobPage(page('HOUR')).salary, parseJobPage(page('HOUR')).salaryPeriod], ['EUR 30', 'hour']);
  assert.equal(parseJobPage(page('MONTH')).salaryPeriod, 'month');
  assert.deepEqual([parseJobPage(page('WEEK')).salary, parseJobPage(page('WEEK')).salaryPeriod], ['EUR 30 / week', '']);
});

test('finds JobPosting inside @graph and skips broken JSON blocks', () => {
  const html = `<script type="application/ld+json">{broken</script>
    <script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":"JobPosting","title":"UI Engineer","hiringOrganization":"Kestrel"}]}</script>`;
  const r = parseJobPage(html);
  assert.equal(r.role, 'UI Engineer');
  assert.equal(r.company, 'Kestrel');
});

test('falls back to Open Graph title patterns', () => {
  const li = `<meta property="og:title" content="Northwind Labs hiring Frontend Engineer in Lisbon | LinkedIn">`;
  assert.deepEqual([parseJobPage(li).company, parseJobPage(li).role], ['Northwind Labs', 'Frontend Engineer']);
  const at = `<title>React Developer at Lumen Health - Careers</title>`;
  const r = parseJobPage(at);
  assert.equal(r.role, 'React Developer');
  assert.equal(r.company, 'Lumen Health - Careers');
});
