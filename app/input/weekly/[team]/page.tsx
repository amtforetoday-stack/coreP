import { requireSeeOthers } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { accentHex, getTeam, TEAMS } from "@/lib/teams";
import { getLatestReport, getReport, isoMonday } from "@/lib/db";
import { formatWeek } from "@/lib/utils";
import { submitReport } from "@/lib/actions";
import { Badge, Button } from "@/components/ui";
import { InputSheet } from "@/components/input-sheet";
import * as Icons from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, Save } from "lucide-react";

export function generateStaticParams() {
  return TEAMS.map((t) => ({ team: t.id }));
}

export default async function InputFormPage({
  params,
  searchParams,
}: {
  params: Promise<{ team: string }>;
  searchParams: Promise<{ week?: string }>;
}) {
  await requireSeeOthers();
  const { team: teamId } = await params;
  const { week } = await searchParams;
  const team = getTeam(teamId);
  if (!team) return notFound();

  const targetWeek = week ? isoMonday(week) : isoMonday();
  const thisWeekReport = await getReport(teamId, targetWeek);
  const latestReport = await getLatestReport(teamId);
  const existing = thisWeekReport ?? latestReport?.data ?? {};
  const reportForThisWeek = thisWeekReport !== null;

  const iconMap = Icons as unknown as Record<string, LucideIcon>;
  const Icon: LucideIcon = iconMap[team.icon] ?? Icons.Briefcase;
  const color = accentHex(team.accent);
  const submit = submitReport.bind(null, team.id);

  return (
    <div>
      {/* Hero */}
      <section className="relative border-b border-border overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.07]"
          style={{
            background: `radial-gradient(600px circle at 20% 0%, ${color} 0%, transparent 60%)`,
          }}
        />
        <div className="relative mx-auto max-w-7xl px-6 py-8">
          <Link href="/input" className="inline-flex items-center gap-1 text-xs text-muted hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> Input hub
          </Link>
          <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div
                className="flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-[0_14px_30px_-16px_rgba(0,0,0,0.35)]"
                style={{ background: color }}
              >
                <Icon className="h-7 w-7" />
              </div>
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-ft-mid">
                  Weekly report · {team.thaiName}
                </p>
                <h1 className="mt-1 text-3xl font-medium tracking-tight">{team.name}</h1>
                <p className="mt-1 text-sm text-muted">{team.tagline}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {reportForThisWeek ? (
                <Badge tone="success">Already submitted — editing</Badge>
              ) : (
                <Badge tone="brand">New entry</Badge>
              )}
              <Badge tone="muted">Week of {formatWeek(targetWeek)}</Badge>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8">
        <form action={submit} className="space-y-5">
          {/* Meta bar — sheet-like toolbar */}
          <div className="flex flex-wrap items-end gap-4 rounded-xl border border-border bg-white px-4 py-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted">Week start</span>
              <input
                type="date"
                name="week_start"
                defaultValue={targetWeek}
                className="ft-focus rounded-md border border-border bg-white px-2 py-1.5 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted">Reporter</span>
              <input
                name="author"
                placeholder="e.g. Gun (AM)"
                className="ft-focus rounded-md border border-border bg-white px-2 py-1.5 text-sm min-w-[200px]"
              />
            </label>
            <div className="ml-auto flex items-center gap-2 text-xs text-muted">
              <span className="h-2 w-2 rounded-full ft-gradient" />
              กรอกเหมือน Google Sheet — Tab เพื่อข้ามช่อง, Enter เพื่อเลื่อนลง
            </div>
          </div>

          {/* Sheet-style grid */}
          <InputSheet team={team} accent={color} existing={existing} />

          <div className="flex flex-wrap items-center justify-end gap-3 rounded-xl border border-border bg-white px-4 py-3">
            <Link href={`/teams/${team.id}`} className="text-sm text-muted hover:text-foreground">
              Cancel
            </Link>
            <Button type="submit">
              <Save className="h-4 w-4" /> Save weekly report
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
