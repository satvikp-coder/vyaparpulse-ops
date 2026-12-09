import { describe, it, expect } from 'vitest';
import {
  parseTallyDayBook,
  parseTallyOutstandings,
  parseTallyStockSummary,
  parseTallyTransportResponse,
  buildTallyExportRequest,
  escapeXml,
  formatTallyDate,
} from './tallyConnector';

const sampleDayBookXml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Data</TYPE><ID>Day Book</ID></HEADER>
  <BODY>
    <DATA>
      <TALLYMESSAGE>
        <VOUCHER VCHTYPE="Sales">
          <DATE>20260715</DATE>
          <VOUCHERNUMBER>INV-001</VOUCHERNUMBER>
          <PARTYLEDGERNAME>Test Party</PARTYLEDGERNAME>
          <PARTYGSTIN>24AABCA8421K1Z5</PARTYGSTIN>
          <CITY>Ahmedabad</CITY>
          <BILLCREDITPERIOD>30 Days</BILLCREDITPERIOD>
          <AMOUNT>118000</AMOUNT>
        </VOUCHER>
      </TALLYMESSAGE>
      <TALLYMESSAGE>
        <VOUCHER VCHTYPE="Receipt">
          <DATE>20260720</DATE>
          <VOUCHERNUMBER>RCT-001</VOUCHERNUMBER>
          <PARTYLEDGERNAME>Test Party</PARTYLEDGERNAME>
          <AMOUNT>50000</AMOUNT>
        </VOUCHER>
      </TALLYMESSAGE>
      <TALLYMESSAGE>
        <VOUCHER VCHTYPE="Sales">
          <DATE>20260810</DATE>
          <VOUCHERNUMBER>INV-002</VOUCHERNUMBER>
          <PARTYLEDGERNAME>Another Party</PARTYLEDGERNAME>
          <PARTYGSTIN>27AABCA8421K1Z5</PARTYGSTIN>
          <CITY>Mumbai</CITY>
          <BILLCREDITPERIOD>30 Days</BILLCREDITPERIOD>
          <AMOUNT>236000</AMOUNT>
        </VOUCHER>
      </TALLYMESSAGE>
    </DATA>
  </BODY>
</ENVELOPE>`;

const sampleOutstandingsXml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Data</TYPE><ID>Ledger Outstandings</ID></HEADER>
  <BODY>
    <DATA>
      <TALLYMESSAGE>
        <LEDGER NAME="Test Party">
          <LEDGERNAME>Test Party</LEDGERNAME>
          <PARTYGSTIN>24AABCA8421K1Z5</PARTYGSTIN>
          <CITY>Ahmedabad</CITY>
          <STATENAME>Gujarat</STATENAME>
          <CONTACTPERSON>Contact Person</CONTACTPERSON>
          <LEDGERPHONE>+91 99999 99999</LEDGERPHONE>
          <EMAIL>test@example.com</EMAIL>
          <BILLALLOCATIONS.LIST>
            <NAME>INV-001</NAME>
            <BILLNAME>INV-001</BILLNAME>
            <BILLDATE>20260715</BILLDATE>
            <BILLCREDITPERIOD>30 Days</BILLCREDITPERIOD>
            <BILLDUEDATE>20260814</BILLDUEDATE>
            <CLOSINGBALANCE>118000</CLOSINGBALANCE>
          </BILLALLOCATIONS.LIST>
        </LEDGER>
      </TALLYMESSAGE>
      <TALLYMESSAGE>
        <LEDGER NAME="Another Party">
          <LEDGERNAME>Another Party</LEDGERNAME>
          <PARTYGSTIN>27AABCA8421K1Z5</PARTYGSTIN>
          <CITY>Mumbai</CITY>
          <STATENAME>Maharashtra</STATENAME>
          <BILLALLOCATIONS.LIST>
            <NAME>INV-002</NAME>
            <BILLNAME>INV-002</BILLNAME>
            <BILLDATE>20260810</BILLDATE>
            <BILLCREDITPERIOD>30 Days</BILLCREDITPERIOD>
            <BILLDUEDATE>20260909</BILLDUEDATE>
            <CLOSINGBALANCE>236000</CLOSINGBALANCE>
          </BILLALLOCATIONS.LIST>
        </LEDGER>
      </TALLYMESSAGE>
    </DATA>
  </BODY>
</ENVELOPE>`;

