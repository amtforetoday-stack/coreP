/**
 * Team revenue month by month from PEAK, the owner's rule (2026-12-04 "เช็คเวลาจาก QO นับยอดจาก Invoice",
 * "กระจายรายเดือน"): the money is the invoice lines; the months are the service period on the invoice's QO.
 *
 *  · Each QO (per service code) gives its months and a monthly rate = QO amount ÷ months.
 *  · A bill of about one or two months' fee (within 30%) is a monthly bill: it lands on its own issue month
 *    (or the QO's first month when billed in advance), else the next month not yet billed.
 *  · A larger bill pays several months ahead: it fills the QO's months in order at the monthly rate
 *    (e.g. 536k for Jan 2026–Jan 2027 = 41,231 a month however it was invoiced). Money beyond the QO lands
 *    on the bill's issue month.
 *  · No QO period → the period written on the invoice line, spread evenly; none → the issue month.
 *  · Credit notes are deducted in their issue month.
 * Rows come from corep.service_billing (corep-hr-reader/service_revenue.sql).
 */
export type BillingRow = {
  kind: "qo" | "inv" | "cn";
  service_type: string;
  project: string; // "[CODE] Name"
  doc_no: string;
  quotation_ref: string | null;
  issued_month: string; // YYYY-MM
  service_code: string;
  line_no: number | null;
  amount: string | number;
  start_date: string | null; // MM/DD/YYYY
  end_date: string | null;
};
export type BilledMonth = { project: string; mk: string; amount: number; how: "qo" | "invoice" | "issue" | "beyond-qo" | "credit" };

const monthOf = (d: string | null): string | null => {
  const m = /^(\d{1,2})\/\d{1,2}\/(\d{4})$/.exec(d ?? "");
  return m ? `${m[2]}-${m[1].padStart(2, "0")}` : null;
};
function monthsBetween(s: string | null, e: string | null): string[] {
  const out: string[] = [];
  if (!s || !e || e < s) return out;
  let [y, m] = s.split("-").map(Number);
  for (;;) {
    const k = `${y}-${String(m).padStart(2, "0")}`;
    out.push(k);
    if (k === e || out.length > 60) break;
    if (++m > 12) { m = 1; y++; }
  }
  return out;
}

export function splitBilling(rows: BillingRow[], serviceTypes: readonly string[]): BilledMonth[] {
  const mine = rows.filter((r) => serviceTypes.includes(r.service_type));
  const qos = new Map<string, { months: Set<string>; total: number }>();
  for (const r of mine.filter((x) => x.kind === "qo")) {
    const ms = monthsBetween(monthOf(r.start_date), monthOf(r.end_date));
    if (!ms.length) continue;
    const key = `${r.quotation_ref}|${r.service_code}`;
    const g = qos.get(key) ?? { months: new Set<string>(), total: 0 };
    ms.forEach((k) => g.months.add(k));
    g.total += Number(r.amount);
    qos.set(key, g);
  }
  const plan = new Map([...qos].map(([key, g]) => {
    const list = [...g.months].sort();
    return [key, { list, rate: g.total / list.length, filled: new Map(list.map((k) => [k, 0])) }];
  }));

  const out: BilledMonth[] = [];
  const add = (project: string, mk: string, amount: number, how: BilledMonth["how"]) => out.push({ project, mk, amount, how });
  const order = (r: BillingRow) => `${r.issued_month}|${r.doc_no}|${String(r.line_no ?? 0).padStart(4, "0")}`;
  for (const r of mine.filter((x) => x.kind === "inv").sort((a, b) => order(a).localeCompare(order(b)))) {
    let a = Number(r.amount);
    const g = r.quotation_ref ? plan.get(`${r.quotation_ref}|${r.service_code}`) : undefined;
    if (g && g.rate > 0) {
      const open = (k: string) => (g.filled.get(k) ?? 0) < g.rate * 0.5;
      const n = Math.round(a / g.rate);
      if (n >= 1 && n <= 2 && Math.abs(a / g.rate - n) <= 0.3) {
        const anchor = r.issued_month < g.list[0] ? g.list[0] : r.issued_month;
        let take = g.list.filter((k) => k >= anchor && open(k)).slice(0, n);
        if (take.length < n) take = g.list.filter(open).slice(0, n);
        if (take.length === n) {
          for (const k of take) { add(r.project, k, a / n, "qo"); g.filled.set(k, (g.filled.get(k) ?? 0) + a / n); }
          continue;
        }
      }
      for (const k of g.list) {
        if (a <= 0.005) break;
        const cap = g.rate - (g.filled.get(k) ?? 0);
        if (cap <= 0.005) continue;
        const t = Math.min(cap, a);
        add(r.project, k, t, "qo");
        g.filled.set(k, (g.filled.get(k) ?? 0) + t);
        a -= t;
      }
      if (a > 0.005) add(r.project, r.issued_month, a, "beyond-qo");
      continue;
    }
    const ms = monthsBetween(monthOf(r.start_date), monthOf(r.end_date));
    if (ms.length) for (const k of ms) add(r.project, k, a / ms.length, "invoice");
    else add(r.project, r.issued_month, a, "issue");
  }
  for (const r of mine.filter((x) => x.kind === "cn")) add(r.project, r.issued_month, -Number(r.amount), "credit");
  return out;
}
