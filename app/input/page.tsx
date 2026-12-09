import { requireSeeOthers } from "@/lib/auth";
import Link from "next/link";
import { listEmployees, loadActuals, loadTargets } from "@/lib/db";
import { Badge, SectionHeading } from "@/components/ui";
import { KpiGrid } from "@/components/kpi-grid";
import { CalendarDays, Paperclip, Target, Sheet } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function InputGridPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  await requireSeeOthers();
  const { year: yearRaw } = await searchParams;
  const year = yearRaw ? Number(yearRaw) : new Date().getFullYear();
  const employees = await listEmployees({ activeOnly: true });
  const actuals = await loadActuals();
  const targets = await loadTargets();
  const supervisorMap: Record<number, string> = {};
  for (const e of employees) supervisorMap[e.id] = e.name;

  const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  return (
    <div>
      <section className="ft-grid-bg border-b border-border">
        <div className="mx-auto max-w-[1800px] px-6 py-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-ft-mid">
                Monthly KPI · Actuals
              </p>
              <h1 className="mt-2 text-3xl font-medium tracking-tight">
                <span className="ft-gradient-text font-semibold">กรอกตัวเลขจริง</span> รายเดือน
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-muted">
                ดูอย่างเดียว · ตัวเลขที่กรอกเองต้องบันทึกที่หน้า “บันทึก KPI + หลักฐาน” พร้อมแนบรูป ไฟล์ หรือลิงก์ · หัวข้อที่ดึงอัตโนมัติจะอัปเดตทุกคืน
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="brand">
                <CalendarDays className="h-3 w-3" /> Year {year}
              </Badge>
              <Link
                href="/kpi-entry"
                className="ft-focus inline-flex items-center gap-1.5 rounded-full ft-gradient px-4 py-2 text-sm font-medium text-white"
              >
                <Paperclip className="h-3.5 w-3.5" /> บันทึก KPI + หลักฐาน
              </Link>
              <Link
                href="/targets"
                className="ft-focus inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-sm font-medium hover:border-border-strong"
              >
                <Target className="h-3.5 w-3.5" /> Targets
              </Link>
              <Link
                href="/input/weekly"
                className="ft-focus inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-sm font-medium hover:border-border-strong"
              >
                <Sheet className="h-3.5 w-3.5" /> Weekly team
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1800px] px-6 py-8 space-y-6">
        <SectionHeading
          eyebrow="Grid"
          title={`${employees.length} พนักงาน · แสดงผลรายเดือน (Year ${year})`}
          subtitle="ดูอย่างเดียว · แก้ตัวเลขที่หน้า บันทึก KPI + หลักฐาน"
        />
        <KpiGrid
          mode="actual"
          employees={employees}
          supervisorMap={supervisorMap}
          values={actuals}
          targets={targets}
          year={year}
          months={months}
        />
      </div>
    </div>
  );
}
