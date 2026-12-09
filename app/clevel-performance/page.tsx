import { redirect } from "next/navigation";
import { getViewer } from "@/lib/demo";
import { getSql } from "@/lib/pg";
import { getClevelPerformance, type ClevelRow } from "@/lib/clevel";
import { TEAMS } from "@/lib/teams";
import { PageHeader, Notice, ScoreRing, Bar, parseYear } from "@/components/perf-ui";
import { saveGrossMarginAction } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const M = (v: number) => `${(v / 1_000_000).toLocaleString("th-TH", { maximumFractionDigits: 1 })} ล้าน`;
const TH_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const mName = (mk: string) => TH_MONTH[Number(mk.slice(5)) - 1];
const EXTRA: Record<string, string> = { ad: "PPM", account: "AM", creative: "Graphic & Editor", creative_marketer: "Content / Creative Marketing", accounting: "Accounting", hr: "HR", influencer: "Influencer", marketing: "Marketing", analytics: "Analytics", seo: "SEO", sales: "Sales" };
const teamName = (id: string) => EXTRA[id] ?? TEAMS.find((t) => t.id === id)?.name ?? id;
/** Consecutive months → "ก.พ.–ธ.ค." ranges. */
function ranges(ms: string[]): string {
  const out: string[] = [];
  let start = ms[0], prev = ms[0];
  const next = (mk: string) => { const [y, m] = mk.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; };
  for (const m of ms.slice(1).concat([""])) {
    if (m && m === next(prev)) { prev = m; continue; }
    out.push(start === prev ? mName(start) : `${mName(start)}–${mName(prev)}`);
    start = prev = m;
  }
  return out.join(", ");
}

const STATUS: Record<ClevelRow["status"], { label: string; bg: string; fg: string }> = {
  bonus: { label: "ผ่านทั้ง 3 เกณฑ์ · ได้ Bonus + ปรับเงินเดือน", bg: "#ecfdf5", fg: "#047857" },
  pending: { label: "รอตัวเลขกำไรขั้นต้น", bg: "#fffbeb", fg: "#b45309" },
  no: { label: "ยังไม่ผ่านเกณฑ์ · ไม่ได้ Bonus / ปรับเงินเดือน", bg: "#fef2f2", fg: "#b91c1c" },
};

