/**
 * Tiny RFC-4180-ish CSV parser — shared between the employees bulk-import
 * panel and the JDs bulk-import panel so both accept the same dialect
 * (quoted fields, escaped double quotes, `# comment` lines, CRLF or LF).
 *
 * Not a full CSV lib on purpose — small enough to audit at a glance, no
 * dep in the bundle, and both callers only need string cells.
 */

/** Strip UTF-8 BOM (Excel writes one), split into lines, drop blanks + comments. */
export function preprocessCsv(text: string): string[] {
  let src = text;
  if (src.charCodeAt(0) === 0xfeff) src = src.slice(1);
  return splitCsvLines(src).filter(
    (l) => l.trim() !== "" && !l.startsWith("#"),
  );
}

/** Walk char-by-char so quoted newlines stay with their cell. */
export function splitCsvLines(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' && text[i + 1] === '"') {
      cur += '""';
      i++;
      continue;
    }
    if (c === '"') {
      inQuotes = !inQuotes;
      cur += c;
      continue;
    }
    if (!inQuotes && (c === "\n" || c === "\r")) {
      if (c === "\r" && text[i + 1] === "\n") i++; // CRLF
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

/** Split one line into cells; unescapes `""` back to `"`. */
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && line[i + 1] === '"') {
      cur += '"';
      i++;
      continue;
    }
    if (c === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (c === "," && !inQuotes) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

/**
 * Parse a CSV file into an array of `{ [header]: value }` objects.
 * Headers are lowercased so callers don't have to worry about case.
 *
 * Returns `{ headers, rows }` — headers is the ORIGINAL header row (still
 * lowercased) so panels can validate that required columns are present
 * before scoring each row.
 */
export function parseCsvToObjects(
  text: string,
): { headers: string[]; rows: Record<string, string>[] } {
  const lines = preprocessCsv(text);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = parseCsvLine(lines[0]).map((h) => h.trim().toLowerCase());
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const obj: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = (cells[j] ?? "").trim();
    }
    rows.push(obj);
  }
  return { headers, rows };
}

/** Escape one cell for round-tripping through Excel: quote when we contain
 *  a special char, double any interior quotes. */
export function csvEscape(v: string): string {
  let s = v;
  // Neutralize spreadsheet formula injection: a user-influenced cell starting
  // with = + - @ tab or CR would execute when opened in Excel/Sheets.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
