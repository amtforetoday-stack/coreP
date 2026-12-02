"use client";

import { useTransition, useState } from "react";
import { addAttendanceAction } from "@/lib/actions";
import { Loader2, Plus } from "lucide-react";

type Emp = { id: number; name: string; team_id: string };

export function AddAttendanceForm({ employees }: { employees: Emp[] }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      await addAttendanceAction(fd);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
      (e.target as HTMLFormElement).reset();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-wrap gap-3 items-end">
      <div className="flex-1 min-w-[180px]">
        <label className="block text-xs font-medium mb-1" style={{ color: "#64748b" }}>
          พนักงาน
        </label>
        <select
          name="employee_id"
          required
          className="w-full rounded-xl px-3 py-2.5 text-sm"
          style={{ border: "1.5px solid #e2e8f0", background: "#f8fafc", color: "#0f172a" }}
        >
          <option value="">เลือกพนักงาน</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name} ({e.team_id})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1" style={{ color: "#64748b" }}>
          ประเภท
        </label>
        <select
          name="type"
          required
          className="rounded-xl px-3 py-2.5 text-sm"
          style={{ border: "1.5px solid #e2e8f0", background: "#f8fafc", color: "#0f172a" }}
        >
          <option value="late">มาสาย (-5)</option>
          <option value="absent">ขาดงาน (-10)</option>
          <option value="wfh_violation">ผิดเงื่อนไข WFH (-5)</option>
          <option value="warning">ใบเตือน (-20)</option>
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1" style={{ color: "#64748b" }}>
          วันที่
        </label>
        <input
          name="record_date"
          type="date"
          required
          defaultValue={new Date().toISOString().slice(0, 10)}
          className="rounded-xl px-3 py-2.5 text-sm"
          style={{ border: "1.5px solid #e2e8f0", background: "#f8fafc", color: "#0f172a" }}
        />
      </div>

      <div className="flex-1 min-w-[140px]">
        <label className="block text-xs font-medium mb-1" style={{ color: "#64748b" }}>
          หมายเหตุ
        </label>
        <input
          name="notes"
          type="text"
          placeholder="รายละเอียด..."
          className="w-full rounded-xl px-3 py-2.5 text-sm"
          style={{ border: "1.5px solid #e2e8f0", background: "#f8fafc", color: "#0f172a" }}
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
        style={{
          background: done
            ? "#10b981"
            : pending
            ? "#cbd5e1"
            : "linear-gradient(135deg,#ff582d,#fe6d00)",
          cursor: pending ? "not-allowed" : "pointer",
        }}
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : done ? (
          "✓ บันทึกแล้ว"
        ) : (
          <>
            <Plus className="h-4 w-4" />
            <span>เพิ่ม</span>
          </>
        )}
      </button>
    </form>
  );
}
