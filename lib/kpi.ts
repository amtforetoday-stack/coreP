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
  | "portfolio_retention"
  | "qcs"
  | "kpi_hit_100"
  // Account / Ad revenue levers
  | "media_spending"
  | "management_fee"
  | "content_fee"
  | "am_media_fee"
  | "am_social_fee"
  // Client retention (Analytics eCom / LG portfolios, Creative Marketer clients)
  | "client_retention_ecom"
  | "client_retention_lg"
  | "client_retention"
  // Count / value KPIs from the Q3–Q4 Sheet tabs
  | "organic_view_highest"
  | "creative_done"
  | "seo_content_completed"
  | "seo_quotation"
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
  | "marketing_organic_traffic"
  | "marketing_tiktok_views"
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

/**
 * How each topic's number is made and where it comes from — shown next to every KPI.
 *  period "quarter": one quarterly figure (sum or average of the 3 months) vs the quarter goal.
 *  period "month":   each month vs its goal, capped at 100%, then the quarter = average of those months.
 *  auto: computed by a nightly sync (from Apr 2026; Jan–Mar stay as entered) — not editable by hand.
 *        autoTeams limits it to those teams; other teams enter the topic by hand.
 */
export type TopicRule = {
  formula: string;
  source: string;
  period: "month" | "quarter";
  /** How 3 months roll into the quarter's actual/target shown in the table. */
  /** last = the newest month that has a number (Portfolio Retention: last closed month, not an average). */
  agg: "sum" | "avg" | "last" | "max";
  auto: boolean;
  autoTeams?: string[];
  /** An empty month means "nothing to measure" (not counted), never 0 — e.g. no one finished probation. */
  emptyIsNa?: boolean;
  /** Team figure given to every member (not the person's own work) — never rolled from the join month. */
  team?: boolean;
};

