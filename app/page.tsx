import Link from "next/link";
import { TEAMS, accentHex, formatMetric } from "@/lib/teams";
import { getAllLatestReports, isoMonday } from "@/lib/db";
import { deriveAlerts, freshness, heroMetric } from "@/lib/insights";
import { formatWeek } from "@/lib/utils";
import { Badge, Card, CardSubtle, CardTitle, SectionHeading, StatTile } from "@/components/ui";
import { TeamBars } from "@/components/charts";
import * as Icons from "lucide-react";
import { AlertCircle, AlertTriangle, ArrowUpRight, Clock, Shield } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Suspense } from "react";
import { getViewer } from "@/lib/demo";
import { getSql } from "@/lib/pg";
import { ClevelSummary } from "@/components/clevel-summary";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const latest = await getAllLatestReports();
  const alerts = deriveAlerts(latest);
  const currentWeek = isoMonday();
  // C-Level summary: same audience as /clevel-performance (admin or C-Level)
  const viewer = await getViewer();
  const [me] = viewer?.employeeId ? await getSql()<{ c: boolean }[]>`SELECT COALESCE(is_c_level, false) AS c FROM employees WHERE id = ${viewer.employeeId}` : [];
  const showClevel = viewer?.role === "admin" || !!me?.c;

  const teamsReporting = Object.keys(latest).length;
  const totalPipeline = Number(latest["sales"]?.data["pipeline_value"] ?? 0);
  const arAt30 = Number(latest["accounting"]?.data["ar_over_30"] ?? 0);
  const openOnboardings = Number(latest["onboarding"]?.data["active_onboardings"] ?? 0);

  const reportingBars = TEAMS.map((t) => ({
    name: t.name.split(" ")[0],
    value: latest[t.id] ? 1 : 0,
    fill: latest[t.id] ? accentHex(t.accent) : "#eaeaea",
  }));

  return (
    <div className="relative">
      <section className="relative overflow-hidden border-b border-border" style={{background: "linear-gradient(135deg, #fff7f4 0%, #fff9f5 40%, #fffdf8 100%)"}}>
        {/* Decorative blobs */}
        <div className="pointer-events-none absolute -top-20 -right-20 h-80 w-80 rounded-full opacity-20" style={{background: "radial-gradient(circle, #ff582d 0%, transparent 70%)"}} />
        <div className="pointer-events-none absolute -bottom-10 left-1/3 h-60 w-60 rounded-full opacity-10" style={{background: "radial-gradient(circle, #ffab24 0%, transparent 70%)"}} />
        {/* Grid overlay */}
        <div className="absolute inset-0 ft-grid-bg opacity-60" />

        <div className="relative mx-auto max-w-7xl px-6 py-10 md:py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em]" style={{background: "rgba(254,109,0,0.1)", color: "#c85200"}}>
                <span className="h-1.5 w-1.5 rounded-full bg-[#fe6d00] pulse-dot" />
                CLVL · Command View
              </span>
              <h1 className="mt-3 text-3xl md:text-4xl font-semibold tracking-tight">
                Performance across <span className="ft-gradient-text">9 teams</span>,<br className="hidden md:block" /> one glance.
              </h1>
              <p className="mt-2.5 max-w-xl text-sm md:text-base text-muted">
                สรุปตัวเลขรายสัปดาห์ทุกทีม พร้อม Red Flag และคำถามที่ควรถามในมีตติ้ง
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="brand">
                <Clock className="h-3 w-3" /> Week of {formatWeek(currentWeek)}
              </Badge>
              <Link
                href="/input"
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-white shadow-md transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5"
                style={{background: "linear-gradient(135deg, #ff582d 0%, #fe6d00 100%)"}}
              >
                Log this week
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile
              label="Teams reporting"
              value={`${teamsReporting} / ${TEAMS.length}`}
              hint={teamsReporting === TEAMS.length ? "All teams logged this week" : "Some teams pending"}
              tone={teamsReporting === TEAMS.length ? "success" : "warning"}
            />
            <StatTile
              label="Pipeline value"
              value={formatMetric(totalPipeline, "currency")}
              hint="Sales — in hand"
              tone="brand"
            />
            <StatTile
              label="AR > 30 days"
              value={formatMetric(arAt30, "currency")}
              hint="Accounting — overdue"
              tone={arAt30 > 500_000 ? "danger" : arAt30 > 0 ? "warning" : "success"}
            />
            <StatTile
              label="Active onboardings"
              value={formatMetric(openOnboardings, "number")}
              hint="Kickoff → Go-live"
            />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-10 space-y-10">
        {showClevel && (
          <Suspense fallback={<div className="ft-card p-6 text-sm text-muted">กำลังคำนวณสรุป C-Level…</div>}>
            <ClevelSummary year={new Date().getFullYear()} />
          </Suspense>
        )}
        <section>
          <SectionHeading
            eyebrow="Red Flag Radar"
            title="คำถามที่ CLVL ควรถามสัปดาห์นี้"
            subtitle="Alerts จากตัวเลขล่าสุดของทุกทีม"
          />
          <div className="mt-5">
            {alerts.length === 0 ? (
              <Card className="flex items-center gap-3 border-dashed">
                <Shield className="h-5 w-5 text-emerald-500" />
                <div>
                  <CardTitle>All clear</CardTitle>
                  <CardSubtle>ยังไม่มีสัญญาณแดงจากทีมไหนในสัปดาห์นี้</CardSubtle>
                </div>
              </Card>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {alerts.map((a, i) => (
                  <Link
                    key={i}
                    href={`/teams/${a.teamId}`}
                    className="ft-card ft-card-interactive flex items-start gap-3 p-5"
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        a.level === "danger"
                          ? "bg-rose-50 text-rose-600"
                          : "bg-amber-50 text-amber-600"
                      }`}
                    >
                      {a.level === "danger" ? (
                        <AlertCircle className="h-4 w-4" />
                      ) : (
                        <AlertTriangle className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <CardTitle className="truncate">{a.title}</CardTitle>
                      </div>
                      {a.detail && <CardSubtle className="mt-1">{a.detail}</CardSubtle>}
                      <div className="mt-2">
                        <Badge tone={a.level === "danger" ? "danger" : "warning"}>
                          {a.teamName}
                        </Badge>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        <section>
          <SectionHeading
            eyebrow="Teams"
            title="ภาพรวมรายทีม"
            subtitle="คลิกที่การ์ดเพื่อลงลึกดู trend รายสัปดาห์ + คำถาม CLVL"
          />
          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {TEAMS.map((team) => {
              const snap = latest[team.id];
              const iconMap = Icons as unknown as Record<string, LucideIcon>;
              const Icon: LucideIcon = iconMap[team.icon] ?? Icons.Briefcase;
              const hero = heroMetric(team);
              const heroValue = hero && snap ? snap.data[hero.id] : undefined;
              const fresh = snap ? freshness(snap.weekStart) : null;
              const color = accentHex(team.accent);

              return (
                <Link
                  key={team.id}
                  href={`/teams/${team.id}`}
                  className="ft-card ft-card-interactive relative overflow-hidden p-5"
                >
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-[0.08]"
                    style={{ background: color }}
                  />
                  <div className="flex items-start gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-[0_8px_20px_-12px_rgba(0,0,0,0.25)]"
                      style={{ background: color }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="truncate">{team.name}</CardTitle>
                      <CardSubtle className="truncate">{team.tagline}</CardSubtle>
                    </div>
                    {fresh ? (
                      <Badge tone={fresh.tone}>{fresh.label}</Badge>
                    ) : (
                      <Badge tone="muted">No data</Badge>
                    )}
                  </div>

                  <div className="mt-5 flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-muted-soft">
                        {hero?.label ?? "Hero metric"}
                      </p>
                      <p className="mt-0.5 text-2xl font-medium tracking-tight">
                        {hero ? formatMetric(heroValue as string | number | null | undefined, hero.kind) : "—"}
                      </p>
                    </div>
                    <span className="text-xs text-muted">
                      {snap ? formatWeek(snap.weekStart) : "ยังไม่มีข้อมูล"}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <section>
          <SectionHeading
            eyebrow="Reporting compliance"
            title="ทีมไหนส่งตัวเลขแล้วบ้างสัปดาห์นี้?"
          />
          <Card className="mt-5">
            <TeamBars data={reportingBars} />
            <div className="mt-4 flex flex-wrap gap-2">
              {TEAMS.map((t) => (
                <Badge key={t.id} tone={latest[t.id] ? "success" : "muted"}>
                  {t.name}
                </Badge>
              ))}
            </div>
          </Card>
        </section>
      </div>
    </div>
  );
}
