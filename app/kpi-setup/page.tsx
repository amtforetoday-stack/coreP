import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, ClipboardCheck, History } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { getSession } from "@/lib/auth";
import { TOPICS, TOPIC_MAP, formatValue, type KpiTopic } from "@/lib/kpi";
import { TEAMS, getTeam } from "@/lib/teams";
import { currentQuarter } from "@/lib/kpi-quarter-rules";
import { KPI_PER_QUARTER, listSetupLogYear, listSetupYear, setupScope, templateOf, type SetupRow } from "@/lib/kpi-setup";
import { can, topicPreset } from "@/lib/kpi-setup-rules";
import { DemoNotice, PageHeader } from "@/components/perf-ui";
import { KpiYearRow, RecalcButton, type TopicOption } from "@/components/kpi-setup-ui";
import { KPI_QUESTIONS } from "@/lib/kpi-questions";
import { quarterCloseAt } from "@/lib/quarter-score";
import { closeInfo } from "@/lib/quarter-store";

export const dynamic = "force-dynamic";

const QUARTERS = [1, 2, 3, 4] as const;
const QUARTER_MONTHS = ["ม.ค.–มี.ค.", "เม.ย.–มิ.ย.", "ก.ค.–ก.ย.", "ต.ค.–ธ.ค."];
const ACTION_LABEL: Record<string, string> = {
  create: "เพิ่ม", edit: "แก้ไข", delete: "ลบ", submit: "ส่งขออนุมัติ", approve: "อนุมัติ", return: "ส่งกลับแก้ไข", unlock: "ปลดล็อก",
};

