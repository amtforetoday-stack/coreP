import { requireSeeOthers } from "@/lib/auth";
import Link from "next/link";
import { TEAMS, accentHex, formatMetric } from "@/lib/teams";
import { getAllLatestReports } from "@/lib/db";
import { freshness, heroMetric } from "@/lib/insights";
import { formatWeek } from "@/lib/utils";
import { Badge, Card, CardSubtle, CardTitle, SectionHeading } from "@/components/ui";
import * as Icons from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function TeamsIndex() {
  await requireSeeOthers();
  const latest = await getAllLatestReports();
  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <SectionHeading
        eyebrow="Teams"
        title="All teams"
        subtitle="เลือกทีมเพื่อดูตัวเลขย้อนหลัง คำถาม CLVL และ input form"
      />
      <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {TEAMS.map((team) => {
          const snap = latest[team.id];
          const iconMap = Icons as unknown as Record<string, LucideIcon>;
          const Icon: LucideIcon = iconMap[team.icon] ?? Icons.Briefcase;
          const hero = heroMetric(team);
          const heroValue = hero && snap ? snap.data[hero.id] : undefined;
          const fresh = snap ? freshness(snap.weekStart) : null;
          const color = accentHex(team.accent);
          return (
            <Card key={team.id} interactive className="relative overflow-hidden">
              <Link href={`/teams/${team.id}`} className="absolute inset-0" aria-label={`View ${team.name}`} />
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
                  <CardSubtle className="truncate">{team.thaiName} · {team.tagline}</CardSubtle>
                </div>
                {fresh ? <Badge tone={fresh.tone}>{fresh.label}</Badge> : <Badge tone="muted">No data</Badge>}
              </div>
              <div className="relative mt-5 flex items-end justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-muted-soft">{hero?.label ?? "Hero"}</p>
                  <p className="mt-0.5 text-2xl font-medium tracking-tight">
                    {hero ? formatMetric(heroValue as string | number | null | undefined, hero.kind) : "—"}
                  </p>
                </div>
                <div className="flex items-center gap-1 text-xs text-muted">
                  {snap ? formatWeek(snap.weekStart) : "ไม่มีข้อมูล"}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
