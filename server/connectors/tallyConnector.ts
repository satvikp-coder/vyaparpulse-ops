import { XMLParser, XMLValidator } from 'fast-xml-parser';
import {
  createSampleDataset,
  normalizeDateString,
} from '../../src/services/dataService.js';
import type {
  InventorySku,
  MonthlySalesPoint,
  RawOpsDataset,
  ReceivableRecord,
} from '../../src/types/ops.js';

export type TallyMode = 'auto' | 'live' | 'mock';
export type TallyReportName = 'Day Book' | 'Ledger Outstandings' | 'Stock Summary';

export interface TallyConnectorOptions {
  baseUrl?: string;
  mode?: TallyMode;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface TallySyncResult {
  dataset: RawOpsDataset;
  mode: 'live' | 'mock';
  warnings: string[];
  reports: Record<TallyReportName, { records: number }>;
}

interface XmlObject {
  [key: string]: unknown;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

/** Escapes every caller-owned scalar before it enters a Tally XML envelope. */
export function escapeXml(value: unknown): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function formatTallyDate(value: string): string {
  const normalized = normalizeDateString(value);
  if (!normalized) {
    throw new TypeError(`Invalid calendar date: ${value}`);
  }
  return normalized.replaceAll('-', '');
}

/**
 * Export/Data envelope pattern based on Forgesaroj/tally-xml-kit (MIT).
 * @see https://github.com/Forgesaroj/tally-xml-kit
 */
export function buildTallyExportRequest(options: {
  reportName: TallyReportName;
  company?: string;
  fromDate: string;
  toDate: string;
}): string {
  if (!options.reportName?.trim()) throw new TypeError('reportName is required');
  const company = options.company?.trim();
  return [
    '<ENVELOPE>',
    '<HEADER>',
    '<VERSION>1</VERSION>',
    '<TALLYREQUEST>Export</TALLYREQUEST>',
    '<TYPE>Data</TYPE>',
    `<ID>${escapeXml(options.reportName)}</ID>`,
    '</HEADER>',
    '<BODY><DESC><STATICVARIABLES>',
    company
      ? `<SVCURRENTCOMPANY>${escapeXml(company)}</SVCURRENTCOMPANY>`
      : '',
    `<SVFROMDATE>${formatTallyDate(options.fromDate)}</SVFROMDATE>`,
    `<SVTODATE>${formatTallyDate(options.toDate)}</SVTODATE>`,
    '</STATICVARIABLES></DESC></BODY>',
    '</ENVELOPE>',
  ].join('');
}

export function parseTallyTransportResponse(xml: string): {
  errors: number;
  lineErrors: string[];
} {
  const parsed = parseXml(xml);
  const lineErrors = collectNodes(parsed, 'LINEERROR')
    .map((node) => scalarText(node))
    .filter((value): value is string => Boolean(value));
  const errorText = firstNode(parsed, 'ERRORS');
  const parsedErrors = Number(scalarText(errorText) ?? 0);
  return {
    errors: Number.isFinite(parsedErrors) ? parsedErrors : 0,
    lineErrors,
  };
}

export function parseTallyDayBook(xml: string): MonthlySalesPoint[] {
  const parsed = parseXml(xml);
  const monthly = new Map<string, { sales: number; collections: number }>();

  for (const voucher of collectNodes(parsed, 'VOUCHER')) {
    if (!isXmlObject(voucher)) continue;
    const date = normalizeDateString(
      directText(voucher, 'DATE') ?? ''
    );
    if (!date) continue;

    const voucherType = (
      attributeText(voucher, 'VCHTYPE') ??
      directText(voucher, 'VOUCHERTYPENAME') ??
      ''
    ).toLowerCase();
    const isSales = voucherType === 'sales' || voucherType.includes(' sales');
    const isReceipt = voucherType === 'receipt' || voucherType.includes(' receipt');
    if (!isSales && !isReceipt) continue;

    const amount = parseTallyAmount(
      directText(voucher, 'AMOUNT') ?? firstLedgerEntryAmount(voucher)
    );
    if (amount === null || amount <= 0) continue;

    const monthKey = date.slice(0, 7);
    const current = monthly.get(monthKey) ?? { sales: 0, collections: 0 };
    if (isSales) current.sales += amount;
    if (isReceipt) current.collections += amount;
    monthly.set(monthKey, current);
  }

  return [...monthly.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, totals]) => ({
      monthKey,
      monthLabel: `${MONTHS[Number(monthKey.slice(5, 7)) - 1]} ${monthKey.slice(0, 4)}`,
      sales: Math.round(totals.sales),
      collections: Math.round(totals.collections),
    }));
}