function Gate({ ok, title, value, note }: { ok: boolean | null; title: string; value: string; note?: string }) {
  const c = ok === null ? { bg: "#fffbeb", fg: "#b45309", mark: "?" } : ok ? { bg: "#ecfdf5", fg: "#047857", mark: "✓" } : { bg: "#fef2f2", fg: "#b91c1c", mark: "✕" };
  return (
    <div className="rounded-xl border border-border p-4">
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold" style={{ background: c.bg, color: c.fg }}>{c.mark}</span>
        {title}
      </div>
      <p className="mt-1.5 text-xl font-semibold">{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

export default async function ClevelPerformancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getViewer();
  if (!session) redirect("/login");
  const [me] = session.employeeId ? await getSql()<{ c: boolean }[]>`SELECT COALESCE(is_c_level, false) AS c FROM employees WHERE id = ${session.employeeId}` : [];
  if (session.role !== "admin" && !me?.c) redirect("/my-performance");

  const year = parseYear((await searchParams).year);
  const r = await getClevelPerformance(year);
  // Owner 2026-12-09: for a C-Level this page replaces My Performance — the overall of all 4 + company revenue.
  const rows = r.rows;
  const st = r.settings;
  const salesPct = st ? r.salesTotal / st.salesTarget : 0;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <PageHeader eyebrow="C-Level · เห็นเฉพาะ C-Level และแอดมิน" title="C-Level Performance" subtitle={`รายได้ · กำไรขั้นต้น · Core Performance ของทีมที่ดูแล · ${year}`} />

      {!st ? (
        <Notice tone="warn">ยังไม่ได้ตั้งเป้ายอดขายของปี {year}</Notice>
      ) : (
        <>
          <div className="ft-card mb-6 p-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm text-muted">รายได้บริษัท (PEAK ก่อน VAT ตามวันที่ออกใบแจ้งหนี้)</p>
                <p className="mt-1 text-3xl font-semibold">{M(r.salesTotal)} <span className="text-base font-normal text-muted">/ เป้า {M(st.salesTarget)} · {(salesPct * 100).toFixed(1)}%</span></p>
              </div>
              <p className="text-xs text-muted">{r.syncedAt ? `อัปเดต ${new Date(r.syncedAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" })}` : "ยังไม่ซิงก์"}</p>
            </div>
            <div className="relative mt-4 h-3 overflow-hidden rounded-full bg-[#f1f5f9]">
              <div className="h-full rounded-full bg-[#ff582d]" style={{ width: `${Math.min(100, salesPct * 100)}%` }} />
              <div className="absolute top-0 h-full w-0.5 bg-[#0f172a]" style={{ left: `${(st.revenueMin / st.salesTarget) * 100}%` }} />
            </div>
            <div className="mt-4 grid grid-cols-6 gap-2 text-center text-xs sm:grid-cols-12">
              {r.sales.map((s) => (
                <div key={s.mk} className="rounded-lg border border-border px-1 py-2"><p className="text-muted">{mName(s.mk)}</p><p className="font-medium">{(s.amount / 1_000_000).toFixed(1)}M</p></div>
              ))}
            </div>
          </div>

          <div className="ft-card mb-6 p-6">
            <p className="font-medium">เกณฑ์ Bonus + ปรับเงินเดือน C-Level ปี {year}</p>
            <p className="mt-1 text-xs text-muted">ตามประกาศผู้บริหาร 29 มิ.ย. 2026 · ต้องผ่านครบทั้ง 3 ข้อ · จ่ายตามผลของทีมที่ดูแล และเฉลี่ยจำนวนเดือน Bonus ของทั้ง 4 คน</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Gate ok={r.salesTotal >= st.revenueMin} title={`1. รายได้ ≥ ${M(st.revenueMin)}`} value={M(r.salesTotal)} note={r.salesTotal >= st.revenueMin ? "ผ่าน" : `ขาดอีก ${M(st.revenueMin - r.salesTotal)} · จาก PEAK ก่อน VAT (งบจริงใช้งบกำไรขาดทุน)`} />
              <Gate ok={st.gmActual === null ? null : st.gmActual >= st.gmMin} title={`2. กำไรขั้นต้น ≥ ${st.gmMin}%`} value={st.gmActual === null ? "ยังไม่มีตัวเลข" : `${st.gmActual}%`} note={st.gmActual === null ? "ตามงบกำไรขาดทุน · แอดมินกรอก" : `${st.gmAsOf ?? ""}${st.gmAt ? ` · อัปเดต ${new Date(st.gmAt).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium" })}` : ""}`} />
              <Gate ok={rows.length > 0 && rows.every((c) => c.teamScore != null && c.teamScore >= st.teamMin)} title={`3. Core ทีมที่ดูแล ≥ ${st.teamMin}%`} value={rows.map((c) => `${c.name.match(/\((.+?)\)/)?.[1] ?? c.name.split(" ")[0]} ${c.teamScore == null ? "—" : c.teamScore.toFixed(1)}%`).join(" · ")} note="ดูรายคนด้านล่าง" />
            </div>
            {session.role === "admin" && (
              <form action={saveGrossMarginAction} className="mt-4 flex flex-wrap items-end gap-2 text-sm">
                <input type="hidden" name="year" value={year} />
                <label className="flex flex-col gap-1"><span className="text-xs text-muted">กำไรขั้นต้น (%)</span>
                  <input name="gm" type="number" step="0.01" defaultValue={st.gmActual ?? ""} className="w-28 rounded-lg border border-border px-3 py-1.5" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs text-muted">ถึงงวด</span>
                  <input name="asOf" defaultValue={st.gmAsOf ?? ""} placeholder="เช่น ม.ค.–ต.ค. 2026" className="w-48 rounded-lg border border-border px-3 py-1.5" /></label>
                <button className="rounded-full bg-[#ff582d] px-4 py-1.5 text-white">บันทึก</button>
              </form>
            )}
            <p className="mt-3 text-xs text-muted">คะแนนทีม = ค่าเฉลี่ย Core ของคนในทีมรายไตรมาส ถ่วงตามจำนวนเดือนที่ดูแลจริง (ไตรมาสที่ยังไม่ปิดนับด้วย เหมือนคะแนน Core ทั้งปี)</p>
          </div>
          {!me?.c && r.unowned.length > 0 && <Notice tone="warn">ทีมที่ยังไม่ระบุว่า C-Level คนไหนดูแล (ไม่ถูกนับให้ใคร): {r.unowned.map(teamName).join(", ")}</Notice>}

          <div className="grid gap-5 lg:grid-cols-2">
            {rows.map((c) => {
              const s = STATUS[c.status];
              return (
                <div key={c.id} className="ft-card p-5">
                  <div className="flex items-center gap-4">
                    <ScoreRing score={c.teamScore === null ? null : Math.round(c.teamScore * 10) / 10} size={84} decimals={1} />
                    <div className="min-w-0">
                      <p className="font-medium">{c.name}</p>
                      <p className="text-sm text-muted">{c.title}</p>
                      <span className="mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs" style={{ background: s.bg, color: s.fg }}>{s.label}</span>
                      {c.fails.length > 0 && <p className="mt-1 text-xs text-muted">{c.fails.join(" · ")}</p>}
                    </div>
                  </div>
                  <div className="mt-4 space-y-3">
                    {c.teams.map((t) => (
                      <div key={`${t.teamId}|${t.scope ?? ""}`}>
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span>{teamName(t.teamId)}{t.scope ? ` ${t.scope}` : ""} <span className="text-xs text-muted">· {ranges(t.months)} ({t.months.length} เดือน)</span></span>
                          <span className="font-medium">{t.score === null ? "—" : `${t.score.toFixed(1)}%`}</span>
                        </div>
                        <Bar pct={t.score === null ? null : t.score / 100} />
                        <p className="mt-1 text-xs text-muted">
                          {t.quarters.map((q) => `Q${q.q} ${q.score === null ? "—" : q.score.toFixed(1) + "%"} × ${q.months} ด.`).join(" · ")}
                          {t.note ? ` · ${t.note}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
