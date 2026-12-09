import { requireSeeOthers } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { accentHex, allMetrics, formatMetric, getTeam, probingQuestions, TEAMS } from "@/lib/teams";
import { getLatestReport, getTeamHistory } from "@/lib/db";
import { freshness } from "@/lib/insights";
import { formatWeek } from "@/lib/utils";
import { Badge, Card, CardSubtle, CardTitle, SectionHeading, StatTile } from "@/components/ui";
import { SparkArea, TrendLine } from "@/components/charts";
import * as Icons from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, HelpCircle, PencilLine, Sparkles } from "lucide-react";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return TEAMS.map((t) => ({ team: t.id }));
}

export default async function TeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ team: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  await requireSeeOthers();
  const { team: teamId } = await params;
  const { saved } = await searchParams;
  const team = getTeam(teamId);
  if (!team) return notFound();

  const latest = await getLatestReport(teamId);
  const history = await getTeamHistory(teamId, 12);
  const iconMap = Icons as unknown as Record<string, LucideIcon>;
  const Icon: LucideIcon = iconMap[team.icon] ?? Icons.Briefcase;
  const color = accentHex(team.accent);
  const fresh = latest ? freshness(latest.weekStart) : null;

  const metrics = allMetrics(team);
  const numericMetrics = metrics.filter((m) => m.kind !== "text");
  const textMetrics = metrics.filter((m) => m.kind === "text");
  const questions = probingQuestions(team);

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
        <div className="relative mx-auto max-w-7xl px-6 py-10">
          <Link href="/teams" className="inline-flex items-center gap-1 text-xs text-muted hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> All teams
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
                  {team.thaiName}
                </p>
                <h1 className="mt-1 text-3xl font-medium tracking-tight">{team.name}</h1>
                <p className="mt-1 text-sm text-muted">{team.tagline}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {fresh && <Badge tone={fresh.tone}>{fresh.label}</Badge>}
              {latest && <Badge tone="muted">Week of {formatWeek(latest.weekStart)}</Badge>}
              <Link
                href={`/input/weekly/${team.id}`}
                className="ft-focus inline-flex items-center gap-1.5 rounded-full ft-gradient px-4 py-2 text-sm font-medium text-white shadow-[0_6px_20px_-8px_rgba(255,88,45,0.6)]"
              >
                <PencilLine className="h-3.5 w-3.5" />
                Update this week
              </Link>
            </div>
          </div>

          {saved && (
            <div className="mt-6 flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              <Sparkles className="h-4 w-4" /> บันทึกเรียบร้อย — ตัวเลขอัปเดตใน dashboard แล้ว
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-10 px-6 py-10">
        {/* Metrics grid with sparks */}
        <section>
          <SectionHeading eyebrow="This week" title="ตัวเลขสำคัญ" subtitle="Hover กราฟเพื่อดูค่าย้อนหลัง" />
          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {numericMetrics.map((m) => {
              const val = latest?.data[m.id];
              const spark = history.map((h) => ({
                x: h.weekStart,
                y: toNumber(h.data[m.id]),
              }));
              const tone =
                m.hero ? "brand" :
                m.direction === "down_good" && typeof val === "number" && val > 0 ? "warning" :
                "default";
              return (
                <div key={m.id} className="ft-card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                        {m.label}
                      </p>
                      <p className="mt-1.5 text-2xl font-medium tracking-tight">
                        {formatMetric(val as string | number | null | undefined, m.kind)}
                      </p>
                      {m.hint && <p className="mt-1 text-xs text-muted-soft">{m.hint}</p>}
                    </div>
                    {m.hero && <Badge tone="brand">Hero</Badge>}
                    {tone === "warning" && !m.hero && <Badge tone="warning">Watch</Badge>}
                  </div>
                  {spark.length > 1 && (
                    <div className="mt-3">
                      <SparkArea data={spark} color={color} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Trend charts — top 3 numeric */}
        {numericMetrics.slice(0, 3).length > 0 && history.length > 1 && (
          <section>
            <SectionHeading eyebrow="Trend" title="กราฟย้อนหลัง 12 สัปดาห์" />
            <div className="mt-5 grid gap-4 lg:grid-cols-3">
              {numericMetrics.slice(0, 3).map((m) => (
                <Card key={m.id}>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle>{m.label}</CardTitle>
                      {m.hint && <CardSubtle>{m.hint}</CardSubtle>}
                    </div>
                    <Badge tone="muted">{m.kind}</Badge>
                  </div>
                  <div className="mt-3">
                    <TrendLine
                      data={history.map((h) => ({ week: formatWeek(h.weekStart), value: toNumber(h.data[m.id]) }))}
                      color={color}
                      label={m.label}
                    />
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* Notes / commentary */}
        {textMetrics.length > 0 && (
          <section>
            <SectionHeading eyebrow="Commentary" title="บันทึกจากทีม" />
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              {textMetrics.map((m) => {
                const val = latest?.data[m.id];
                return (
                  <Card key={m.id}>
                    <CardTitle>{m.label}</CardTitle>
                    {m.hint && <CardSubtle className="mt-0.5">{m.hint}</CardSubtle>}
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                      {val ? String(val) : <span className="text-muted-soft">— ยังไม่มีข้อความ —</span>}
                    </p>
                  </Card>
                );
              })}
            </div>
          </section>
        )}

        {/* Probing questions */}
        <section>
          <SectionHeading
            eyebrow="CLVL probing questions"
            title="คำถามที่ CLVL จะถามในที่ประชุม"
            subtitle="ทีมควรเตรียมคำตอบก่อนเข้ามีตติ้ง"
          />
          <Card className="mt-5">
            <ul className="divide-y divide-border">
              {questions.map((q, i) => (
                <li key={i} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <span
                    className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                    style={{ background: color }}
                  >
                    {i + 1}
                  </span>
                  <p className="text-sm leading-relaxed text-foreground/90">{q}</p>
                  <HelpCircle className="ml-auto h-4 w-4 shrink-0 text-muted-soft" />
                </li>
              ))}
            </ul>
          </Card>
        </section>

        {!latest && (
          <section>
            <Card className="border-dashed text-center">
              <p className="text-sm text-muted">ยังไม่มีข้อมูลสำหรับทีมนี้</p>
              <Link
                href={`/input/weekly/${team.id}`}
                className="mt-3 inline-flex items-center gap-1.5 rounded-full ft-gradient px-4 py-2 text-sm font-medium text-white"
              >
                <PencilLine className="h-3.5 w-3.5" /> กรอกข้อมูลรอบแรก
              </Link>
            </Card>
          </section>
        )}

        {latest && (
          <section>
            <StatTile
              label="Last updated"
              value={formatWeek(latest.weekStart)}
              hint={latest.author ? `by ${latest.author}` : undefined}
            />
          </section>
        )}
      </div>
    </div>
  );
}

function toNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}
