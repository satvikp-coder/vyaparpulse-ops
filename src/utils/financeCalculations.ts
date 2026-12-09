import type {
  AgingBucketKey,
  AgingBucketSummary,
  DashboardData,
  EnrichedInventorySku,
  EnrichedReceivable,
  FollowUpLog,
  GstSummary,
  InventoryHealthSummary,
  InventorySku,
  InventoryStatus,
  InvariantCheck,
  MonthlySalesPoint,
  ReceivableRecord,
  ReceivableStatus,
  SalesTrendMetrics,
} from '../types/ops';

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

/**
 * Formats a number in the Indian numbering system with ₹ prefix.
 * Examples:
 *  - formatINR(1482500) => "₹14,82,500"
 *  - formatINR(1482500, { compact: true }) => "₹14.83 L"
 *  - formatINR(12500000, { compact: true }) => "₹1.25 Cr"
 */
export function formatINR(
  amount: number,
  options: { compact?: boolean; decimals?: number } = {}
): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const isNegative = safeAmount < 0;
  const absValue = Math.abs(safeAmount);
  const sign = isNegative ? '-' : '';

  if (options.compact) {
    if (absValue >= 1_00_00_000) {
      const val = Math.round((absValue / 1_00_00_000 + Number.EPSILON) * 100) / 100;
      return `${sign}₹${val.toFixed(2)} Cr`;
    }
    if (absValue >= 1_00_000) {
      const val = Math.round((absValue / 1_00_000 + Number.EPSILON) * 100) / 100;
      return `${sign}₹${val.toFixed(2)} L`;
    }
    if (absValue >= 1_000) {
      const val = Math.round((absValue / 1_000 + Number.EPSILON) * 10) / 10;
      return `${sign}₹${val.toFixed(1)} K`;
    }
    return `${sign}₹${Math.round(absValue)}`;
  }

  const decimals = options.decimals ?? 0;
  const fixed = absValue.toFixed(decimals);
  const [integerPart, decimalPart] = fixed.split('.');

  let formattedInt = integerPart;
  if (integerPart.length > 3) {
    const lastThree = integerPart.slice(-3);
    const otherDigits = integerPart.slice(0, -3);
    const grouped = otherDigits.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    formattedInt = `${grouped},${lastThree}`;
  }

  return decimalPart !== undefined
    ? `${sign}₹${formattedInt}.${decimalPart}`
    : `${sign}₹${formattedInt}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) or Date into DD-MMM-YYYY (e.g., 08-Dec-2026).
 */
export function formatIndianDate(dateInput: string | Date): string {
  if (typeof dateInput === 'string') {
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateInput.trim());
    if (isoMatch) {
      const year = Number(isoMatch[1]);
      const monthIndex = Number(isoMatch[2]) - 1;
      const day = Number(isoMatch[3]);
      if (monthIndex >= 0 && monthIndex <= 11 && day >= 1 && day <= 31) {
        return `${String(day).padStart(2, '0')}-${MONTH_ABBR[monthIndex]}-${year}`;
      }
    }
  }

  const parsed = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) {
    return typeof dateInput === 'string' ? dateInput : 'Invalid Date';
  }

  const day = String(parsed.getUTCDate()).padStart(2, '0');
  const month = MONTH_ABBR[parsed.getUTCMonth()];
  const year = parsed.getUTCFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Parses a YYYY-MM-DD date into UTC midnight milliseconds to avoid local timezone drift.
 */
function parseIsoDateUtc(isoDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) {
    const fallback = Date.parse(isoDate);
    return Number.isNaN(fallback) ? 0 : fallback;
  }
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/**
 * Calculates whole overdue days relative to referenceDateIso.
 * Returns 0 if the due date is today or in the future.
 */
export function calculateOverdueDays(
  dueDateIso: string,
  referenceDateIso: string
): number {
  const dueMs = parseIsoDateUtc(dueDateIso);
  const refMs = parseIsoDateUtc(referenceDateIso);
  if (dueMs === 0 || refMs === 0) return 0;
  const diffDays = Math.floor((refMs - dueMs) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

/**
 * Maps overdue days into the 4 standard receivables aging buckets.
 */
export function getAgingBucket(daysOverdue: number): AgingBucketKey {
  if (daysOverdue <= 30) return '0-30';
  if (daysOverdue <= 60) return '31-60';
  if (daysOverdue <= 90) return '61-90';
  return '90+';
}

/**
 * Maps overdue days into semantic status labels.
 */
export function getReceivableStatus(daysOverdue: number): ReceivableStatus {
  if (daysOverdue <= 0) return 'Current';
  if (daysOverdue <= 60) return 'Overdue';
  return 'Critical';
}

/**
 * Enriches raw receivables with calculated overdue days, aging bucket, and status.
 * Optionally attaches the latest follow-up log per receivable (by sentAt descending).
 */
export function enrichReceivables(
  receivables: ReceivableRecord[],
  referenceDateIso: string,
  followUpLogs: FollowUpLog[] = []
): EnrichedReceivable[] {
  const followUpByReceivable = new Map<string, FollowUpLog>();
  // Sort by sentAt descending to get latest first
  const sortedLogs = [...followUpLogs].sort(
    (a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime()
  );
  for (const log of sortedLogs) {
    if (!followUpByReceivable.has(log.receivableId)) {
      followUpByReceivable.set(log.receivableId, log);
    }
  }

  return receivables.map((rec) => {
    const amountDue = Math.max(0, Math.round(Number(rec.amountDue) || 0));
    const daysOverdue = calculateOverdueDays(rec.dueDate, referenceDateIso);
    const agingBucket = getAgingBucket(daysOverdue);
    const status = getReceivableStatus(daysOverdue);
    return {
      ...rec,
      amountDue,
      daysOverdue,
      agingBucket,
      status,
      lastFollowUp: followUpByReceivable.get(rec.id),
    };
  });
}

/**
 * Aggregates receivables into the 4 aging buckets while preserving exact sum invariants.
 */
export function calculateAgingBuckets(
  enrichedReceivables: EnrichedReceivable[]
): AgingBucketSummary[] {
  const bucketDefs: Array<{ key: AgingBucketKey; label: string }> = [
    { key: '0-30', label: '0–30 Days' },
    { key: '31-60', label: '31–60 Days' },
    { key: '61-90', label: '61–90 Days' },
    { key: '90+', label: '90+ Days' },
  ];

  const totals: Record<AgingBucketKey, { amount: number; count: number }> = {
    '0-30': { amount: 0, count: 0 },
    '31-60': { amount: 0, count: 0 },
    '61-90': { amount: 0, count: 0 },
    '90+': { amount: 0, count: 0 },
  };

  let grandTotal = 0;
  for (const rec of enrichedReceivables) {
    totals[rec.agingBucket].amount += rec.amountDue;
    totals[rec.agingBucket].count += 1;
    grandTotal += rec.amountDue;
  }

  return bucketDefs.map(({ key, label }) => {
    const amount = totals[key].amount;
    const count = totals[key].count;
    const percentage =
      grandTotal > 0 ? Math.round((amount / grandTotal) * 1000) / 10 : 0;
    return { key, label, amount, count, percentage };
  });
}

/**
 * Calculates Sales vs. Collections trend KPIs over the available monthly history.
 */
export function calculateSalesTrendMetrics(
  salesHistory: MonthlySalesPoint[]
): SalesTrendMetrics {
  if (salesHistory.length === 0) {
    return {
      currentMonthSales: 0,
      previousMonthSales: 0,
      momChangePercent: 0,
      currentMonthLabel: 'N/A',
      previousMonthLabel: 'N/A',
      sixMonthTotalSales: 0,
      sixMonthTotalCollections: 0,
      collectionEfficiencyPercent: 0,
    };
  }

  const latest = salesHistory[salesHistory.length - 1];
  const previous =
    salesHistory.length >= 2 ? salesHistory[salesHistory.length - 2] : null;

  const currentMonthSales = Math.round(latest.sales);
  const previousMonthSales = previous ? Math.round(previous.sales) : 0;

  const momChangePercent =
    previousMonthSales > 0
      ? Math.round(
          ((currentMonthSales - previousMonthSales) / previousMonthSales) * 1000
        ) / 10
      : 0;

  let sixMonthTotalSales = 0;
  let sixMonthTotalCollections = 0;
  for (const pt of salesHistory) {
    sixMonthTotalSales += Math.round(pt.sales);
    sixMonthTotalCollections += Math.round(pt.collections);
  }

  const collectionEfficiencyPercent =
    sixMonthTotalSales > 0
      ? Math.round((sixMonthTotalCollections / sixMonthTotalSales) * 1000) / 10
      : 0;

  return {
    currentMonthSales,
    previousMonthSales,
    momChangePercent,
    currentMonthLabel: latest.monthLabel,
    previousMonthLabel: previous ? previous.monthLabel : 'Prior Period',
    sixMonthTotalSales,
    sixMonthTotalCollections,
    collectionEfficiencyPercent,
  };
}

/**
 * Estimates Net GST Payable based on current month taxable sales, party state mix (CGST/SGST vs IGST),
 * and eligible Input Tax Credit (ITC).
 */
export function calculateGstSummary(
  monthlySales: number,
  receivables: ReceivableRecord[],
  companyGstin: string,
  inputTaxCredit: number,
  asOfDateIso: string
): GstSummary {
  const companyStateCode = companyGstin.slice(0, 2) || '24';

  // Determine intra-state vs inter-state share and weighted GST rate from invoices
  let totalWeight = 0;
  let intraWeight = 0;
  let weightedRateSum = 0;

  for (const rec of receivables) {
    const weight = Math.max(1, rec.invoiceTotal ?? rec.amountDue);
    const rate = rec.gstRate ?? 18;
    const partyStateCode = rec.gstin ? rec.gstin.slice(0, 2) : companyStateCode;

    totalWeight += weight;
    weightedRateSum += weight * rate;
    if (partyStateCode === companyStateCode) {
      intraWeight += weight;
    }
  }

  const effectiveGstRatePercent =
    totalWeight > 0
      ? Math.round((weightedRateSum / totalWeight) * 10) / 10
      : 18;
  const intraShare = totalWeight > 0 ? intraWeight / totalWeight : 0.65;

  // Monthly sales figure is treated as gross invoice value inclusive of GST
  const taxableTurnover = Math.round(
    monthlySales / (1 + effectiveGstRatePercent / 100)
  );
  const totalOutputGst = Math.max(0, Math.round(monthlySales - taxableTurnover));

  const intraGst = Math.round(totalOutputGst * intraShare);
  const outputCgst = Math.round(intraGst / 2);
  const outputSgst = intraGst - outputCgst;
  const outputIgst = Math.max(0, totalOutputGst - outputCgst - outputSgst);

  const safeItc = Math.max(0, Math.round(inputTaxCredit));
  const netGstPayable = Math.max(0, totalOutputGst - safeItc);

  // GSTR-3B due date is 20th of the following month
  const refMatch = /^(\d{4})-(\d{2})/.exec(asOfDateIso);
  let filingDueDate = '2027-01-20';
  if (refMatch) {
    let year = Number(refMatch[1]);
    let month = Number(refMatch[2]) + 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    filingDueDate = `${year}-${String(month).padStart(2, '0')}-20`;
  }

  return {
    taxableTurnover,
    outputCgst,
    outputSgst,
    outputIgst,
    totalOutputGst,
    inputTaxCredit: safeItc,
    netGstPayable,
    effectiveGstRatePercent,
    filingDueDate,
  };
}

/**
 * Classifies SKU stock status and calculates days of cover and reorder recommendations.
 */
export function classifySkuStatus(
  currentStock: number,
  reorderLevel: number,
  monthlyVelocity: number
): InventoryStatus {
  const dailyVelocity = monthlyVelocity / 30;
  const daysOfCover =
    dailyVelocity > 0 ? currentStock / dailyVelocity : Number.POSITIVE_INFINITY;

  if (currentStock <= Math.floor(reorderLevel * 0.5) || daysOfCover < 10) {
    return 'Critical';
  }
  if (currentStock <= reorderLevel) {
    return 'Reorder';
  }
  return 'Healthy';
}

export function calculateInventoryHealth(
  skus: InventorySku[]
): InventoryHealthSummary {
  let criticalCount = 0;
  let reorderCount = 0;
  let healthyCount = 0;
  let totalInventoryValue = 0;

  const items: EnrichedInventorySku[] = skus.map((sku) => {
    const status = classifySkuStatus(
      sku.currentStock,
      sku.reorderLevel,
      sku.monthlyVelocity
    );
    if (status === 'Critical') criticalCount += 1;
    else if (status === 'Reorder') reorderCount += 1;
    else healthyCount += 1;

    const dailyVelocity = sku.monthlyVelocity / 30;
    const daysOfCover =
      dailyVelocity > 0 ? Math.round(sku.currentStock / dailyVelocity) : 999;
    const stockValue = Math.round(sku.currentStock * sku.unitPrice);
    totalInventoryValue += stockValue;

    // Target 45 days of cover on reorder
    const targetStock = Math.max(
      Math.round(sku.reorderLevel * 1.5),
      Math.round(sku.monthlyVelocity * 1.5)
    );
    const suggestedReorderQty =
      status === 'Healthy' ? 0 : Math.max(10, targetStock - sku.currentStock);

    return {
      ...sku,
      status,
      daysOfCover,
      stockValue,
      suggestedReorderQty,
    };
  });

  // Sort Critical first, then Reorder, then Healthy (by velocity desc)
  const priority: Record<InventoryStatus, number> = {
    Critical: 0,
    Reorder: 1,
    Healthy: 2,
  };
  items.sort((a, b) => {
    if (priority[a.status] !== priority[b.status]) {
      return priority[a.status] - priority[b.status];
    }
    return b.monthlyVelocity - a.monthlyVelocity;
  });

  return {
    items,
    totalSkus: items.length,
    criticalCount,
    reorderCount,
    healthyCount,
    lowStockAlertCount: criticalCount + reorderCount,
    totalInventoryValue,
  };
}

export function isValidGstin(gstin: string): boolean {
  return GSTIN_REGEX.test(gstin.trim().toUpperCase());
}

/**
 * Verifies core accounting & dashboard calculation invariants for the System Health / Debug modal.
 */
export function verifyCalculationInvariants(
  data: Pick<
    DashboardData,
    'kpis' | 'agingBuckets' | 'receivables' | 'gstSummary' | 'inventoryHealth'
  >
): InvariantCheck[] {
  const bucketSum = data.agingBuckets.reduce((acc, b) => acc + b.amount, 0);
  const bucketCountSum = data.agingBuckets.reduce((acc, b) => acc + b.count, 0);
  const totalPending = data.kpis.totalPendingReceivables;

  const expectedGstComponents =
    data.gstSummary.outputCgst +
    data.gstSummary.outputSgst +
    data.gstSummary.outputIgst;
  const expectedNetGst = Math.max(
    0,
    data.gstSummary.totalOutputGst - data.gstSummary.inputTaxCredit
  );

  const validGstinCount = data.receivables.filter((r) =>
    isValidGstin(r.gstin)
  ).length;

  return [
    {
      id: 'aging-bucket-sum',
      label: 'Sum of Aging Buckets === Total Pending Receivables',
      passed: bucketSum === totalPending,
      expected: formatINR(totalPending),
      actual: formatINR(bucketSum),
    },
    {
      id: 'aging-invoice-count',
      label: 'Sum of Aging Bucket Invoice Counts === Active Receivable Rows',
      passed: bucketCountSum === data.receivables.length,
      expected: `${data.receivables.length} invoices`,
      actual: `${bucketCountSum} invoices`,
    },
    {
      id: 'overdue-bounds',
      label: 'Overdue Receivables <= Total Pending Receivables',
      passed:
        data.kpis.overdueReceivables >= 0 &&
        data.kpis.overdueReceivables <= totalPending,
      expected: `0 to ${formatINR(totalPending)}`,
      actual: formatINR(data.kpis.overdueReceivables),
    },
    {
      id: 'gst-tax-split',
      label: 'Output CGST + SGST + IGST === Total Output GST',
      passed: expectedGstComponents === data.gstSummary.totalOutputGst,
      expected: formatINR(data.gstSummary.totalOutputGst),
      actual: formatINR(expectedGstComponents),
    },
    {
      id: 'gst-net-payable',
      label: 'Net GST Payable === max(0, Output GST − Eligible ITC)',
      passed: data.gstSummary.netGstPayable === expectedNetGst,
      expected: formatINR(expectedNetGst),
      actual: formatINR(data.gstSummary.netGstPayable),
    },
    {
      id: 'inventory-alert-count',
      label: 'Low-Stock SKU Alerts === Critical + Reorder SKUs',
      passed:
        data.kpis.lowStockSkuAlerts ===
        data.inventoryHealth.criticalCount + data.inventoryHealth.reorderCount,
      expected: `${data.inventoryHealth.criticalCount + data.inventoryHealth.reorderCount} SKUs`,
      actual: `${data.kpis.lowStockSkuAlerts} SKUs`,
    },
    {
      id: 'gstin-format',
      label: '15-Character Indian GSTIN Schema Validation',
      passed: validGstinCount === data.receivables.length,
      expected: `${data.receivables.length}/${data.receivables.length} valid`,
      actual: `${validGstinCount}/${data.receivables.length} valid`,
    },
  ];
}