const sampleStockSummaryXml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Data</TYPE><ID>Stock Summary</ID></HEADER>
  <BODY>
    <DATA>
      <TALLYMESSAGE>
        <STOCKITEM NAME="SKU-001">
          <NAME>Test Item</NAME>
          <PARENT>Test Category</PARENT>
          <CLOSINGBALANCE>50 Pcs</CLOSINGBALANCE>
          <CLOSINGRATE>1000</CLOSINGRATE>
          <BASEUNITS>Pcs</BASEUNITS>
          <GODOWN>Main Warehouse</GODOWN>
          <REORDERLEVEL>20</REORDERLEVEL>
        </STOCKITEM>
      </TALLYMESSAGE>
      <TALLYMESSAGE>
        <STOCKITEM NAME="SKU-002">
          <NAME>Another Item</NAME>
          <PARENT>Test Category</PARENT>
          <CLOSINGBALANCE>5 Pcs</CLOSINGBALANCE>
          <CLOSINGRATE>2000</CLOSINGRATE>
          <BASEUNITS>Pcs</BASEUNITS>
          <GODOWN>Main Warehouse</GODOWN>
          <REORDERLEVEL>10</REORDERLEVEL>
        </STOCKITEM>
      </TALLYMESSAGE>
    </DATA>
  </BODY>
