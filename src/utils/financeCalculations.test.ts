import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';
import {
  calculateAgingBuckets,
  calculateGstSummary,
  calculateInventoryHealth,
  calculateOverdueDays,
  calculateSalesTrendMetrics,
  enrichReceivables,
  formatINR,
  formatIndianDate,
  getAgingBucket,
  getReceivableStatus,
  isValidGstin,
  verifyCalculationInvariants,
} from './financeCalculations';
import type {
  AgingBucketKey,
  EnrichedReceivable,
  EnrichedReceivable as EnrichedRec,
  InventorySku,
  MonthlySalesPoint,
  ReceivableRecord,
  ReceivableStatus,
} from '../types/ops';

describe('financeCalculations', () => {
  const REFERENCE_DATE = '2026-12-08';

  const baseReceivable: ReceivableRecord = {
    id: 'REC-001',
    partyName: 'Test Party',
    city: 'Ahmedabad',
    state: 'Gujarat',
    gstin: '24AABCA8421K1Z5',
    invoiceNo: 'INV-001',
    invoiceDate: '2026-11-01',
    dueDate: '2026-12-01',
    amountDue: 100000,
    invoiceTotal: 118000,
    gstRate: 18,
    contactPerson: 'Contact',
    contactPhone: '+91 99999 99999',
    contactEmail: 'test@example.com',
  };

  describe('formatINR', () => {
    it('formats Indian numbering with commas', () => {
      expect(formatINR(100)).toBe('₹100');
      expect(formatINR(1000)).toBe('₹1,000');
      expect(formatINR(100000)).toBe('₹1,00,000');
      expect(formatINR(10000000)).toBe('₹1,00,00,000');
      expect(formatINR(1000000000)).toBe('₹1,00,00,00,000');
    });

    it('handles compact mode', () => {
      expect(formatINR(100000, { compact: true })).toBe('₹1.00 L');
      expect(formatINR(1500000, { compact: true })).toBe('₹15.00 L');
      expect(formatINR(12500000, { compact: true })).toBe('₹1.25 Cr');
      expect(formatINR(99999, { compact: true })).toBe('₹100.0 K');
    });

    it('handles negative numbers', () => {
      expect(formatINR(-50000)).toBe('-₹50,000');
      expect(formatINR(-50000, { compact: true })).toBe('-₹50.0 K');
      expect(formatINR(-500000, { compact: true })).toBe('-₹5.00 L');
    });

    it('handles zero', () => {
      expect(formatINR(0)).toBe('₹0');
    });

    it('handles decimals', () => {
      expect(formatINR(123456.78, { decimals: 2 })).toBe('₹1,23,456.78');
    });
  });

  describe('formatIndianDate', () => {
    it('formats ISO dates correctly', () => {
      expect(formatIndianDate('2026-12-08')).toBe('08-Dec-2026');
      expect(formatIndianDate('2026-01-01')).toBe('01-Jan-2026');
      expect(formatIndianDate('2026-07-15')).toBe('15-Jul-2026');
    });

    it('handles Date objects', () => {
      expect(formatIndianDate(new Date('2026-12-08T00:00:00.000Z'))).toBe(
        '08-Dec-2026'
      );
    });
  });

  describe('calculateOverdueDays', () => {
    it('returns 0 for future due dates', () => {
      expect(calculateOverdueDays('2026-12-15', REFERENCE_DATE)).toBe(0);
      expect(calculateOverdueDays('2026-12-08', REFERENCE_DATE)).toBe(0);
    });

    it('calculates correct overdue days', () => {
      expect(calculateOverdueDays('2026-12-07', REFERENCE_DATE)).toBe(1);
      expect(calculateOverdueDays('2026-11-30', REFERENCE_DATE)).toBe(8);
      expect(calculateOverdueDays('2026-10-01', REFERENCE_DATE)).toBe(68);
    });

    it('handles invalid dates gracefully', () => {
      expect(calculateOverdueDays('invalid', REFERENCE_DATE)).toBe(0);
      expect(calculateOverdueDays('2026-12-08', 'invalid')).toBe(0);
    });
  });

  describe('getAgingBucket', () => {
    it('maps days to correct buckets', () => {
      expect(getAgingBucket(0)).toBe('0-30');
      expect(getAgingBucket(15)).toBe('0-30');
      expect(getAgingBucket(30)).toBe('0-30');
      expect(getAgingBucket(31)).toBe('31-60');
      expect(getAgingBucket(45)).toBe('31-60');
      expect(getAgingBucket(60)).toBe('31-60');
      expect(getAgingBucket(61)).toBe('61-90');
      expect(getAgingBucket(75)).toBe('61-90');
      expect(getAgingBucket(90)).toBe('61-90');
      expect(getAgingBucket(91)).toBe('90+');
      expect(getAgingBucket(120)).toBe('90+');
    });
  });

  describe('getReceivableStatus', () => {
    it('maps days to correct status', () => {
      expect(getReceivableStatus(0)).toBe('Current');
      expect(getReceivableStatus(-5)).toBe('Current');
      expect(getReceivableStatus(15)).toBe('Overdue');
      expect(getReceivableStatus(30)).toBe('Overdue');
      expect(getReceivableStatus(45)).toBe('Overdue');
      expect(getReceivableStatus(60)).toBe('Overdue');
      expect(getReceivableStatus(61)).toBe('Critical');
      expect(getReceivableStatus(120)).toBe('Critical');
    });
  });

  describe('enrichReceivables', () => {
    it('adds calculated fields to receivables', () => {
      const receivables = [
        { ...baseReceivable, dueDate: '2026-12-15' }, // Current
        { ...baseReceivable, id: 'REC-002', dueDate: '2026-11-30' }, // 8 days overdue
        { ...baseReceivable, id: 'REC-003', dueDate: '2026-10-01' }, // 68 days overdue
      ];
      const enriched = enrichReceivables(receivables, REFERENCE_DATE);
      expect(enriched).toHaveLength(3);
      expect(enriched[0].daysOverdue).toBe(0);
      expect(enriched[0].agingBucket).toBe('0-30');
      expect(enriched[0].status).toBe('Current');
      expect(enriched[1].daysOverdue).toBe(8);
      expect(enriched[1].agingBucket).toBe('0-30');
      expect(enriched[1].status).toBe('Overdue');
      expect(enriched[2].daysOverdue).toBe(68);
      expect(enriched[2].agingBucket).toBe('61-90');
      expect(enriched[2].status).toBe('Critical');
    });

    it('attaches latest follow-up log per receivable', () => {
      const followUps = [
        {
          id: 1,
          receivableId: 'REC-001',
          partyName: 'Test Party',
          invoiceNo: 'INV-001',
          channel: 'whatsapp' as const,
          sentAt: '2026-12-05T10:00:00.000Z',
          note: 'Sent reminder',
        },
        {
          id: 2,
          receivableId: 'REC-001',
          partyName: 'Test Party',
          invoiceNo: 'INV-001',
          channel: 'email' as const,
          sentAt: '2026-12-06T10:00:00.000Z',
          note: 'Email follow-up',
        },
      ];
      const enriched = enrichReceivables([baseReceivable], REFERENCE_DATE, followUps);
      expect(enriched[0].lastFollowUp).toBeDefined();
      expect(enriched[0].lastFollowUp?.id).toBe(2); // Latest by sentAt
      expect(enriched[0].lastFollowUp?.channel).toBe('email');
    });
  });

  describe('calculateAgingBuckets', () => {
    it('aggregates amounts and counts correctly', () => {
      const enriched: EnrichedReceivable[] = [
        {
          ...baseReceivable,
          amountDue: 50000,
          daysOverdue: 0,
          agingBucket: '0-30',
          status: 'Current',
        },
        {
          ...baseReceivable,
          id: 'REC-002',
          amountDue: 30000,
          daysOverdue: 15,
          agingBucket: '0-30',
          status: 'Overdue',
        },
        {
          ...baseReceivable,
          id: 'REC-003',
          amountDue: 20000,
          daysOverdue: 45,
          agingBucket: '31-60',
          status: 'Overdue',
        },
        {
          ...baseReceivable,
          id: 'REC-004',
          amountDue: 10000,
          daysOverdue: 95,
          agingBucket: '90+',
          status: 'Critical',
        },
      ];
      const buckets = calculateAgingBuckets(enriched);
      expect(buckets).toHaveLength(4);

      const b0_30 = buckets.find((b) => b.key === '0-30')!;
      expect(b0_30.amount).toBe(80000);
      expect(b0_30.count).toBe(2);
      expect(b0_30.percentage).toBeCloseTo(72.7, 1);

      const b31_60 = buckets.find((b) => b.key === '31-60')!;
      expect(b31_60.amount).toBe(20000);
      expect(b31_60.count).toBe(1);

      const b61_90 = buckets.find((b) => b.key === '61-90')!;
      expect(b61_90.amount).toBe(0);
      expect(b61_90.count).toBe(0);

      const b90 = buckets.find((b) => b.key === '90+')!;
      expect(b90.amount).toBe(10000);
      expect(b90.count).toBe(1);
    });

    it('preserves exact sum invariant', () => {
      const enriched: EnrichedReceivable[] = [
        {
          ...baseReceivable,
          amountDue: 12345,
          daysOverdue: 0,
          agingBucket: '0-30',
          status: 'Current',
        },
        {
          ...baseReceivable,
          id: 'REC-002',
          amountDue: 67890,
          daysOverdue: 45,
          agingBucket: '31-60',
          status: 'Overdue',
        },
      ];
      const buckets = calculateAgingBuckets(enriched);
      const bucketSum = buckets.reduce((sum, b) => sum + b.amount, 0);
      const totalAmount = enriched.reduce((sum, r) => sum + r.amountDue, 0);
      expect(bucketSum).toBe(totalAmount);
    });

    it('handles empty array', () => {
      const buckets = calculateAgingBuckets([]);
      expect(buckets).toHaveLength(4);
      expect(buckets.every((b) => b.amount === 0 && b.count === 0)).toBe(true);
    });
  });

  describe('calculateSalesTrendMetrics', () => {
    const salesHistory: MonthlySalesPoint[] = [
      { monthKey: '2026-07', monthLabel: 'Jul 2026', sales: 4000000, collections: 3800000 },
      { monthKey: '2026-08', monthLabel: 'Aug 2026', sales: 4500000, collections: 4200000 },
      { monthKey: '2026-09', monthLabel: 'Sep 2026', sales: 5000000, collections: 4700000 },
      { monthKey: '2026-10', monthLabel: 'Oct 2026', sales: 5500000, collections: 5000000 },
      { monthKey: '2026-11', monthLabel: 'Nov 2026', sales: 6000000, collections: 5500000 },
      { monthKey: '2026-12', monthLabel: 'Dec 2026', sales: 6500000, collections: 5800000 },
    ];

    it('calculates MoM change correctly', () => {
      const metrics = calculateSalesTrendMetrics(salesHistory);
      expect(metrics.currentMonthSales).toBe(6500000);
      expect(metrics.previousMonthSales).toBe(6000000);
      expect(metrics.momChangePercent).toBeCloseTo(8.3, 1);
      expect(metrics.sixMonthTotalSales).toBe(31500000);
      expect(metrics.collectionEfficiencyPercent).toBeCloseTo(92.1, 1);
    });

    it('handles single month history', () => {
      const metrics = calculateSalesTrendMetrics([salesHistory[0]]);
      expect(metrics.momChangePercent).toBe(0);
      expect(metrics.previousMonthLabel).toBe('Prior Period');
    });

    it('handles empty history', () => {
      const metrics = calculateSalesTrendMetrics([]);
      expect(metrics.currentMonthSales).toBe(0);
      expect(metrics.momChangePercent).toBe(0);
    });
  });

  describe('calculateGstSummary', () => {
    const receivables: ReceivableRecord[] = [
      { ...baseReceivable, gstin: '24AABCA8421K1Z5', amountDue: 100000, invoiceTotal: 118000 }, // Intra
      { ...baseReceivable, id: 'REC-002', gstin: '27AABCA8421K1Z5', amountDue: 200000, invoiceTotal: 236000 }, // Inter
    ];

    it('calculates CGST/SGST/IGST split correctly', () => {
      const summary = calculateGstSummary(
        1180000, // monthly sales
        receivables,
        '24AABCA8421K1Z5', // company Gujarat
        50000, // ITC
        REFERENCE_DATE
      );
      expect(summary.taxableTurnover).toBeGreaterThan(0);
      expect(summary.outputCgst).toBeGreaterThan(0);
      expect(summary.outputSgst).toBeGreaterThan(0);
      expect(summary.outputIgst).toBeGreaterThan(0);
      expect(summary.totalOutputGst).toBe(
        summary.outputCgst + summary.outputSgst + summary.outputIgst
      );
      expect(summary.netGstPayable).toBe(
        Math.max(0, summary.totalOutputGst - summary.inputTaxCredit)
      );
    });

    it('handles zero ITC', () => {
      const summary = calculateGstSummary(
        1180000,
        receivables,
        '24AABCA8421K1Z5',
        0,
        REFERENCE_DATE
      );
      expect(summary.netGstPayable).toBe(summary.totalOutputGst);
    });

    it('calculates correct filing due date', () => {
      const summary = calculateGstSummary(
        1180000,
        receivables,
        '24AABCA8421K1Z5',
        50000,
        '2026-12-08'
      );
      expect(summary.filingDueDate).toBe('2027-01-20');
    });
  });

  describe('calculateInventoryHealth', () => {
    const inventory: InventorySku[] = [
      {
        skuCode: 'SKU-001',
        name: 'Critical Item',
        category: 'Test',
        unit: 'Pcs',
        currentStock: 5,
        reorderLevel: 20,
        monthlyVelocity: 30,
        unitPrice: 1000,
        warehouseBin: 'A-01',
      },
      {
        skuCode: 'SKU-002',
        name: 'Reorder Item',
        category: 'Test',
        unit: 'Pcs',
        currentStock: 15,
        reorderLevel: 20,
        monthlyVelocity: 30,
        unitPrice: 1000,
        warehouseBin: 'A-02',
      },
      {
        skuCode: 'SKU-003',
        name: 'Healthy Item',
        category: 'Test',
        unit: 'Pcs',
        currentStock: 100,
        reorderLevel: 20,
        monthlyVelocity: 30,
        unitPrice: 1000,
        warehouseBin: 'A-03',
      },
    ];

    it('classifies status correctly', () => {
      const health = calculateInventoryHealth(inventory);
      const critical = health.items.find((i) => i.skuCode === 'SKU-001');
      const reorder = health.items.find((i) => i.skuCode === 'SKU-002');
      const healthy = health.items.find((i) => i.skuCode === 'SKU-003');
      expect(critical?.status).toBe('Critical');
      expect(reorder?.status).toBe('Reorder');
      expect(healthy?.status).toBe('Healthy');
    });

    it('sorts Critical first, then Reorder, then Healthy by velocity', () => {
      const health = calculateInventoryHealth(inventory);
      const statuses = health.items.map((i) => i.status);
      const criticalIndex = statuses.indexOf('Critical');
      const reorderIndex = statuses.indexOf('Reorder');
      const healthyIndex = statuses.indexOf('Healthy');
      expect(criticalIndex).toBeLessThan(reorderIndex);
      expect(reorderIndex).toBeLessThan(healthyIndex);
    });

    it('calculates days of cover and suggested reorder qty', () => {
      const health = calculateInventoryHealth(inventory);
      const critical = health.items.find((i) => i.skuCode === 'SKU-001')!;
      expect(critical.daysOfCover).toBe(5); // 5 / (30/30) = 5
      expect(critical.suggestedReorderQty).toBeGreaterThan(0);
    });

    it('handles zero velocity', () => {
      const zeroVel: InventorySku[] = [
        {
          ...inventory[0],
          skuCode: 'SKU-004',
          monthlyVelocity: 0,
          currentStock: 100,
        },
      ];
      const health = calculateInventoryHealth(zeroVel);
      expect(health.items[0].daysOfCover).toBe(999);
      expect(health.items[0].status).toBe('Healthy');
    });
  });

  describe('isValidGstin', () => {
    it('validates correct GSTINs', () => {
      expect(isValidGstin('24AABCA8421K1Z5')).toBe(true);
      expect(isValidGstin('27AABCV7741M1Z2')).toBe(true);
      expect(isValidGstin('08AABCJ6120D1Z5')).toBe(true);
    });

    it('rejects invalid GSTINs', () => {
      expect(isValidGstin('24AABCA8421K1Z')).toBe(false); // too short
      expect(isValidGstin('24AABCA8421K1Z56')).toBe(false); // too long
      expect(isValidGstin('XXAABCA8421K1Z5')).toBe(false); // invalid state code
      expect(isValidGstin('')).toBe(false);
    });
  });

  describe('verifyCalculationInvariants', () => {
    it('passes with consistent data', () => {
      const enriched: EnrichedReceivable[] = [
        {
          ...baseReceivable,
          amountDue: 50000,
          daysOverdue: 0,
          agingBucket: '0-30',
          status: 'Current',
        },
        {
          ...baseReceivable,
          id: 'REC-002',
          amountDue: 50000,
          daysOverdue: 45,
          agingBucket: '31-60',
          status: 'Overdue',
        },
      ];
      const buckets = calculateAgingBuckets(enriched);
      const health = calculateInventoryHealth([
        {
          skuCode: 'SKU-001',
          name: 'Item',
          category: 'Test',
          unit: 'Pcs',
          currentStock: 100,
          reorderLevel: 20,
          monthlyVelocity: 30,
          unitPrice: 1000,
          warehouseBin: 'A-01',
        },
      ]);
      const gst = calculateGstSummary(
        1180000,
        [baseReceivable],
        '24AABCA8421K1Z5',
        50000,
        REFERENCE_DATE
      );
      const kpis = {
        totalMonthlySales: 1180000,
        salesMomPercent: 0,
        previousMonthLabel: 'Nov 2026',
        totalPendingReceivables: 100000,
        overdueReceivables: 50000,
        overdueInvoiceCount: 1,
        lowStockSkuAlerts: 0,
        criticalSkuCount: 0,
        reorderSkuCount: 0,
        netGstPayable: gst.netGstPayable,
      };
      const invariants = verifyCalculationInvariants({
        kpis,
        agingBuckets: buckets,
        receivables: enriched,
        gstSummary: gst,
        inventoryHealth: health,
      });
      expect(invariants.every((i) => i.passed)).toBe(true);
    });

    it('fails aging bucket sum invariant', () => {
      const enriched: EnrichedReceivable[] = [
        {
          ...baseReceivable,
          amountDue: 50000,
          daysOverdue: 0,
          agingBucket: '0-30',
          status: 'Current',
        },
      ];
      // Create inconsistent buckets (sum != total)
      const buckets = [
        { key: '0-30' as AgingBucketKey, label: '0–30 Days', amount: 25000, count: 1, percentage: 50 },
        { key: '31-60' as AgingBucketKey, label: '31–60 Days', amount: 0, count: 0, percentage: 0 },
        { key: '61-90' as AgingBucketKey, label: '61–90 Days', amount: 0, count: 0, percentage: 0 },
        { key: '90+' as AgingBucketKey, label: '90+ Days', amount: 0, count: 0, percentage: 0 },
      ];
      const health = calculateInventoryHealth([]);
      const gst = calculateGstSummary(1180000, [], '24AABCA8421K1Z5', 0, REFERENCE_DATE);
      const kpis = {
        totalMonthlySales: 1180000,
        salesMomPercent: 0,
        previousMonthLabel: 'Nov 2026',
        totalPendingReceivables: 50000,
        overdueReceivables: 0,
        overdueInvoiceCount: 0,
        lowStockSkuAlerts: 0,
        criticalSkuCount: 0,
        reorderSkuCount: 0,
        netGstPayable: 0,
      };
      const invariants = verifyCalculationInvariants({
        kpis,
        agingBuckets: buckets,
        receivables: enriched,
        gstSummary: gst,
        inventoryHealth: health,
      });
      const agingInvariant = invariants.find((i) => i.id === 'aging-bucket-sum');
      expect(agingInvariant?.passed).toBe(false);
    });
  });
});