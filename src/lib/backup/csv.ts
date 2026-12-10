/**
 * CSV support for DerList exports.
 *
 * The format is deliberately plain RFC 4180 CSV: it opens in a spreadsheet,
 * survives quotes, commas and newlines, and can be read back without a
 * dependency. Values that a spreadsheet could treat as a formula are prefixed
 * with an apostrophe on export and unwrapped again on import, so a round trip
 * keeps the original text.
 */

export const CSV_COLUMNS = [
  'collection',
  'title',
  'description',
  'url',
  'image',
  'brand',
  'model',
  'condition',
  'retailer',
  'currentPrice',
  'targetPrice',
  'originalPrice',
  'dealInfo',
  'availability',
  'currency',
  'priority',
  'starPriority',
  'quantity',
  'decision',
  'purchased',
  'purchasePrice',
  'purchaseRetailer',
  'purchasedAt',
  'returnBy',
  'warrantyUntil',
  'category',
  'notes',
  'productId',
  'archived',
  'position',
] as const;

export type CsvColumn = (typeof CSV_COLUMNS)[number];

export interface CsvRecord {
  [key: string]: string;
}

/** Turn arbitrary cell values into a spreadsheet-safe CSV cell. */
function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return '';

  let text = String(value);

  // Spreadsheet formula injection: =, +, @ and a leading minus with a
  // non-number are executable in Excel and Sheets. The apostrophe is removed
  // by parseCsvRecords() on the way back in.
  if (/^[=+@]/.test(text) || /^-[^0-9.]/.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

/** Remove the formula guard added by escapeCell(). */
function unescapeCell(value: string): string {
  if (/^'[=+@]/.test(value) || /^'-[^0-9.]/.test(value)) {
    return value.slice(1);
  }
  return value;
}

/**
 * Parse RFC 4180 CSV. Handles quoted fields, escaped quotes, CRLF and LF,
 * a UTF-8 BOM and a final row without a newline.
 */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // Drop blank separator rows, but keep rows whose fields are genuinely empty
  // strings (a single empty field is a blank row and is not useful on import).
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''));
}

/** Normalise a header cell so exports can be edited in a spreadsheet. */
export function normalizeCsvHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

/**
 * Parse a header plus data rows into keyed records. Header names are
 * normalised (case and spaces ignored), and the formula guard is removed.
 */
export function parseCsvRecords(input: string): CsvRecord[] {
  const rows = parseCsv(input);
  if (rows.length === 0) return [];

  const header = rows[0].map(normalizeCsvHeader);

  return rows.slice(1).map((cells) => {
    const record: CsvRecord = {};
    header.forEach((key, index) => {
      if (!key) return;
      record[key] = unescapeCell(cells[index] ?? '').trim();
    });
    return record;
  });
}

/** Serialise rows in the stable DerList column order, with a UTF-8 BOM. */
export function serializeCsv(rows: ReadonlyArray<Partial<Record<CsvColumn, unknown>>>): string {
  const lines = [CSV_COLUMNS.join(',')];

  for (const row of rows) {
    lines.push(CSV_COLUMNS.map((column) => escapeCell(row[column])).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
