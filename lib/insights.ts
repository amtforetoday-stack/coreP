import { TEAMS, allMetrics, type Team, type Metric } from "./teams";
import type { ReportData } from "./db";

export type Alert = {
  teamId: string;
  teamName: string;
  level: "danger" | "warning" | "info";
  title: string;
  detail?: string;
};

/**
 * Derive red/yellow flag alerts from the latest week data.
 * Kept intentionally simple so logic is transparent to the team leads.
 */
export function deriveAlerts(latest: Record<string, { weekStart: string; data: ReportData }>): Alert[] {
  const alerts: Alert[] = [];
  for (const team of TEAMS) {
    const snap = latest[team.id];
    if (!snap) continue;
    const d = snap.data;

    switch (team.id) {
      case "accounting": {
        const ar = numeric(d["ar_over_30"]);
        if (ar !== null && ar > 0) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: ar > 500_000 ? "danger" : "warning",
            title: "AR > 30 days outstanding",
            detail: thb(ar) + " ค้างเก็บ",
          });
        }
        const runway = numeric(d["cash_runway_weeks"]);
        if (runway !== null && runway < 8) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: runway < 4 ? "danger" : "warning",
            title: `Cash runway เหลือ ${runway.toFixed(1)} สัปดาห์`,
          });
        }
        break;
      }
      case "ad": {
        const below = numeric(d["campaigns_below_kpi"]);
        if (below !== null && below > 0) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: below >= 5 ? "danger" : "warning",
            title: `${below} แคมเปญต่ำกว่า KPI`,
          });
        }
        break;
      }
      case "account": {
        const red = numeric(d["red_flag_accounts"]);
        if (red !== null && red > 0) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: red >= 3 ? "danger" : "warning",
            title: `${red} ลูกค้าเสี่ยงหลุด`,
          });
        }
        break;
      }
      case "creative": {
        const overdue = numeric(d["overdue_jobs"]);
        if (overdue !== null && overdue > 0) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: overdue >= 5 ? "danger" : "warning",
            title: `งาน Overdue ${overdue} ชิ้น`,
          });
        }
        const util = numeric(d["utilization_pct"]);
        if (util !== null && util > 95) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: "warning",
            title: `ทีม Overload (${util}% utilization)`,
          });
        }
        break;
      }
      case "onboarding": {
        const over = numeric(d["overdue_onboardings"]);
        if (over !== null && over > 0) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: over >= 3 ? "danger" : "warning",
            title: `${over} โปรเจกต์เลยกำหนด Kickoff+14 วัน`,
          });
        }
        const loss = numeric(d["projected_revenue_loss"]);
        if (loss !== null && loss > 0) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: loss > 100_000 ? "danger" : "warning",
            title: "Projected revenue loss",
            detail: thb(loss),
          });
        }
        break;
      }
      case "hr": {
        const risk = numeric(d["top_talent_at_risk"]);
        if (risk !== null && risk > 0) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: risk >= 2 ? "danger" : "warning",
            title: `${risk} top talent เสี่ยงลาออก`,
          });
        }
        break;
      }
      case "influencer": {
        const margin = numeric(d["margin_pct"]);
        if (margin !== null && margin < 30) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: margin < 20 ? "danger" : "warning",
            title: `Margin หลุดเป้า (${margin}%)`,
          });
        }
        break;
      }
      case "seo": {
        const declining = numeric(d["clients_declining"]);
        if (declining !== null && declining > 0) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: declining >= 3 ? "danger" : "warning",
            title: `${declining} ลูกค้า traffic ลดลง`,
          });
        }
        break;
      }
      case "creative_marketer": {
        const overdue = numeric(d["contents_overdue"]);
        if (overdue !== null && overdue > 0) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: overdue >= 5 ? "danger" : "warning",
            title: `คอนเทนต์ Overdue ${overdue} ชิ้น`,
          });
        }
        break;
      }
      case "analytics": {
        const issues = numeric(d["tracking_issues_open"]);
        if (issues !== null && issues > 0) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: issues >= 3 ? "danger" : "warning",
            title: `Tracking ค้าง ${issues} เคส`,
          });
        }
        break;
      }
      case "pm": {
        const delayed = numeric(d["projects_delayed"]);
        if (delayed !== null && delayed > 0) {
          alerts.push({
            teamId: team.id,
            teamName: team.name,
            level: delayed >= 3 ? "danger" : "warning",
            title: `${delayed} โปรเจกต์หลุดไทม์ไลน์`,
          });
        }
        break;
      }
    }
  }
  return alerts.sort((a, b) => score(b.level) - score(a.level));
}

function score(level: Alert["level"]): number {
  return level === "danger" ? 2 : level === "warning" ? 1 : 0;
}

function numeric(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function thb(n: number): string {
  return new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", maximumFractionDigits: 0 }).format(n);
}

/**
 * Pull the first hero metric from a team's schema for the hero card.
 */
export function heroMetric(team: Team): Metric | undefined {
  const ms = allMetrics(team);
  return ms.find((m) => m.hero) ?? ms.find((m) => m.kind !== "text");
}

export function freshness(weekStart: string): { label: string; tone: "success" | "warning" | "danger" } {
  const now = new Date();
  const d = new Date(weekStart);
  const days = Math.floor((now.getTime() - d.getTime()) / 86400_000);
  if (days <= 7) return { label: "Fresh", tone: "success" };
  if (days <= 14) return { label: "Stale", tone: "warning" };
  return { label: `${days}d old`, tone: "danger" };
}
