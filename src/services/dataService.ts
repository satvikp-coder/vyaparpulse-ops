import type {
  CompanyProfile,
  DashboardData,
  EnrichedReceivable,
  FollowUpLog,
  InventorySku,
  MonthlySalesPoint,
  RawOpsDataset,
  ReceivableRecord,
  ReminderDraft,
} from '../types/ops.js';
import {
  calculateAgingBuckets,
  calculateGstSummary,
  calculateInventoryHealth,
  calculateSalesTrendMetrics,
  enrichReceivables,
  formatINR,
  formatIndianDate,
  isValidGstin,
  verifyCalculationInvariants,
} from '../utils/financeCalculations.js';

// TypeScript doesn't know about import.meta.env in Node.js environments
// Vite injects it in browser; we use process.env in Node.js
// Use a type-safe getter for VITE_API_BASE
function getViteApiBase(): string | undefined {
  // In browser (Vite), import.meta.env exists; in Node.js, it doesn't
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const metaEnv = (typeof import.meta !== 'undefined' ? (import.meta as any).env : undefined) as Record<string, string | undefined> | undefined;
  return metaEnv?.VITE_API_BASE;
}

export const DEFAULT_AS_OF_DATE = '2026-12-08';

export const SAMPLE_COMPANY: CompanyProfile = {
  name: 'Apex Industrial Distributors',
  city: 'Ahmedabad',
  state: 'Gujarat',
  gstin: '24AABCA8421K1Z5',
  financialYear: 'FY 2026-27',
  asOfDate: DEFAULT_AS_OF_DATE,
};

// API base URL — resolved at runtime from Vite env (browser) or process.env (server)
let apiBaseUrl: string | null = null;
function getApiBase(): string {
  if (apiBaseUrl) return apiBaseUrl;
  // Vite injects import.meta.env in browser; Node.js uses process.env
  const viteEnv = getViteApiBase();
  const nodeEnv = process.env.VITE_API_BASE;
  const envUrl = viteEnv ?? nodeEnv;
  if (typeof envUrl === 'string' && envUrl.trim()) return (apiBaseUrl = envUrl.trim());
  // Default to same-origin /api when running behind the integrated server
  return (apiBaseUrl = '/api');
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBase()}${path}`, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${path} failed (${res.status}): ${text}`);
  }
  return res.json() as Promise<T>;
}

export interface WorkspaceData {
  dataset: RawOpsDataset;
  followUps: FollowUpLog[];
}

export async function loadWorkspace(): Promise<WorkspaceData> {
  return apiFetch<WorkspaceData>('/workspace');
}

export async function importDataset(
  content: string,
  fileName: string
): Promise<WorkspaceData> {
  return apiFetch<WorkspaceData>('/imports', {
    method: 'POST',
    body: JSON.stringify({ content, fileName }),
  });
}

export async function resetDataset(): Promise<WorkspaceData> {
  return apiFetch<WorkspaceData>('/dataset/reset', { method: 'POST' });
}

