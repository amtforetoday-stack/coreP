import { amSheetTab } from "./hr";

/**
 * The tabs Vichaya's dashboard reads, from the same places it reads them:
 *  · PEAK tabs → Supabase (corep.am_sheet_* views; same rows as the dashboard's /api/sheet)
 *  · parc-ppm / ac-alias / team → the dashboard's Google Sheet (its SOURCE_DEFAULT = sheets)
 * Only these allow-listed, non-personal Sheet tabs are fetched.
 */
const SHEET_ID = "1IHFIJAjsWJ1gb23srJYLRH-xXi40F-0dGcnmHn5w3_E";
const SHEET_TABS = new Set(["parc-ppm", "ac-alias", "team"]);

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  // Sheets API drops trailing empty cells / rows — do the same
  const out = rows.map((r) => { const x = [...r]; while (x.length && x[x.length - 1] === "") x.pop(); return x; });
  while (out.length && out[out.length - 1].length === 0) out.pop();
  return out;
}

async function sheetTab(tab: string): Promise<string[][]> {
  const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(tab)}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Google Sheet ${tab}: HTTP ${res.status}`);
  const text = await res.text();
  if (text.trimStart().startsWith("<")) throw new Error(`Google Sheet ${tab}: not shared / not CSV`);
  return parseCsv(text);
}

export async function dashboardTab(tab: string): Promise<string[][] | null> {
  if (SHEET_TABS.has(tab)) return sheetTab(tab);
  return amSheetTab(tab);
}
