import { getSession } from "@/lib/auth";
import { listAttendance, calcAttendanceScore } from "@/lib/db";
import { getSql } from "@/lib/pg";
import { redirect } from "next/navigation";
import { CalendarCheck, AlertTriangle, Clock, Ban, Shield } from "lucide-react";
import { AddAttendanceForm } from "./attendance-form";

const TYPE_META: Record<
  string,
  { label: string; icon: React.ElementType; color: string; deduction: number }
> = {
  late: { label: "มาสาย", icon: Clock, color: "#f59e0b", deduction: 5 },
  absent: { label: "ขาดงาน", icon: Ban, color: "#ef4444", deduction: 10 },
  wfh_violation: {
    label: "ผิดเงื่อนไข WFH",
    icon: AlertTriangle,
    color: "#f59e0b",
    deduction: 5,
  },
  warning: {
    label: "ใบเตือน",
    icon: Shield,
    color: "#ef4444",
    deduction: 20,
  },
};

export default async function AttendancePage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const empId = session.employeeId;

  const records = empId ? await listAttendance(empId) : [];
  const score = empId ? await calcAttendanceScore(empId) : 100;
  const isAdmin = session.role === "admin" || session.role === "executive";

  // For admin: get all employees list
  const allEmps = isAdmin
    ? await getSql()<{ id: number; name: string; team_id: string }[]>`
        SELECT id::int, name, team_id FROM employees WHERE active = 1 ORDER BY name
      `
    : [];

  const scoreColor = (s: number) => {
    if (s >= 90) return "#10b981";
    if (s >= 80) return "#3b82f6";
    if (s >= 70) return "#f59e0b";
    return "#ef4444";
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <div
          className="flex items-center gap-2 text-sm mb-2"
          style={{ color: "#94a3b8" }}
        >
          <CalendarCheck className="h-4 w-4" />
          <span>Performance</span>
        </div>
        <h1
          className="text-2xl font-bold"
          style={{ color: "#0f172a", letterSpacing: "-0.02em" }}
        >
          Attendance
        </h1>
        <p className="text-sm mt-1" style={{ color: "#64748b" }}>
          การเข้างาน ตรงเวลา และการปฏิบัติตามเงื่อนไข (10% ของคะแนนรวม)
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        {/* Score card */}
        <div
          className="rounded-2xl p-6 col-span-1"
          style={{ background: "#0f172a", border: "1px solid #1e293b" }}
        >
          <p className="text-xs mb-2" style={{ color: "#64748b" }}>
            Attendance Score
          </p>
          <p
            className="text-5xl font-bold mb-1"
            style={{ color: scoreColor(score) }}
          >
            {score}
          </p>
          <p className="text-sm" style={{ color: "#64748b" }}>
            /100 · weight 10%
          </p>
          <div
            className="mt-4 h-1.5 rounded-full overflow-hidden"
            style={{ background: "#1e293b" }}
          >
            <div
              className="h-full rounded-full"
              style={{ width: `${score}%`, background: scoreColor(score) }}
            />
          </div>
        </div>

        {/* Deduction breakdown */}
        {Object.entries(TYPE_META).map(([type, meta]) => {
          const count = records.filter((r) => r.type === type).length;
          const total = count * meta.deduction;
          const Icon = meta.icon;
          return (
            <div
              key={type}
              className="rounded-2xl p-5"
              style={{ background: "#fff", border: "1px solid #e2e8f0" }}
            >
              <div
                className="h-8 w-8 rounded-lg flex items-center justify-center mb-3"
                style={{
                  background: `color-mix(in srgb, ${meta.color} 12%, transparent)`,
                }}
              >
                <Icon className="h-4 w-4" style={{ color: meta.color }} />
              </div>
              <p className="text-xs mb-1" style={{ color: "#64748b" }}>
                {meta.label}
              </p>
              <p
                className="text-2xl font-bold"
                style={{ color: count > 0 ? meta.color : "#cbd5e1" }}
              >
                {count}
              </p>
              {count > 0 && (
                <p className="text-xs mt-0.5" style={{ color: "#94a3b8" }}>
                  -{total} คะแนน
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Add record (admin only) */}
      {isAdmin && (
        <div
          className="rounded-2xl p-6 mb-6"
          style={{ background: "#fff", border: "1px solid #e2e8f0" }}
        >
          <h3
            className="text-sm font-semibold mb-4"
            style={{ color: "#0f172a" }}
          >
            เพิ่มบันทึก Attendance
          </h3>
          <AddAttendanceForm employees={allEmps} />
        </div>
      )}

      {/* Records table */}
      <div
        className="rounded-2xl overflow-hidden"
        style={{ border: "1px solid #e2e8f0" }}
      >
        <div
          className="px-5 py-4 flex items-center justify-between"
          style={{ borderBottom: "1px solid #f1f5f9", background: "#fff" }}
        >
          <h3 className="text-sm font-semibold" style={{ color: "#0f172a" }}>
            ประวัติ ({records.length} รายการ)
          </h3>
        </div>

        {records.length === 0 ? (
          <div
            className="px-5 py-12 text-center"
            style={{ background: "#fff" }}
          >
            <CalendarCheck
              className="h-10 w-10 mx-auto mb-3"
              style={{ color: "#e2e8f0" }}
            />
            <p className="text-sm" style={{ color: "#94a3b8" }}>
              ไม่มีบันทึก — ยอดเยี่ยม!
            </p>
          </div>
        ) : (
          <div>
            {records.map((r, i) => {
              const meta = TYPE_META[r.type];
              const Icon = meta?.icon ?? CalendarCheck;
              return (
                <div
                  key={r.id}
                  className="flex items-center gap-4 px-5 py-3.5"
                  style={{
                    borderTop: i > 0 ? "1px solid #f8fafc" : "none",
                    background: "#fff",
                  }}
                >
                  <div
                    className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
                    style={{
                      background: `color-mix(in srgb, ${meta?.color ?? "#94a3b8"} 12%, transparent)`,
                    }}
                  >
                    <Icon
                      className="h-4 w-4"
                      style={{ color: meta?.color ?? "#94a3b8" }}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p
                      className="text-sm font-medium"
                      style={{ color: "#0f172a" }}
                    >
                      {meta?.label ?? r.type}
                    </p>
                    {r.notes && (
                      <p
                        className="text-xs truncate"
                        style={{ color: "#94a3b8" }}
                      >
                        {r.notes}
                      </p>
                    )}
                  </div>
                  <div className="text-sm" style={{ color: "#64748b" }}>
                    {r.record_date}
                  </div>
                  <div
                    className="text-sm font-semibold"
                    style={{ color: "#ef4444" }}
                  >
                    -{r.deduction}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
