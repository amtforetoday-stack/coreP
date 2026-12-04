import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, ClipboardCheck, History, Plus } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { TOPICS, type KpiTopic } from "@/lib/kpi";
import { TEAMS, getTeam } from "@/lib/teams";
import { currentQuarter, type Quarter } from "@/lib/kpi-quarter-rules";
import { listSetup, listSetupLog, setupScope, type SetupRow } from "@/lib/kpi-setup";
import { STATUS_LABEL, can, topicPreset } from "@/lib/kpi-setup-rules";
import { DemoNotice, Notice, PageHeader } from "@/components/perf-ui";
import { Badge } from "@/components/ui";
import { EditRow, LockedMark, SetupForm, StatusButton, type TopicOption } from "@/components/kpi-setup-ui";

export const dynamic = "force-dynamic";

const TONE = { draft: "muted", pending: "warning", approved: "success" } as const;
const ACTION_LABEL: Record<string, string> = {
  create: "เพิ่ม", edit: "แก้ไข", delete: "ลบ", submit: "ส่งขออนุมัติ", approve: "อนุมัติ", return: "ส่งกลับแก้ไข", unlock: "ปลดล็อก",
};

export default async function KpiSetupPage({ searchParams }: { searchParams: Promise<{ year?: string; q?: string; team?: string }> }) {
  const v = await getViewer();
  if (!v) redirect("/login");
  const sp = await searchParams;
  const cur = currentQuarter();
  const year = Number(sp.year) || cur.year;
  const q = ([1, 2, 3, 4].includes(Number(sp.q)) ? Number(sp.q) : cur.q) as Quarter;
  const prev = q === 1 ? { year: year - 1, q: 4 } : { year, q: q - 1 };
  const next = q === 4 ? { year: year + 1, q: 1 } : { year, q: q + 1 };

  const scope = await setupScope(v);
  const [rows, log] = await Promise.all([listSetup(year, q, scope), scope.all ? listSetupLog(year, q) : Promise.resolve([])]);
  const canSet = can(v.role, "edit", "draft");
  const isAdmin = v.role === "admin";

  const teams = TEAMS.map((t) => ({ id: t.id, name: t.name }));
  const topics: TopicOption[] = TOPICS.map((t) => ({ id: t.id, ...topicPreset(t.id as KpiTopic) }));
  const teamFilter = sp.team && getTeam(sp.team) ? sp.team : null;
  const byTeam = new Map<string, SetupRow[]>();
  for (const r of rows) if (!teamFilter || r.team_id === teamFilter) byTeam.set(r.team_id, [...(byTeam.get(r.team_id) ?? []), r]);
  const shownTeams = scope.all ? teams.filter((t) => !teamFilter || t.id === teamFilter) : teams.filter((t) => byTeam.has(t.id));
  const href = (o: { year?: number; q?: number; team?: string | null }) => {
    const p = new URLSearchParams({ year: String(o.year ?? year), q: String(o.q ?? q) });
    const tm = o.team === undefined ? teamFilter : o.team;
    if (tm) p.set("team", tm);
    return `/kpi-setup?${p}`;
  };

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-8">
      <DemoNotice demoOf={v.demoOf} email={v.email} />
      <PageHeader
        eyebrow="ตั้ง KPI · C-Level ตั้ง · Admin อนุมัติ"
        title={`ตั้ง KPI รายทีม Q${q} / ${year}`}
        subtitle="ทีม · Quarter · ชื่อ KPI · การวัด KPI · สูตรการคำนวณ"
        right={
          <div className="flex items-center gap-2 text-sm">
            <Link href={href(prev)} className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-3 py-1.5"><ChevronLeft className="h-4 w-4" /> Q{prev.q}/{prev.year}</Link>
            <Link href={href(next)} className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-3 py-1.5">Q{next.q}/{next.year} <ChevronRight className="h-4 w-4" /></Link>
          </div>
        }
      />

      <Notice>
        C-Level ตั้ง KPI ของแต่ละทีม แล้วกด &ldquo;ส่งขออนุมัติ&rdquo; → Admin อนุมัติ → <b>ล็อก</b> C-Level แก้เองไม่ได้อีก
        (ต้องให้ Admin ปลดล็อกพร้อมเหตุผล) · เลือกหัวข้อ KPI ที่มีอยู่ = สูตรมาจากระบบคิดคะแนน · KPI ใหม่ = บันทึกไว้ ยังไม่คิดคะแนนอัตโนมัติ ·
        ทุกการเปลี่ยนแปลงเก็บประวัติ
      </Notice>

      {canSet && (
        <section className="ft-card mb-6 p-6">
          <h2 className="mb-4 flex items-center gap-2 font-medium"><Plus className="h-4 w-4 text-[#ff582d]" /> เพิ่ม KPI</h2>
          <SetupForm year={year} quarter={q} teams={teams} topics={topics} />
        </section>
      )}

      {scope.all && (
        <div className="mb-4 flex flex-wrap gap-2 text-xs">
          <Link href={href({ team: null })} className={`rounded-full border px-3 py-1 ${!teamFilter ? "border-[#ff582d] bg-[#ff582d]/10 text-[#c85200]" : "border-border bg-white"}`}>ทุกทีม</Link>
          {teams.map((t) => {
            const list = rows.filter((r) => r.team_id === t.id);
            const approved = list.length > 0 && list.every((r) => r.status === "approved");
            return (
              <Link key={t.id} href={href({ team: t.id })} className={`rounded-full border px-3 py-1 ${teamFilter === t.id ? "border-[#ff582d] bg-[#ff582d]/10 text-[#c85200]" : "border-border bg-white"}`}>
                {t.name} <span className="text-muted">{list.length ? `${list.length}${approved ? " ✓" : ""}` : "–"}</span>
              </Link>
            );
          })}
        </div>
      )}

      {!scope.all && !rows.length && <p className="ft-card p-6 text-sm text-muted">ยังไม่มี KPI ที่อนุมัติแล้วของทีมคุณใน Q{q}/{year}</p>}

      <div className="space-y-5">
        {shownTeams.map((t) => {
          const list = byTeam.get(t.id) ?? [];
          const has = (s: string) => list.some((r) => r.status === s);
          return (
            <section key={t.id} className="ft-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-[#ff582d]" />
                  <h2 className="font-medium">{t.name}</h2>
                  <span className="text-xs text-muted">Q{q} / {year} · {list.length} KPI</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canSet && has("draft") && <StatusButton action="submit" label="ส่งขออนุมัติทั้งทีม" teamId={t.id} year={year} quarter={q} tone="primary" />}
                  {isAdmin && has("pending") && <StatusButton action="approve" label="อนุมัติทั้งทีม" teamId={t.id} year={year} quarter={q} tone="primary" />}
                  {isAdmin && has("pending") && <StatusButton action="return" label="ส่งกลับแก้ไข" teamId={t.id} year={year} quarter={q} />}
                </div>
              </div>
              {list.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted">ยังไม่ได้ตั้ง KPI</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-muted">
                      <tr>
                        <th className="px-4 py-2 font-normal">ทีม</th>
                        <th className="px-4 py-2 font-normal">Quarter</th>
                        <th className="px-4 py-2 font-normal min-w-[180px]">ชื่อ KPI</th>
                        <th className="px-4 py-2 font-normal min-w-[240px]">การวัด KPI</th>
                        <th className="px-4 py-2 font-normal min-w-[280px]">สูตรการคำนวณ</th>
                        <th className="px-4 py-2 font-normal">สถานะ</th>
                        {scope.all && <th className="px-4 py-2 font-normal" />}
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((r) => (
                        <tr key={r.id} className="border-t border-border align-top">
                          <td className="px-4 py-3 whitespace-nowrap">{t.name}</td>
                          <td className="px-4 py-3 whitespace-nowrap">Q{r.quarter}/{r.year}</td>
                          <td className="px-4 py-3">
                            <p className="font-medium">{r.name}</p>
                            <p className="mt-0.5 text-[11px] text-muted">{r.topic ? "คิดคะแนนอัตโนมัติ" : "KPI ใหม่ · ยังไม่คิดคะแนน"}</p>
                          </td>
                          <td className="px-4 py-3 whitespace-pre-line">{r.measure}</td>
                          <td className="px-4 py-3 whitespace-pre-line">{r.formula}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge tone={TONE[r.status]}>{r.status === "approved" && <LockedMark />} {STATUS_LABEL[r.status]}</Badge>
                            {r.status === "approved" && r.approved_by && <p className="mt-1 text-[11px] text-muted">{r.approved_by.split("@")[0]} · {r.approved_at}</p>}
                            {r.status === "draft" && r.return_note && <p className="mt-1 max-w-[220px] text-[11px] text-rose-700">ส่งกลับ: {r.return_note}</p>}
                          </td>
                          {scope.all && (
                            <td className="px-4 py-3 min-w-[150px]">
                              <div className="flex flex-col items-start gap-1.5">
                                {can(v.role, "edit", r.status) && (
                                  <EditRow year={year} quarter={q} teams={teams} topics={topics}
                                    initial={{ id: r.id, team_id: r.team_id, topic: r.topic, name: r.name, measure: r.measure, formula: r.formula }} />
                                )}
                                {can(v.role, "submit", r.status) && <StatusButton action="submit" label="ส่งขออนุมัติ" id={r.id} />}
                                {can(v.role, "approve", r.status) && <StatusButton action="approve" label="อนุมัติ" id={r.id} tone="primary" />}
                                {can(v.role, "unlock", r.status) && <StatusButton action="unlock" label="ปลดล็อก" id={r.id} />}
                                {can(v.role, "delete", r.status) && <StatusButton action="delete" label="ลบ" id={r.id} tone="danger" />}
                                {r.status !== "draft" && !isAdmin && <span className="text-[11px] text-muted">แก้ไม่ได้ — ติดต่อ Admin</span>}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {scope.all && (
        <section className="ft-card mt-8 overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <History className="h-4 w-4 text-muted" /> <h2 className="font-medium">ประวัติ Q{q}/{year}</h2>
          </div>
          {log.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">ยังไม่มีการเปลี่ยนแปลง</p>
          ) : (
            <table className="w-full text-sm">
              <tbody>
                {log.map((l) => (
                  <tr key={l.id} className="border-t border-border first:border-t-0">
                    <td className="px-4 py-2 whitespace-nowrap text-muted">{l.at}</td>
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
