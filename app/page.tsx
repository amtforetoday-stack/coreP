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
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  // The CLVL dashboard is for managers; everyone else starts at My Performance.
  const session = await getSession();
  if (!session || session.role === "employee") redirect("/my-performance");

  const latest = await getAllLatestReports();
  const alerts = deriveAlerts(latest);
  const currentWeek = isoMonday();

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
      <section className="ft-grid-bg border-b border-border">
        <div className="mx-auto max-w-7xl px-6 py-10 md:py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-ft-mid">
                CLVL · Command View
              </p>
              <h1 className="mt-2 text-3xl md:text-4xl font-medium tracking-tight">
                Performance across <span className="ft-gradient-text font-semibold">{TEAMS.length} teams</span>, one glance.
              </h1>
              <p className="mt-2 max-w-2xl text-sm md:text-base text-muted">
                สรุปตัวเลขรายสัปดาห์ทุกทีม พร้อม Red Flag และคำถามที่ CLVL ควรถามในมีตติ้ง —
                A Better Tomorrow Starts Today.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="brand">
                <Clock className="h-3 w-3" /> Week of {formatWeek(currentWeek)}
              </Badge>
              <Link
                href="/input"
                className="ft-focus inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-sm font-medium hover:border-border-strong"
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