export default async function KpiSetupPage({ searchParams }: { searchParams: Promise<{ year?: string; team?: string }> }) {
  const v = await getViewer();
  if (!v) redirect("/login");
  // Admin only (owner 2026-12-09), checked on the real login so view-as can't open it.
  if ((await getSession())?.role !== "admin") redirect("/my-performance");
  const sp = await searchParams;
  const year = Number(sp.year) || currentQuarter().year;

  const scope = await setupScope(v);
  const [rows, log, closes] = await Promise.all([
    listSetupYear(year, scope),
    scope.all ? listSetupLogYear(year) : Promise.resolve([]),
    Promise.all(QUARTERS.map((q) => closeInfo(year, q))),
  ]);
  const now = new Date();
  const qInfo = QUARTERS.map((q, i) => {
    const closeAt = quarterCloseAt(year, q);
    return {
      q,
      closed: closes[i],
      open: !closes[i] && now < closeAt,
      until: closeAt.toLocaleDateString("th-TH-u-ca-gregory", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" }),
    };
  });
  const canSet = can(v.role, "edit", "draft");
  const isAdmin = v.role === "admin";

  const teams = TEAMS.map((t) => ({ id: t.id, name: t.name }));
  const topics: TopicOption[] = TOPICS.map((t) => ({ id: t.id, ...topicPreset(t.id as KpiTopic) }));
  const teamFilter = sp.team && getTeam(sp.team) ? sp.team : null;
  const byTeam = new Map<string, SetupRow[]>();
  for (const r of rows) byTeam.set(r.team_id, [...(byTeam.get(r.team_id) ?? []), r]);
  const shownTeams = scope.all ? teams.filter((t) => !teamFilter || t.id === teamFilter) : teams.filter((t) => byTeam.has(t.id));
  const href = (o: { year?: number; team?: string | null }) => {
    const p = new URLSearchParams({ year: String(o.year ?? year) });
    const tm = o.team === undefined ? teamFilter : o.team;
    if (tm) p.set("team", tm);
    return `/kpi-setup?${p}`;
  };
  const targetText = (r: SetupRow) => {
    if (r.target === null) return "เป้าของแต่ละคน";
    const kind = r.topic ? TOPIC_MAP[r.topic as KpiTopic]?.kind : undefined;
    return kind ? formatValue(r.target, kind) : r.target.toLocaleString("en-US");
  };

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-8">
      <DemoNotice demoOf={v.demoOf} email={v.email} />
      <PageHeader
        title={`KPI ${year}`}
        right={
          <div className="flex items-center gap-2 text-sm">
            <Link href={href({ year: year - 1 })} className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-3 py-1.5"><ChevronLeft className="h-4 w-4" /> {year - 1}</Link>
            <Link href={href({ year: year + 1 })} className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-3 py-1.5">{year + 1} <ChevronRight className="h-4 w-4" /></Link>
          </div>
        }
      />

      {scope.all && (
        <div className="mb-4 flex flex-wrap gap-2 text-xs">
          <Link href={href({ team: null })} className={`rounded-full border px-3 py-1 ${!teamFilter ? "border-[#ff582d] bg-[#ff582d]/10 text-[#c85200]" : "border-border bg-white"}`}>ทุกทีม</Link>
          {teams.map((t) => {
            const n = byTeam.get(t.id)?.length ?? 0;
            return (
              <Link key={t.id} href={href({ team: t.id })} className={`rounded-full border px-3 py-1 ${teamFilter === t.id ? "border-[#ff582d] bg-[#ff582d]/10 text-[#c85200]" : "border-border bg-white"}`}>
                {t.name} <span className="text-muted">{n || "–"}</span>
              </Link>
            );
          })}
        </div>
      )}

      {!scope.all && !rows.length && <p className="ft-card p-6 text-sm text-muted">ยังไม่มี KPI ของทีมคุณในปี {year}</p>}

      <div className="space-y-6">
        {shownTeams.map((t) => {
          const list = byTeam.get(t.id) ?? [];
          return (
            <section key={t.id} className="ft-card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-border px-5 py-3">
                <ClipboardCheck className="h-4 w-4 text-[#ff582d]" />
                <h2 className="font-medium">{t.name}</h2>
                <span className="text-xs text-muted">{year} · {list.length} KPI</span>
              </div>
              <div className="space-y-4 bg-white p-4">
                {qInfo.map((qi) => {
                  const qRows = list.filter((r) => r.quarter === qi.q);
                  const editable = canSet && qi.open;
                  const slots = scope.all ? Math.max(0, KPI_PER_QUARTER - qRows.length) : 0;
                  return (
                    <div key={qi.q} className="overflow-hidden rounded-xl border border-border bg-white">
                      <div className={`flex flex-wrap items-center gap-3 border-b border-border px-4 py-2.5 ${qi.open ? "bg-[#ff582d]/[0.06]" : "bg-surface-muted"}`}>
                        <span className="text-base font-semibold">Q{qi.q}</span>
                        <span className="text-xs text-muted">{QUARTER_MONTHS[qi.q - 1]} {year}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] ${qi.open ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-muted"}`}>
                          {qi.open ? `แก้ได้ถึง ${qi.until}` : "ปิดแล้ว"}
                        </span>
                        <span className="text-xs text-muted">{qRows.length}/{KPI_PER_QUARTER} KPI</span>
                        {qi.closed && isAdmin && <span className="ml-auto"><RecalcButton year={year} quarter={qi.q} label="คำนวณใหม่" /></span>}
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="text-left text-xs text-muted">
                            <tr>
                              <th className="px-4 py-2 font-normal min-w-[170px]">ชื่อ KPI</th>
                              {KPI_QUESTIONS.map((x) => <th key={x.key} className="px-4 py-2 font-normal min-w-[190px]">{x.label}</th>)}
                              <th className="px-4 py-2 font-normal min-w-[110px]">เป้า</th>
                              <th className="px-4 py-2 font-normal w-[110px]" />
                            </tr>
                          </thead>
                          <tbody>
                            {qRows.length === 0 && slots === 0 && (
                              <tr className="border-t border-border"><td colSpan={7} className="px-4 py-3 text-xs text-muted">ยังไม่ได้ตั้ง KPI</td></tr>
                            )}
                            {qRows.map((r) => (
                              <KpiYearRow key={r.id} year={year} quarter={qi.q} teamId={t.id} editable={editable} topics={topics}
                                row={{ id: r.id, topic: r.topic, name: r.name, ...templateOf(r, r.topic ? topicPreset(r.topic as KpiTopic).source : undefined), target: r.target, targetText: targetText(r), draft: r.status !== "approved" }} />
                            ))}
                            {Array.from({ length: slots }, (_, i) => (
                              <KpiYearRow key={`new-${i}`} year={year} quarter={qi.q} teamId={t.id} editable={editable} topics={topics} />
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {scope.all && (
        <section className="ft-card mt-8 overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <History className="h-4 w-4 text-muted" /> <h2 className="font-medium">ประวัติ {year}</h2>
          </div>
          {log.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">ยังไม่มีการเปลี่ยนแปลง</p>
          ) : (
            <table className="w-full text-sm">
              <tbody>
                {log.map((l) => (
                  <tr key={l.id} className="border-t border-border first:border-t-0">
                    <td className="px-4 py-2 whitespace-nowrap text-muted">{l.at}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{l.quarter ? `Q${l.quarter}` : ""}</td>
                    <td className="px-4 py-2">{ACTION_LABEL[l.action] ?? l.action}</td>
                    <td className="px-4 py-2">{getTeam(l.team_id)?.name ?? l.team_id} · {l.name}</td>
                    <td className="px-4 py-2">{l.by_email.split("@")[0]}</td>
                    <td className="px-4 py-2 text-muted">{l.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
