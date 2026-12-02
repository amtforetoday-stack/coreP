import { getSession } from "@/lib/auth";
import { calcAttendanceScore, getActiveReviewPeriod, getReviewsForEmployee } from "@/lib/db";
import { getSql } from "@/lib/pg";
import { redirect } from "next/navigation";
import { TrendingUp, Users, CalendarCheck, Award, Info } from "lucide-react";

function scoreColor(s: number) {
  if (s >= 90) return "#10b981";
  if (s >= 80) return "#3b82f6";
  if (s >= 70) return "#f59e0b";
  return "#ef4444";
}

function scoreLabel(s: number) {
  if (s >= 90) return "ดีเยี่ยม";
  if (s >= 80) return "ดี";
  if (s >= 70) return "ปานกลาง";
  return "ต้องพัฒนา";
}

function ScoreRing({ score, size = 120 }: { score: number | null; size?: number }) {
  const r = (size / 2) * 0.72;
  const circ = 2 * Math.PI * r;
  const pct = score ?? 0;
  const dash = (pct / 100) * circ;
  const color = score !== null ? scoreColor(score) : "#e2e8f0";

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="#f1f5f9"
        strokeWidth={size * 0.07}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={size * 0.07}
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: "stroke-dasharray 0.6s ease" }}
      />
      <text
        x={size / 2}
        y={size / 2 - 4}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={size * 0.22}
        fontWeight="700"
        fill={score !== null ? "#0f172a" : "#94a3b8"}
        fontFamily="Inter, sans-serif"
      >
        {score !== null ? Math.round(score) : "—"}
      </text>
      {score !== null && (
        <text
          x={size / 2}
          y={size / 2 + size * 0.17}
          textAnchor="middle"
          fontSize={size * 0.1}
          fill="#94a3b8"
          fontFamily="Inter, sans-serif"
        >
          {scoreLabel(score)}
        </text>
      )}
    </svg>
  );
}

function PillarCard({
  icon: Icon,
  label,
  weight,
  score,
  sub,
  color,
}: {
  icon: React.ElementType;
  label: string;
  weight: string;
  score: number | null;
  sub: string;
  color: string;
}) {
  return (
    <div
      className="rounded-2xl p-5 flex flex-col gap-3"
      style={{ background: "#fff", border: "1px solid #e2e8f0" }}
    >
      <div className="flex items-start justify-between">
        <div
          className="h-10 w-10 rounded-xl flex items-center justify-center"
          style={{ background: `color-mix(in srgb, ${color} 12%, transparent)` }}
        >
          <Icon className="h-5 w-5" style={{ color }} />
        </div>
        <span
          className="text-xs font-semibold px-2.5 py-1 rounded-full"
          style={{
            background: `color-mix(in srgb, ${color} 12%, transparent)`,
            color,
          }}
        >
          {weight}
        </span>
      </div>
      <div>
        <p className="text-sm font-medium" style={{ color: "#0f172a" }}>
          {label}
        </p>
        <p className="text-xs mt-0.5" style={{ color: "#94a3b8" }}>
          {sub}
        </p>
      </div>
      <div className="flex items-end justify-between mt-auto">
        <span
          className="text-3xl font-bold"
          style={{ color: score !== null ? scoreColor(score) : "#cbd5e1" }}
        >
          {score !== null ? Math.round(score) : "—"}
        </span>
        {score !== null && (
          <span
            className="text-xs font-medium px-2.5 py-1 rounded-full"
            style={{
              background: `color-mix(in srgb, ${scoreColor(score)} 10%, transparent)`,
              color: scoreColor(score),
            }}
          >
            {scoreLabel(score)}
          </span>
        )}
      </div>
      {/* progress bar */}
      <div
        className="h-1.5 rounded-full overflow-hidden"
        style={{ background: "#f1f5f9" }}
      >
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{
            width: `${score ?? 0}%`,
            background: score !== null ? scoreColor(score) : "#e2e8f0",
          }}
        />
      </div>
    </div>
  );
}

