/**
 * ForeToday CLVL team performance schema.
 *
 * Structure mirrors the original meeting sheet:
 *   Agenda (row) → Data fields to update → CLVL probing question
 *
 * Each team has a list of agendas. Each agenda owns one or more metrics.
 * The dashboard and the Google-Sheet-style input grid are both generated
 * from this single config.
 */

export type MetricKind = "currency" | "number" | "percent" | "text";

export type MetricDirection = "up_good" | "down_good" | "neutral";

export type Metric = {
  id: string;
  label: string;
  hint?: string;
  kind: MetricKind;
  direction?: MetricDirection;
  unit?: string;
  hero?: boolean;
};

export type Agenda = {
  id: string;
  label: string;
  hint?: string;
  question: string;
  metrics: Metric[];
};

export type Team = {
  id: string;
  name: string;
  thaiName: string;
  tagline: string;
  icon: string;
  accent: "deep" | "mid" | "light";
  agendas: Agenda[];
};

const TEAM_DEFS: Team[] = [
  {
    id: "sales",
    name: "Strategy Consultant",
    thaiName: "ทีมที่ปรึกษากลยุทธ์ (Sales & Strategic Planner)",
    tagline: "Pipeline health, deal strategy, kickoffs",
    icon: "Target",
    accent: "deep",
    agendas: [
      {
        id: "pipeline_health",
        label: "Pipeline Health",
        hint: "มูลค่าดีลในมือ (แบ่งตาม Stage Sales PL)",
        question: "ทำไมดีลลูกค้ารายนี้ค้างอยู่ที่เดิมมา 2 สัปดาห์แล้ว? ติดปัญหาอะไร?",
        metrics: [
          { id: "pipeline_value", label: "Pipeline value in hand", kind: "currency", direction: "up_good", hero: true, hint: "THB" },
        ],
      },
      {
        id: "deal_strategy",
        label: "Deal Strategy",
        hint: "ดีลใหญ่ (100k+/เดือน) ที่กำลังปิดสัปดาห์นี้ · A Fee > 100k, B Fee > 50k, C Fee < 50k",
        question: "เราต้องทำยังไง หรือต้องการให้ผม (CLVL) ลงไปช่วยคุยเพื่อปิดดีลให้ตัวเอง?",
        metrics: [
          { id: "deals_a_fee", label: "A Fee (>100k)", kind: "number", direction: "up_good" },
          { id: "deals_b_fee", label: "B Fee (>50k)", kind: "number", direction: "up_good" },
          { id: "deals_c_fee", label: "C Fee (<50k)", kind: "number", direction: "up_good" },
        ],
      },
      {
        id: "product_mix",
        label: "Product Mix",
        hint: "สัดส่วนการขาย Media vs Services",
        question: "สัปดาห์นี้แพ็กเกจ SEO หรือ Analytics พ่วงไปได้ที่เจ้า? ทำไมถึงขายไม่ได้?",
        metrics: [
          { id: "media_ratio", label: "% Media of total", kind: "percent", direction: "neutral" },
        ],
      },
      {
        id: "kickoff",
        label: "Kickoff This Week",
        hint: "การ Kickoff > Quotation sent",
        question: "ลูกค้าเจ้านี้ตกลงยอมจ่าย Pre-paid 100% หรือผูกบัตรตัวเองตามกฎบริษัทใช่ไหม?",
        metrics: [
          { id: "kickoffs_this_week", label: "Kickoffs sent", kind: "number", direction: "up_good", hero: true },
        ],
      },
      {
        id: "sales_notes",
        label: "Context / Commentary",
        hint: "ไฮไลท์หรือความเสี่ยงประจำสัปดาห์",
        question: "มีดีลไหนต้องให้ CLVL ลงไปช่วยปิดไหม?",
        metrics: [
          { id: "notes", label: "Notes", kind: "text" },
        ],
      },
    ],
  },
  {
    id: "account",
    name: "Account Manager",
    thaiName: "ทีมดูแลลูกค้า",
    tagline: "Relationship, red flags, upsell, added value",
    icon: "Handshake",
    accent: "mid",
    agendas: [
      {
        id: "relationship",
        label: "Relationship & Engagement",
        hint: "จำนวนครั้งที่ไปพบลูกค้า (Physical Meeting) + CSAT รายเดือน",
        question: "เดือนนี้เราออกไปเจอตัวลูกค้าระดับ Decision Maker (เจ้าของ/ผู้บริหาร) แล้วหรือยัง?",
        metrics: [
          { id: "physical_meetings", label: "Physical meetings", kind: "number", direction: "up_good", hero: true },
          { id: "csat", label: "CSAT %", kind: "percent", direction: "up_good", hero: true },
        ],
      },
      {
        id: "red_flag",
        label: "Red Flag Accounts",
        hint: "รายชื่อลูกค้าที่มีความเสี่ยงจะยกเลิกสัญญา หรือบ่นเรื่องผลงาน",
        question: "ลูกค้ารายนี้เรื่องอะไร? เรามีแผน 'Save ลูกค้า' หรือส่งของขวัญไปเลี้ยงข้าว ภายใน 48 ชม. หรือยัง?",
        metrics: [
          { id: "red_flag_accounts", label: "Accounts at risk", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "upsell",
        label: "Upsell Opportunities",
        hint: "ลูกค้าเก่าที่มีศักยภาพในการซื้อบริการเพิ่ม",
        question: "ความสัมพันธ์เราดีพอที่จะเสนอแพ็กเกจ SEO เพิ่ม หรือยัง?",
        metrics: [
          { id: "upsell_opportunities", label: "Upsell leads", kind: "number", direction: "up_good" },
        ],
      },
      {
        id: "unbilled",
        label: "Unbilled Value Added",
        hint: "สิ่งที่เราทำให้ลูกค้าฟรี นอกเหนือจากสัญญา (Extra Mile)",
        question: "สัปดาห์ที่ผ่านมา มีลูกค้าเจ้าไหนที่เราให้คำปรึกษาเรื่องธุรกิจ หรือส่ง Industry Report ให้ฟรี?",
        metrics: [
          { id: "unbilled_value_added", label: "Unbilled THB", kind: "currency", direction: "up_good" },
        ],
      },
      {
        id: "am_notes",
        label: "Relationship notes",
        question: "ทีม AM ต้องการให้ CLVL สนับสนุนเรื่องอะไรสัปดาห์นี้?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
  {
    id: "ad",
    name: "Performance Marketer",
    thaiName: "ทีม Performance Marketing (ดูแลโฆษณา)",
    tagline: "Performance, budget pacing, analytics",
    icon: "TrendingUp",
    accent: "deep",
    agendas: [
      {
        id: "performance_drop",
        label: "Performance Drop",
        hint: "แคมเปญ/ลูกค้า ที่ผลลัพธ์ต่ำกว่า KPI (CPA แพง, ROAS ตก)",
        question: "ทำไม ROAS ลูกค้า B ถึงตก? เป็นที่คู่แข่ง, แพลตฟอร์ม, หรือ Creative ของเราบอด? แล้วจะแก้ยังไง?",
        metrics: [
          { id: "campaigns_below_kpi", label: "Campaigns below KPI", kind: "number", direction: "down_good", hero: true },
          { id: "avg_roas", label: "Avg ROAS", kind: "number", direction: "up_good", hero: true },
        ],
      },
      {
        id: "budget_pacing",
        label: "Budget Pacing",
        hint: "การใช้งบโฆษณา (Overspend / Underspend)",
        question: "ทำไมเจ้านี้ใช้เงินไม่ทันเป้า? เรากำลังจะเสีย Management Fee หรือเปล่า?",
        metrics: [
          { id: "overspend_pct", label: "Overspend %", kind: "percent", direction: "down_good" },
          { id: "underspend_pct", label: "Underspend %", kind: "percent", direction: "down_good" },
        ],
      },
      {
        id: "tracking",
        label: "Analytics / Tracking",
        hint: "ปัญหาเรื่อง Data / การติด Tracking",
        question: "ทีม Dev ฝั่งลูกค้าติดปัญหาอะไร ทำไม GA4 ของลูกค้ารายนี้ถึงยังติดไม่เสร็จใน 7 วัน?",
        metrics: [
          { id: "tracking_issues", label: "Open tracking issues", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "ad_notes",
        label: "Performance context",
        question: "สิ่งที่อยากให้ CLVL รู้เรื่องแคมเปญสัปดาห์นี้?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
  {
    id: "creative",
    name: "Graphic Designer",
    thaiName: "ทีมกราฟิกดีไซน์",
    tagline: "SLA, revisions, capacity",
    icon: "Sparkles",
    accent: "light",
    agendas: [
      {
        id: "sla",
        label: "SLA & Delivery",
        hint: "งานที่ส่งช้ากว่ากำหนด (Overdue) และจำนวนการแก้ (Revision)",
        question: "ทำไมงานชิ้นนี้ถึงถูกแก้เกิน 2 ดราฟต์? บรีฟจาก AM ไม่ชัดเจน หรือลูกค้าเปลี่ยนใจ?",
        metrics: [
          { id: "overdue_jobs", label: "Overdue jobs", kind: "number", direction: "down_good", hero: true },
          { id: "avg_revisions", label: "Avg revisions/job", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "capacity",
        label: "Resource Capacity",
        hint: "ปริมาณงานที่อยู่ในมือต่อคน (Utilization)",
        question: "สัปดาห์นี้มีใครในทีมงานล้นมือ (Overload) งบต้องจ้าง Freelance ช่วย หรือมีใครที่งานว่าง?",
        metrics: [
          { id: "utilization_pct", label: "Team utilization %", kind: "percent", direction: "neutral", hero: true },
        ],
      },
      {
        id: "creative_perf",
        label: "Creative Performance",
        hint: "รูปแบบ Content/Video แบบไหนที่รัน Ads แล้วเวิร์คสุด",
        question: "วิดีโอแนวไหนทำยอดได้ดีที่สุด? เราควรผลิตแนวนี้ไปเสนอเป็นแพ็กเกจให้ลูกค้าเจ้าไหม?",
        metrics: [
          { id: "top_creative_roas", label: "Top creative ROAS", kind: "number", direction: "up_good" },
        ],
      },
      {
        id: "creative_notes",
        label: "Creative notes",
        question: "ต้องการ resource เพิ่มไหม?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
  {
    id: "accounting",
    name: "Accounting & Financial",
    thaiName: "ทีมบัญชีและการเงิน",
    tagline: "Cash runway, AR aging, pre-paid compliance",
    icon: "Wallet",
    accent: "mid",
    agendas: [
      {
        id: "runway",
        label: "Cash Runway",
        hint: "เงินสดคงเหลือ (Cash in − Cash out) ประจำสัปดาห์",
        question: "ด้วยเงินที่เรามี สัปดาห์หน้ามีรอบต้องจ่ายค่า Ads ล่วงหน้าเท่าไร? เงินช็อตไหม?",
        metrics: [
          { id: "cash_runway_weeks", label: "Runway (weeks)", kind: "number", direction: "up_good", hero: true },
          { id: "cash_balance", label: "Cash balance", kind: "currency", direction: "up_good" },
        ],
      },
      {
        id: "ar",
        label: "AR Aging & Collection",
        hint: "รายชื่อลูกค้าค้างจ่าย (Overdue > 30 วัน)",
        question: "ลูกค้า 3 เจ้านี้ค้างจ่ายมา 45 วันแล้ว เซลส์/AM ได้ไปทวงหรือยัง? จะให้หยุดรันโฆษณาเมื่อไหร่?",
        metrics: [
          { id: "ar_over_30", label: "AR > 30 days", kind: "currency", direction: "down_good", hero: true },
          { id: "ar_customers_overdue", label: "Customers overdue", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "prepaid",
        label: "Pre-paid Compliance",
        hint: "สัดส่วนลูกค้าที่จ่ายเงินล่วงหน้า (Pre-paid)",
        question: "สัปดาห์ที่ผ่านมา มีเซลส์คนไหนแอบเปิดรัน Ads ให้ลูกค้าก่อนที่เงินจะเข้าบัญชีเราไหม?",
        metrics: [
          { id: "prepaid_compliance_pct", label: "Pre-paid %", kind: "percent", direction: "up_good" },
        ],
      },
      {
        id: "ap",
        label: "AP Scheduling",
        hint: "ค่าใช้จ่ายที่ต้องจ่ายล่วงหน้า (Ads budget, supplier)",
        question: "สัปดาห์หน้าต้องจ่ายค่า Ads ล่วงหน้าให้เจ้าไหนก่อนที่เงินจะโอนเข้าบัญชีเรา?",
        metrics: [
          { id: "ap_scheduled", label: "AP scheduled", kind: "currency", direction: "neutral" },
        ],
      },
      {
        id: "accounting_notes",
        label: "Finance commentary",
        question: "ต้องการให้ CLVL ตัดสินใจอะไรเรื่องการเงินไหม?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
  {
    id: "hr",
    name: "People / HR",
    thaiName: "ทรัพยากรบุคคล",
    tagline: "Recruitment speed, churn risk, culture",
    icon: "Users",
    accent: "deep",
    agendas: [
      {
        id: "recruit",
        label: "Speed of Recruitment",
        hint: "Lead Acquisition (จำนวน Resume) และ Time-to-fill",
        question: "ตำแหน่ง Sales Senior ที่ช่วยแบกยอด 1.5M/เดือน ทำไม 3 สัปดาห์แล้วยังไม่ได้คน?",
        metrics: [
          { id: "open_positions", label: "Open positions", kind: "number", direction: "down_good", hero: true },
          { id: "avg_time_to_fill_days", label: "Avg time-to-fill (days)", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "churn",
        label: "Employee Churn Risk",
        hint: "eNPS Score หรือสัญญาณเตือนจากพนักงานระดับ Top Talent",
        question: "ทีม Performance ตอนนี้ท่าทางแบกหนักจนเสี่ยง Burnout ไหม? มีคนเก่งไหนที่มีวี่แววจะลาออก?",
        metrics: [
          { id: "enps", label: "eNPS score", kind: "number", direction: "up_good", hero: true },
          { id: "top_talent_at_risk", label: "Top talent at risk", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "culture",
        label: "Culture Alignment",
        hint: "ปัญหาที่เกิดจากการทำงานข้ามสายงาน (Cross-functional conflict)",
        question: "สัปดาห์นี้มีปัญหาเรื่องทีม Sales โยนงานให้ AM แล้วทะเลาะกันไหม? HR มีแผน Team Bonding ยังไง?",
        metrics: [
          { id: "cross_functional_conflicts", label: "Conflicts open", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "hr_notes",
        label: "Culture & people notes",
        question: "ต้องการให้ CLVL พูดคุยกับทีมไหนเป็นพิเศษไหม?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
  {
    id: "influencer",
    name: "Influencer Marketing",
    thaiName: "ทีมอินฟลูเอนเซอร์",
    tagline: "Campaign SLA, cost control, seeding ops",
    icon: "Megaphone",
    accent: "light",
    agendas: [
      {
        id: "campaign_sla",
        label: "Campaign Status & SLA",
        hint: "สถานะของแคมเปญ (Sourcing > Briefing > Drafting > Posting)",
        question: "โปรเจกต์ของลูกค้า B ที่ต้องใช้ Nano Influencer 30 คน สัปดาห์นี้หาคนได้ครบและตรง CI แบรนด์ไหม?",
        metrics: [
          { id: "campaigns_in_progress", label: "In progress", kind: "number", direction: "up_good", hero: true },
          { id: "campaigns_overdue", label: "Overdue", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "cost_margin",
        label: "Cost Control & Margin",
        hint: "ต้นทุน Outsource ล็อตนี้ ทำไมค่าจ้างเกินงบที่ตั้งไว้? Margin หลุดเป้า 30%?",
        question: "แพ็กเกจ KOC ล็อตนี้ ทำไมต้นทุนค่าจ้างเกินงบที่ตั้งไว้? Margin ต่ำไป?",
        metrics: [
          { id: "margin_pct", label: "Avg margin %", kind: "percent", direction: "up_good", hero: true },
        ],
      },
      {
        id: "crisis",
        label: "Crisis & Talent Issues",
        hint: "ปัญหาหน้างาน (Influencer เงียบงาน, ไม่ส่งงาน, ติดต่อไม่ได้)",
        question: "มี Influencer คนไหนกำลังมีปัญหาไม่ส่งงานตามบรีฟไหม? เรามี Back-up list เตรียมไว้ใน 24 ชม.?",
        metrics: [
          { id: "talent_issues", label: "Open talent issues", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "seeding",
        label: "Seeding Operation",
        hint: "ความคืบหน้างาน Seeding (เช่น E-commerce 50–100 คอมเมนต์)",
        question: "สัปดาห์นี้มีปัญหาโดนแพลตฟอร์มลบคอมเมนต์ หรือแบนแอคเคาท์ไหม? ส่งยอดครบตามเป้าหรือเปล่า?",
        metrics: [
          { id: "seeding_comments", label: "Comments delivered", kind: "number", direction: "up_good" },
        ],
      },
      {
        id: "inf_notes",
        label: "Campaign notes",
        question: "ต้องการ resource หรือ support อะไรจาก CLVL?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
  {
    id: "seo",
    name: "SEO",
    thaiName: "ทีม SEO",
    tagline: "Traffic, deliverables, expectation mgmt",
    icon: "Search",
    accent: "mid",
    agendas: [
      {
        id: "ranking",
        label: "Traffic & Ranking Health",
        hint: "อันดับ Keyword หลักของลูกค้า และ Organic Traffic ที่เพิ่มขึ้น/ลดลง",
        question: "ลูกค้า A ที่สัญญาว่าจะเพิ่ม Visibility ขึ้น 10% ในไตรมาสนี้ ทำไมเดือนที่ 2 กราฟยังนิ่ง?",
        metrics: [
          { id: "clients_growing", label: "Clients growing", kind: "number", direction: "up_good", hero: true },
          { id: "clients_declining", label: "Clients declining", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "deliverables",
        label: "Deliverables Pipeline",
        hint: "จำนวนบทความ, On-page optimization และ Seeding ที่ต้องส่งสัปดาห์นี้",
        question: "สัปดาห์นี้มียอดเขียน SEO ตกค้างอยู่ที่เท่าไร? ส่งงานให้ลูกค้า Approve ทันไทม์ไลน์ 2 สัปดาห์ไหม?",
        metrics: [
          { id: "articles_delivered", label: "Articles delivered", kind: "number", direction: "up_good" },
          { id: "onpage_done", label: "On-page tasks done", kind: "number", direction: "up_good" },
        ],
      },
      {
        id: "expectation",
        label: "Expectation Management",
        hint: "รายชื่อลูกค้าที่เร่งผลเกินไป หรือถามหา ROI",
        question: "ลูกค้าเจ้านี้หาคำยอมรับผลลัพธ์เกินไป AM กับ Head of SEO ได้เข้าไปทำ Expectation Mgmt หรือยัง?",
        metrics: [
          { id: "churn_target_pct", label: "Churn rate %", kind: "percent", direction: "down_good" },
        ],
      },
      {
        id: "ai_seo",
        label: "AI SEO Optimization",
        hint: "สถานะการรันงาน และยอดขายแพ็กเกจ AI SEO",
        question: "แพ็กเกจ AI SEO Trial Pack (10,000 บาท) รายเวยขายดีขึ้นไหม?",
        metrics: [
          { id: "ai_seo_packs_sold", label: "Trial Packs sold", kind: "number", direction: "up_good", hero: true },
        ],
      },
      {
        id: "seo_notes",
        label: "SEO context",
        question: "ต้องการ CLVL เข้าช่วยลูกค้าเจ้าไหนไหม?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
  {
    id: "onboarding",
    name: "Onboarding Follow-up",
    thaiName: "การรับลูกค้าใหม่",
    tagline: "Kickoff → Go-live, blockers, revenue loss",
    icon: "Rocket",
    accent: "light",
    agendas: [
      {
        id: "kickoff_pipeline",
        label: "Active Onboardings",
        hint: "จำนวนโปรเจกต์ที่อยู่ระหว่าง Kickoff → Go-live",
        question: "โปรเจกต์ไหนเลยกำหนด Kickoff + 14 วันแต่สถานะยังไม่ Live?",
        metrics: [
          { id: "active_onboardings", label: "Active", kind: "number", direction: "neutral", hero: true },
          { id: "overdue_onboardings", label: "Overdue (>14d)", kind: "number", direction: "down_good", hero: true },
        ],
      },
      {
        id: "days_in_pipeline",
        label: "Days in Pipeline",
        hint: "จำนวนวันที่ผ่านไปแล้วตั้งแต่ Kickoff",
        question: "ถ้าเกิน 10 วัน แต่ยังไม่ขึ้นแอด ต้องเป็นสถานะ Yellow",
        metrics: [
          { id: "avg_days_in_pipeline", label: "Avg days in pipeline", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "blockers",
        label: "Blockers",
        hint: "ระบุว่าติดที่ Internal หรือ Client",
        question: "ENTJ Tip: ถ้าติดที่ลูกค้า AM ต้องรายงานว่า 'โทรตามหรือยัง?' ไม่ใช่แค่ 'รออีเมล'",
        metrics: [
          { id: "blockers_internal", label: "Internal", kind: "number", direction: "down_good" },
          { id: "blockers_client", label: "Client", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "revenue_loss",
        label: "Projected Revenue Loss",
        hint: "มูลค่า Markup 20% ที่หายไปในแต่ละสัปดาห์ที่งานเลท",
        question: "ความเลท = เงินบริษัทหายไป — สัปดาห์นี้เราหายไปเท่าไร?",
        metrics: [
          { id: "projected_revenue_loss", label: "Revenue loss (THB)", kind: "currency", direction: "down_good" },
        ],
      },
      {
        id: "onb_notes",
        label: "Onboarding context",
        question: "ต้องการให้ CLVL ลงไปช่วยโปรเจกต์ไหนไหม?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
  {
    id: "creative_marketer",
    name: "Creative Marketer",
    thaiName: "ทีมครีเอทีฟและคอนเทนต์มาร์เก็ตติ้ง",
    tagline: "Content pipeline, ideas, content performance",
    icon: "Lightbulb",
    accent: "mid",
    agendas: [
      {
        id: "content_pipeline",
        label: "Content Pipeline",
        hint: "จำนวนคอนเทนต์/แคปชัน/สคริปต์ที่ส่งลูกค้าสัปดาห์นี้ และงานที่เลยกำหนด",
        question: "คอนเทนต์ชิ้นไหนค้างรอลูกค้า Approve เกิน 3 วัน? AM ตามให้หรือยัง?",
        metrics: [
          { id: "contents_delivered", label: "Contents delivered", kind: "number", direction: "up_good", hero: true },
          { id: "contents_overdue", label: "Contents overdue", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "ideas",
        label: "Big Ideas & Pitch",
        hint: "ไอเดีย/แคมเปญที่เสนอลูกค้า และที่ลูกค้าอนุมัติ",
        question: "สัปดาห์นี้มีไอเดียไหนที่ต่อยอดเป็นแพ็กเกจขายลูกค้ารายอื่นได้?",
        metrics: [
          { id: "ideas_pitched", label: "Ideas pitched", kind: "number", direction: "up_good" },
          { id: "ideas_approved", label: "Ideas approved", kind: "number", direction: "up_good" },
        ],
      },
      {
        id: "content_perf",
        label: "Content Performance",
        hint: "Engagement rate เฉลี่ย และคอนเทนต์ที่ทำผลงานดีที่สุด",
        question: "คอนเทนต์แนวไหนเวิร์คที่สุด? ทีม Performance เอาไปทำ Ads ต่อหรือยัง?",
        metrics: [
          { id: "avg_engagement_pct", label: "Avg engagement %", kind: "percent", direction: "up_good", hero: true },
        ],
      },
      {
        id: "cm_notes",
        label: "Creative notes",
        question: "ต้องการ resource หรือการตัดสินใจอะไรจาก CLVL?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
  {
    id: "marketing",
    name: "Marketing",
    thaiName: "ทีม Marketing",
    tagline: "Leads & Get Brief for the SP team",
    icon: "Megaphone",
    accent: "mid",
    agendas: [
      {
        id: "lead_flow",
        label: "Lead Flow",
        hint: "Lead ใหม่ และ Get Brief เทียบเป้าของเดือน (Weenio)",
        question: "ช่องทางไหนให้ Lead ที่ไปถึง Get Brief ดีที่สุด? ช่องทางไหนควรลดงบ?",
        metrics: [
          { id: "leads_month", label: "Leads", kind: "number", direction: "up_good", hero: true },
          { id: "get_brief_month", label: "Get Brief", kind: "number", direction: "up_good", hero: true },
        ],
      },
      {
        id: "marketing_notes",
        label: "Marketing notes",
        question: "มีแคมเปญหรือช่องทางใหม่อะไรที่ CLVL ควรรู้?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
  {
    id: "analytics",
    name: "Analytics & Martech",
    thaiName: "ทีม Analytics และ Martech",
    tagline: "Tracking, dashboards, automation",
    icon: "BarChart3",
    accent: "deep",
    agendas: [
      {
        id: "tracking_setup",
        label: "Tracking Setup",
        hint: "งานติด GA4 / GTM / Pixel / Conversion API ที่เสร็จ และที่ยังค้าง",
        question: "ลูกค้าเจ้าไหน Tracking ยังไม่สมบูรณ์จนทีม Ads วัดผลไม่ได้? ติดที่ใคร?",
        metrics: [
          { id: "tracking_setups_done", label: "Setups completed", kind: "number", direction: "up_good", hero: true },
          { id: "tracking_issues_open", label: "Open tracking issues", kind: "number", direction: "down_good", hero: true },
        ],
      },
      {
        id: "reporting",
        label: "Dashboards & Reports",
        hint: "Dashboard/Report ที่ส่งลูกค้า และที่ส่งช้า",
        question: "รายงานของลูกค้าเจ้าไหนส่งช้า? ทำ Automation แทนการทำมือได้ไหม?",
        metrics: [
          { id: "dashboards_delivered", label: "Dashboards delivered", kind: "number", direction: "up_good" },
          { id: "reports_late", label: "Reports late", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "martech",
        label: "Martech & Automation",
        hint: "Automation / Integration ที่ขึ้นระบบใช้งานจริง",
        question: "Automation ตัวไหนช่วยลดชั่วโมงทำงานของทีมได้มากที่สุดสัปดาห์นี้?",
        metrics: [
          { id: "automations_live", label: "Automations live", kind: "number", direction: "up_good" },
        ],
      },
      {
        id: "analytics_notes",
        label: "Data notes",
        question: "มีข้อมูล Insight อะไรที่ CLVL ควรรู้ก่อนคุยลูกค้า?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
  {
    id: "pm",
    name: "Project Manager / PPM",
    thaiName: "ทีมบริหารโปรเจกต์",
    tagline: "Delivery on time, delays, scope",
    icon: "ClipboardList",
    accent: "light",
    agendas: [
      {
        id: "delivery",
        label: "Project Delivery",
        hint: "โปรเจกต์ที่กำลังดำเนินการ และ % ที่ตรงตามไทม์ไลน์",
        question: "โปรเจกต์ไหนกำลังจะหลุดไทม์ไลน์? ต้องให้ CLVL คุยลูกค้าไหม?",
        metrics: [
          { id: "active_projects", label: "Active projects", kind: "number", direction: "neutral", hero: true },
          { id: "on_track_pct", label: "On track %", kind: "percent", direction: "up_good", hero: true },
        ],
      },
      {
        id: "delays",
        label: "Delays & Blockers",
        hint: "โปรเจกต์ที่เลยกำหนด และสาเหตุ (Internal / Client)",
        question: "ที่ช้า ติดที่ทีมเราหรือลูกค้า? มีแผนเร่งยังไง?",
        metrics: [
          { id: "projects_delayed", label: "Projects delayed", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "scope",
        label: "Scope & Budget",
        hint: "โปรเจกต์ที่งานงอก (Scope creep) หรือใช้ชั่วโมงเกินงบ",
        question: "ลูกค้าเจ้าไหนขอเพิ่มงานนอกสัญญา? เราคิดเงินเพิ่มหรือยัง?",
        metrics: [
          { id: "scope_creep_projects", label: "Scope creep projects", kind: "number", direction: "down_good" },
        ],
      },
      {
        id: "pm_notes",
        label: "Project notes",
        question: "ต้องการให้ CLVL ช่วยตัดสินใจเรื่องโปรเจกต์ไหน?",
        metrics: [{ id: "notes", label: "Notes", kind: "text" }],
      },
    ],
  },
];

/** Display order — mirrors the departments in the HR system (hr.foretoday.asia). */
const TEAM_ORDER = [
  "ad",
  "account",
  "sales",
  "marketing",
  "creative_marketer",
  "creative",
  "seo",
  "influencer",
  "analytics",
  "accounting",
  "hr",
  // "pm", "onboarding": no such teams at ForeToday (owner 2026-12-04) — definitions kept, not shown
];

export const TEAMS: Team[] = TEAM_ORDER.map((id) => {
  const t = TEAM_DEFS.find((d) => d.id === id);
  if (!t) throw new Error(`Unknown team id in TEAM_ORDER: ${id}`);
  return t;
});

export function getTeam(id: string): Team | undefined {
  return TEAMS.find((t) => t.id === id);
}

export function allMetrics(team: Team): Metric[] {
  return team.agendas.flatMap((a) => a.metrics);
}

export function probingQuestions(team: Team): string[] {
  return team.agendas.map((a) => a.question).filter(Boolean);
}

export function accentHex(accent: Team["accent"]): string {
  return accent === "deep" ? "#ff582d" : accent === "mid" ? "#fe6d00" : "#ffab24";
}

export function formatMetric(value: number | string | null | undefined, kind: MetricKind): string {
  if (value === null || value === undefined || value === "") return "—";
  if (kind === "text") return String(value);
  const n = typeof value === "number" ? value : Number(value);
  if (Number.isNaN(n)) return "—";
  if (kind === "currency") {
    return new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", maximumFractionDigits: 0 }).format(n);
  }
  if (kind === "percent") {
    return `${n.toFixed(1)}%`;
  }
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
}
