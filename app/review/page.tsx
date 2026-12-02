import { getSession } from "@/lib/auth";
import {
  getActiveReviewPeriod,
  getReviewsForEmployee,
  getReviewsByReviewer,
  listEmployees,
} from "@/lib/db";
import { getSql } from "@/lib/pg";
import { redirect } from "next/navigation";
import { Users, CheckCircle, Clock, Star, AlertCircle } from "lucide-react";
import { ReviewForm } from "./review-form";
import { REVIEW_QUESTIONS, SCORE_LABELS } from "./constants";
import { HROverview } from "./hr-overview";

export { REVIEW_QUESTIONS, SCORE_LABELS };

export default async function ReviewPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const period = await getActiveReviewPeriod();
  const empId = session.employeeId;

  // All employees (to find reviewer's duties)
  const allEmployees = await listEmployees({ activeOnly: true });
  const me = empId ? allEmployees.find((e) => e.id === empId) : null;

  // Reviews I need to submit
  const mySubmissions = empId && period
    ? await getReviewsByReviewer(empId, period.period_key)
    : [];

  // Reviews I received (how others see me)
  const receivedReviews = empId && period
    ? (await getReviewsForEmployee(empId, period.period_key)).filter(
        (r) => r.submitted_at !== null
      )
    : [];

  // Determine who I should review (if assigned)
  // Self-review is always available
  const selfDone = mySubmissions.find(
    (r) => r.reviewee_id === empId && r.relationship === "self" && r.submitted_at
  );

  // Peers to review (employees in same team, assigned by system)
  const teamPeers = me
    ? allEmployees.filter(
        (e) =>
          e.team_id === me.team_id &&
          e.id !== empId &&
          e.role !== "supervisor" // don't peer-review supervisor
      )
    : [];

  // Supervisor to review (if applicable)
  const supervisor = me?.supervisor_id
    ? allEmployees.find((e) => e.id === me.supervisor_id)
    : null;

  // Subordinates (if I'm a supervisor)
  const subordinates = me
    ? allEmployees.filter((e) => e.supervisor_id === me.id)
    : [];

  // HR / Admin overview — when user has no employee record
  if (!empId || session.role === "admin") {
    const sql = getSql();
    const hrData = period
      ? await sql<{
          id: number; name: string; team_id: string; role: string;
          reviews_received: number; avg_score: number | null; reviews_sent: number;
        }[]>`
          SELECT e.id::int, e.name, e.team_id, e.role,
                 COUNT(CASE WHEN r.submitted_at IS NOT NULL THEN 1 END)::int AS reviews_received,
                 AVG(CASE WHEN r.submitted_at IS NOT NULL THEN r.overall_score END)::float AS avg_score,
                 COUNT(CASE WHEN rs.submitted_at IS NOT NULL THEN 1 END)::int AS reviews_sent
          FROM employees e
          LEFT JOIN reviews_360 r ON r.reviewee_id = e.id AND r.period_key = ${period.period_key}
          LEFT JOIN reviews_360 rs ON rs.reviewer_id = e.id AND rs.period_key = ${period.period_key}
          WHERE e.active = 1
          GROUP BY e.id
          ORDER BY e.team_id, e.role DESC, e.name
        `
      : [];
    return (
      <HROverview
        period={period}
        employees={hrData}
        allEmployees={allEmployees}
      />
    );
  }

  if (!period) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <div className="mb-8">
          <div className="flex items-center gap-2 text-sm mb-2" style={{ color: "#94a3b8" }}>
            <Users className="h-4 w-4" />
            <span>Performance</span>
          </div>
          <h1 className="text-2xl font-bold" style={{ color: "#0f172a", letterSpacing: "-0.02em" }}>
            360° Review
          </h1>
        </div>
        <div
          className="rounded-2xl p-10 text-center"
          style={{ background: "#fff", border: "1px solid #e2e8f0" }}
        >
          <Clock className="h-12 w-12 mx-auto mb-4" style={{ color: "#cbd5e1" }} />
          <p className="text-lg font-semibold mb-2" style={{ color: "#0f172a" }}>
            ยังไม่มีรอบประเมิน
          </p>
          <p className="text-sm" style={{ color: "#64748b" }}>
            ผู้ดูแลระบบจะเปิดรอบประเมินเมื่อถึงเวลา
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm mb-2" style={{ color: "#94a3b8" }}>
          <Users className="h-4 w-4" />
          <span>Performance</span>
        </div>
        <h1 className="text-2xl font-bold" style={{ color: "#0f172a", letterSpacing: "-0.02em" }}>
          360° Review
        </h1>
        <p className="text-sm mt-1" style={{ color: "#64748b" }}>
          รอบ: {period.name} · {period.start_date} ถึง {period.end_date}
        </p>
      </div>

      {/* Score scale reminder */}
      <div
        className="rounded-xl p-4 mb-6 flex flex-wrap gap-3"
        style={{ background: "#f8fafc", border: "1px solid #e2e8f0" }}
      >
        <span className="text-xs font-medium self-center" style={{ color: "#64748b" }}>
          คะแนน:
        </span>
        {Object.entries(SCORE_LABELS).map(([k, v]) => (
          <div key={k} className="flex items-center gap-1.5">
            <span
              className="h-5 w-5 rounded flex items-center justify-center text-xs font-bold text-white"
              style={{ background: v.color }}
            >
              {k}
            </span>
            <span className="text-xs" style={{ color: "#64748b" }}>
              {v.th}
            </span>
          </div>
        ))}
        <span className="text-xs self-center" style={{ color: "#94a3b8" }}>
          · 3 = ปกติ
        </span>
      </div>

      {/* Self review */}
      {empId && (
        <section className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Star className="h-4 w-4" style={{ color: "#fe6d00" }} />
            <h2 className="text-sm font-semibold" style={{ color: "#0f172a" }}>
              Self Assessment (10%)
            </h2>
            {selfDone && (
              <CheckCircle className="h-4 w-4 ml-auto" style={{ color: "#10b981" }} />
            )}
          </div>
          <ReviewForm
            periodKey={period.period_key}
            reviewerId={empId}
            revieweeId={empId}
            revieweeName={me?.name ?? session.name}
            relationship="self"
            existing={mySubmissions.find(
              (r) => r.reviewee_id === empId && r.relationship === "self"
            )}
            questions={REVIEW_QUESTIONS}
          />
        </section>
      )}

      {/* Supervisor review */}
      {supervisor && empId && (
        <section className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Users className="h-4 w-4" style={{ color: "#8b5cf6" }} />
            <h2 className="text-sm font-semibold" style={{ color: "#0f172a" }}>
              ประเมินหัวหน้า — {supervisor.name}
            </h2>
          </div>
          <ReviewForm
            periodKey={period.period_key}
            reviewerId={empId}
            revieweeId={supervisor.id}
            revieweeName={supervisor.name}
            relationship="supervisor"
            existing={mySubmissions.find(
              (r) => r.reviewee_id === supervisor.id && r.relationship === "supervisor"
            )}
            questions={REVIEW_QUESTIONS}
          />
        </section>
      )}

      {/* Peer reviews */}
      {teamPeers.length > 0 && empId && (
        <section className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Users className="h-4 w-4" style={{ color: "#3b82f6" }} />
            <h2 className="text-sm font-semibold" style={{ color: "#0f172a" }}>
              Peer Review — เพื่อนร่วมทีม (30%)
            </h2>
          </div>
          <div className="space-y-4">
            {teamPeers.map((peer) => (
              <ReviewForm
                key={peer.id}
                periodKey={period.period_key}
                reviewerId={empId}
                revieweeId={peer.id}
                revieweeName={peer.name}
                relationship="peer"
                existing={mySubmissions.find(
                  (r) => r.reviewee_id === peer.id && r.relationship === "peer"
                )}
                questions={REVIEW_QUESTIONS}
              />
            ))}
          </div>
        </section>
      )}

      {/* Subordinate reviews (for supervisors) */}
      {subordinates.length > 0 && empId && (
        <section className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Users className="h-4 w-4" style={{ color: "#fe6d00" }} />
            <h2 className="text-sm font-semibold" style={{ color: "#0f172a" }}>
              ประเมินน้องในทีม
            </h2>
          </div>
          <div className="space-y-4">
            {subordinates.map((sub) => (
              <ReviewForm
                key={sub.id}
                periodKey={period.period_key}
                reviewerId={empId}
                revieweeId={sub.id}
                revieweeName={sub.name}
                relationship="subordinate"
                existing={mySubmissions.find(
                  (r) => r.reviewee_id === sub.id && r.relationship === "subordinate"
                )}
                questions={REVIEW_QUESTIONS}
              />
            ))}
          </div>
        </section>
      )}

      {/* Reviews received */}
      {receivedReviews.length > 0 && (
        <section>
          <div className="flex items-center gap-2 mb-3">
            <CheckCircle className="h-4 w-4" style={{ color: "#10b981" }} />
            <h2 className="text-sm font-semibold" style={{ color: "#0f172a" }}>
              รีวิวที่ได้รับ ({receivedReviews.length} รายการ)
            </h2>
          </div>
          <div
            className="rounded-2xl overflow-hidden"
            style={{ border: "1px solid #e2e8f0" }}
          >
            {receivedReviews.map((r, i) => (
              <div
                key={r.id}
                className="flex items-center gap-4 px-5 py-3.5"
                style={{
                  borderTop: i > 0 ? "1px solid #f1f5f9" : "none",
                  background: "#fff",
                }}
              >
                <div
                  className="text-xs px-2.5 py-1 rounded-full font-medium capitalize"
                  style={{
                    background: "#f1f5f9",
                    color: "#64748b",
                  }}
                >
                  {r.relationship}
                </div>
                <div className="flex-1" />
                <div className="flex items-center gap-2">
                  {Object.entries(JSON.parse(r.scores_json ?? "{}")).map(([q, v]) => (
                    <span
                      key={q}
                      className="h-6 w-6 rounded flex items-center justify-center text-xs font-bold text-white"
                      style={{
                        background: SCORE_LABELS[v as number]?.color ?? "#94a3b8",
                      }}
                    >
                      {String(v)}
                    </span>
                  ))}
                </div>
                <div className="text-sm font-bold w-10 text-right" style={{ color: "#0f172a" }}>
                  {r.overall_score?.toFixed(1) ?? "—"}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
