import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, ClipboardCheck, History, Lock, Plus } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { TOPICS, type KpiTopic } from "@/lib/kpi";
import { TEAMS, getTeam } from "@/lib/teams";
import { currentQuarter, type Quarter } from "@/lib/kpi-quarter-rules";
import { listSetup, listSetupLog, setupScope, type SetupRow } from "@/lib/kpi-setup";
import { STATUS_LABEL, can, topicPreset } from "@/lib/kpi-setup-rules";
import { DemoNotice, Notice, PageHeader } from "@/components/perf-ui";
import { Badge } from "@/components/ui";
import { EditRow, LockedMark, RecalcButton, SetupForm, StatusButton, type TopicOption } from "@/components/kpi-setup-ui";
import { formatValue, TOPIC_MAP } from "@/lib/kpi";
import { formatSteps, parseScoring, quarterCloseAt } from "@/lib/quarter-score";
import { closeInfo } from "@/lib/quarter-store";
import { quarterOverview } from "@/lib/quarter-overview";

const pctText = (p: number | null) => (p === null ? "—" : `${Math.round(p * 100)}%`);
const pctColor = (p: number | null) => (p === null ? "text-muted" : p >= 0.8 ? "text-emerald-700" : p >= 0.5 ? "text-amber-700" : "text-rose-700");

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
  const [rows, log, closed, people] = await Promise.all([
    listSetup(year, q, scope),
    scope.all ? listSetupLog(year, q) : Promise.resolve([]),
    closeInfo(year, q),
    // C-Level / Admin see everyone (or the picked team); others only themselves
    quarterOverview(year, q, scope.all ? { teamId: sp.team && getTeam(sp.team) ? sp.team : null } : { employeeId: v.employeeId ?? null }),
  ]);
  const closeAt = quarterCloseAt(year, q);
  const closeDate = closeAt.toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric" });
  const teamsWithKpi = new Set(rows.map((r) => r.team_id));
  const teamsApproved = [...teamsWithKpi].filter((t) => rows.filter((r) => r.team_id === t).every((r) => r.status === "approved"));
  const emptyCells = people.reduce((s2, p) => s2 + p.empty, 0);
  const peopleWithEmpty = people.filter((p) => p.empty > 0).length;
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
        eyebrow="KPI รายไตรมาส · จบทีละไตรมาส"
        title={`Q${q} / ${year}`}
        subtitle="1 ตั้ง KPI + เป้า + วิธีคิด % → 2 เก็บตัวเลข → 3 ปิดไตรมาส (อัตโนมัติวันที่ 10 ของเดือนถัดไป) · คะแนนไตรมาส = เฉลี่ย % ของทุก KPI · คะแนนปี = เฉลี่ยไตรมาสที่ปิดแล้ว"
        right={
          <div className="flex items-center gap-2 text-sm">
            <Link href={href(prev)} className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-3 py-1.5"><ChevronLeft className="h-4 w-4" /> Q{prev.q}/{prev.year}</Link>
            <Link href={href(next)} className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-3 py-1.5">Q{next.q}/{next.year} <ChevronRight className="h-4 w-4" /></Link>
          </div>
        }
      />

      <div className="mb-6 grid gap-3 md:grid-cols-3">
        {[
          {
            n: 1, title: "ตั้ง KPI", done: teamsWithKpi.size > 0 && teamsApproved.length === teamsWithKpi.size,
            text: teamsWithKpi.size ? `อนุมัติแล้ว ${teamsApproved.length}/${teamsWithKpi.size} ทีม` : "ยังไม่ได้ตั้ง",
            sub: "C-Level ตั้ง KPI · เป้า · วิธีคิด % → Admin อนุมัติ → ล็อก",
          },
          {
            n: 2, title: "เก็บตัวเลข", done: emptyCells === 0 && people.length > 0,
            text: people.length ? (emptyCells ? `ยังว่าง ${emptyCells} ช่อง · ${peopleWithEmpty} คน (นับเป็น 0)` : "ครบทุกช่อง") : "ยังไม่มีตัวเลข",
            sub: "ดึงอัตโนมัติจากระบบ + กรอกเองพร้อมหลักฐานที่ /kpi-entry",
          },
          {
            n: 3, title: "ปิดไตรมาส", done: !!closed,
            text: closed ? `ปิดแล้ว ${closed.closed_at} · ${closed.closed_by === "auto" ? "อัตโนมัติ" : closed.closed_by.split("@")[0]}` : `ปิดอัตโนมัติ ${closeDate}`,
            sub: closed ? "ตัวเลขถูกแช่แข็ง · คะแนนไม่เปลี่ยนแล้ว" : "วันนั้นระบบแช่แข็งตัวเลข ช่องที่ยังว่าง = 0",
          },
        ].map((st) => (
          <div key={st.n} className={`ft-card p-4 ${st.done ? "border-emerald-200" : ""}`}>
            <div className="flex items-center gap-2 text-sm font-medium">
              {st.done ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : st.n === 3 ? <Lock className="h-4 w-4 text-muted" /> : <CircleDashed className="h-4 w-4 text-muted" />}
              {st.n}. {st.title}
            </div>
            <p className={`mt-1 text-sm ${st.done ? "text-emerald-700" : ""}`}>{st.text}</p>
            <p className="mt-1 text-[11px] text-muted">{st.sub}</p>
            {st.n === 3 && closed && isAdmin && <div className="mt-2"><RecalcButton year={year} quarter={q} label="คำนวณไตรมาสนี้ใหม่" /></div>}
          </div>
        ))}
      </div>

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
                        <th className="px-4 py-2 font-normal min-w-[160px]">เป้า · คิด %</th>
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
                          <td className="px-4 py-3 text-xs">
                            {(() => {
                              const sc = parseScoring(r.scoring);
                              const kind = r.topic ? TOPIC_MAP[r.topic as KpiTopic]?.kind : undefined;
                              return (
                                <>
                                  <p>{r.target !== null ? `เป้า ${kind ? formatValue(r.target, kind) : r.target.toLocaleString("en-US")}` : "เป้าของแต่ละคน"}</p>
                                  <p className="mt-0.5 text-muted">{sc.kind === "steps" ? `เป็นขั้น: ${formatSteps(sc.steps)}` : "ยอดจริง ÷ เป้า"}</p>
                                </>
                              );
                            })()}
                          </td>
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
                                    initial={(() => {
                                      const sc = parseScoring(r.scoring);
                                      return { id: r.id, team_id: r.team_id, topic: r.topic, name: r.name, measure: r.measure, formula: r.formula,
                                        target: r.target === null ? "" : String(r.target), scoring_kind: sc.kind, steps: sc.kind === "steps" ? formatSteps(sc.steps) : "" };
                                    })()} />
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

      <section className="ft-card mt-8 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
          <h2 className="font-medium">ผลไตรมาส Q{q}/{year} {closed ? "· ปิดแล้ว" : "· ยังไม่ปิด (ตัวเลขยังเปลี่ยนได้)"}</h2>
          <span className="text-xs text-muted">คะแนนไตรมาส = เฉลี่ย % ของทุก KPI · ช่องว่าง = 0</span>
        </div>
        {people.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">ยังไม่มีตัวเลขในไตรมาสนี้</p>
        ) : (
          <table className="w-full text-sm">
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className="border-t border-border first:border-t-0 align-top">
                  <td className="px-4 py-2 whitespace-nowrap text-xs text-muted">{getTeam(p.team_id)?.name ?? p.team_id}</td>
                  <td className="px-4 py-2 whitespace-nowrap">{p.name}</td>
                  <td className={`px-4 py-2 text-right font-semibold ${pctColor(p.score === null ? null : p.score / 100)}`}>{p.score === null ? "—" : Math.round(p.score)}</td>
                  <td className="px-4 py-2 text-xs">
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {p.kpis.map((k) => (
                        <span key={k.topic}>
                          {k.label} <b className={pctColor(k.pct)}>{pctText(k.pct)}</b>
                          {k.empty > 0 && <span className="text-rose-600"> · ว่าง {k.empty}</span>}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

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