export async function syncSheets(
  csvOrRows: string | Record<string, unknown>[],
  fileName: string
): Promise<WorkspaceData> {
  const body =
    typeof csvOrRows === 'string' ? { csv: csvOrRows, fileName } : { rows: csvOrRows };
  return apiFetch<WorkspaceData>('/sync/sheets', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function syncTally(): Promise<WorkspaceData> {
  return apiFetch<WorkspaceData>('/sync/tally', { method: 'POST' });
}

export async function logFollowUp(
  receivableId: string,
  channel: 'whatsapp' | 'email',
  note?: string,
  subject?: string,
  message?: string
): Promise<{ followUp: FollowUpLog }> {
  return apiFetch<{ followUp: FollowUpLog }>(`/receivables/${receivableId}/follow-ups`, {
    method: 'POST',
    body: JSON.stringify({ channel, note, subject, message }),
  });
}

export async function addPartyNote(
  partyName: string,
  note: string
): Promise<{ note: FollowUpLog }> {
  return apiFetch<{ note: FollowUpLog }>(`/parties/${encodeURIComponent(partyName)}/notes`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  });
}

export async function listPartyNotes(partyName: string): Promise<{ notes: FollowUpLog[] }> {
  return apiFetch<{ notes: FollowUpLog[] }>(`/parties/${encodeURIComponent(partyName)}/notes`);
}

export async function listFollowUps(): Promise<{ followUps: FollowUpLog[] }> {
  return apiFetch<{ followUps: FollowUpLog[] }>('/follow-ups');
}

const SAMPLE_RECEIVABLES: ReceivableRecord[] = [
  {
    id: 'REC-001',
    partyName: 'Mehta Hardware & Tools',
    city: 'Rajkot',
    state: 'Gujarat',
    gstin: '24AADFM3912H1Z8',
    invoiceNo: 'AID/26-27/0418',
    invoiceDate: '2026-07-18',
    dueDate: '2026-08-17',
    amountDue: 645000,
    invoiceTotal: 645000,
    gstRate: 18,
    contactPerson: 'Rajesh Mehta',
    contactPhone: '+91 98250 41290',
    contactEmail: 'accounts@mehtahardware.in',
  },
  {
    id: 'REC-002',
    partyName: 'Vardhman Pipe Syndicate',
    city: 'Surat',
    state: 'Gujarat',
    gstin: '24AABCV7741M1Z2',
    invoiceNo: 'AID/26-27/0462',
    invoiceDate: '2026-08-05',
    dueDate: '2026-09-04',
    amountDue: 518500,
    invoiceTotal: 618500,
    gstRate: 18,
    contactPerson: 'Nilesh Shah',
    contactPhone: '+91 98251 88321',
    contactEmail: 'payables@vardhmanpipes.co.in',
  },
  {
    id: 'REC-003',
    partyName: 'Kothari Valve & Fittings',
    city: 'Pune',
    state: 'Maharashtra',
    gstin: '27AAECK6502P1Z4',
    invoiceNo: 'AID/26-27/0509',
    invoiceDate: '2026-08-26',
    dueDate: '2026-09-25',
    amountDue: 482000,
    invoiceTotal: 482000,
    gstRate: 18,
    contactPerson: 'Sandeep Kothari',
    contactPhone: '+91 98220 76511',
    contactEmail: 'finance@kotharivalves.in',
  },
  {
    id: 'REC-004',
    partyName: 'Indore Mill Stores Pvt Ltd',
    city: 'Indore',
    state: 'Madhya Pradesh',
    gstin: '23AACCI9184N1Z9',
    invoiceNo: 'AID/26-27/0531',
    invoiceDate: '2026-09-03',
    dueDate: '2026-10-03',
    amountDue: 396000,
    invoiceTotal: 396000,
    gstRate: 18,
    contactPerson: 'Amit Agrawal',
    contactPhone: '+91 98260 55410',
    contactEmail: 'billing@indoremillstores.com',
  },
  {
    id: 'REC-005',
    partyName: 'Patel Precision Engineering',
    city: 'Ahmedabad',
    state: 'Gujarat',
    gstin: '24AAFCP2210R1Z1',
    invoiceNo: 'AID/26-27/0588',
    invoiceDate: '2026-09-24',
    dueDate: '2026-10-24',
    amountDue: 448000,
    invoiceTotal: 448000,
    gstRate: 18,
    contactPerson: 'Kiran Patel',
    contactPhone: '+91 98240 19822',
    contactEmail: 'accounts@patelprecision.in',
  },
  {
    id: 'REC-006',
    partyName: 'Saurashtra Bearing House',
    city: 'Jamnagar',
    state: 'Gujarat',
    gstin: '24AABCS8823Q1Z6',
    invoiceNo: 'AID/26-27/0612',
    invoiceDate: '2026-10-04',
    dueDate: '2026-11-03',
    amountDue: 312400,
    invoiceTotal: 312400,
    gstRate: 18,
    contactPerson: 'Harish Jadeja',
    contactPhone: '+91 98252 67401',
    contactEmail: 'saurashtrabearings@gmail.com',
  },
  {
    id: 'REC-007',
    partyName: 'Bharuch Chemical Hardware',
    city: 'Bharuch',
    state: 'Gujarat',
    gstin: '24AADCB4409L1Z3',
    invoiceNo: 'AID/26-27/0639',
    invoiceDate: '2026-10-12',
    dueDate: '2026-11-11',
    amountDue: 274500,
    invoiceTotal: 274500,
    gstRate: 18,
    contactPerson: 'Prakash Desai',
    contactPhone: '+91 98254 90218',
    contactEmail: 'accounts@bharuchchemhw.in',
  },
  {
    id: 'REC-008',
    partyName: 'Shree Ganesh Electricals',
    city: 'Vadodara',
    state: 'Gujarat',
    gstin: '24AAGFS7190E1Z7',
    invoiceNo: 'AID/26-27/0674',
    invoiceDate: '2026-10-24',
    dueDate: '2026-11-23',
    amountDue: 229000,
    invoiceTotal: 229000,
    gstRate: 18,
    contactPerson: 'Mahesh Joshi',
    contactPhone: '+91 98250 33194',
    contactEmail: 'ganeshelectricals.brd@gmail.com',
  },
  {
    id: 'REC-009',
    partyName: 'Navrang Industrial Supplies',
    city: 'Vapi',
    state: 'Gujarat',
    gstin: '24AABCN5501K1Z0',
    invoiceNo: 'AID/26-27/0702',
    invoiceDate: '2026-11-02',
    dueDate: '2026-12-02',
    amountDue: 184000,
    invoiceTotal: 184000,
    gstRate: 18,
    contactPerson: 'Dinesh Parekh',
    contactPhone: '+91 98251 44012',
    contactEmail: 'accounts@navrangind.in',
  },
  {
    id: 'REC-010',
    partyName: 'Jaipur Fluid Controls',
    city: 'Jaipur',
    state: 'Rajasthan',
    gstin: '08AABCJ6120D1Z5',
    invoiceNo: 'AID/26-27/0731',
    invoiceDate: '2026-11-14',
    dueDate: '2026-12-14',
    amountDue: 342000,
    invoiceTotal: 342000,
    gstRate: 18,
    contactPerson: 'Vikram Rathore',
    contactPhone: '+91 98290 81203',
    contactEmail: 'finance@jaipurfluid.in',
  },
  {
    id: 'REC-011',
    partyName: 'Baroda Automation Works',
    city: 'Vadodara',
    state: 'Gujarat',
    gstin: '24AAECB9032F1Z2',
    invoiceNo: 'AID/26-27/0755',
    invoiceDate: '2026-11-22',
    dueDate: '2026-12-22',
    amountDue: 215000,
    invoiceTotal: 215000,
    gstRate: 18,
    contactPerson: 'Siddharth Trivedi',
    contactPhone: '+91 98253 77109',
    contactEmail: 'ap@barodaautomation.com',
  },
  {
    id: 'REC-012',
    partyName: 'Surat Pneumatics Corp',
    city: 'Surat',
    state: 'Gujarat',
    gstin: '24AADCS3105B1Z8',
    invoiceNo: 'AID/26-27/0778',
    invoiceDate: '2026-12-01',
    dueDate: '2026-12-31',
    amountDue: 119000,
    invoiceTotal: 119000,
    gstRate: 18,
    contactPerson: 'Jignesh Patel',
    contactPhone: '+91 98251 20987',
    contactEmail: 'accounts@suratpneumatics.in',
  },
];

const SAMPLE_SALES_HISTORY: MonthlySalesPoint[] = [
  { monthKey: '2026-07', monthLabel: 'Jul 2026', sales: 4260000, collections: 3890000 },
  { monthKey: '2026-08', monthLabel: 'Aug 2026', sales: 4615000, collections: 4120000 },
  { monthKey: '2026-09', monthLabel: 'Sep 2026', sales: 4890000, collections: 4510000 },
  { monthKey: '2026-10', monthLabel: 'Oct 2026', sales: 5140000, collections: 4680000 },
  { monthKey: '2026-11', monthLabel: 'Nov 2026', sales: 5020000, collections: 4795000 },
  { monthKey: '2026-12', monthLabel: 'Dec 2026', sales: 5480000, collections: 4620000 },
];

const SAMPLE_INVENTORY: InventorySku[] = [
  {
    skuCode: 'BRG-6205-2RS',
    name: 'SKF Deep Groove Ball Bearing 6205-2RS',
    category: 'Bearings',
    unit: 'Pcs',
    currentStock: 42,
    reorderLevel: 120,
    monthlyVelocity: 210,
    unitPrice: 340,
    warehouseBin: 'A-04',
  },
  {
    skuCode: 'HYD-DCV-4W',
    name: 'Rexroth 4/3 Hydraulic Directional Valve',
    category: 'Hydraulics',
    unit: 'Units',
    currentStock: 6,
    reorderLevel: 18,
    monthlyVelocity: 26,
    unitPrice: 7850,
    warehouseBin: 'B-11',
  },
  {
    skuCode: 'FST-SS304-M12',
    name: 'SS 304 Hex Bolt & Nut Kit M12x60',
    category: 'Fasteners',
    unit: 'Boxes',
    currentStock: 68,
    reorderLevel: 85,
    monthlyVelocity: 115,
    unitPrice: 1250,
    warehouseBin: 'C-02',
  },
  {
    skuCode: 'PNU-CYL-63X100',
    name: 'Festo Standard Pneumatic Cylinder 63x100',
    category: 'Pneumatics',
    unit: 'Units',
    currentStock: 14,
    reorderLevel: 20,
    monthlyVelocity: 24,
    unitPrice: 4600,
    warehouseBin: 'B-03',
  },
  {
    skuCode: 'VLV-SS-BALL-2',
    name: 'Audco 2" 3-Piece SS Ball Valve Flanged',
    category: 'Valves',
    unit: 'Units',
    currentStock: 34,
    reorderLevel: 25,
    monthlyVelocity: 28,
    unitPrice: 3900,
    warehouseBin: 'D-07',
  },
  {
    skuCode: 'BLT-SPB-2240',
    name: 'Fenner Heavy-Duty Wedge V-Belt SPB 2240',
    category: 'Power Transmission',
    unit: 'Pcs',
    currentStock: 165,
    reorderLevel: 90,
    monthlyVelocity: 130,
    unitPrice: 680,
    warehouseBin: 'A-12',
  },
  {
    skuCode: 'GAU-GLY-100',
    name: 'Wika Glycerine Pressure Gauge 0–16 Bar',
    category: 'Instrumentation',
    unit: 'Units',
    currentStock: 88,
    reorderLevel: 45,
    monthlyVelocity: 52,
    unitPrice: 1450,
    warehouseBin: 'E-01',
  },
  {
    skuCode: 'LUB-EP2-18K',
    name: 'Castrol Spheerol EP2 Industrial Grease (18kg)',
    category: 'Lubricants',
    unit: 'Pails',
    currentStock: 54,
    reorderLevel: 30,
    monthlyVelocity: 38,
    unitPrice: 5200,
    warehouseBin: 'F-05',
  },
  {
    skuCode: 'SL-OIL-45X65',
    name: 'Viton High-Temp Rotary Oil Seal 45x65x10',
    category: 'Seals & Gaskets',
    unit: 'Pcs',
    currentStock: 290,
    reorderLevel: 150,
    monthlyVelocity: 180,
    unitPrice: 220,
    warehouseBin: 'C-09',
  },
  {
    skuCode: 'CPL-JAW-L110',
    name: 'Lovejoy Jaw Coupling L-110 Spider Assembly',
    category: 'Power Transmission',
    unit: 'Sets',
    currentStock: 76,
    reorderLevel: 40,
    monthlyVelocity: 48,
    unitPrice: 1850,
    warehouseBin: 'A-09',
  },
];

export function createSampleDataset(): RawOpsDataset {
  return {
    company: { ...SAMPLE_COMPANY },
    receivables: SAMPLE_RECEIVABLES.map((r) => ({ ...r })),
    salesHistory: SAMPLE_SALES_HISTORY.map((m) => ({ ...m })),
    inventory: SAMPLE_INVENTORY.map((s) => ({ ...s })),
    inputTaxCredit: 493752,
    parserStatus: {
      sourceType: 'sample',
      sourceName: 'Apex Industrial Distributors (Preloaded Demo)',
      lastUpdatedAt: new Date().toISOString(),
      rowsImported: SAMPLE_RECEIVABLES.length,
      warnings: [],
    },
  };
}

/**
 * Pure dashboard computation pipeline — converts any RawOpsDataset into complete UI metrics.
 * Optionally enriches receivables with latest follow-up logs.
 */
export function getDashboardData(
  dataset?: RawOpsDataset,
  followUpLogs: FollowUpLog[] = []
): DashboardData {
  const activeDataset = dataset ?? createSampleDataset();
  const asOfDate = activeDataset.company.asOfDate || DEFAULT_AS_OF_DATE;

  const enrichedReceivables = enrichReceivables(
    activeDataset.receivables,
    asOfDate,
    followUpLogs
  );

  const agingBuckets = calculateAgingBuckets(enrichedReceivables);

  let totalPendingReceivables = 0;
  let overdueReceivables = 0;
  let overdueInvoiceCount = 0;

  for (const rec of enrichedReceivables) {
    totalPendingReceivables += rec.amountDue;
    if (rec.daysOverdue > 0) {
      overdueReceivables += rec.amountDue;
      overdueInvoiceCount += 1;
    }
  }

  const salesMetrics = calculateSalesTrendMetrics(activeDataset.salesHistory);
  const inventoryHealth = calculateInventoryHealth(activeDataset.inventory);
  const gstSummary = calculateGstSummary(
    salesMetrics.currentMonthSales,
    activeDataset.receivables,
    activeDataset.company.gstin,
    activeDataset.inputTaxCredit,
    asOfDate
  );

  const kpis = {
    totalMonthlySales: salesMetrics.currentMonthSales,
    salesMomPercent: salesMetrics.momChangePercent,
    previousMonthLabel: salesMetrics.previousMonthLabel,
    totalPendingReceivables,
    overdueReceivables,
    overdueInvoiceCount,
    lowStockSkuAlerts: inventoryHealth.lowStockAlertCount,
    criticalSkuCount: inventoryHealth.criticalCount,
    reorderSkuCount: inventoryHealth.reorderCount,
    netGstPayable: gstSummary.netGstPayable,
  };

  const invariants = verifyCalculationInvariants({
    kpis,
    agingBuckets,
    receivables: enrichedReceivables,
    gstSummary,
    inventoryHealth,
  });

  return {
    company: activeDataset.company,
    kpis,
    agingBuckets,
    receivables: enrichedReceivables,
    salesHistory: activeDataset.salesHistory,
    salesMetrics,
    inventoryHealth,
    gstSummary,
    invariants,
    parserStatus: activeDataset.parserStatus,
  };
}

// ============================================================================
// CSV & Tally XML Client-Side Parser (Zero-DOM, Pure TypeScript)
// ============================================================================

export interface ImportResult {
  success: boolean;
  dataset?: RawOpsDataset;
  errors: string[];
  warnings: string[];
  summary?: {
    sourceType: 'csv' | 'tally-xml';
    rowsParsed: number;
    totalReceivablesAmount: number;
  };
}

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

/**
 * Normalizes dates from YYYY-MM-DD, YYYYMMDD (Tally), DD-MMM-YYYY, or DD/MM/YYYY into YYYY-MM-DD.
 */
export function normalizeDateString(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  // YYYY-MM-DD
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  if (iso) {
    const [, y, m, d] = iso;
    return validateYmd(Number(y), Number(m), Number(d));
  }

  // Tally YYYYMMDD
  const tally = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (tally) {
    const [, y, m, d] = tally;
    return validateYmd(Number(y), Number(m), Number(d));
  }

  // DD-MMM-YYYY or DD MMM YYYY (e.g. 14-Nov-2026)
  const dMonY = /^(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{4})$/.exec(value);
  if (dMonY) {
    const day = Number(dMonY[1]);
    const monthStr = MONTH_MAP[dMonY[2].toLowerCase()];
    const year = Number(dMonY[3]);
    if (monthStr) {
      return validateYmd(year, Number(monthStr), day);
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(value);
  if (dmy) {
    const [, d, m, y] = dmy;
    return validateYmd(Number(y), Number(m), Number(d));
  }

  return null;
}

export function validateYmd(year: number, month: number, day: number): string | null {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const testDate = new Date(Date.UTC(year, month - 1, day));
  if (
    testDate.getUTCFullYear() !== year ||
    testDate.getUTCMonth() !== month - 1 ||
    testDate.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function parseNumericAmount(raw: string): number | null {
  const cleaned = raw
    .replace(/₹/g, '')
    .replace(/INR/gi, '')
    .replace(/,/g, '')
    .replace(/\s+/g, '')
    .replace(/Dr\.?$/i, '')
    .replace(/Cr\.?$/i, '')
    .trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return Math.abs(Math.round(num));
}

/**
 * RFC-4180 CSV parser supporting quoted fields, embedded commas, and CRLF/LF newlines.
 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const normalized = text.replace(/^\uFEFF/, ''); // strip UTF-8 BOM

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        if (row.some((cell) => cell.length > 0)) rows.push(row);
        row = [];
        field = '';
        i += 1;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        if (row.some((cell) => cell.length > 0)) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return rows;
}

export function findHeaderIndex(headers: string[], candidates: string[]): number {
  const normalizedHeaders = headers.map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]/g, '')
  );
  for (const cand of candidates) {
    const idx = normalizedHeaders.indexOf(cand);
    if (idx !== -1) return idx;
  }
  return -1;
}

export function rebuildSalesHistoryFromReceivables(
  baseHistory: MonthlySalesPoint[],
  receivables: ReceivableRecord[]
): MonthlySalesPoint[] {
  const importedTotal = receivables.reduce((sum, r) => sum + r.amountDue, 0);
  if (importedTotal <= 0) return baseHistory;

  // Scale the latest month's sales & collections proportionally to imported receivables so KPIs respond visibly
  const cloned = baseHistory.map((pt) => ({ ...pt }));
  const latestIdx = cloned.length - 1;
  if (latestIdx >= 0) {
    const estimatedMonthlySales = Math.max(
      Math.round(importedTotal * 1.28),
      150000
    );
    const estimatedCollections = Math.round(estimatedMonthlySales * 0.84);
    cloned[latestIdx] = {
      ...cloned[latestIdx],
      sales: estimatedMonthlySales,
      collections: estimatedCollections,
    };
  }
  return cloned;
}

export function parseCsvImport(
  content: string,
  fileName: string,
  currentDataset: RawOpsDataset
): ImportResult {
  const rows = parseCsvRows(content);
  if (rows.length < 2) {
    return {
      success: false,
      errors: [
        'CSV file must contain a header row and at least one data row.',
      ],
      warnings: [],
    };
  }

  const headers = rows[0];
  const partyIdx = findHeaderIndex(headers, [
    'partyname',
    'party',
    'ledgername',
    'customername',
    'customer',
    'client',
  ]);
  const invoiceIdx = findHeaderIndex(headers, [
    'invoiceno',
    'invoice',
    'invoicenumber',
    'voucherno',
    'vouchernumber',
    'billno',
    'refno',
  ]);
  const amountIdx = findHeaderIndex(headers, [
    'amountdue',
    'pendingamount',
    'amount',
    'balance',
    'closingbalance',
    'receivable',
    'dueamount',
  ]);
  const dueDateIdx = findHeaderIndex(headers, [
    'duedate',
    'paymentdue',
    'maturitydate',
  ]);
  const invoiceDateIdx = findHeaderIndex(headers, [
    'invoicedate',
    'date',
    'voucherdate',
    'billdate',
  ]);
  const cityIdx = findHeaderIndex(headers, ['city', 'location', 'town']);
  const gstinIdx = findHeaderIndex(headers, ['gstin', 'partygstin', 'gstno']);
  const gstRateIdx = findHeaderIndex(headers, ['gstrate', 'taxrate', 'gst']);

  const missingCols: string[] = [];
  if (partyIdx === -1) missingCols.push('Party Name (or Ledger Name)');
  if (amountIdx === -1) missingCols.push('Amount Due (or Amount)');
  if (dueDateIdx === -1 && invoiceDateIdx === -1) {
    missingCols.push('Due Date (or Invoice Date)');
  }

  if (missingCols.length > 0) {
    return {
      success: false,
      errors: [
        `Missing required CSV column(s): ${missingCols.join(', ')}. Detected headers: ${headers.join(', ')}`,
      ],
      warnings: [],
    };
  }

  const parsedReceivables: ReceivableRecord[] = [];
  const rowErrors: string[] = [];
  const warnings: string[] = [];

  for (let i = 1; i < rows.length; i += 1) {
    const cols = rows[i];
    const lineNo = i + 1;

    const partyName = cols[partyIdx]?.trim();
    if (!partyName) {
      rowErrors.push(`Row ${lineNo}: Party Name is empty.`);
      continue;
    }

    const amount = parseNumericAmount(cols[amountIdx] ?? '');
    if (amount === null || amount <= 0) {
      rowErrors.push(
        `Row ${lineNo} (${partyName}): Invalid Amount "${cols[amountIdx] ?? ''}". Expected a positive number.`
      );
      continue;
    }

    const rawInvoiceDate =
      invoiceDateIdx !== -1 ? cols[invoiceDateIdx] ?? '' : '';
    const rawDueDate = dueDateIdx !== -1 ? cols[dueDateIdx] ?? '' : '';

    let invoiceDate = normalizeDateString(rawInvoiceDate);
    let dueDate = normalizeDateString(rawDueDate);

    if (!dueDate && invoiceDate) {
      dueDate = addDaysIso(invoiceDate, 30);
      warnings.push(
        `Row ${lineNo} (${partyName}): Due Date defaulted to +30 days from Invoice Date.`
      );
    } else if (!invoiceDate && dueDate) {
      invoiceDate = addDaysIso(dueDate, -30);
    }

    if (!dueDate || !invoiceDate) {
      rowErrors.push(
        `Row ${lineNo} (${partyName}): Invalid date format ("${rawDueDate || rawInvoiceDate}"). Use YYYY-MM-DD, DD-MMM-YYYY, or DD/MM/YYYY.`
      );
      continue;
    }

    const invoiceNo =
      (invoiceIdx !== -1 ? cols[invoiceIdx]?.trim() : '') ||
      `IMP/26-27/${String(1000 + i)}`;
    const city =
      (cityIdx !== -1 ? cols[cityIdx]?.trim() : '') || 'Ahmedabad';
    const rawGstin =
      (gstinIdx !== -1 ? cols[gstinIdx]?.trim().toUpperCase() : '') ||
      '24AABCA0000A1Z5';

    if (gstinIdx !== -1 && rawGstin && !isValidGstin(rawGstin)) {
      warnings.push(
        `Row ${lineNo} (${partyName}): GSTIN "${rawGstin}" does not match standard 15-character format.`
      );
    }

    const parsedGstRate =
      gstRateIdx !== -1 && cols[gstRateIdx]
        ? Number(cols[gstRateIdx].replace(/%/g, '').trim())
        : 18;
    const gstRate =
      Number.isFinite(parsedGstRate) && parsedGstRate >= 0 && parsedGstRate <= 28
        ? parsedGstRate
        : 18;

    parsedReceivables.push({
      id: `CSV-${String(i).padStart(3, '0')}`,
      partyName,
      city,
      gstin: rawGstin,
      invoiceNo,
      invoiceDate,
      dueDate,
      amountDue: amount,
      invoiceTotal: amount,
      gstRate,
    });
  }

  if (parsedReceivables.length === 0) {
    return {
      success: false,
      errors:
        rowErrors.length > 0
          ? rowErrors.slice(0, 5)
          : ['No valid receivable rows could be parsed from the CSV file.'],
      warnings,
    };
  }

  if (rowErrors.length > 0) {
    warnings.unshift(
      `${rowErrors.length} malformed row(s) skipped: ${rowErrors[0]}`
    );
  }

  const totalReceivablesAmount = parsedReceivables.reduce(
    (sum, r) => sum + r.amountDue,
    0
  );

  const updatedSalesHistory = rebuildSalesHistoryFromReceivables(
    currentDataset.salesHistory,
    parsedReceivables
  );
  const latestSales =
    updatedSalesHistory[updatedSalesHistory.length - 1]?.sales ?? 0;

  const updatedDataset: RawOpsDataset = {
    ...currentDataset,
    receivables: parsedReceivables,
    salesHistory: updatedSalesHistory,
    inputTaxCredit: Math.round(latestSales * 0.085),
    parserStatus: {
      sourceType: 'csv',
      sourceName: fileName,
      lastUpdatedAt: new Date().toISOString(),
      rowsImported: parsedReceivables.length,
      warnings,
    },
  };

  return {
    success: true,
    dataset: updatedDataset,
    errors: [],
    warnings,
    summary: {
      sourceType: 'csv',
      rowsParsed: parsedReceivables.length,
      totalReceivablesAmount,
    },
  };
}

export function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

export function extractXmlTag(block: string, tagName: string): string | null {
  const regex = new RegExp(
    `<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`,
    'i'
  );
  const match = regex.exec(block);
  return match ? decodeXmlEntities(match[1]) : null;
}

export function parseTallyXmlImport(
  content: string,
  fileName: string,
  currentDataset: RawOpsDataset
): ImportResult {
  const trimmed = content.trim();
  if (!trimmed.startsWith('<')) {
    return {
      success: false,
      errors: [
        'Malformed XML: File does not start with a valid XML element (<ENVELOPE> or <?xml).',
      ],
      warnings: [],
    };
  }

  // Reject DTD and entity declarations (XXE prevention)
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(trimmed)) {
    return {
      success: false,
      errors: ['DTD and entity declarations are not accepted in Tally XML.'],
      warnings: [],
    };
  }

  // Basic structural tag balance check for <ENVELOPE> and <VOUCHER>
  const hasEnvelopeOpen = /<ENVELOPE(?:\s[^>]*)?>/i.test(trimmed);
  const hasEnvelopeClose = /<\/ENVELOPE>/i.test(trimmed);
  if (hasEnvelopeOpen && !hasEnvelopeClose) {
    return {
      success: false,
      errors: [
        'Malformed Tally XML: Unclosed <ENVELOPE> tag detected. Export a complete Tally XML envelope.',
      ],
      warnings: [],
    };
  }

  const voucherMatches = [
    ...trimmed.matchAll(/<VOUCHER(?:\s[^>]*)?>([\s\S]*?)<\/VOUCHER>/gi),
  ];

  // Also support simplified <BILL> / <LEDGER> outstanding export formats
  if (voucherMatches.length === 0) {
    return {
      success: false,
      errors: [
        'No <VOUCHER> entries found in Tally XML. Ensure you exported Sales or Outstanding Vouchers from TallyPrime / Tally.ERP 9.',
      ],
      warnings: [],
    };
  }

  const parsedReceivables: ReceivableRecord[] = [];
  const warnings: string[] = [];
  const rowErrors: string[] = [];

  const companyNameFromXml =
    extractXmlTag(trimmed, 'SVCURRENTCOMPANY') ||
    extractXmlTag(trimmed, 'COMPANYNAME');

  voucherMatches.forEach((match, idx) => {
    const voucherBody = match[1];
    const indexLabel = `Voucher #${idx + 1}`;

    const partyName =
      extractXmlTag(voucherBody, 'PARTYLEDGERNAME') ||
      extractXmlTag(voucherBody, 'PARTYNAME') ||
      extractXmlTag(voucherBody, 'LEDGERNAME');

    if (!partyName) {
      rowErrors.push(`${indexLabel}: Missing <PARTYLEDGERNAME>.`);
      return;
    }

    const rawDate = extractXmlTag(voucherBody, 'DATE') ?? '';
    const invoiceDate = normalizeDateString(rawDate);
    if (!invoiceDate) {
      rowErrors.push(
        `${indexLabel} (${partyName}): Missing or invalid <DATE> "${rawDate}". Expected Tally YYYYMMDD or YYYY-MM-DD.`
      );
      return;
    }

    const rawDueDate =
      extractXmlTag(voucherBody, 'DUEDATE') ||
      extractXmlTag(voucherBody, 'BILLCREDITPERIOD');
    let dueDate = rawDueDate ? normalizeDateString(rawDueDate) : null;
    if (!dueDate) {
      const creditDaysMatch = rawDueDate ? /(\d+)/.exec(rawDueDate) : null;
      const creditDays = creditDaysMatch ? Number(creditDaysMatch[1]) : 30;
      dueDate = addDaysIso(invoiceDate, creditDays);
    }

    // Extract amount from BILLALLOCATIONS.LIST or LEDGERENTRIES.LIST or direct AMOUNT tag
    const rawAmount = extractXmlTag(voucherBody, 'AMOUNT') ?? '';
    const amount = parseNumericAmount(rawAmount);
    if (amount === null || amount <= 0) {
      rowErrors.push(
        `${indexLabel} (${partyName}): Invalid or missing <AMOUNT> "${rawAmount}".`
      );
      return;
    }

    const invoiceNo =
      extractXmlTag(voucherBody, 'VOUCHERNUMBER') ||
      extractXmlTag(voucherBody, 'REFERENCE') ||
      `TALLY/26-27/${String(idx + 1).padStart(4, '0')}`;
    const city =
      extractXmlTag(voucherBody, 'CITY') ||
      extractXmlTag(voucherBody, 'STATENAME') ||
      'Ahmedabad';
    const gstin = (
      extractXmlTag(voucherBody, 'PARTYGSTIN') ||
      extractXmlTag(voucherBody, 'GSTIN') ||
      '24AABCA0000A1Z5'
    ).toUpperCase();

    if (!isValidGstin(gstin)) {
      warnings.push(
        `${indexLabel} (${partyName}): GSTIN "${gstin}" is non-standard.`
      );
    }

    parsedReceivables.push({
      id: `XML-${String(idx + 1).padStart(3, '0')}`,
      partyName,
      city,
      gstin,
      invoiceNo,
      invoiceDate,
      dueDate,
      amountDue: amount,
      invoiceTotal: amount,
      gstRate: 18,
    });
  });

  if (parsedReceivables.length === 0) {
    return {
      success: false,
      errors:
        rowErrors.length > 0
          ? rowErrors.slice(0, 5)
          : ['No valid sales/receivable vouchers could be parsed from Tally XML.'],
      warnings,
    };
  }

  if (rowErrors.length > 0) {
    warnings.unshift(
      `${rowErrors.length} voucher(s) skipped due to incomplete fields: ${rowErrors[0]}`
    );
  }

  const totalReceivablesAmount = parsedReceivables.reduce(
    (sum, r) => sum + r.amountDue,
    0
  );
  const updatedSalesHistory = rebuildSalesHistoryFromReceivables(
    currentDataset.salesHistory,
    parsedReceivables
  );
  const latestSales =
    updatedSalesHistory[updatedSalesHistory.length - 1]?.sales ?? 0;

  const updatedDataset: RawOpsDataset = {
    ...currentDataset,
    company: {
      ...currentDataset.company,
      name: companyNameFromXml || currentDataset.company.name,
    },
    receivables: parsedReceivables,
    salesHistory: updatedSalesHistory,
    inputTaxCredit: Math.round(latestSales * 0.085),
    parserStatus: {
      sourceType: 'tally-xml',
      sourceName: fileName,
      lastUpdatedAt: new Date().toISOString(),
      rowsImported: parsedReceivables.length,
      warnings,
    },
  };

  return {
    success: true,
    dataset: updatedDataset,
    errors: [],
    warnings,
    summary: {
      sourceType: 'tally-xml',
      rowsParsed: parsedReceivables.length,
      totalReceivablesAmount,
    },
  };
}

/**
 * Unified CSV / Tally XML import entry point for easy OpenCode handoff.
 */
export function importCsvOrXml(
  fileContent: string,
  fileName: string,
  currentDataset?: RawOpsDataset
): ImportResult {
  const baseDataset = currentDataset ?? createSampleDataset();

  if (!fileContent || !fileContent.trim()) {
    return {
      success: false,
      errors: ['The uploaded file is empty. Please upload a valid .csv or Tally .xml file.'],
      warnings: [],
    };
  }

  const lowerName = fileName.toLowerCase().trim();
  const trimmedContent = fileContent.trim();

  if (lowerName.endsWith('.xml') || trimmedContent.startsWith('<')) {
    if (!lowerName.endsWith('.xml') && !lowerName.endsWith('.csv')) {
      return {
        success: false,
        errors: [
          `Unsupported file format "${fileName}". Please upload a .csv or Tally .xml export.`,
        ],
        warnings: [],
      };
    }
    return parseTallyXmlImport(fileContent, fileName, baseDataset);
  }

  if (lowerName.endsWith('.csv')) {
    return parseCsvImport(fileContent, fileName, baseDataset);
  }

  return {
    success: false,
    errors: [
      `Unsupported file extension "${fileName}". Only Excel .csv and Tally .xml exports are supported.`,
    ],
    warnings: [],
  };
}

/**
 * Generates a polite/firm/escalated payment reminder in English or Hinglish for WhatsApp or Email.
 */
export function generateReminder(
  receivable: EnrichedReceivable,
  options: {
    language: 'english' | 'hinglish';
    channel: 'whatsapp' | 'email';
    companyName?: string;
  }
): ReminderDraft {
  const company = options.companyName ?? SAMPLE_COMPANY.name;
  const amountText = formatINR(receivable.amountDue);
  const dueDateText = formatIndianDate(receivable.dueDate);
  const contactGreeting = receivable.contactPerson
    ? `${receivable.contactPerson} ji`
    : `${receivable.partyName} team`;

  const tone: ReminderDraft['tone'] =
    receivable.daysOverdue > 60
      ? 'Escalated'
      : receivable.daysOverdue > 0
        ? 'Firm'
        : 'Polite';

  const subject =
    options.language === 'hinglish'
      ? `Payment Reminder: Invoice ${receivable.invoiceNo} (${amountText}) — ${company}`
      : `Payment Reminder: Invoice ${receivable.invoiceNo} — ${amountText} ${
          receivable.daysOverdue > 0
            ? `(${receivable.daysOverdue} Days Overdue)`
            : `(Due ${dueDateText})`
        }`;

  let body = '';

  if (options.language === 'english') {
    if (receivable.daysOverdue > 60) {
      body =
        options.channel === 'whatsapp'
          ? `Namaste ${contactGreeting},\n\nThis is an urgent follow-up from *${company}* regarding Invoice *${receivable.invoiceNo}* for *${amountText}* (Due Date: ${dueDateText}, now *${receivable.daysOverdue} days overdue*).\n\nKindly release the payment via NEFT/RTGS today and share the UTR reference so we can keep dispatches uninterrupted.\n\nRegards,\nAccounts Desk, ${company}`
          : `Dear ${receivable.contactPerson || receivable.partyName},\n\nWe are writing from ${company} regarding our overdue Invoice ${receivable.invoiceNo} dated ${formatIndianDate(receivable.invoiceDate)} for ${amountText}, which was due on ${dueDateText} (${receivable.daysOverdue} days overdue).\n\nAs the credit period has been significantly exceeded, we request you to prioritize this settlement via NEFT/RTGS at the earliest and share the payment advice / UTR number for our ledger reconciliation.\n\nIf payment has already been initiated, please disregard this note and share the transaction reference.\n\nWarm regards,\nAccounts & Receivables Team\n${company}`;
    } else if (receivable.daysOverdue > 0) {
      body =
        options.channel === 'whatsapp'
          ? `Namaste ${contactGreeting},\n\nGentle payment reminder from *${company}* for Invoice *${receivable.invoiceNo}* amounting to *${amountText}*. It was due on *${dueDateText}* (${receivable.daysOverdue} days past due).\n\nRequesting you to kindly clear this at your earliest convenience and share the UTR / screenshot.\n\nThank you,\n${company}`
          : `Dear ${receivable.contactPerson || receivable.partyName},\n\nI hope this message finds you well.\n\nThis is a polite reminder regarding Invoice ${receivable.invoiceNo} for ${amountText}, which fell due on ${dueDateText} (${receivable.daysOverdue} days overdue).\n\nWe would appreciate it if you could arrange settlement via NEFT/RTGS/UPI and share the confirmation reference with our accounts desk.\n\nBest regards,\nAccounts Team\n${company}`;
    } else {
      body =
        options.channel === 'whatsapp'
          ? `Namaste ${contactGreeting},\n\nHope business is going well! Quick courtesy reminder from *${company}* that Invoice *${receivable.invoiceNo}* for *${amountText}* is scheduled for payment on *${dueDateText}*.\n\nPlease let us know if you need a duplicate copy of the GST invoice.\n\nThanks,\n${company}`
          : `Dear ${receivable.contactPerson || receivable.partyName},\n\nThank you for your continued partnership with ${company}.\n\nThis is a courtesy reminder that Invoice ${receivable.invoiceNo} for ${amountText} is due on ${dueDateText}. Please let us know if you require any supporting documents for timely processing.\n\nWarm regards,\nAccounts Team\n${company}`;
    }
  } else {
    // Authentic, respectful Indian SME Hinglish register
    if (receivable.daysOverdue > 60) {
      body =
        options.channel === 'whatsapp'
          ? `Namaste ${contactGreeting} 🙏\n\n*${company}* se urgent payment follow-up hai. Invoice *${receivable.invoiceNo}* ka *${amountText}* pending hai — due date *${dueDateText}* thi aur ab *${receivable.daysOverdue} din overdue* ho chuke hain.\n\nRequest hai ki aaj hi NEFT/RTGS release karwa dein aur UTR share kar dein, taaki aage ka material dispatch smoothly chalta rahe.\n\nDhanyawad,\nAccounts Team, ${company}`
          : `Namaste ${contactGreeting},\n\n${company} ke taraf se urgent payment follow-up bhej rahe hain.\n\nInvoice No. ${receivable.invoiceNo} (Amount: ${amountText}) ki due date ${dueDateText} thi, aur ab ${receivable.daysOverdue} din overdue ho chuke hain. Aapse vinamra nivedan hai ki is payment ko priority par NEFT/RTGS ke through clear karwa dein aur UTR reference share kar dein taaki account reconcile ho sake.\n\nAgar payment already kar diya hai, toh kripya confirmation details bhej dein.\n\nDhanyawad,\nAccounts Desk\n${company}`;
    } else if (receivable.daysOverdue > 0) {
      body =
        options.channel === 'whatsapp'
          ? `Namaste ${contactGreeting} 🙏\n\n*${company}* se ek gentle reminder hai — Invoice *${receivable.invoiceNo}* ka *${amountText}* due tha *${dueDateText}* ko (${receivable.daysOverdue} din overdue).\n\nKripya jaldi se NEFT/UPI karwa dein aur payment screenshot/UTR share kar dein.\n\nThanks & Regards,\n${company}`
          : `Namaste ${contactGreeting},\n\nAasha hai aapka kaam badhiya chal raha hoga.\n\n${company} ka Invoice ${receivable.invoiceNo} (${amountText}) ${dueDateText} ko due tha (${receivable.daysOverdue} din past due). Request hai ki is week mein payment clear karwa dein aur UTR details share kar dein.\n\nAgar invoice copy dobara chahiye toh zaroor batayein.\n\nDhanyawad,\nAccounts Team\n${company}`;
    } else {
      body =
        options.channel === 'whatsapp'
          ? `Namaste ${contactGreeting} 🙏\n\n*${company}* se courtesy update — aapka Invoice *${receivable.invoiceNo}* (*${amountText}*) *${dueDateText}* ko due hone wala hai.\n\nAgar GST bill copy ya ledger confirmation chahiye toh please batayein.\n\nDhanyawad,\n${company}`
          : `Namaste ${contactGreeting},\n\n${company} ke saath judne ke liye dhanyawad.\n\nYeh ek courtesy reminder hai ki Invoice ${receivable.invoiceNo} (${amountText}) ki due date ${dueDateText} hai. Kripya timely processing ke liye note kar lein.\n\nRegards,\nAccounts Team\n${company}`;
    }
  }

  return {
    subject,
    body,
    tone,
    language: options.language,
    channel: options.channel,
  };
}

/**
 * Builds a compact, strictly-grounded JSON context payload for the Gemini AI Ops Copilot.
 */
export function buildCopilotContextSummary(data: DashboardData) {
  return {
    company: {
      name: data.company.name,
      city: data.company.city,
      gstin: data.company.gstin,
      financialYear: data.company.financialYear,
      asOfDate: formatIndianDate(data.company.asOfDate),
    },
    dataSource: data.parserStatus.sourceName,
    kpis: {
      totalMonthlySalesINR: data.kpis.totalMonthlySales,
      totalMonthlySalesFormatted: formatINR(data.kpis.totalMonthlySales),
      salesMomChangePercent: data.kpis.salesMomPercent,
      previousMonthLabel: data.kpis.previousMonthLabel,
      totalPendingReceivablesINR: data.kpis.totalPendingReceivables,
      totalPendingReceivablesFormatted: formatINR(
        data.kpis.totalPendingReceivables
      ),
      overdueReceivablesINR: data.kpis.overdueReceivables,
      overdueReceivablesFormatted: formatINR(data.kpis.overdueReceivables),
      overdueInvoiceCount: data.kpis.overdueInvoiceCount,
      lowStockSkuAlerts: data.kpis.lowStockSkuAlerts,
      netGstPayableINR: data.kpis.netGstPayable,
      netGstPayableFormatted: formatINR(data.kpis.netGstPayable),
    },
    agingBuckets: data.agingBuckets.map((b) => ({
      bucket: b.label,
      amountINR: b.amount,
      amountFormatted: formatINR(b.amount),
      invoiceCount: b.count,
      sharePercent: b.percentage,
    })),
    receivables: data.receivables.map((r) => ({
      partyName: r.partyName,
      city: r.city,
      gstin: r.gstin,
      invoiceNo: r.invoiceNo,
      dueDate: formatIndianDate(r.dueDate),
      daysOverdue: r.daysOverdue,
      agingBucket: r.agingBucket,
      amountDueINR: r.amountDue,
      amountDueFormatted: formatINR(r.amountDue),
      status: r.status,
      contactPerson: r.contactPerson,
    })),
    salesTrend6Months: data.salesHistory.map((m) => ({
      month: m.monthLabel,
      salesINR: m.sales,
      collectionsINR: m.collections,
      collectionGapINR: m.sales - m.collections,
    })),
    gstSummary: {
      taxableTurnoverFormatted: formatINR(data.gstSummary.taxableTurnover),
      outputCgstFormatted: formatINR(data.gstSummary.outputCgst),
      outputSgstFormatted: formatINR(data.gstSummary.outputSgst),
      outputIgstFormatted: formatINR(data.gstSummary.outputIgst),
      totalOutputGstFormatted: formatINR(data.gstSummary.totalOutputGst),
      inputTaxCreditFormatted: formatINR(data.gstSummary.inputTaxCredit),
      netGstPayableFormatted: formatINR(data.gstSummary.netGstPayable),
      filingDueDate: formatIndianDate(data.gstSummary.filingDueDate),
    },
    inventoryAlerts: data.inventoryHealth.items.map((sku) => ({
      skuCode: sku.skuCode,
      name: sku.name,
      currentStock: sku.currentStock,
      reorderLevel: sku.reorderLevel,
      monthlyVelocity: sku.monthlyVelocity,
      daysOfCover: sku.daysOfCover,
      status: sku.status,
      suggestedReorderQty: sku.suggestedReorderQty,
    })),
  };
}

/**
 * Sample CSV template string for instant user download & testing during live client demos.
 */
export function getSampleCsvTemplate(): string {
  return [
    'Party Name,City,GSTIN,Invoice No,Invoice Date,Due Date,Amount Due,GST Rate',
    'Mahavir Steel Traders,Ahmedabad,24AABCM8124K1Z4,AID/26-27/0801,2026-08-01,2026-08-31,725000,18',
    'Shakti Hydraulic Systems,Rajkot,24AADCS5129L1Z2,AID/26-27/0814,2026-09-10,2026-10-10,412000,18',
    'Deccan Industrial Spares,Pune,27AAECD9021P1Z8,AID/26-27/0829,2026-10-05,2026-11-04,358000,18',
    'Surya Bearing & Belts,Vadodara,24AAFCS2201E1Z1,AID/26-27/0845,2026-11-08,2026-12-08,289500,18',
    'Narmada Valve Agency,Bharuch,24AABCN6310D1Z6,AID/26-27/0860,2026-11-25,2026-12-25,195000,18',
  ].join('\n');
}

/**
 * Sample TallyPrime XML envelope string for instant user download & testing during live client demos.
 */
export function getSampleTallyXmlTemplate(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Export Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>Apex Industrial Distributors</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE>
          <VOUCHER VCHTYPE="Sales">
            <DATE>20260728</DATE>
            <VOUCHERNUMBER>TLY/26-27/1102</VOUCHERNUMBER>
            <PARTYLEDGERNAME>Kalyani Engineering Works</PARTYLEDGERNAME>
            <PARTYGSTIN>24AABCK4412M1Z3</PARTYGSTIN>
            <CITY>Ahmedabad</CITY>
            <BILLCREDITPERIOD>30 Days</BILLCREDITPERIOD>
            <AMOUNT>840000</AMOUNT>
          </VOUCHER>
        </TALLYMESSAGE>
        <TALLYMESSAGE>
          <VOUCHER VCHTYPE="Sales">
            <DATE>20260912</DATE>
            <VOUCHERNUMBER>TLY/26-27/1148</VOUCHERNUMBER>
            <PARTYLEDGERNAME>Western Bearing Corporation</PARTYLEDGERNAME>
            <PARTYGSTIN>27AADCW7821K1Z9</PARTYGSTIN>
            <CITY>Mumbai</CITY>
            <BILLCREDITPERIOD>30 Days</BILLCREDITPERIOD>
            <AMOUNT>532000</AMOUNT>
          </VOUCHER>
        </TALLYMESSAGE>
        <TALLYMESSAGE>
          <VOUCHER VCHTYPE="Sales">
            <DATE>20261018</DATE>
            <VOUCHERNUMBER>TLY/26-27/1190</VOUCHERNUMBER>
            <PARTYLEDGERNAME>Ambica Mill Ginning Stores</PARTYLEDGERNAME>
            <PARTYGSTIN>24AAECA6190R1Z1</PARTYGSTIN>
            <CITY>Surat</CITY>
            <BILLCREDITPERIOD>30 Days</BILLCREDITPERIOD>
            <AMOUNT>296500</AMOUNT>
          </VOUCHER>
        </TALLYMESSAGE>
        <TALLYMESSAGE>
          <VOUCHER VCHTYPE="Sales">
            <DATE>20261124</DATE>
            <VOUCHERNUMBER>TLY/26-27/1231</VOUCHERNUMBER>
            <PARTYLEDGERNAME>Marwar Fluid Dynamics</PARTYLEDGERNAME>
            <PARTYGSTIN>08AABCM3392P1Z7</PARTYGSTIN>
            <CITY>Jaipur</CITY>
            <BILLCREDITPERIOD>30 Days</BILLCREDITPERIOD>
            <AMOUNT>415000</AMOUNT>
          </VOUCHER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}
