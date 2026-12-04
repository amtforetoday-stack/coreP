import { redirect } from "next/navigation";
import { ExternalLink, FileText, History, Paperclip } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { DemoNotice } from "@/components/perf-ui";
import { TOPIC_MAP, TOPIC_RULES, formatValue, type KpiTopic } from "@/lib/kpi";
import { currentActuals, entryMonths, entryScope, listEntries, manualTopics } from "@/lib/kpi-entry";
import { getTeam } from "@/lib/teams";
import { PageHeader, Notice } from "@/components/perf-ui";
import { KpiEntryForm, type EntryPerson } from "@/components/kpi-entry-form";

export const dynamic = "force-dynamic";

export default async function KpiEntryPage() {
  const session = await getViewer();
  if (!session) redirect("/login");

  const people = await entryScope(session);
  const ids = people.map((p) => p.id);
  const [entries, current] = await Promise.all([listEntries(ids), currentActuals(ids)]);

  const list: EntryPerson[] = people
    .map((p) => ({
      id: p.id,
      name: p.name,
      team: getTeam(p.team_id)?.name ?? p.team_id,
      topics: manualTopics(p).map((t) => ({
        id: t,
        label: TOPIC_MAP[t].shortLabel ?? TOPIC_MAP[t].label,
        kind: TOPIC_MAP[t].kind,
        formula: TOPIC_RULES[t].formula,
        period: TOPIC_RULES[t].period,
      })),
    }))
    .sort((a, b) => Number(b.topics.length > 0) - Number(a.topics.length > 0) || a.name.localeCompare(b.name, "th"));

  const label = (t: string) => TOPIC_MAP[t as KpiTopic]?.shortLabel ?? TOPIC_MAP[t as KpiTopic]?.label ?? t;
  const fmt = (t: string, v: number | null) => (v === null ? "–" : formatValue(v, TOPIC_MAP[t as KpiTopic]?.kind ?? "number"));

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <DemoNotice demoOf={session.demoOf} email={session.email} />
      <PageHeader eyebrow="Core Performance · กรอกเอง" title="บันทึก KPI + หลักฐาน" subtitle="ตัวเลขที่ไม่มีระบบดึงให้ ต้องบันทึกที่นี่พร้อมแนบรูป ไฟล์ หรือลิงก์ · ทุกครั้งเก็บประวัติ (ค่าเดิม → ค่าใหม่ · ใคร · เมื่อไร)" />

      <Notice>
        หัวข้อที่ดึงอัตโนมัติ (PEAK, PARC, Weenio, ForeTalent, Dashboard PPM) จะไม่ให้กรอกที่นี่ · ม.ค.–มี.ค. 2026 ใช้ตัวเลขเดิม ·
        หลักฐานเปิดดูได้เฉพาะเจ้าของ KPI หัวหน้า และผู้บริหาร
      </Notice>

      <section className="ft-card mb-8 p-6">
        <h2 className="mb-4 flex items-center gap-2 font-medium"><Paperclip className="h-4 w-4 text-[#ff582d]" /> บันทึกตัวเลข</h2>
        <KpiEntryForm people={list} months={entryMonths()} current={current} defaultEmployeeId={session.employeeId} />
      </section>

      <section className="ft-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <History className="h-4 w-4 text-muted" />
          <h2 className="font-medium">ประวัติการบันทึก</h2>
        </div>
        {entries.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">ยังไม่มีการบันทึก</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="px-4 py-2 font-normal">เวลา</th><th className="px-4 py-2 font-normal">พนักงาน</th>
                  <th className="px-4 py-2 font-normal">หัวข้อ</th><th className="px-4 py-2 font-normal">เดือน</th>
                  <th className="px-4 py-2 text-right font-normal">เดิม</th><th className="px-4 py-2 text-right font-normal">ใหม่</th>
                  <th className="px-4 py-2 font-normal">หลักฐาน</th><th className="px-4 py-2 font-normal">โดย</th><th className="px-4 py-2 font-normal">หมายเหตุ</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className="border-t border-border align-top">
                    <td className="px-4 py-2 whitespace-nowrap">{e.created_at}</td>
                    <td className="px-4 py-2">{e.employee_name}</td>
                    <td className="px-4 py-2">{label(e.topic)}</td>
                    <td className="px-4 py-2">{e.month_key}</td>
                    <td className="px-4 py-2 text-right tabular-nums text-muted">{fmt(e.topic, e.old_value)}</td>
                    <td className="px-4 py-2 text-right tabular-nums font-medium">{fmt(e.topic, e.new_value)}</td>
                    <td className="px-4 py-2 space-y-1">
                      {e.file_name && (
                        <a href={`/api/kpi-evidence/${e.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[#ff582d] hover:underline">
                          <FileText className="h-3.5 w-3.5" /> {e.file_name}
                        </a>
                      )}
                      {e.evidence_link && (
                        <a href={e.evidence_link} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1 text-[#ff582d] hover:underline">
                          <ExternalLink className="h-3.5 w-3.5" /> ลิงก์
                        </a>
                      )}
                    </td>
                    <td className="px-4 py-2">{e.entered_by.split("@")[0]}</td>
                    <td className="px-4 py-2 text-muted">{e.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