export const TOPIC_RULES: Record<KpiTopic, TopicRule> = {
  churn_rate: { formula: "โปรเจกต์ Inactive ÷ (Active + Inactive) × 100 ของเดือนที่ปิดแล้ว", source: "ทีม Ad: Dashboard PPM (PEAK) · ทีม AM: ลูกค้าในพอร์ต AM Core Perf (PEAK) อัตโนมัติ (ม.ค.–มิ.ย. ใช้ Sheet ถ้ามี) · ทีมอื่นกรอกเอง", period: "month", agg: "avg", auto: true, autoTeams: ["ad", "account"] },
  portfolio_retention: { formula: "ลูกค้าที่ยังมีบิล (Active) ÷ ลูกค้าทั้งพอร์ต (Active + Inactive) ของเดือนล่าสุดที่ปิดยอด · ฐาน = ลูกค้า Active/Pending ก่อนเริ่มไตรมาส + ลูกค้าใหม่ในไตรมาส · ไม่รวม Project Based · Senior = ลูกค้าทั้งทีม", source: "AM Core Perf (PEAK) อัตโนมัติ · ก.ค.–ก.ย. ใช้ Sheet ถ้ามี", period: "quarter", agg: "last", auto: true, autoTeams: ["account"] },
  qcs: { formula: "คะแนนความพึงพอใจลูกค้ารายไตรมาส (%) เทียบเป้า", source: "กรอกเอง + แนบหลักฐาน", period: "quarter", agg: "avg", auto: false },
  kpi_hit_100: { formula: "จำนวนลูกค้าในทีมที่ทำ KPI ได้ 100% ÷ ลูกค้าทั้งหมดในทีม × 100", source: "กรอกเอง + แนบหลักฐาน", period: "month", agg: "avg", auto: false },
  media_spending: { formula: "ยอด Media spend รวมของลูกค้าที่ดูแลในเดือน (บาท) · ทีม AM = บรรทัด Media ในใบแจ้งหนี้ PEAK ของ AM (ก่อน VAT)", source: "ทีม AM: PEAK อัตโนมัติ · ทีมอื่นกรอกเอง + แนบหลักฐาน", period: "month", agg: "sum", auto: true, autoTeams: ["account"] },
  management_fee: { formula: "ค่าบริการ (Service Fee) ก่อน VAT ตามเดือนบริการ ไม่รวม Media/Outsource/Promotion", source: "AM Core Perf (PEAK) อัตโนมัติ", period: "month", agg: "sum", auto: true },
  content_fee: { formula: "ค่าบริการ Content ในเดือน (บาท)", source: "กรอกเอง + แนบหลักฐาน", period: "month", agg: "sum", auto: false },
  website_performance: { formula: "จำนวนเว็บลูกค้าที่ผ่านเกณฑ์ ÷ เว็บลูกค้าทั้งหมด × 100 · Q4 เป้า 80 (Slide: >80 คะแนน)", source: "กรอกเอง + แนบหลักฐาน", period: "month", agg: "avg", auto: false },
  revenue_content_1_5m: { formula: "ใบแจ้งหนี้ประเภท Content ก่อน VAT ตามเดือนที่ออก − ใบลดหนี้ Content (ยอดทีม)", source: "PEAK อัตโนมัติ", period: "month", agg: "sum", auto: true , team: true },
  non_media_quotation: { formula: "มูลค่า Non-media ในใบเสนอราคาของดีลที่ Kick off ในเดือน", source: "Weenio อัตโนมัติ", period: "month", agg: "sum", auto: true },
  total_quotation: { formula: "Budget in QO ของดีลที่ Kick off ในเดือน", source: "Weenio อัตโนมัติ", period: "month", agg: "sum", auto: true },
  kickoff_new_project: { formula: "จำนวน Lead ที่ถึง Kick Off ในเดือน (และยังอยู่)", source: "Weenio อัตโนมัติ", period: "month", agg: "sum", auto: true },
  marketing_leads: { formula: "Lead ที่สร้างในเดือน ทุกช่องทาง (ยอดทีม)", source: "Weenio อัตโนมัติ", period: "month", agg: "sum", auto: true , team: true },
  marketing_get_brief: { formula: "Lead ของเดือนที่ไปถึง Get Brief (ยอดทีม)", source: "Weenio อัตโนมัติ", period: "month", agg: "sum", auto: true , team: true },
  marketing_organic_traffic: { formula: "Sessions ของเว็บ foretoday.asia ที่ Session default channel group = Organic Search ในเดือน (ยอดทีม)", source: "GA4 อัตโนมัติ", period: "month", agg: "sum", auto: true , team: true },
  marketing_tiktok_views: { formula: "ยอดวิววิดีโอ TikTok ของบริษัทรวมในเดือน", source: "กรอกเอง + แนบหลักฐาน (ก.ค.–พ.ย. จาก Sheet)", period: "month", agg: "sum", auto: false , team: true },
  am_media_fee: { formula: "ค่าบริการ Media (MKT Fee, SEO, Influ, AMT) ก่อน VAT ตามเดือนบริการ รวม 3 เดือน เทียบเป้าไตรมาส (Sheet: Media 850k + Social 320k = 1.17M / Q) ตามกติกา Dashboard AM · ตั้งแต่ Q4 Senior = ยอดทั้งทีม", source: "AM Core Perf (PEAK) อัตโนมัติ (Q3 จาก Sheet)", period: "quarter", agg: "sum", auto: true, autoTeams: ["account"] },
  am_social_fee: { formula: "ค่าบริการ Social / Content ก่อน VAT ตามเดือนบริการ รวม 3 เดือน เทียบเป้าไตรมาส (Q3 Sheet 320k · Q4 Slide 350k) ตามกติกา Dashboard AM · ตั้งแต่ Q4 Senior = ยอดทั้งทีม", source: "AM Core Perf (PEAK) อัตโนมัติ (Q3 จาก Sheet)", period: "quarter", agg: "sum", auto: true, autoTeams: ["account"] },
  client_retention_ecom: { formula: "Active ÷ (Active + Inactive) × 100 ของลูกค้าทีม eCom PPM ในเดือนที่ปิดแล้ว (ยอดทีม)", source: "AM Dashboard อัตโนมัติ (Q3 จาก Sheet)", period: "month", agg: "avg", auto: true, autoTeams: ["analytics"] , team: true },
  client_retention_lg: { formula: "Active ÷ (Active + Inactive) × 100 ของลูกค้าทีม LG PPM ในเดือนที่ปิดแล้ว (ยอดทีม)", source: "AM Dashboard อัตโนมัติ (Q3 จาก Sheet)", period: "month", agg: "avg", auto: true, autoTeams: ["analytics"] , team: true },
  client_retention: { formula: "ลูกค้าที่ยังอยู่ ÷ ลูกค้าทั้งหมดที่ดูแล × 100", source: "กรอกเอง + แนบหลักฐาน", period: "month", agg: "avg", auto: false },
  organic_view_highest: { formula: "ยอดวิว Organic สูงสุดของ Short Video ในไตรมาส · 500k = 100% · 200k = 80% (Q4 Slide)", source: "กรอกเอง + แนบหลักฐาน", period: "quarter", agg: "max", auto: false },
  creative_done: { formula: "จำนวนชิ้นงาน Creative ที่ทำเสร็จในเดือน", source: "กรอกเอง + แนบหลักฐาน", period: "month", agg: "sum", auto: false },
  seo_content_completed: { formula: "จำนวน Content SEO ที่ทำเสร็จในเดือน", source: "กรอกเอง + แนบหลักฐาน", period: "month", agg: "sum", auto: false },
  seo_quotation: { formula: "มูลค่าใบเสนอราคาบริการ SEO (บาท) ในเดือน", source: "กรอกเอง + แนบหลักฐาน", period: "month", agg: "sum", auto: false },
  revenue_seo_250k: { formula: "ยอด Invoice SEO ก่อน VAT กระจายรายเดือนตามช่วงเวลาใน QO − ใบลดหนี้ เฉพาะโปรเจกต์ที่มีแถว SEO ใน PARC (ยอดทีม)", source: "PEAK (Invoice + QO) + PARC อัตโนมัติ", period: "month", agg: "sum", auto: true , team: true },
  revenue_influencer_200k: { formula: "บิล Influ (รวม Wannabe) ก่อน VAT เฉลี่ยตามเดือนบริการ − ใบลดหนี้ เฉพาะโปรเจกต์ใน PARC (ยอดทีม)", source: "PEAK + PARC อัตโนมัติ", period: "month", agg: "sum", auto: true , team: true },
  campaign_per_quarter_30: { formula: "จำนวนแคมเปญที่ปิดในไตรมาส (รวม 3 เดือน) เทียบเป้าไตรมาส", source: "กรอกเอง + แนบหลักฐาน", period: "quarter", agg: "sum", auto: false },
  recruiting_rate: { formula: "(Recruited + Observe ที่ตรงเวลา) ÷ Request ในเดือน รวม Backlog × 100 · ตรงเวลา = นับจากวัน Approve: Junior ≤ 20 วัน · Senior ≤ 30 วัน (ตำแหน่งค้างก่อน เม.ย. ปิดได้ถึง 30 เม.ย.) · รวมตำแหน่ง Publicis / Starcom · เป้า ≥ 95% · ช้าเกิน 5%: 94=80% · 93=60% · 92=40% · 91=20% · ≤90=0%", source: "ForeTalent อัตโนมัติ", period: "month", agg: "avg", auto: true, emptyIsNa: true },
  lead_acquisition_resume: { formula: "จำนวน Resume ที่ได้รับในเดือน", source: "ForeTalent อัตโนมัติ", period: "month", agg: "sum", auto: true },
  retention_rate: { formula: "ผ่านทดลองงาน ÷ คนที่ครบทดลองงานในเดือน × 100 (เดือนที่ไม่มีคนครบ = ไม่นับ)", source: "ForeTalent อัตโนมัติ", period: "month", agg: "avg", auto: true, emptyIsNa: true },
  reconcile_income_expense: { formula: "รายการรับ-จ่ายที่กระทบยอดแล้ว ÷ รายการทั้งหมด × 100", source: "กรอกเอง + แนบหลักฐาน", period: "month", agg: "avg", auto: false },
  tax_penalty_cap: { formula: "เบี้ยปรับเงินเพิ่ม (PEAK บัญชี 540204) รวม 3 เดือน ต้องไม่เกินเพดานไตรมาส", source: "PEAK อัตโนมัติ", period: "quarter", agg: "sum", auto: true , team: true },
  overdue_debt_ratio: { formula: "ยอดค้างรับที่เลยกำหนด ณ สิ้นเดือน ÷ รายได้สะสมตั้งแต่ต้นปี × 100", source: "PEAK อัตโนมัติ", period: "month", agg: "avg", auto: true },
};