export default async function MyPerformancePage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const sql = getSql();
  const empId = session.employeeId;

  // ── Employee info
  const empRows = empId
    ? await sql<{ id: number; name: string; team_id: string; role: string }[]>`
        SELECT id::int, name, team_id, role FROM employees WHERE id = ${empId}
      `
    : [];
  const employee = empRows[0] ?? null;

  // ── Attendance score (10%)
  const attendanceScore = empId ? await calcAttendanceScore(empId) : null;

  // ── 360 Review score (30%)
  const period = await getActiveReviewPeriod();
  let reviewScore: number | null = null;
  let selfScore: number | null = null;
  let peerScore: number | null = null;
  let supervisorScore: number | null = null;

  if (empId && period) {
    const reviews = (await getReviewsForEmployee(empId, period.period_key)).filter(
      (r) => r.submitted_at !== null && r.overall_score !== null
    );

    const self = reviews.find((r) => r.relationship === "self");
    const peers = reviews.filter((r) => r.relationship === "peer" || r.relationship === "subordinate");
    const sups = reviews.filter((r) => r.relationship === "supervisor");

    if (self?.overall_score) selfScore = (self.overall_score / 5) * 100;
    if (peers.length > 0)
      peerScore =
        (peers.reduce((s, r) => s + (r.overall_score ?? 0), 0) /
          peers.length /
          5) *
        100;
    if (sups.length > 0)
      supervisorScore =
        (sups.reduce((s, r) => s + (r.overall_score ?? 0), 0) /
          sups.length /
          5) *
        100;

    if (selfScore !== null || peerScore !== null || supervisorScore !== null) {
      const s = selfScore ?? 0;
      const p = peerScore ?? 0;
      const sv = supervisorScore ?? 0;
      const count = (selfScore !== null ? 1 : 0) + (peerScore !== null ? 1 : 0) + (supervisorScore !== null ? 1 : 0);
      if (count > 0) {
        reviewScore = selfScore !== null && peerScore !== null && supervisorScore !== null
          ? s * 0.1 + p * 0.3 + sv * 0.6
          : (s + p + sv) / count;
      }
    }
  }

  // ── Team KPI score (60%)
  let teamScore: number | null = null;
  if (employee) {
    const { team_id } = employee;
    const curMonth = new Date().toISOString().slice(0, 7);
    const actuals = await sql<{ topic: string; value: number; target: number }[]>`
      SELECT ka.topic, ka.value::float AS value, kt.value::float AS target
      FROM kpi_actuals ka
      JOIN employees e ON ka.employee_id = e.id
      LEFT JOIN kpi_targets kt ON kt.employee_id = ka.employee_id
        AND kt.topic = ka.topic AND kt.month_key = ka.month_key
      WHERE e.team_id = ${team_id} AND ka.month_key = ${curMonth}
        AND kt.value IS NOT NULL AND kt.value > 0
    `;

    if (actuals.length > 0) {
      const avg =
        actuals.reduce((s, r) => s + Math.min(r.value / r.target, 1.2), 0) /
        actuals.length;
      teamScore = Math.min(avg * 100, 100);
    }
  }

  // ── Total
  const total =
    teamScore !== null || reviewScore !== null || attendanceScore !== null
      ? (teamScore ?? 0) * 0.6 +
        (reviewScore ?? 0) * 0.3 +
        (attendanceScore ?? 100) * 0.1
      : null;

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm mb-2" style={{ color: "#94a3b8" }}>
          <TrendingUp className="h-4 w-4" />
          <span>Performance</span>
        </div>
        <h1
          className="text-2xl font-bold"
          style={{ color: "#0f172a", letterSpacing: "-0.02em" }}
        >
          My Performance
        </h1>
        <p className="text-sm mt-1" style={{ color: "#64748b" }}>
          {employee?.name ?? session.name} · {employee?.team_id ?? "—"} · {period?.name ?? new Date().toISOString().slice(0, 7)}
        </p>
      </div>

      {/* Total score hero */}
      <div
        className="rounded-2xl p-8 mb-6 flex flex-col md:flex-row items-center gap-8"
        style={{
          background: "#0f172a",
          border: "1px solid #1e293b",
        }}
      >
        <div className="shrink-0">
          <ScoreRing score={total} size={160} />
        </div>
        <div className="flex-1 text-center md:text-left">
          <p className="text-sm mb-1" style={{ color: "#64748b" }}>
            คะแนนรวม
          </p>
          <p
            className="text-5xl font-bold mb-2"
            style={{
              color: total !== null ? scoreColor(total) : "#475569",
              letterSpacing: "-0.03em",
            }}
          >
            {total !== null ? Math.round(total) : "—"}
            {total !== null && (
              <span className="text-2xl font-normal" style={{ color: "#64748b" }}>
                /100
              </span>
            )}
          </p>
          {total !== null && (
            <span
              className="inline-flex px-3 py-1 rounded-full text-sm font-semibold"
              style={{
                background: `color-mix(in srgb, ${scoreColor(total)} 20%, transparent)`,
                color: scoreColor(total),
              }}
            >
              {scoreLabel(total)}
            </span>
          )}
          {total === null && (
            <div className="flex items-center gap-2 mt-2" style={{ color: "#475569" }}>
              <Info className="h-4 w-4" />
              <span className="text-sm">ยังไม่มีข้อมูลเพียงพอสำหรับคำนวณคะแนน</span>
            </div>
          )}
        </div>

        {/* Weight breakdown */}
        <div className="shrink-0 space-y-3 min-w-[180px]">
          {[
            { label: "Team KPI", weight: "60%", score: teamScore, color: "#3b82f6" },
            { label: "360 Review", weight: "30%", score: reviewScore, color: "#8b5cf6" },
            { label: "Attendance", weight: "10%", score: attendanceScore, color: "#10b981" },
          ].map((item) => (
            <div key={item.label} className="flex items-center gap-3">
              <div
                className="h-2 w-2 rounded-full shrink-0"
                style={{ background: item.color }}
              />
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2 text-xs mb-1">
                  <span style={{ color: "#94a3b8" }}>{item.label}</span>
                  <span style={{ color: "#64748b" }}>{item.weight}</span>
                </div>
                <div
                  className="h-1 rounded-full overflow-hidden"
                  style={{ background: "#1e293b" }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${item.score ?? 0}%`,
                      background: item.color,
                    }}
                  />
                </div>
              </div>
              <span className="text-xs font-semibold w-8 text-right" style={{ color: "#e2e8f0" }}>
                {item.score !== null ? Math.round(item.score) : "—"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 3 pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <PillarCard
          icon={Award}
          label="Team KPI"
          weight="60%"
          score={teamScore}
          sub={`ผลงานทีม ${employee?.team_id ?? "—"} เทียบกับเป้าหมาย`}
          color="#3b82f6"
        />
        <PillarCard
          icon={Users}
          label="360° Review"
          weight="30%"
          score={reviewScore}
          sub={
            period
              ? `รอบ ${period.name} · Self ${selfScore !== null ? Math.round(selfScore) : "—"} / Peer ${peerScore !== null ? Math.round(peerScore) : "—"} / Sup ${supervisorScore !== null ? Math.round(supervisorScore) : "—"}`
              : "ยังไม่มีรอบประเมิน"
          }
          color="#8b5cf6"
        />
        <PillarCard
          icon={CalendarCheck}
          label="Attendance"
          weight="10%"
          score={attendanceScore}
          sub="การเข้างาน ตรงเวลา และการปฏิบัติตามเงื่อนไข"
          color="#10b981"
        />
      </div>

      {/* 360 breakdown */}
      {(selfScore !== null || peerScore !== null || supervisorScore !== null) && (
        <div
          className="mt-6 rounded-2xl p-6"
          style={{ background: "#fff", border: "1px solid #e2e8f0" }}
        >
          <h3 className="text-sm font-semibold mb-4" style={{ color: "#0f172a" }}>
            360° Review Breakdown
          </h3>
          <div className="space-y-3">
            {[
              { label: "Self Assessment", weight: "10%", score: selfScore, color: "#8b5cf6" },
              { label: "Peer / Colleague", weight: "30%", score: peerScore, color: "#3b82f6" },
              { label: "Supervisor", weight: "60%", score: supervisorScore, color: "#fe6d00" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-4">
                <div className="w-36 text-sm" style={{ color: "#64748b" }}>
                  {item.label}
                </div>
                <div
                  className="text-xs px-2 py-0.5 rounded-full font-medium"
                  style={{
                    background: `color-mix(in srgb, ${item.color} 12%, transparent)`,
                    color: item.color,
                  }}
                >
                  {item.weight}
                </div>
                <div
                  className="flex-1 h-2 rounded-full overflow-hidden"
                  style={{ background: "#f1f5f9" }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{
                      width: `${item.score ?? 0}%`,
                      background: item.color,
                    }}
                  />
                </div>
                <div className="w-10 text-right text-sm font-semibold" style={{ color: "#0f172a" }}>
                  {item.score !== null ? Math.round(item.score) : "—"}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
