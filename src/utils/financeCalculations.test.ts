import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAgingBuckets,
  calculateGstSummary,
  calculateInventoryHealth,
  calculateOverdueDays,
  calculateSalesTrendMetrics,
  enrichReceivables,
  formatIndianDate,
  formatINR,
  getAgingBucket,
  isValidGstin,
  verifyCalculationInvariants,
} from './financeCalculations';
import { createSampleDataset, getDashboardData } from '../services/dataService';

test('formatINR formats standard Indian Lakh and Crore grouping accurately', () => {
  assert.equal(formatINR(0), '₹0');
  assert.equal(formatINR(950), '₹950');
  assert.equal(formatINR(12500), '₹12,500');
  assert.equal(formatINR(1482500), '₹14,82,500');
  assert.equal(formatINR(125482500), '₹12,54,82,500');
  assert.equal(formatINR(-450000), '-₹4,50,000');
  assert.equal(formatINR(1482500, { compact: true }), '₹14.83 L');
  assert.equal(formatINR(12500000, { compact: true }), '₹1.25 Cr');
});

test('formatIndianDate formats ISO dates in DD-MMM-YYYY', () => {
  assert.equal(formatIndianDate('2026-12-08'), '08-Dec-2026');
  assert.equal(formatIndianDate('2026-01-05'), '05-Jan-2026');
  assert.equal(formatIndianDate('2026-08-17'), '17-Aug-2026');
});

test('calculateOverdueDays and getAgingBucket classify overdue buckets accurately', () => {
  assert.equal(calculateOverdueDays('2026-12-15', '2026-12-08'), 0);
  assert.equal(calculateOverdueDays('2026-12-08', '2026-12-08'), 0);
  assert.equal(calculateOverdueDays('2026-11-23', '2026-12-08'), 15);
  assert.equal(calculateOverdueDays('2026-10-24', '2026-12-08'), 45);
  assert.equal(calculateOverdueDays('2026-09-25', '2026-12-08'), 74);
  assert.equal(calculateOverdueDays('2026-08-17', '2026-12-08'), 113);

  assert.equal(getAgingBucket(0), '0-30');
  assert.equal(getAgingBucket(30), '0-30');
  assert.equal(getAgingBucket(31), '31-60');
  assert.equal(getAgingBucket(60), '31-60');
  assert.equal(getAgingBucket(61), '61-90');
  assert.equal(getAgingBucket(90), '61-90');
  assert.equal(getAgingBucket(91), '90+');
});

test('aging buckets sum strictly equals total pending receivables', () => {
  const sample = createSampleDataset();
  const enriched = enrichReceivables(sample.receivables, sample.company.asOfDate);
  const buckets = calculateAgingBuckets(enriched);
  const bucketTotal = buckets.reduce((acc, b) => acc + b.amount, 0);
  const recTotal = enriched.reduce((acc, r) => acc + r.amountDue, 0);
  assert.equal(bucketTotal, recTotal);
  assert.equal(buckets.length, 4);
});

test('GST summary satisfies CGST + SGST + IGST === Output GST and Net GST Payable math', () => {
  const sample = createSampleDataset();
  const gst = calculateGstSummary(
    5480000,
    sample.receivables,
    sample.company.gstin,
    493752,
    sample.company.asOfDate
  );
  assert.equal(gst.outputCgst + gst.outputSgst + gst.outputIgst, gst.totalOutputGst);
  assert.equal(gst.netGstPayable, Math.max(0, gst.totalOutputGst - gst.inputTaxCredit));
  assert.equal(gst.filingDueDate, '2027-01-20');
});

test('inventory health identifies critical, reorder, and healthy SKUs properly', () => {
  const sample = createSampleDataset();
  const inv = calculateInventoryHealth(sample.inventory);
  assert.equal(inv.totalSkus, sample.inventory.length);
  assert.equal(inv.lowStockAlertCount, inv.criticalCount + inv.reorderCount);
  assert.ok(inv.criticalCount >= 2);
  assert.ok(inv.reorderCount >= 2);
});

test('sales trend metrics compute MoM change accurately', () => {
  const metrics = calculateSalesTrendMetrics([
    { monthKey: '2026-11', monthLabel: 'Nov 2026', sales: 5000000, collections: 4500000 },
    { monthKey: '2026-12', monthLabel: 'Dec 2026', sales: 5500000, collections: 5000000 },
  ]);
  assert.equal(metrics.momChangePercent, 10);
  assert.equal(metrics.currentMonthSales, 5500000);
});

test('all default dashboard calculation invariants pass', () => {
  const data = getDashboardData();
  const checks = verifyCalculationInvariants(data);
  assert.ok(checks.length >= 6);
  for (const check of checks) {
    assert.equal(check.passed, true, `Invariant failed: ${check.label}`);
  }
  assert.equal(isValidGstin('24AABCA8421K1Z5'), true);
  assert.equal(isValidGstin('INVALID-GST'), false);
});