/** Is this topic filled by a sync for this team (so it must not be typed in by hand)? */
export function isAutoTopic(topic: KpiTopic, teamId: string | null | undefined): boolean {
  const r = TOPIC_RULES[topic];
  if (!r?.auto) return false;
  return !r.autoTeams || r.autoTeams.includes(teamId ?? "");
}

export const TOPICS: TopicDef[] = [
  // — Account / Performance shared —
  { id: "churn_rate", label: "Churn Rate", kind: "percent", defaultGoal: 10, direction: "down_good", accent: "deep", note: "ไม่เกิน 10%" },
  { id: "portfolio_retention", label: "Portfolio Retention", shortLabel: "Retention", kind: "percent", defaultGoal: 90, direction: "up_good", accent: "deep", note: "AM ตั้งแต่ Q3 2026 (แทน Churn Rate) · เป้า ≥ 90%" },
  { id: "media_spending", label: "Media Spending", kind: "currency", defaultGoal: 700000, direction: "up_good", accent: "mid", note: "มาตรฐาน 700k (ECPPM 750k · LGPPM 900k)" },
  { id: "management_fee", label: "Service Fee (AM)", shortLabel: "Service Fee", kind: "currency", defaultGoal: 400000, direction: "up_good", accent: "light", note: "ค่าบริการจาก PEAK ไม่รวม Media/Outsource/Promotion · ดึงอัตโนมัติ" },
  { id: "content_fee", label: "Content Fee", kind: "currency", defaultGoal: 500000, direction: "up_good", accent: "mid" },
  { id: "am_media_fee", label: "Media Fee (AM)", shortLabel: "Media Fee", kind: "currency", defaultGoal: 850000, direction: "up_good", accent: "light", note: "Q3–Q4 · เป้า 850k / ไตรมาส (Sheet)" },
  { id: "am_social_fee", label: "Social Fee (AM)", shortLabel: "Social Fee", kind: "currency", defaultGoal: 320000, direction: "up_good", accent: "mid", note: "เป้า 320k / ไตรมาส (Q3 Sheet) · 350k (Q4 Slide)" },
  { id: "qcs", label: "Quarterly Customer Satisfaction", shortLabel: "QCS", kind: "percent", defaultGoal: 100, direction: "up_good", accent: "deep" },
  { id: "kpi_hit_100", label: "KPI Hit 100% of Team Accounts", shortLabel: "KPI Hit %", kind: "percent", defaultGoal: 100, direction: "up_good", accent: "mid" },
  // — Analytics —
  { id: "client_retention_ecom", label: "Retention Rate (eCom) > 90%", shortLabel: "Retention eCom", kind: "percent", defaultGoal: 90, direction: "up_good", accent: "deep" },
  { id: "client_retention_lg", label: "Retention Rate (LG) > 90%", shortLabel: "Retention LG", kind: "percent", defaultGoal: 90, direction: "up_good", accent: "mid" },
  { id: "website_performance", label: "All Customer Website Performance", kind: "percent", defaultGoal: 90, direction: "up_good", accent: "light" },
  // — Creative / Content —
  { id: "client_retention", label: "Client Retention > 90%", shortLabel: "Client Retention", kind: "percent", defaultGoal: 90, direction: "up_good", accent: "deep" },
  { id: "organic_view_highest", label: "Short Video Organic View (สูงสุด)", shortLabel: "Organic View", kind: "number", defaultGoal: 500000, direction: "up_good", accent: "light", note: "500k = 100% · 200k = 80%" },
  { id: "creative_done", label: "No. of creative done in a month", shortLabel: "Creative done", kind: "number", defaultGoal: 0, direction: "up_good", accent: "light" },
  { id: "seo_content_completed", label: "No. content completed", shortLabel: "Content completed", kind: "number", defaultGoal: 0, direction: "up_good", accent: "light" },
  { id: "seo_quotation", label: "SEO Quotation value (THB)", shortLabel: "SEO Quotation", kind: "currency", defaultGoal: 0, direction: "up_good", accent: "light" },
  { id: "revenue_content_1_5m", label: "Revenue (Content) 1.5M / Q", kind: "currency", defaultGoal: 500000, direction: "up_good", accent: "mid", note: "PEAK: ใบแจ้งหนี้ประเภท Content ก่อน VAT ตามเดือนที่ออก หักใบลดหนี้ · ยอดทีม · ดึงอัตโนมัติ · Target 1.5M/Q → 500k/เดือน" },
  // — Sales / Strategic Planner —
  { id: "non_media_quotation", label: "Non-media in Quotation (THB)", kind: "currency", defaultGoal: 200000, direction: "up_good", accent: "light" },
  { id: "total_quotation", label: "Total Quotation value (THB)", kind: "currency", defaultGoal: 1000000, direction: "up_good", accent: "mid" },
  { id: "kickoff_new_project", label: "Kickoff new project", kind: "number", defaultGoal: 4, direction: "up_good", accent: "deep" },
  { id: "marketing_leads", label: "Leads (ทุกช่องทาง)", shortLabel: "Leads", kind: "number", defaultGoal: 0, direction: "up_good", accent: "mid", note: "จาก Weenio · Lead ที่สร้างในเดือน · ดึงอัตโนมัติ" },
  { id: "marketing_get_brief", label: "Get Brief (จาก Lead ของเดือน)", shortLabel: "Get Brief", kind: "number", defaultGoal: 0, direction: "up_good", accent: "deep", note: "จาก Weenio · Lead ที่สร้างในเดือนและไปถึง Get Brief · ดึงอัตโนมัติ" },
  { id: "marketing_organic_traffic", label: "Organic Traffic (เว็บ)", shortLabel: "Organic", kind: "number", defaultGoal: 0, direction: "up_good", accent: "mid", note: "จาก GA4 · Sessions ช่องทาง Organic Search ของ foretoday.asia · ดึงอัตโนมัติ" },
  { id: "marketing_tiktok_views", label: "TikTok Video Views", shortLabel: "TikTok", kind: "number", defaultGoal: 15000, direction: "up_good", accent: "deep", note: "ยอดวิว TikTok รวมในเดือน · เป้า 15,000 · กรอกเอง" },
  // — SEO —
  { id: "revenue_seo_250k", label: "Revenue (SEO) 375k / month", kind: "currency", defaultGoal: 375000, direction: "up_good", accent: "mid", note: "PEAK: ยอด Invoice SEO กระจายรายเดือนตามช่วงเวลาใน QO · เฉพาะโปรเจกต์ที่มีแถว SEO ใน PARC 2026 · ยอดทีม · ดึงอัตโนมัติ · Q target 1.125M (company goal SEO 4.5M ÷ 4, owner 2026-12-04)" },
  // — Influencer —
  { id: "revenue_influencer_200k", label: "Revenue (Influencer) 200k / month", kind: "currency", defaultGoal: 200000, direction: "up_good", accent: "light", note: "PEAK: บิลประเภท Influ (รวม Wannabe) เฉลี่ยตามเดือนบริการแบบ dashboard AM · เฉพาะโปรเจกต์ที่มีแถว Influ/Wannabe ใน PARC 2026 · ยอดทีม · ดึงอัตโนมัติ" },
  { id: "campaign_per_quarter_30", label: "Campaigns per Quarter", kind: "number", defaultGoal: 30, direction: "up_good", accent: "mid" },
  // — HR —
  { id: "recruiting_rate", label: "Recruiting Rate (ปิดตำแหน่งตรงเวลา + เคลียร์ Backlog ในเดือน)", shortLabel: "Recruiting Rate", kind: "percent", defaultGoal: 95, direction: "up_good", accent: "deep", note: "≥95% = 100% · 94=80 · 93=60 · 92=40 · 91=20 · ≤90=0" },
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
      return ["non_media_quotation", "total_quotation", "kickoff_new_project", "seo_quotation"];
    case "account":
      // Q1–Q2: Churn + Media Spending + Service Fee · Q3–Q4: Retention + Media Fee + Social Fee
      // (each quarter shows only the topics set for it on KPI รายไตรมาส)
      return ["management_fee", "portfolio_retention", "churn_rate", "media_spending", "am_media_fee", "am_social_fee"];
    case "marketing":
      return ["marketing_leads", "marketing_get_brief", "marketing_organic_traffic", "marketing_tiktok_views"];
    case "ad":
      return ["churn_rate", "media_spending", "kpi_hit_100"];
    case "creative":
      return ["revenue_content_1_5m", "qcs", "kpi_hit_100", "creative_done"];
    case "seo":
      return ["revenue_seo_250k", "kpi_hit_100", "qcs", "seo_content_completed"];
    case "influencer":
      return ["churn_rate", "revenue_influencer_200k", "campaign_per_quarter_30"];
    case "accounting":
      return ["reconcile_income_expense", "tax_penalty_cap", "overdue_debt_ratio"];
    case "hr":
      return ["recruiting_rate", "lead_acquisition_resume", "retention_rate"];
    case "onboarding":
      return ["website_performance", "qcs", "kpi_hit_100"];
    case "creative_marketer":
      return ["revenue_content_1_5m", "qcs", "kpi_hit_100", "creative_done", "client_retention", "organic_view_highest"];
    case "analytics":
      return ["churn_rate", "qcs", "website_performance", "client_retention_ecom", "client_retention_lg"];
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
