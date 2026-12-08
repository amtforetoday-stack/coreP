import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getViewer } from "@/lib/demo";
import { SCORE_WEIGHTS } from "@/lib/review-test";
import {
  getCycleById,
  getSummaryForCycle,
  getEmployeeById,
} from "@/lib/review-db";
import { REVIEW_TYPE_LABEL_TH, type ReviewType } from "@/lib/review-utils";

export const metadata = { title: "ผลการประเมิน · ForeToday" };

export default async function ReviewSummaryPage(props: {
  params: Promise<{ cycleId: string }>;
}) {
  const { cycleId } = await props.params;

  const session = await getViewer();
  if (!session) redirect("/login");

  const employeeId = session.employeeId;
  if (!employeeId) notFound();

  const [cycle, summary, employee] = await Promise.all([
    getCycleById(cycleId),
    getSummaryForCycle(cycleId, employeeId),
    getEmployeeById(employeeId),
  ]);

  if (!cycle) notFound();

  if (cycle.status !== "closed" && session.role !== "admin") {
    return (
      <div className="max-w-2xl space-y-6">
        <Link href="/performance-360" className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text">
          <ArrowLeft size={14} /> กลับ
        </Link>
        <div className="bg-surface border border-border rounded-2xl p-10 text-center">
          <p className="font-bold text-lg mb-2">ยังไม่เปิดผล</p>
          <p className="text-sm text-text-secondary">ผลจะแสดงเมื่อ cycle ปิดแล้ว</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <Link href="/performance-360" className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-text">
        <ArrowLeft size={14} /> กลับ
      </Link>

      <header>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary mb-1">
          ผลการประเมิน
        </div>
        <h1 className="font-display text-2xl font-medium tracking-tight">
          {cycle.name}
        </h1>
        <p className="text-text-secondary text-sm">{employee?.name ?? "—"}</p>
      </header>

      {!summary ? (
        <div className="bg-surface border border-border rounded-2xl p-10 text-center">
          <p className="text-sm text-text-secondary">ยังไม่มีสรุปผลสำหรับรอบนี้</p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Overall score */}
          <div className="bg-surface border border-border rounded-2xl p-6 text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary mb-2">
              คะแนนรวม
            </p>
            <p className="text-5xl font-bold text-primary">
              {summary.overall_score != null
                ? Number(summary.overall_score).toFixed(2)
                : "—"}
            </p>
            <p className="text-xs text-text-secondary mt-1">จาก 5.00</p>
          </div>

          {/* Score groups with their weights (lib/review-test.ts) */}
          {summary.per_competency && Object.keys(summary.per_competency).length > 0 && (
            <div className="bg-surface border border-border rounded-2xl p-5 space-y-3">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">
                คิดคะแนนรวมจาก
              </h2>
              {SCORE_WEIGHTS.map((g) => {
                const v = summary.per_competency[g.key];
                return (
                  <div key={g.key} className="flex items-center gap-3">
                    <span className="text-sm flex-1">{g.label} <span className="text-text-secondary">· {Math.round(g.weight * 100)}%</span></span>
                    <div className="flex-1 bg-background rounded-full h-2 overflow-hidden">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${v === undefined ? 0 : (Number(v) / 5) * 100}%` }} />
                    </div>
                    <span className="text-sm font-bold w-16 text-right">{v === undefined ? "ไม่มี" : Number(v).toFixed(2)}</span>
                  </div>
                );
              })}
              <p className="text-[11px] text-text-secondary">กลุ่มที่ไม่มีคนประเมิน น้ำหนักจะแบ่งให้กลุ่มอื่นตามสัดส่วน</p>
            </div>
          )}

          {/* Per review type */}
          {summary.per_review_type && Object.keys(summary.per_review_type).length > 0 && (
            <div className="bg-surface border border-border rounded-2xl p-5 space-y-3">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">
                คะแนนแยกตาม lens
              </h2>
              {Object.entries(summary.per_review_type).map(([type, score]) => (
                <div key={type} className="flex items-center gap-3">
                  <span className="text-sm flex-1">
                    {REVIEW_TYPE_LABEL_TH[type as ReviewType] ?? type}
                  </span>
                  <div className="flex-1 bg-background rounded-full h-2 overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: `${(Number(score) / 5) * 100}%` }}
                    />
                  </div>
                  <span className="text-sm font-bold w-10 text-right">
                    {Number(score).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <p className="text-xs text-text-secondary text-center">
            คำนวณเมื่อ {new Date(summary.computed_at).toLocaleDateString("th-TH")}
          </p>
        </div>
      )}
    </div>
  );
}
