export type AgingBucketKey = '0-30' | '31-60' | '61-90' | '90+';

export type ReceivableStatus = 'Current' | 'Overdue' | 'Critical';

export type FollowUpChannel = 'whatsapp' | 'email';

export interface FollowUpLog {
  id: number;
  receivableId: string;
  partyName: string;
  invoiceNo: string;
  channel: FollowUpChannel;
  sentAt: string;
  note?: string;
  subject?: string;
  message?: string;
}

export interface PartyNote {
  id: number;
  partyName: string;
  note: string;
  createdAt: string;
}

export type InventoryStatus = 'Critical' | 'Reorder' | 'Healthy';

export interface CompanyProfile {
  name: string;
  city: string;
  state: string;
  gstin: string;
  financialYear: string;
  asOfDate: string; // YYYY-MM-DD
}

export interface ReceivableRecord {
  id: string;
  partyName: string;
  city: string;
  state?: string;
  gstin: string;
  invoiceNo: string;
  invoiceDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  amountDue: number; // INR
  invoiceTotal?: number; // INR (optional total invoice value before partial payments)
  gstRate?: number; // percentage e.g., 18
  contactPerson?: string;
  contactPhone?: string;
  contactEmail?: string;
}

export interface EnrichedReceivable extends ReceivableRecord {
  daysOverdue: number;
  agingBucket: AgingBucketKey;
  status: ReceivableStatus;
  lastFollowUp?: FollowUpLog;
}

export interface AgingBucketSummary {
  key: AgingBucketKey;
  label: string;
  amount: number;
  count: number;
  percentage: number;
}

export interface MonthlySalesPoint {
  monthKey: string; // YYYY-MM
  monthLabel: string; // e.g., "Dec 2026"
  sales: number; // INR
  collections: number; // INR
}

export interface SalesTrendMetrics {
  currentMonthSales: number;
  previousMonthSales: number;
  momChangePercent: number;
  currentMonthLabel: string;
  previousMonthLabel: string;
  sixMonthTotalSales: number;
  sixMonthTotalCollections: number;
  collectionEfficiencyPercent: number;
}

export interface InventorySku {
  skuCode: string;
  name: string;
  category: string;
  unit: string;
  currentStock: number;
  reorderLevel: number;
  monthlyVelocity: number;
  unitPrice: number;
  warehouseBin: string;
}

export interface EnrichedInventorySku extends InventorySku {
  status: InventoryStatus;
  daysOfCover: number;
  stockValue: number;
  suggestedReorderQty: number;
}

export interface InventoryHealthSummary {
  items: EnrichedInventorySku[];
  totalSkus: number;
  criticalCount: number;
  reorderCount: number;
  healthyCount: number;
  lowStockAlertCount: number;
  totalInventoryValue: number;
}

export interface GstSummary {
  taxableTurnover: number;
  outputCgst: number;
  outputSgst: number;
  outputIgst: number;
  totalOutputGst: number;
  inputTaxCredit: number;
  netGstPayable: number;
  effectiveGstRatePercent: number;
  filingDueDate: string; // YYYY-MM-DD
}

export interface InvariantCheck {
  id: string;
  label: string;
  passed: boolean;
  expected: string;
  actual: string;
}

export interface ParserStatus {
  sourceType: 'sample' | 'csv' | 'tally-xml';
  sourceName: string;
  lastUpdatedAt: string;
  rowsImported: number;
  warnings: string[];
}

export interface RawOpsDataset {
  company: CompanyProfile;
  receivables: ReceivableRecord[];
  salesHistory: MonthlySalesPoint[];
  inventory: InventorySku[];
  inputTaxCredit: number;
  parserStatus: ParserStatus;
}

export interface DashboardData {
  company: CompanyProfile;
  kpis: {
    totalMonthlySales: number;
    salesMomPercent: number;
    previousMonthLabel: string;
    totalPendingReceivables: number;
    overdueReceivables: number;
    overdueInvoiceCount: number;
    lowStockSkuAlerts: number;
    criticalSkuCount: number;
    reorderSkuCount: number;
    netGstPayable: number;
  };
  agingBuckets: AgingBucketSummary[];
  receivables: EnrichedReceivable[];
  salesHistory: MonthlySalesPoint[];
  salesMetrics: SalesTrendMetrics;
  inventoryHealth: InventoryHealthSummary;
  gstSummary: GstSummary;
  invariants: InvariantCheck[];
  parserStatus: ParserStatus;
}

export interface ReminderDraft {
  subject: string;
  body: string;
  tone: 'Polite' | 'Firm' | 'Escalated';
  language: 'english' | 'hinglish';
  channel: 'whatsapp' | 'email';
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  isError?: boolean;
}