export function parseTallyOutstandings(
  xml: string,
  fallbackDate: string
): ReceivableRecord[] {
  const parsed = parseXml(xml);
  const receivables: ReceivableRecord[] = [];
  const seen = new Set<string>();

  for (const ledger of collectNodes(parsed, 'LEDGER')) {
    if (!isXmlObject(ledger)) continue;
    const partyName =
      directText(ledger, 'LEDGERNAME') ??
      directText(ledger, 'NAME') ??
      attributeText(ledger, 'NAME');
    if (!partyName) continue;

    const bills = asArray(ledger['BILLALLOCATIONS.LIST']);
    const candidates = bills.length > 0 ? bills : [ledger];
    for (const [index, bill] of candidates.entries()) {
      if (!isXmlObject(bill)) continue;
      const amount = parseTallyAmount(
        directText(bill, 'CLOSINGBALANCE') ??
          directText(bill, 'OPENINGBALANCE') ??
          directText(bill, 'AMOUNT') ??
          (bill === ledger ? directText(ledger, 'CLOSINGBALANCE') : null)
      );
      if (amount === null || amount <= 0) continue;

      const invoiceNo =
        directText(bill, 'BILLNAME') ??
        directText(bill, 'NAME') ??
        directText(bill, 'REFERENCE') ??
        (bill === ledger ? `${partyName}-OUTSTANDING` : `BILL-${index + 1}`);
      const invoiceDate = normalizeDateString(
        directText(bill, 'BILLDATE') ??
          directText(bill, 'DATE') ??
          directText(ledger, 'BILLDATE') ??
          fallbackDate
      );
      if (!invoiceDate) continue;

      const creditPeriod =
        directText(bill, 'BILLCREDITPERIOD') ??
        directText(ledger, 'BILLCREDITPERIOD');
      const dueDate =
        normalizeDateString(
          directText(bill, 'BILLDUEDATE') ??
            directText(bill, 'DUEDATE') ??
            directText(ledger, 'DUEDATE') ??
            ''
        ) ?? addDays(invoiceDate, parseCreditDays(creditPeriod));
      const uniqueKey = `${partyName}\u0000${invoiceNo}`;
      if (seen.has(uniqueKey)) continue;
      seen.add(uniqueKey);

      const gstin = (
        directText(ledger, 'PARTYGSTIN') ??
        directText(ledger, 'GSTIN') ??
        '24AABCA0000A1Z5'
      ).toUpperCase();
      receivables.push({
        id: `TALLY-${stableId(`${partyName}-${invoiceNo}`)}`,
        partyName,
        city:
          directText(ledger, 'CITY') ??
          directText(ledger, 'STATENAME') ??
          'Ahmedabad',
        state: directText(ledger, 'STATENAME') ?? undefined,
        gstin,
        invoiceNo,
        invoiceDate,
        dueDate,
        amountDue: amount,
        invoiceTotal: amount,
        gstRate: 18,
        contactPerson: directText(ledger, 'CONTACTPERSON') ?? undefined,
        contactPhone: directText(ledger, 'LEDGERPHONE') ?? undefined,
        contactEmail: directText(ledger, 'EMAIL') ?? undefined,
      });
    }
  }

  return receivables;
}

export function parseTallyStockSummary(
  xml: string,
  existing: InventorySku[]
): InventorySku[] {
  const parsed = parseXml(xml);
  const existingByCode = new Map(
    existing.map((sku) => [sku.skuCode.toLowerCase(), sku])
  );
  const existingByName = new Map(
    existing.map((sku) => [sku.name.toLowerCase(), sku])
  );
  const items: InventorySku[] = [];

  for (const stockItem of collectNodes(parsed, 'STOCKITEM')) {
    if (!isXmlObject(stockItem)) continue;
    // Prefer attribute NAME for SKU code matching, fallback to element NAME for display
    const skuCodeCandidate =
      attributeText(stockItem, 'NAME') ??
      directText(stockItem, 'NAME') ??
      directText(stockItem, 'STOCKITEMNAME');
    const displayName =
      directText(stockItem, 'NAME') ??
      directText(stockItem, 'STOCKITEMNAME') ??
      skuCodeCandidate;
    if (!skuCodeCandidate || !displayName) continue;

    // Try to match existing by SKU code first, then by name
    const displayNameLower = displayName.toLowerCase();
    const previous =
      existingByCode.get(skuCodeCandidate.toLowerCase()) ??
      existingByName.get(displayNameLower);
    const closingBalance = directText(stockItem, 'CLOSINGBALANCE') ?? '';
    const currentStock = parseQuantity(closingBalance) ?? previous?.currentStock ?? 0;
    const unit =
      directText(stockItem, 'BASEUNITS') ??
      quantityUnit(closingBalance) ??
      previous?.unit ??
      'Pcs';
    const unitPrice =
      parseTallyAmount(directText(stockItem, 'CLOSINGRATE')) ??
      previous?.unitPrice ??
      0;
    const reorderLevel =
      parseQuantity(directText(stockItem, 'REORDERLEVEL') ?? '') ??
      previous?.reorderLevel ??
      Math.max(1, Math.ceil(currentStock * 0.5));

    items.push({
      skuCode: previous?.skuCode ?? skuCodeCandidate,
      name: previous?.name ?? displayName,
      category: directText(stockItem, 'PARENT') ?? previous?.category ?? 'Tally Stock',
      unit,
      currentStock,
      reorderLevel,
      monthlyVelocity: previous?.monthlyVelocity ?? Math.max(1, reorderLevel),
      unitPrice,
      warehouseBin: directText(stockItem, 'GODOWN') ?? previous?.warehouseBin ?? 'Main',
    });
  }

  return items;
}

