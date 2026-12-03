/**
 * KPI topics — derived from ForeToday Core Performance 2026 Sheet.
 * Tab → team mapping:
 *   AM           → account       (Account Manager)
 *   ECPPM/LGPPM  → ad            (Performance Marketing sub-teams)
 *   AMT          → ad            (Analytics / Media Tech)
 *   CG           → creative      (Content/Graphic)
 *   SP           → sales         (Strategic Planner)
 *   SEO          → seo
 *   all-stars    → split across accounting / hr / influencer / executive
 */

export type KpiTopic =
  // Core shared
  | "churn_rate"
  | "qcs"
  | "kpi_hit_100"
  // Account / Ad revenue levers
  | "media_spending"
  | "management_fee"
  | "content_fee"
  // Analytics
  | "website_performance"
  // Creative / Content team revenue goal
  | "revenue_content_1_5m"
  // Sales / Strategic Planner
  | "non_media_quotation"
  | "total_quotation"
  | "kickoff_new_project"
  // Marketing (Weenio, team totals)
  | "marketing_leads"
  | "marketing_get_brief"
  // SEO
  | "revenue_seo_250k"
  // Influencer
  | "revenue_influencer_200k"
  | "campaign_per_quarter_30"
  // HR
  | "recruiting_rate"
  | "lead_acquisition_resume"
  | "retention_rate"
  // Accounting
  | "reconcile_income_expense"
  | "tax_penalty_cap"
  | "overdue_debt_ratio";

export type TopicDef = {
  id: KpiTopic;
  label: string;
  shortLabel?: string;
  kind: "percent" | "currency" | "number";
  defaultGoal: number;
  /** "up_good" = higher = better (e.g. revenue) · "down_good" = lower = better (e.g. churn) */
  direction: "up_good" | "down_good" | "neutral";
  accent: "deep" | "mid" | "light";
  /** Contextual note from the source Sheet */
  note?: string;
};

export const TOPICS: TopicDef[] = [
  // — Account / Performance shared —
  { id: "churn_rate", label: "Churn Rate", kind: "percent", defaultGoal: 10, direction: "down_good", accent: "deep", note: "ไม่เกิน 10%" },
  { id: "media_spending", label: "Media Spending", kind: "currency", defaultGoal: 700000, direction: "up_good", accent: "mid", note: "มาตรฐาน 700k (ECPPM 750k · LGPPM 900k)" },
  { id: "management_fee", label: "Service Fee (AM)", shortLabel: "Service Fee", kind: "currency", defaultGoal: 400000, direction: "up_good", accent: "light", note: "ค่าบริการจาก PEAK ไม่รวม Media/Outsource/Promotion · ดึงอัตโนมัติ" },
  { id: "content_fee", label: "Content Fee", kind: "currency", defaultGoal: 500000, direction: "up_good", accent: "mid" },
  { id: "qcs", label: "Quarterly Customer Satisfaction", shortLabel: "QCS", kind: "percent", defaultGoal: 100, direction: "up_good", accent: "deep" },
  { id: "kpi_hit_100", label: "KPI Hit 100% of Team Accounts", shortLabel: "KPI Hit %", kind: "percent", defaultGoal: 100, direction: "up_good", accent: "mid" },
  // — Analytics —
  { id: "website_performance", label: "All Customer Website Performance", kind: "percent", defaultGoal: 90, direction: "up_good", accent: "light" },
  // — Creative / Content —
  { id: "revenue_content_1_5m", label: "Revenue (Content) 1.5M / Q", kind: "currency", defaultGoal: 500000, direction: "up_good", accent: "mid", note: "PEAK: ใบแจ้งหนี้ประเภท Content ก่อน VAT ตามเดือนที่ออก หักใบลดหนี้ · ยอดทีม · ดึงอัตโนมัติ · Target 1.5M/Q → 500k/เดือน" },
  // — Sales / Strategic Planner —
  { id: "non_media_quotation", label: "Non-media in Quotation (THB)", kind: "currency", defaultGoal: 200000, direction: "up_good", accent: "light" },
  { id: "total_quotation", label: "Total Quotation value (THB)", kind: "currency", defaultGoal: 1000000, direction: "up_good", accent: "mid" },
  { id: "kickoff_new_project", label: "Kickoff new project", kind: "number", defaultGoal: 4, direction: "up_good", accent: "deep" },
  { id: "marketing_leads", label: "Leads (ทุกช่องทาง)", shortLabel: "Leads", kind: "number", defaultGoal: 0, direction: "up_good", accent: "mid", note: "จาก Weenio · Lead ที่สร้างในเดือน · ดึงอัตโนมัติ" },
  { id: "marketing_get_brief", label: "Get Brief (จาก Lead ของเดือน)", shortLabel: "Get Brief", kind: "number", defaultGoal: 0, direction: "up_good", accent: "deep", note: "จาก Weenio · Lead ที่สร้างในเดือนและไปถึง Get Brief · ดึงอัตโนมัติ" },
  // — SEO —
  { id: "revenue_seo_250k", label: "Revenue (SEO) 250k / month", kind: "currency", defaultGoal: 250000, direction: "up_good", accent: "mid", note: "PEAK: บิล SEO เฉลี่ยตามเดือนบริการแบบ dashboard AM · เฉพาะโปรเจกต์ที่มีแถว SEO ใน PARC 2026 · ยอดทีม · ดึงอัตโนมัติ · Q target 750k" },
  // — Influencer —
  { id: "revenue_influencer_200k", label: "Revenue (Influencer) 200k / month", kind: "currency", defaultGoal: 200000, direction: "up_good", accent: "light", note: "PEAK: บิลประเภท Influ (รวม Wannabe) เฉลี่ยตามเดือนบริการแบบ dashboard AM · เฉพาะโปรเจกต์ที่มีแถว Influ/Wannabe ใน PARC 2026 · ยอดทีม · ดึงอัตโนมัติ" },
  { id: "campaign_per_quarter_30", label: "Campaigns per Quarter", kind: "number", defaultGoal: 30, direction: "up_good", accent: "mid" },
  // — HR —
  { id: "recruiting_rate", label: "Recruiting Rate ((Observe+Recruited) / Request)", shortLabel: "Recruiting Rate", kind: "percent", defaultGoal: 80, direction: "up_good", accent: "deep" },
  { id: "lead_acquisition_resume", label: "Lead Acquisition (# Resume in Empeo)", shortLabel: "Resume acquisition", kind: "number", defaultGoal: 20, direction: "up_good", accent: "mid" },
  { id: "retention_rate", label: "Retention rate", kind: "percent", defaultGoal: 90, direction: "up_good", accent: "light" },
  // — Accounting —
  { id: "reconcile_income_expense", label: "กระทบยอดรายรับ-รายจ่าย (100%)", shortLabel: "Reconcile %", kind: "percent", defaultGoal: 100, direction: "up_good", accent: "mid" },
  { id: "tax_penalty_cap", label: "ค่าเบี้ยปรับสรรพากร (ไม่เกิน 3,000 / Q)", shortLabel: "Tax penalty", kind: "currency", defaultGoal: 3000, direction: "down_good", accent: "deep", note: "PEAK บัญชี 540204 เบี้ยปรับเงินเพิ่ม ตามเดือนที่ออกค่าใช้จ่าย · ยอดทีม · ดึงอัตโนมัติ · เพดาน ยิ่งต่ำยิ่งดี" },
  { id: "overdue_debt_ratio", label: "ยอดหนี้ค้างชำระ / รายได้ (≤ 5%)", shortLabel: "Overdue debt %", kind: "percent", defaultGoal: 5, direction: "down_good", accent: "light", note: "PEAK: ยอดค้างรับที่เลยกำหนด ณ สิ้นเดือน (ทุกปี) ÷ รายได้สะสมตั้งแต่ต้นปี (รวม VAT หักใบลดหนี้) · ยอดทีม · ดึงอัตโนมัติ" },
];

