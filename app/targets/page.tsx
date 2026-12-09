import { requireSeeOthers } from "@/lib/auth";
import Link from "next/link";
import { loadTeamTargets } from "@/lib/db";
import { Badge, SectionHeading } from "@/components/ui";
import { TeamTargetsGrid } from "@/components/team-targets-grid";
import { CalendarDays, PencilLine, Target } from "lucide-react";
import { TEAMS } from "@/lib/teams";
import { defaultTopicsForTeam } from "@/lib/kpi";

export const dynamic = "force-dynamic";

export default async function TargetsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  await requireSeeOthers();
  const { year: yearRaw } = await searchParams;
  const year = yearRaw ? Number(yearRaw) : new Date().getFullYear();
  const values = await loadTeamTargets();
  const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const totalRows = TEAMS.reduce((s, t) => s + defaultTopicsForTeam(t.id).length, 0);

  return (
    <div>
      <section className="relative border-b border-border overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.07]"
          style={{ background: "radial-gradient(800px circle at 20% 0%, #ff582d 0%, transparent 60%)" }}
        />
        <div className="relative mx-auto max-w-[1800px] px-6 py-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl ft-gradient text-white shadow-[0_14px_30px_-16px_rgba(0,0,0,0.35)]">
                <Target className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-ft-mid">
                  Executive view · Team Targets
                </p>
                <h1 className="mt-1 text-3xl font-medium tracking-tight">
                  ตั้งเป้าหมายรายเดือน <span className="ft-gradient-text font-semibold">per ทีม × topic</span>
                </h1>
                <p className="mt-1 text-sm text-muted">
                  เฉพาะผู้บริหารกรอก · Auto-save · ตัวเลขที่ตั้งจะใช้เปรียบเทียบผลของทั้งทีมกับ Actual บน Dashboard
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="brand">
                <CalendarDays className="h-3 w-3" /> Year {year}
              </Badge>
              <Link
                href="/input"
                className="ft-focus inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-sm font-medium hover:border-border-strong"
              >
                <PencilLine className="h-3.5 w-3.5" /> Actuals (per person)
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1800px] px-6 py-8 space-y-6">
        <SectionHeading
          eyebrow="Grid"
          title={`${TEAMS.length} ทีม · ${totalRows} rows · Year ${year}`}
          subtitle="ไม่มีรายชื่อพนักงาน · ตั้งเป้าภาพรวมทั้งทีมต่อ topic"
        />
        <TeamTargetsGrid values={values} year={year} months={months} />
      </div>
    </div>
  );
}
