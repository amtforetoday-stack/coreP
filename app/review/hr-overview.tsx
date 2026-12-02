import { Users, Clock, CheckCircle, TrendingUp } from "lucide-react";
import type { ReviewPeriod } from "@/lib/db";

type EmpRow = {
  id: number;
  name: string;
  team_id: string;
  role: string;
  reviews_received: number;
  avg_score: number | null;
  reviews_sent: number;
};

type Employee = {
  id: number;
  name: string;
  team_id: string;
  role: string;
  supervisor_id: number | null;
  active: boolean;
};

const TEAM_LABELS: Record<string, string> = {
  account: "Account",
  accounting: "Accounting",
  ad: "Ad Optimization",
  creative: "Creative",
  hr: "HR",
  influencer: "Influencer",
  sales: "Sales",
  seo: "SEO",
};

const ROLE_COLOR: Record<string, string> = {
  executive: "#fe6d00",
  supervisor: "#8b5cf6",
  staff: "#64748b",
};

function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) return <span style={{ color: "#cbd5e1", fontSize: 13 }}>—</span>;
  const color =
    score >= 4.5 ? "#10b981" :
    score >= 3.5 ? "#3b82f6" :
    score >= 2.5 ? "#64748b" :
    score >= 1.5 ? "#f59e0b" : "#ef4444";
  return (
    <span
      className="font-bold text-sm"
      style={{ color }}
    >
      {score.toFixed(1)}
    </span>
  );
}

export function HROverview({
  period,
  employees,
  allEmployees,
}: {
  period: ReviewPeriod | null;
  employees: EmpRow[];
  allEmployees: Employee[];
}) {
  const teamGroups = employees.reduce<Record<string, EmpRow[]>>((acc, e) => {
    (acc[e.team_id] ??= []).push(e);
    return acc;
  }, {});

  const totalEmployees = employees.length;
  const totalSubmitted = employees.reduce((s, e) => s + e.reviews_sent, 0);
  const totalReceived = employees.reduce((s, e) => s + e.reviews_received, 0);
  const avgAll = employees.filter(e => e.avg_score !== null);
  const globalAvg = avgAll.length
    ? avgAll.reduce((s, e) => s + (e.avg_score ?? 0), 0) / avgAll.length
    : null;

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2 text-sm mb-2" style={{ color: "#94a3b8" }}>
          <Users className="h-4 w-4" />
          <span>HR Overview</span>
        </div>
        <h1 className="text-2xl font-bold" style={{ color: "#0f172a", letterSpacing: "-0.02em" }}>
          360° Review
        </h1>
        {period && (
          <p className="text-sm mt-1" style={{ color: "#64748b" }}>
            รอบ: {period.name} · {period.start_date} ถึง {period.end_date}
          </p>
        )}
      </div>

      {!period ? (
        <div
          className="rounded-2xl p-10 text-center"
          style={{ background: "#fff", border: "1px solid #e2e8f0" }}
        >
          <Clock className="h-12 w-12 mx-auto mb-4" style={{ color: "#cbd5e1" }} />
          <p className="text-lg font-semibold mb-2" style={{ color: "#0f172a" }}>ยังไม่มีรอบประเมิน</p>
          <p className="text-sm" style={{ color: "#64748b" }}>ผู้ดูแลระบบจะเปิดรอบประเมินเมื่อถึงเวลา</p>
        </div>
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 gap-3 mb-6 sm:grid-cols-4">
            {[
              { label: "พนักงานทั้งหมด", value: totalEmployees, icon: <Users className="h-4 w-4" />, color: "#0f172a" },
              { label: "ส่งแบบประเมินแล้ว", value: totalSubmitted, icon: <CheckCircle className="h-4 w-4" />, color: "#10b981" },
              { label: "รีวิวที่ได้รับ", value: totalReceived, icon: <TrendingUp className="h-4 w-4" />, color: "#3b82f6" },
              { label: "คะแนนเฉลี่ย", value: globalAvg ? globalAvg.toFixed(2) : "—", icon: <TrendingUp className="h-4 w-4" />, color: "#fe6d00" },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-xl p-4"
                style={{ background: "#fff", border: "1px solid #e2e8f0" }}
              >
                <div className="flex items-center gap-1.5 mb-1" style={{ color: "#94a3b8" }}>
                  {s.icon}
                  <span className="text-xs">{s.label}</span>
                </div>
                <div className="text-2xl font-bold" style={{ color: s.color }}>
                  {s.value}
                </div>
              </div>
            ))}
          </div>

          {/* Teams */}
          <div className="space-y-4">
            {Object.entries(teamGroups).map(([teamId, members]) => {
              const teamAvg = members.filter(m => m.avg_score !== null);
              const avg = teamAvg.length
                ? teamAvg.reduce((s, m) => s + (m.avg_score ?? 0), 0) / teamAvg.length
                : null;
              const submitted = members.reduce((s, m) => s + m.reviews_sent, 0);
              return (
                <div
                  key={teamId}
                  className="rounded-2xl overflow-hidden"
                  style={{ border: "1px solid #e2e8f0", background: "#fff" }}
                >
                  {/* Team header */}
                  <div
                    className="flex items-center justify-between px-5 py-3"
                    style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm" style={{ color: "#0f172a" }}>
                        {TEAM_LABELS[teamId] ?? teamId}
                      </span>
                      <span
                        className="text-xs px-2 py-0.5 rounded-full"
                        style={{ background: "#e2e8f0", color: "#64748b" }}
                      >
                        {members.length} คน
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs" style={{ color: "#94a3b8" }}>
                      <span>ส่งแล้ว <strong style={{ color: "#0f172a" }}>{submitted}</strong></span>
                      {avg !== null && (
                        <span>avg <strong style={{ color: "#fe6d00" }}>{avg.toFixed(1)}</strong></span>
                      )}
                    </div>
                  </div>

                  {/* Members */}
                  <div>
                    {members.map((m, i) => (
                      <div
                        key={m.id}
                        className="flex items-center gap-3 px-5 py-3"
                        style={{ borderTop: i > 0 ? "1px solid #f1f5f9" : "none" }}
                      >
                        {/* Avatar */}
                        <div
                          className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                          style={{ background: ROLE_COLOR[m.role] ?? "#64748b" }}
                        >
                          {m.name.slice(0, 2)}
                        </div>

                        {/* Name + role */}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate" style={{ color: "#0f172a" }}>
                            {m.name}
                          </p>
                          <p className="text-xs" style={{ color: "#94a3b8" }}>
                            {m.role}
                          </p>
                        </div>

                        {/* Stats */}
                        <div className="flex items-center gap-4 text-xs shrink-0">
                          <div className="text-center">
                            <div style={{ color: "#94a3b8" }}>ส่ง</div>
                            <div className="font-semibold" style={{ color: m.reviews_sent > 0 ? "#10b981" : "#cbd5e1" }}>
                              {m.reviews_sent}
                            </div>
                          </div>
                          <div className="text-center">
                            <div style={{ color: "#94a3b8" }}>รับ</div>
                            <div className="font-semibold" style={{ color: m.reviews_received > 0 ? "#3b82f6" : "#cbd5e1" }}>
                              {m.reviews_received}
                            </div>
                          </div>
                          <div className="text-center w-10">
                            <div style={{ color: "#94a3b8" }}>avg</div>
                            <ScoreBadge score={m.avg_score} />
                          </div>
                        </div>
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
