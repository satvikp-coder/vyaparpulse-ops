export type SheetRow = Record<string, unknown>;

function escapeCsvCell(value: unknown): string {
  const text =
    value === null || value === undefined
      ? ''
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Converts Google Sheets/Zoho JSON rows into the CSV schema used by the importer. */
export function rowsToCsv(rows: SheetRow[]): string {
  const headers: string[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }

  if (headers.length === 0) return '';
  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) =>
      headers.map((header) => escapeCsvCell(row[header])).join(',')
    ),
  ].join('\r\n');
}

export function isSheetRow(value: unknown): value is SheetRow {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