export async function syncTallyPrime(
  currentDataset: RawOpsDataset,
  options: TallyConnectorOptions = {}
): Promise<TallySyncResult> {
  const mode = options.mode ?? readTallyMode();
  if (mode === 'mock') return createMockResult();

  const baseUrl = options.baseUrl ?? process.env.TALLY_BASE_URL ?? 'http://localhost:9000';
  const timeoutMs = options.timeoutMs ?? Number(process.env.TALLY_TIMEOUT_MS ?? 4000);
  const fetchImpl = options.fetchImpl ?? fetch;
  const reports: TallyReportName[] = [
    'Day Book',
    'Ledger Outstandings',
    'Stock Summary',
  ];
  const { fromDate, toDate } = financialYearDates(currentDataset.company.asOfDate);

  try {
    const responses = {} as Record<TallyReportName, string>;
    for (const reportName of reports) {
      responses[reportName] = await requestTallyReport(fetchImpl, baseUrl, {
        reportName,
        company: currentDataset.company.name,
        fromDate,
        toDate,
      }, timeoutMs);
    }

    const warnings: string[] = [];
    const salesHistory = parseTallyDayBook(responses['Day Book']);
    const receivables = parseTallyOutstandings(
      responses['Ledger Outstandings'],
      currentDataset.company.asOfDate
    );
    const inventory = parseTallyStockSummary(
      responses['Stock Summary'],
      currentDataset.inventory
    );

    if (receivables.length === 0) {
      throw new Error('Ledger Outstandings returned no valid open bills.');
    }
    if (salesHistory.length === 0) {
      warnings.push('Day Book contained no sales/receipt vouchers; previous sales history was retained.');
    }
    if (inventory.length === 0) {
      warnings.push('Stock Summary contained no stock items; previous inventory was retained.');
    }

    const latestSales = salesHistory.at(-1)?.sales ?? 0;
    const dataset: RawOpsDataset = {
      ...currentDataset,
      receivables,
      salesHistory: salesHistory.length > 0 ? salesHistory : currentDataset.salesHistory,
      inventory: inventory.length > 0 ? inventory : currentDataset.inventory,
      inputTaxCredit: latestSales > 0
        ? Math.round(latestSales * 0.085)
        : currentDataset.inputTaxCredit,
      parserStatus: {
        sourceType: 'tally-xml',
        sourceName: `TallyPrime Live · ${baseUrl}`,
        lastUpdatedAt: new Date().toISOString(),
        rowsImported: receivables.length,
        warnings,
      },
    };

    return {
      dataset,
      mode: 'live',
      warnings,
      reports: {
        'Day Book': { records: salesHistory.length },
        'Ledger Outstandings': { records: receivables.length },
        'Stock Summary': { records: inventory.length },
      },
    };
  } catch (error) {
    if (mode === 'live') throw error;
    const reason = error instanceof Error ? error.message : 'Unknown Tally connection error';
    return createMockResult(
      `TallyPrime was unavailable at ${baseUrl} (${reason}). Loaded clearly labeled mock data instead.`
    );
  }
}

async function requestTallyReport(
  fetchImpl: typeof fetch,
  baseUrl: string,
  request: Parameters<typeof buildTallyExportRequest>[0],
  timeoutMs: number
): Promise<string> {
  const body = buildTallyExportRequest(request);
  const response = await fetchImpl(baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset=utf-8' },
    body,
    signal: AbortSignal.timeout(Math.max(250, timeoutMs)),
  });
  if (!response.ok) {
    throw new Error(`Tally returned HTTP ${response.status} for ${request.reportName}.`);
  }
  const xml = await response.text();
  const transport = parseTallyTransportResponse(xml);
  if (transport.errors > 0 || transport.lineErrors.length > 0) {
    throw new Error(
      transport.lineErrors.join('; ') ||
        `Tally reported ${transport.errors} error(s) for ${request.reportName}.`
    );
  }
  return xml;
}

