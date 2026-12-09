import { requireSeeOthers } from "@/lib/auth";
import Link from "next/link";
import { TEAMS, accentHex, allMetrics } from "@/lib/teams";
import { getAllLatestReports, isoMonday } from "@/lib/db";
import { freshness } from "@/lib/insights";
import { formatWeek } from "@/lib/utils";
import { Badge, Card, CardSubtle, CardTitle, SectionHeading } from "@/components/ui";
import * as Icons from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, PencilLine, Grid3X3 } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function WeeklyHub() {
  await requireSeeOthers();
  const latest = await getAllLatestReports();
  const currentWeek = isoMonday();

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-ft-mid">Weekly team reports</p>
          <h1 className="mt-2 text-3xl font-medium tracking-tight">เลือกทีมของคุณ</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            รายงาน CLVL รายสัปดาห์ (ทีม × agenda × คำถาม) · สำหรับการประชุมจันทร์
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="brand">Week of {formatWeek(currentWeek)}</Badge>
          <Link
            href="/input"
            className="ft-focus inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-sm font-medium hover:border-border-strong"
          >
            <Grid3X3 className="h-3.5 w-3.5" /> Monthly KPI grid
          </Link>
        </div>
      </div>

      <SectionHeading eyebrow="Teams" title="Pick your team" className="mt-10" />

      <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {TEAMS.map((team) => {
          const snap = latest[team.id];
          const iconMap = Icons as unknown as Record<string, LucideIcon>;
          const Icon: LucideIcon = iconMap[team.icon] ?? Icons.Briefcase;
          const fresh = snap ? freshness(snap.weekStart) : null;
          const color = accentHex(team.accent);
          const submittedThisWeek = snap?.weekStart === currentWeek;

          return (
            <Card key={team.id} interactive className="relative overflow-hidden">
              <Link href={`/input/weekly/${team.id}`} className="absolute inset-0" aria-label={`Input for ${team.name}`} />
              <div
                aria-hidden
                className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-[0.08]"
                style={{ background: color }}
              />
              <div className="relative flex items-start gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                  style={{ background: color }}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <CardTitle>{team.name}</CardTitle>
                  <CardSubtle>{team.thaiName}</CardSubtle>
                </div>
                {submittedThisWeek ? (
                  <Badge tone="success">Done</Badge>
                ) : fresh ? (
                  <Badge tone={fresh.tone}>{fresh.label}</Badge>
                ) : (
                  <Badge tone="muted">New</Badge>
                )}
              </div>
              <div className="relative mt-5 flex items-center justify-between text-sm">
                <span className="text-muted">{allMetrics(team).filter((m) => m.kind !== "text").length} ตัวเลข + บันทึก</span>
                <span className="inline-flex items-center gap-1 font-medium">
                  <PencilLine className="h-3.5 w-3.5" /> Open form <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