export const TOPIC_MAP: Record<KpiTopic, TopicDef> = Object.fromEntries(
  TOPICS.map((t) => [t.id, t])
) as Record<KpiTopic, TopicDef>;

export function monthKey(year: number, month1to12: number): string {
  return `${year}-${String(month1to12).padStart(2, "0")}`;
}

export function monthLabel(year: number, month1to12: number): string {
  return `${month1to12}/1/${year}`;
}

export function quarterOf(month1to12: number): 1 | 2 | 3 | 4 {
  return Math.ceil(month1to12 / 3) as 1 | 2 | 3 | 4;
}

export function quarterAccent(q: 1 | 2 | 3 | 4): string {
  if (q === 1) return "#e9f7ea";
  if (q === 2) return "#e6f3fb";
  if (q === 3) return "#ffe8db";
  return "#fde4e4";
}

export function quarterTextAccent(q: 1 | 2 | 3 | 4): string {
  if (q === 1) return "#2f7a3a";
  if (q === 2) return "#1f6aa3";
  if (q === 3) return "#c04f1f";
  return "#a33030";
}

/**
 * Default topics per team — based on the Sheet's tabs.
 * Sales → SP · Account → AM · Ad → ECPPM/LGPPM/AMT · Creative → CG
 * Accounting/HR/Influencer → from "all-stars"
 */
export function defaultTopicsForTeam(teamId: string): KpiTopic[] {
  switch (teamId) {
    case "sales":
      return ["non_media_quotation", "total_quotation", "kickoff_new_project"];
    case "account":
      return ["churn_rate", "media_spending", "management_fee"];
    case "marketing":
      return ["marketing_leads", "marketing_get_brief"];
    case "ad":
      return ["churn_rate", "media_spending", "kpi_hit_100"];
    case "creative":
      return ["revenue_content_1_5m", "qcs", "kpi_hit_100"];
    case "seo":
      return ["revenue_seo_250k", "kpi_hit_100", "qcs"];
    case "influencer":
      return ["revenue_influencer_200k", "campaign_per_quarter_30", "qcs"];
    case "accounting":
      return ["reconcile_income_expense", "tax_penalty_cap", "overdue_debt_ratio"];
    case "hr":
      return ["recruiting_rate", "lead_acquisition_resume", "retention_rate"];
    case "onboarding":
      return ["website_performance", "qcs", "kpi_hit_100"];
    case "creative_marketer":
      return ["revenue_content_1_5m", "qcs", "kpi_hit_100"];
    case "analytics":
      return ["website_performance", "kpi_hit_100", "qcs"];
    case "pm":
      return ["kpi_hit_100", "qcs", "churn_rate"];
    default:
      return ["churn_rate"];
  }
}

export function formatValue(v: number | null | undefined, kind: TopicDef["kind"]): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "";
  if (kind === "percent") return `${Number(v).toFixed(2).replace(/\.?0+$/, "")}%`;
  if (kind === "currency") return new Intl.NumberFormat("th-TH", { maximumFractionDigits: 0 }).format(v);
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(v);
}

export function parseValue(raw: string, kind: TopicDef["kind"]): number | null {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).trim().replace(/,/g, "").replace(/฿/g, "");
  if (s === "") return null;
  const cleaned = kind === "percent" ? s.replace(/%$/, "") : s;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
