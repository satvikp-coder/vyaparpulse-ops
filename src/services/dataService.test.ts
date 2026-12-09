import { describe, it, expect } from 'vitest';
import {
  importCsvOrXml,
  normalizeDateString,
  parseNumericAmount,
  parseCsvRows,
} from './dataService';

describe('dataService CSV/XML parsing internals', () => {
  describe('normalizeDateString', () => {
    it('handles YYYY-MM-DD', () => {
      expect(normalizeDateString('2026-12-08')).toBe('2026-12-08');
      expect(normalizeDateString('2026-1-8')).toBe('2026-01-08');
    });

    it('handles Tally YYYYMMDD', () => {
      expect(normalizeDateString('20261208')).toBe('2026-12-08');
      expect(normalizeDateString('20260101')).toBe('2026-01-01');
    });

    it('handles DD-MMM-YYYY', () => {
      expect(normalizeDateString('08-Dec-2026')).toBe('2026-12-08');
      expect(normalizeDateString('01 Jan 2026')).toBe('2026-01-01');
    });

    it('handles DD/MM/YYYY and DD-MM-YYYY', () => {
      expect(normalizeDateString('08/12/2026')).toBe('2026-12-08');
      expect(normalizeDateString('08-12-2026')).toBe('2026-12-08');
    });

    it('rejects invalid dates', () => {
      expect(normalizeDateString('invalid')).toBeNull();
      expect(normalizeDateString('2026-13-01')).toBeNull();
      expect(normalizeDateString('32-01-2026')).toBeNull();
      expect(normalizeDateString('')).toBeNull();
    });
  });

  describe('parseNumericAmount', () => {
    it('parses Indian currency formats', () => {
      expect(parseNumericAmount('₹1,00,000')).toBe(100000);
      expect(parseNumericAmount('INR 50,000')).toBe(50000);
      expect(parseNumericAmount('1,23,456.78')).toBe(123457); // rounds to nearest
      expect(parseNumericAmount('100000')).toBe(100000);
    });

    it('handles Dr/Cr suffixes', () => {
      expect(parseNumericAmount('100000 Dr')).toBe(100000);
      expect(parseNumericAmount('50000 Cr.')).toBe(50000);
    });

    it('returns null for invalid', () => {
      expect(parseNumericAmount('')).toBeNull();
      expect(parseNumericAmount('abc')).toBeNull();
      expect(parseNumericAmount('-')).toBeNull();
    });
  });

  describe('parseCsvRows', () => {
    it('parses simple CSV', () => {
      const rows = parseCsvRows('a,b,c\n1,2,3');
      expect(rows).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
    });

    it('handles quoted fields with commas', () => {
      const rows = parseCsvRows('"Party, Name",Amount\n"Test, Party",100000');
      expect(rows).toEqual([
        ['Party, Name', 'Amount'],
        ['Test, Party', '100000'],
      ]);
    });

    it('handles escaped quotes', () => {
      const rows = parseCsvRows('Name,Note\n"Test ""Party""",Note');
      expect(rows[1][0]).toBe('Test "Party"');
    });

    it('handles CRLF and LF', () => {
      const rows1 = parseCsvRows('a,b\r\n1,2');
      const rows2 = parseCsvRows('a,b\n1,2');
      expect(rows1).toEqual(rows2);
    });

    it('handles UTF-8 BOM', () => {
      const rows = parseCsvRows('\uFEFFa,b\n1,2');
      expect(rows[0][0]).toBe('a');
    });

    it('skips empty lines', () => {
      const rows = parseCsvRows('a,b\n\n1,2\n');
      expect(rows).toHaveLength(2);
    });
  });

  describe('importCsvOrXml - CSV', () => {
    it('imports valid CSV with required columns', () => {
      const csv = `Party Name,City,GSTIN,Invoice No,Invoice Date,Due Date,Amount Due,GST Rate
Test Party,Ahmedabad,24AABCA8421K1Z5,INV-001,2026-11-01,2026-12-01,100000,18`;
      const result = importCsvOrXml(csv, 'test.csv');
      expect(result.success).toBe(true);
      expect(result.dataset?.receivables).toHaveLength(1);
      expect(result.dataset?.receivables[0].partyName).toBe('Test Party');
      expect(result.dataset?.receivables[0].amountDue).toBe(100000);
    });

    it('rejects CSV missing required columns', () => {
      const csv = `Party,Amount\nTest,100`;
      const result = importCsvOrXml(csv, 'test.csv');
      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain('Missing required CSV column');
    });

    it('rejects CSV with invalid amounts', () => {
      const csv = `Party Name,Amount Due,Due Date
Test Party,invalid,2026-12-01`;
      const result = importCsvOrXml(csv, 'test.csv');
      expect(result.success).toBe(false);
    });

    it('defaults due date to +30 days from invoice date', () => {
      const csv = `Party Name,Invoice Date,Amount Due
Test Party,2026-11-01,100000`;
      const result = importCsvOrXml(csv, 'test.csv');
      expect(result.success).toBe(true);
      expect(result.dataset?.receivables[0].dueDate).toBe('2026-12-01');
      expect(result.warnings[0]).toContain('Due Date defaulted');
    });
  });

  describe('importCsvOrXml - Tally XML', () => {
    const validTallyXml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><VERSION>1</VERSION><TALLYREQUEST>Export</TALLYREQUEST><TYPE>Data</TYPE><ID>Sales</ID></HEADER>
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

    it('imports valid Tally XML with VOUCHER entries', () => {
      const result = importCsvOrXml(validTallyXml, 'tally.xml');
      expect(result.success).toBe(true);
      expect(result.dataset?.receivables.length).toBeGreaterThan(0);
    });

    it('rejects malformed XML', () => {
      const result = importCsvOrXml('<invalid>xml</invalid>', 'bad.xml');
      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain('No <VOUCHER> entries found');
    });

    it('rejects XML with DTD', () => {
      const xml = `<!DOCTYPE ENVELOPE [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><ENVELOPE>&xxe;</ENVELOPE>`;
      const result = importCsvOrXml(xml, 'xxe.xml');
      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain('DTD and entity declarations');
    });

    it('rejects empty XML', () => {
      const result = importCsvOrXml('', 'empty.xml');
      expect(result.success).toBe(false);
    });

    it('rejects non-XML non-CSV files', () => {
      const result = importCsvOrXml('random text', 'test.txt');
      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain('Unsupported file extension');
    });
  });
});