</ENVELOPE>`;

describe('tallyConnector', () => {
  describe('escapeXml', () => {
    it('escapes XML special characters', () => {
      expect(escapeXml('<script>')).toBe('&lt;script&gt;');
      expect(escapeXml('Tom & Jerry')).toBe('Tom &amp; Jerry');
      expect(escapeXml('"quoted"')).toBe('&quot;quoted&quot;');
      expect(escapeXml("'single'")).toBe('&apos;single&apos;');
      expect(escapeXml('normal text')).toBe('normal text');
    });

    it('handles numbers', () => {
      expect(escapeXml(123)).toBe('123');
      expect(escapeXml(0)).toBe('0');
    });
  });

  describe('formatTallyDate', () => {
    it('formats ISO dates to Tally YYYYMMDD', () => {
      expect(formatTallyDate('2026-12-08')).toBe('20261208');
      expect(formatTallyDate('2026-01-01')).toBe('20260101');
      expect(formatTallyDate('2026-07-15')).toBe('20260715');
    });

    it('throws on invalid dates', () => {
      expect(() => formatTallyDate('invalid')).toThrow();
      expect(() => formatTallyDate('2026-13-01')).toThrow();
      expect(() => formatTallyDate('2026-02-30')).toThrow();
    });
  });

  describe('buildTallyExportRequest', () => {
    it('builds valid Tally export envelope', () => {
      const xml = buildTallyExportRequest({
        reportName: 'Day Book',
        company: 'Test Company',
        fromDate: '2026-04-01',
        toDate: '2027-03-31',
      });
      expect(xml).toContain('<ENVELOPE>');
      expect(xml).toContain('<TALLYREQUEST>Export</TALLYREQUEST>');
      expect(xml).toContain('<ID>Day Book</ID>');
      expect(xml).toContain('<SVCURRENTCOMPANY>Test Company</SVCURRENTCOMPANY>');
      expect(xml).toContain('<SVFROMDATE>20260401</SVFROMDATE>');
      expect(xml).toContain('<SVTODATE>20270331</SVTODATE>');
    });

    it('escapes company name', () => {
      const xml = buildTallyExportRequest({
        reportName: 'Day Book',
        company: 'A & B "Corp"',
        fromDate: '2026-04-01',
        toDate: '2027-03-31',
      });
      expect(xml).toContain('A &amp; B &quot;Corp&quot;');
    });

    it('throws on missing reportName', () => {
      expect(() =>
        buildTallyExportRequest({
          reportName: '',
          fromDate: '2026-04-01',
          toDate: '2027-03-31',
        })
      ).toThrow('reportName is required');
    });
  });

  describe('parseTallyTransportResponse', () => {
    it('parses successful response', () => {
      const xml = `<ENVELOPE><HEADER><STATUS>1</STATUS></HEADER><BODY><DATA><CREATED>5</CREATED><ALTERED>0</ALTERED><ERRORS>0</ERRORS></DATA></BODY></ENVELOPE>`;
      const result = parseTallyTransportResponse(xml);
      expect(result.errors).toBe(0);
      expect(result.lineErrors).toHaveLength(0);
    });

    it('parses error response with line errors', () => {
      const xml = `<ENVELOPE><HEADER><STATUS>0</STATUS></HEADER><BODY><DATA><ERRORS>2</ERRORS><LINEERROR>Line 1: Invalid GSTIN</LINEERROR><LINEERROR>Line 2: Missing date</LINEERROR></DATA></BODY></ENVELOPE>`;
      const result = parseTallyTransportResponse(xml);
      expect(result.errors).toBe(2);
      expect(result.lineErrors).toHaveLength(2);
      expect(result.lineErrors[0]).toBe('Line 1: Invalid GSTIN');
    });
  });

  describe('parseTallyDayBook', () => {
    it('extracts monthly sales and collections', () => {
      const sales = parseTallyDayBook(sampleDayBookXml);
      expect(sales).toHaveLength(2); // Jul and Aug 2026

      const jul = sales.find((s) => s.monthKey === '2026-07');
      expect(jul).toBeDefined();
      expect(jul!.sales).toBe(118000);
      expect(jul!.collections).toBe(50000);

      const aug = sales.find((s) => s.monthKey === '2026-08');
      expect(aug).toBeDefined();
      expect(aug!.sales).toBe(236000);
      expect(aug!.collections).toBe(0);
    });

    it('ignores non-sales/receipt vouchers', () => {
      // Replace all Sales and Receipt vouchers with Purchase
      const xml = sampleDayBookXml
        .replace(/VCHTYPE="Sales"/g, 'VCHTYPE="Purchase"')
        .replace(/VCHTYPE="Receipt"/g, 'VCHTYPE="Payment"');
      const sales = parseTallyDayBook(xml);
      expect(sales).toHaveLength(0);
    });
  });

  describe('parseTallyOutstandings', () => {
    it('extracts receivables with all fields', () => {
      const receivables = parseTallyOutstandings(sampleOutstandingsXml, '2026-12-08');
      expect(receivables).toHaveLength(2);

      const first = receivables[0];
      expect(first.partyName).toBe('Test Party');
      expect(first.invoiceNo).toBe('INV-001');
      expect(first.amountDue).toBe(118000);
      expect(first.gstin).toBe('24AABCA8421K1Z5');
      expect(first.city).toBe('Ahmedabad');
      expect(first.contactPerson).toBe('Contact Person');
      expect(first.contactPhone).toBe('+91 99999 99999');
      expect(first.contactEmail).toBe('test@example.com');
      expect(first.dueDate).toBe('2026-08-14');
    });

    it('handles missing bill allocations (falls back to ledger-level)', () => {
      // XML with ledger but no BILLALLOCATIONS.LIST - should still parse ledger-level closing balance
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Data</TYPE><ID>Ledger Outstandings</ID></HEADER>
  <BODY>
    <DATA>
      <TALLYMESSAGE>
        <LEDGER NAME="Test Party">
          <LEDGERNAME>Test Party</LEDGERNAME>
          <PARTYGSTIN>24AABCA8421K1Z5</PARTYGSTIN>
          <CITY>Ahmedabad</CITY>
          <CLOSINGBALANCE>118000</CLOSINGBALANCE>
        </LEDGER>
      </TALLYMESSAGE>
    </DATA>
  </BODY>
</ENVELOPE>`;
      const receivables = parseTallyOutstandings(xml, '2026-12-08');
      expect(receivables.length).toBeGreaterThanOrEqual(1);
      expect(receivables[0].partyName).toBe('Test Party');
    });
  });

  describe('parseTallyStockSummary', () => {
    it('extracts stock items', () => {
      const existing = [
        {
          skuCode: 'SKU-001',
          name: 'Test Item',
          category: 'Test',
          unit: 'Pcs',
          currentStock: 10,
          reorderLevel: 20,
          monthlyVelocity: 30,
          unitPrice: 1000,
          warehouseBin: 'A-01',
        },
      ];
      const items = parseTallyStockSummary(sampleStockSummaryXml, existing);
      expect(items).toHaveLength(2);

      const first = items.find((i) => i.skuCode === 'SKU-001');
      expect(first).toBeDefined();
      expect(first!.currentStock).toBe(50);
      expect(first!.unitPrice).toBe(1000);
      expect(first!.warehouseBin).toBe('Main Warehouse');
      expect(first!.reorderLevel).toBe(20);

      const second = items.find((i) => i.skuCode === 'SKU-002');
      expect(second).toBeDefined();
      expect(second!.currentStock).toBe(5);
    });
  });
});