function createMockResult(reason?: string): TallySyncResult {
  const dataset = createSampleDataset();
  const warnings = reason ? [reason] : ['TALLY_MODE=mock: no connection to TallyPrime was attempted.'];
  dataset.parserStatus = {
    sourceType: 'tally-xml',
    sourceName: 'TallyPrime Mock Connector (Day Book + Outstandings + Stock Summary)',
    lastUpdatedAt: new Date().toISOString(),
    rowsImported: dataset.receivables.length,
    warnings,
  };
  return {
    dataset,
    mode: 'mock',
    warnings,
    reports: {
      'Day Book': { records: dataset.salesHistory.length },
      'Ledger Outstandings': { records: dataset.receivables.length },
      'Stock Summary': { records: dataset.inventory.length },
    },
  };
}

function readTallyMode(): TallyMode {
  const value = process.env.TALLY_MODE?.toLowerCase();
  return value === 'live' || value === 'mock' ? value : 'auto';
}

function financialYearDates(asOfDate: string): { fromDate: string; toDate: string } {
  const normalized = normalizeDateString(asOfDate) ?? new Date().toISOString().slice(0, 10);
  const year = Number(normalized.slice(0, 4));
  const month = Number(normalized.slice(5, 7));
  const startYear = month >= 4 ? year : year - 1;
  return { fromDate: `${startYear}-04-01`, toDate: `${startYear + 1}-03-31` };
}

function parseXml(xml: string): XmlObject {
  if (!xml?.trim()) throw new TypeError('Tally returned an empty XML response.');
  if (/<!(?:DOCTYPE|ENTITY)\b/i.test(xml)) {
    throw new TypeError('DTD and entity declarations are not accepted in Tally XML.');
  }
  const validation = XMLValidator.validate(xml);
  if (validation !== true) {
    throw new TypeError(`Malformed Tally XML: ${validation.err.msg}.`);
  }
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    removeNSPrefix: true,
    parseTagValue: false,
    trimValues: true,
    processEntities: false,
    isArray: (tagName) =>
      ['VOUCHER', 'LEDGER', 'STOCKITEM', 'BILLALLOCATIONS.LIST', 'LEDGERENTRIES.LIST'].includes(tagName),
  });
  return parser.parse(xml) as XmlObject;
}

function collectNodes(root: unknown, tagName: string): unknown[] {
  const matches: unknown[] = [];
  const visited = new Set<object>();

  function walk(node: unknown): void {
    if (!isXmlObject(node) || visited.has(node)) return;
    visited.add(node);
    for (const [key, value] of Object.entries(node)) {
      if (key.toUpperCase() === tagName) matches.push(...asArray(value));
      if (value && typeof value === 'object') {
        for (const child of asArray(value)) walk(child);
      }
    }
  }

  walk(root);
  return matches;
}

function firstNode(root: unknown, tagName: string): unknown {
  return collectNodes(root, tagName)[0];
}

function directText(node: XmlObject, tagName: string): string | null {
  const entry = Object.entries(node).find(
    ([key]) => key.toUpperCase() === tagName
  );
  return entry ? scalarText(entry[1]) : null;
}

function attributeText(node: XmlObject, name: string): string | null {
  return directText(node, `@_${name}`);
}

function scalarText(value: unknown): string | null {
  if (Array.isArray(value)) return scalarText(value[0]);
  if (typeof value === 'string' || typeof value === 'number') {
    const text = String(value).trim();
    return text || null;
  }
  if (isXmlObject(value) && '#text' in value) return scalarText(value['#text']);
  return null;
}

function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function isXmlObject(value: unknown): value is XmlObject {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function firstLedgerEntryAmount(voucher: XmlObject): string | null {
  const entries = asArray(voucher['LEDGERENTRIES.LIST']);
  for (const entry of entries) {
    if (isXmlObject(entry)) {
      const amount = directText(entry, 'AMOUNT');
      if (amount) return amount;
    }
  }
  return null;
}

function parseTallyAmount(raw: string | null): number | null {
  if (!raw) return null;
  let value = raw
    .replace(/₹|INR/gi, '')
    .replace(/,/g, '')
    .replace(/\s+/g, '')
    .replace(/(?:Dr|Cr)\.?$/i, '')
    .trim();
  const isParenthesized = /^\(.*\)$/.test(value);
  value = value.replace(/[()]/g, '');
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.abs(Math.round(parsed));
}

function parseCreditDays(raw: string | null): number {
  const days = raw ? Number(/(\d+)/.exec(raw)?.[1]) : 30;
  return Number.isFinite(days) && days >= 0 && days <= 365 ? days : 30;
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function stableId(value: string): string {
  const readable = value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 70);
  return readable || `${Date.now()}`;
}

function parseQuantity(raw: string): number | null {
  const match = raw.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? Math.abs(value) : null;
}

function quantityUnit(raw: string): string | null {
  const match = raw.match(/[\d.]+\s*([A-Za-z]+)/);
  return match?.[1] ?? null;
}
