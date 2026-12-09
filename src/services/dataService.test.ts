import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateReminder,
  getDashboardData,
  getSampleCsvTemplate,
  getSampleTallyXmlTemplate,
  importCsvOrXml,
  normalizeDateString,
} from './dataService';

test('normalizeDateString handles ISO, Tally YYYYMMDD, DD-MMM-YYYY, and DD/MM/YYYY', () => {
  assert.equal(normalizeDateString('2026-11-14'), '2026-11-14');
  assert.equal(normalizeDateString('20260728'), '2026-07-28');
  assert.equal(normalizeDateString('14-Nov-2026'), '2026-11-14');
  assert.equal(normalizeDateString('05/09/2026'), '2026-09-05');
  assert.equal(normalizeDateString('not-a-date'), null);
});

test('importCsvOrXml parses valid CSV and recalculates dashboard invariants', () => {
  const csv = getSampleCsvTemplate();
  const result = importCsvOrXml(csv, 'distributor_receivables.csv');
  assert.equal(result.success, true);
  assert.ok(result.dataset);
  assert.equal(result.summary?.rowsParsed, 5);

  const dashboard = getDashboardData(result.dataset);
  assert.equal(dashboard.receivables.length, 5);
  assert.equal(
    dashboard.kpis.totalPendingReceivables,
    725000 + 412000 + 358000 + 289500 + 195000
  );
  const bucketSum = dashboard.agingBuckets.reduce((s, b) => s + b.amount, 0);
  assert.equal(bucketSum, dashboard.kpis.totalPendingReceivables);
});

test('importCsvOrXml parses valid Tally XML envelope cleanly', () => {
  const xml = getSampleTallyXmlTemplate();
  const result = importCsvOrXml(xml, 'tally_sales_export.xml');
  assert.equal(result.success, true);
  assert.ok(result.dataset);
  assert.equal(result.summary?.rowsParsed, 4);
  assert.equal(result.summary?.sourceType, 'tally-xml');

  const dashboard = getDashboardData(result.dataset);
  assert.equal(dashboard.receivables[0].partyName, 'Kalyani Engineering Works');
  assert.equal(dashboard.receivables[0].amountDue, 840000);
});

test('importCsvOrXml returns clear validation errors for malformed CSV/XML/empty files', () => {
  const emptyRes = importCsvOrXml('', 'empty.csv');
  assert.equal(emptyRes.success, false);
  assert.ok(emptyRes.errors[0].includes('empty'));

  const badCsv = importCsvOrXml('ColA,ColB\nfoo,bar', 'bad.csv');
  assert.equal(badCsv.success, false);
  assert.ok(badCsv.errors[0].includes('Missing required CSV column'));

  const badXml = importCsvOrXml('<ENVELOPE><BODY></BODY>', 'broken.xml');
  assert.equal(badXml.success, false);
  assert.ok(badXml.errors[0].includes('Unclosed <ENVELOPE>'));

  const wrongExt = importCsvOrXml('hello world', 'notes.txt');
  assert.equal(wrongExt.success, false);
  assert.ok(wrongExt.errors[0].includes('Unsupported file extension'));
});

test('generateReminder outputs properly formatted English and Hinglish drafts', () => {
  const data = getDashboardData();
  const mehta = data.receivables.find((r) => r.partyName.includes('Mehta'));
  assert.ok(mehta);

  const enWa = generateReminder(mehta, { language: 'english', channel: 'whatsapp' });
  assert.equal(enWa.tone, 'Escalated');
  assert.ok(enWa.body.includes('₹6,45,000'));
  assert.ok(enWa.body.includes('17-Aug-2026'));

  const hiEmail = generateReminder(mehta, { language: 'hinglish', channel: 'email' });
  assert.ok(hiEmail.body.includes('Namaste'));
  assert.ok(hiEmail.body.includes('NEFT/RTGS'));
});
