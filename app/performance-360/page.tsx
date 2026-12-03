import { redirect } from "next/navigation";
import { Users, ExternalLink } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { hrConfigured, getHrEmployeeByEmail, listHrEmployees, reviewScores, displayName, type HrReviewScore } from "@/lib/hr";
import { reviewTo100 } from "@/lib/performance";
import { DemoNotice } from "@/components/perf-ui";
import { PageHeader, Notice, ScoreRing, Bar, scoreColor, MANAGER_ROLES } from "@/components/perf-ui";

export const dynamic = "force-dynamic";

const TYPE_LABEL: Record<string, string> = {
  self: "ประเมินตัวเอง",
  downward: "หัวหน้าประเมิน",
  upward: "ลูกน้องประเมิน",
  peer: "เพื่อนร่วมงานประเมิน",
};

const HR_REVIEW_URL = "https://hr.foretoday.asia/reviews";

function fmt5(n: number | null | undefined) {
  return n === null || n === undefined ? "—" : Number(n).toFixed(2);
}

function CycleCard({ s }: { s: HrReviewScore }) {
  const pct = reviewTo100(s.overall_score);
  const types = Object.entries(s.per_review_type ?? {}).filter(([, v]) => v !== null && v !== undefined);
  return (
    <div className="ft-card p-5">
      <div className="flex items-start gap-5">
        <ScoreRing score={pct} size={104} />
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium">{s.cycle_name}</h3>
            <span className="rounded-full px-2 py-0.5 text-[11px]" style={{ background: "rgba(255,88,45,.1)", color: "#d93f17" }}>
              {s.cycle_status === "closed" ? "ปิดรอบแล้ว" : s.cycle_status === "active" ? "กำลังประเมิน" : s.cycle_status}
            </span>
          </div>
          <p className="text-xs text-muted">{s.start_date} → {s.end_date} · คะแนนเฉลี่ย {fmt5(s.overall_score)} / 5</p>
          <div className="mt-3 space-y-2">
            {types.map(([k, v]) => (
              <div key={k} className="flex items-center gap-3 text-sm">
                <span className="w-36 text-muted">{TYPE_LABEL[k] ?? k}</span>
                <div className="flex-1"><Bar pct={Number(v) / 5} /></div>
                <span className="w-10 text-right font-medium">{fmt5(Number(v))}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default async function Performance360Page() {
  const session = await getViewer();
  if (!session) redirect("/login");
  const isManager = (MANAGER_ROLES as readonly string[]).includes(session.role);

  const header = (
    <>
      <DemoNotice demoOf={session.demoOf} email={session.email} />
    <PageHeader
      eyebrow="Performance 360 · น้ำหนัก 30%"
      title="Performance 360"
      subtitle="ผลประเมินจากตัวเอง หัวหน้า ลูกน้อง และเพื่อนร่วมงาน · ดึงจากระบบ HR"
      right={
        <a href={HR_REVIEW_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-sm hover:border-border-strong">
          ไปประเมินในระบบ HR <ExternalLink className="h-3.5 w-3.5" />
        </a>
      }
    />
    </>
  );

  if (!hrConfigured()) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-8">
        {header}
        <Notice tone="warn">ยังไม่ได้เชื่อมต่อระบบ HR (ตั้งค่า HR_DATABASE_URL)</Notice>
      </div>
    );
  }

  let mine: HrReviewScore[] = [];
  let team: { name: string; email: string; department: string | null; s: HrReviewScore | null }[] = [];
  let latestCycle: string | null = null;
  let error: string | null = null;

  try {
    const me = await getHrEmployeeByEmail(session.email);
    if (me) mine = await reviewScores(me.id);
    if (isManager) {
      const [emps, all] = await Promise.all([listHrEmployees(), reviewScores()]);
      latestCycle = all.find((s) => s.overall_score !== null)?.cycle_id ?? null;
      const scoped = session.role === "supervisor" && me ? emps.filter((e) => e.manager_id === me.id) : emps;
      team = scoped.map((e) => ({
        name: displayName(e),
        email: e.email,
        department: e.department,
        s: all.find((x) => x.employee_id === e.id && x.cycle_id === latestCycle) ?? null,
      }));
      team.sort((a, b) => (a.s?.overall_score ?? 99) - (b.s?.overall_score ?? 99));
    }
  } catch (e) {
    console.error(e);
    error = "อ่านข้อมูลจากระบบ HR ไม่สำเร็จ ลองใหม่อีกครั้ง";
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      {header}
      {error && <Notice tone="warn">{error}</Notice>}

      <h2 className="mb-3 text-lg font-medium">ผลประเมินของฉัน</h2>
      {mine.length === 0 ? (
        <Notice>ยังไม่มีผลประเมิน 360 ที่สรุปแล้ว — ผลจะแสดงหลัง HR คำนวณสรุปรอบประเมิน</Notice>
      ) : (
        <div className="mb-8 grid gap-4 md:grid-cols-2">{mine.map((s) => <CycleCard key={s.cycle_id} s={s} />)}</div>
      )}

      {isManager && team.length > 0 && (
        <div className="ft-card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <Users className="h-4 w-4 text-[#ff582d]" />
            <h2 className="font-medium">{session.role === "supervisor" ? "ทีมของฉัน" : "พนักงานทั้งหมด"} · รอบล่าสุด</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="px-5 py-3 font-normal">พนักงาน</th>
                  <th className="px-3 py-3 font-normal">แผนก</th>
                  <th className="px-3 py-3 font-normal">รอบ</th>
                  <th className="px-3 py-3 text-right font-normal">คะแนน /5</th>
                  <th className="px-5 py-3 text-right font-normal">คิดเป็น /100</th>
                </tr>
              </thead>
              <tbody>
                {team.map((t) => {
                  const pct = reviewTo100(t.s?.overall_score ?? null);
                  return (
                    <tr key={t.email} className="border-t border-border">
                      <td className="px-5 py-3"><div className="font-medium">{t.name}</div><div className="text-xs text-muted">{t.email}</div></td>
                      <td className="px-3 py-3 text-muted">{t.department ?? "—"}</td>
                      <td className="px-3 py-3 text-muted">{t.s?.cycle_name ?? "ยังไม่มีผล"}</td>
                      <td className="px-3 py-3 text-right">{fmt5(t.s?.overall_score)}</td>
                      <td className="px-5 py-3 text-right font-semibold" style={{ color: pct !== null ? scoreColor(pct) : "#94a3b8" }}>{pct !== null ? Math.round(pct) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
