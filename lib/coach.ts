/**
 * Score coach for the Core Performance page (owner 2026-12-09): "you are HR, business consultant, marketer
 * and performer — tell each person how to lift their own score".
 *
 * Deterministic: the numbers come from the person's own CoreResult (which KPI moves the score most this
 * quarter, what a 100% month is worth, blanks scored 0, trend); the advice comes from a playbook per KPI
 * written from four angles — HR (habits/people), Business (money/clients), Marketing (demand/content),
 * Performer (personal execution). No AI call, no cost, same answer for the same data.
 */
import type { CoreResult, CoreRow } from "./performance";
import { formatValue, type KpiTopic } from "./kpi";

type Lens = "HR" | "Business" | "Marketing" | "Performer";
/** now = ทำได้ทันที (วันนี้/สัปดาห์นี้ ด้วยตัวเอง) · month = ทำให้เสร็จในเดือนนี้ · ask = ต้องขอหัวหน้าช่วย/อนุมัติ */
export type When = "now" | "month" | "ask";
export type Play = { lens: Lens; when: When; text: string };
const P = (lens: Lens, when: When, text: string): Play => ({ lens, when, text });

/** Concrete moves per KPI, each tagged with when it can happen and whether it needs the manager. */
const PLAYBOOK: Partial<Record<KpiTopic, Play[]>> = {
  churn_rate: [
    P("Performer", "now", "ลิสต์ลูกค้าที่ผลงานต่ำกว่าเป้า หรือเงียบเกิน 2 สัปดาห์ แล้วโทร/ทักหาวันนี้"),
    P("Business", "month", "นัด Review ผลงานกับลูกค้าทุกรายในเดือนนี้ พร้อมตัวเลขและแผนเดือนหน้า"),
    P("Marketing", "month", "เสนอไอเดีย/ช่องทางใหม่ให้ลูกค้าที่เสี่ยงอย่างน้อย 1 อย่าง"),
    P("Business", "ask", "ลูกค้าที่ส่งสัญญาณจะยกเลิก ให้หัวหน้าเข้าคุยด้วย หรือช่วยอนุมัติข้อเสนอพิเศษ"),
  ],
  portfolio_retention: [
    P("Performer", "now", "ลิสต์สัญญาที่จะหมดใน 90 วัน พร้อมวันหมด"),
    P("Business", "month", "คุยต่อสัญญาลูกค้าที่หมดใน 45 วันให้ครบทุกราย พร้อมแผนรายไตรมาส"),
    P("Business", "ask", "ให้หัวหน้าช่วยกำหนดราคา/เงื่อนไขต่อสัญญาลูกค้ารายใหญ่"),
  ],
  media_spending: [
    P("Performer", "now", "เช็ก Pacing ทุกแคมเปญวันนี้: Spend จริง vs งบรายวัน แล้วปรับตัวที่ใช้งบไม่ถึง"),
    P("Marketing", "month", "เสนอ Scale แคมเปญที่ ROAS/CPL ดีกว่าเป้า พร้อมตัวเลข ให้ลูกค้าเพิ่มงบ"),
    P("Marketing", "month", "วางแผนงบช่วงเทศกาล/ปีใหม่ ให้ลูกค้าอนุมัติก่อนกลางเดือน"),
    P("Business", "ask", "ลูกค้าที่ใช้งบต่ำกว่าที่ตกลงต่อเนื่อง ให้หัวหน้าช่วยคุยกับผู้บริหารฝั่งลูกค้า"),
  ],
  management_fee: [
    P("Performer", "now", "เช็กงานที่จบแล้วแต่ยังไม่ออก Invoice — ยอดที่ไม่ออก Invoice ไม่ถูกนับ"),
    P("Business", "month", "เสนอ Service เสริม (Content, Social, SEO) ให้ลูกค้าเดิมอย่างน้อย 2 ราย"),
    P("Business", "ask", "ลูกค้าที่ค่าบริการต่ำกว่าปริมาณงานจริง ขอหัวหน้าอนุมัติเสนอปรับแพ็กเกจ"),
  ],
  am_media_fee: [
    P("Performer", "now", "ดูยอด Media Fee สะสมของเดือนนี้ เทียบเป้า 850k ว่าขาดเท่าไร"),
    P("Performer", "now", "ปิด Invoice งานที่จบแล้วให้ครบ ยอดนับจาก PEAK"),
    P("Marketing", "month", "เสนอแพลตฟอร์มใหม่ (TikTok, LINE, Shopee Ads) ให้ลูกค้าเดิม เพิ่มทั้ง Spend และ Fee"),
    P("Business", "ask", "ลูกค้าที่ Spend โตแต่ Fee เท่าเดิม ขอหัวหน้าอนุมัติคุยปรับ % ค่าบริการ"),
  ],
  am_social_fee: [
    P("Performer", "now", "ลิสต์ลูกค้า Media ที่ยังไม่มี Social กับเรา"),
    P("Marketing", "month", "ทำตัวอย่างคอนเทนต์ 2–3 ชิ้น แล้วเสนอ Social retainer ให้ลูกค้าอย่างน้อย 2 ราย"),
    P("Business", "ask", "ขอหัวหน้าช่วยจัดทีม Content รองรับ และอนุมัติราคาเปิดตัว"),
  ],
  content_fee: [
    P("Business", "month", "รวมงาน Content รายครั้งของลูกค้าเป็นแพ็กเกจรายเดือน"),
    P("Marketing", "month", "ใช้ผลงานที่ยอดดีเป็น Case study เสนอลูกค้ารายอื่น"),
  ],
  qcs: [
    P("Performer", "now", "ทักถามลูกค้าสั้น ๆ ว่าพอใจงานเดือนนี้แค่ไหน มีอะไรอยากให้ปรับ"),
    P("HR", "month", "ส่งสรุปงาน/ตัวเลขให้ลูกค้าทุกสัปดาห์ และตอบภายในวันทำการเดียวกัน"),
    P("Business", "ask", "ลูกค้าที่ไม่พอใจซ้ำ ขอหัวหน้าเข้าร่วมประชุมแก้ปัญหา"),
  ],
  kpi_hit_100: [
    P("Performer", "now", "เรียงลูกค้าจากห่างเป้ามากที่สุด แล้วเลือก 3 รายแรกมาแก้ก่อน"),
    P("Marketing", "month", "ลูกค้าที่ไม่ถึงเป้า: ทดสอบ Creative/Audience ใหม่สัปดาห์ละอย่างน้อย 2 ชุด ตัดชุดที่แพ้ทิ้งเร็ว"),
    P("Business", "ask", "เป้าลูกค้าที่ไม่สมจริง ขอหัวหน้าช่วยคุยปรับเป้ากับลูกค้า"),
  ],
  client_retention_ecom: [
    P("Performer", "now", "ตรวจเว็บ/ร้านค้าของลูกค้า eCom ว่ามีปัญหาอะไรที่กระทบยอดขาย"),
    P("Business", "month", "ลูกค้าที่ยอดขายลด 2 เดือนติด ส่งแผนกู้ (Promotion, Feed, Shopping Ads)"),
    P("Business", "ask", "ลูกค้าเสี่ยงหลุด ขอหัวหน้าเข้าคุยร่วม"),
  ],
  client_retention_lg: [
    P("Performer", "now", "ขอ Feedback คุณภาพ Lead และยอดปิดการขายจากลูกค้า"),
    P("Marketing", "month", "ปรับฟอร์ม/คำถามคัดกรอง ลด Lead ขยะ"),
    P("Business", "ask", "ลูกค้าเสี่ยงหลุด ขอหัวหน้าเข้าคุยร่วม"),
  ],
  website_performance: [
    P("Performer", "now", "กรอกผล Website Performance ทุกเดือนที่ยังว่าง — เดือนที่ไม่กรอกนับเป็น 0"),
    P("Performer", "month", "ตรวจความเร็ว/Uptime เว็บลูกค้าทุกสัปดาห์ (PageSpeed, Search Console)"),
    P("Business", "ask", "เว็บที่คะแนนต่ำ ขอหัวหน้าอนุมัติเสนองานปรับปรุงเป็น Project แยก"),
  ],
  client_retention: [
    P("Performer", "now", "ลิสต์ลูกค้าที่ส่งงานแก้หลายรอบ หรือใกล้หมดรอบงาน"),
    P("Business", "month", "นัดคุยลูกค้าทุกรายก่อนหมดรอบ พร้อมผลงานและไอเดียรอบถัดไป"),
    P("Business", "ask", "ลูกค้าที่ Brief ไม่ชัดจนงานแก้ซ้ำ ขอหัวหน้าช่วยคุยตกลง Scope"),
  ],
  organic_view_highest: [
    P("Marketing", "now", "ดูคลิปที่ได้วิวสูงสุด 3 อันดับ แล้วทำรูปแบบเดิมต่อ เปลี่ยนแค่หัวข้อ"),
    P("Marketing", "month", "ลงคลิปอย่างน้อยสัปดาห์ละ 3 คลิป และ Hook ให้ชัดใน 3 วินาทีแรก"),
    P("Marketing", "month", "จับเทรนด์/เสียงที่กำลังมาภายใน 48 ชั่วโมง โพสต์ช่วงคนดูเยอะ"),
    P("Business", "ask", "ขอหัวหน้าอนุมัติงบ Boost เล็กน้อยให้คลิปที่เริ่มติด"),
  ],
  creative_done: [
    P("Performer", "now", "รวมงานที่คล้ายกันทำต่อเนื่องเป็นชุด ลดเวลาสลับงาน"),
    P("HR", "month", "เก็บ Template/Asset ที่ใช้ซ้ำได้ไว้ที่เดียว"),
    P("Business", "ask", "Brief ไม่ครบหรือแก้เกิน 2 รอบ ขอหัวหน้าช่วยคุยกับ AM/ลูกค้า"),
  ],
  seo_content_completed: [
    P("Performer", "now", "วางปฏิทินคอนเทนต์ที่เหลือของเดือน ให้ปิดงานได้ทุกสัปดาห์"),
    P("Marketing", "month", "ใช้ Outline มาตรฐาน + Keyword cluster เดียวกันหลายบทความ"),
    P("HR", "ask", "งานล้นมือ ขอหัวหน้าช่วยจัดลำดับความสำคัญ หรือหาคนช่วย"),
  ],
  seo_quotation: [
    P("Performer", "now", "ลิสต์ลูกค้า Media ที่ยังไม่มี SEO"),
    P("Business", "month", "เสนอ SEO Audit ฟรีให้ลูกค้า 3 ราย เป็นประตูไปสู่ใบเสนอราคา"),
    P("Business", "ask", "ขอหัวหน้าช่วยแนะนำลูกค้าจาก AM ทีมอื่น"),
  ],
  revenue_content_1_5m: [
    P("Business", "month", "ขายแพ็กเกจ Content รายเดือนให้ลูกค้าเดิม — รายได้ทีมนับรวม ทุกคนช่วยเพิ่มได้"),
    P("Marketing", "month", "ส่ง Portfolio งานที่ได้ผลดีให้ AM เอาไปเสนอ"),
  ],
  non_media_quotation: [
    P("Business", "now", "ทุกใบเสนอราคา Media ที่กำลังทำ แนบ Non-media อย่างน้อย 1 รายการ"),
  ],
  total_quotation: [
    P("Performer", "now", "Follow-up ใบเสนอราคาที่ค้างเกิน 7 วันทุกใบ จนได้คำตอบ"),
    P("Business", "month", "เติม Pipeline ให้ได้ 3 เท่าของเป้า และตาม Lead ภายใน 24 ชั่วโมง"),
    P("Marketing", "month", "ขอ Referral จากลูกค้าที่พอใจทุกราย"),
    P("Business", "ask", "ดีลใหญ่ที่ติดราคา ขอหัวหน้าช่วยกำหนดราคาหรือเข้าคุยปิดดีล"),
  ],
  kickoff_new_project: [
    P("Performer", "now", "ดีลที่ลูกค้าตอบรับแล้ว นัด Kickoff ภายใน 7 วัน"),
    P("Business", "ask", "ขอหัวหน้าช่วยจัดทีมรองรับ ให้เริ่มงานได้เร็ว"),
  ],
  marketing_leads: [
    P("Marketing", "now", "ดูว่าช่องทางไหนได้ Lead ถูกที่สุด แล้วย้ายเวลา/งบไปที่นั่น"),
    P("Marketing", "month", "ทำ Lead magnet 1 ชิ้น (Checklist, Case study, Webinar)"),
    P("Business", "ask", "ขอหัวหน้าอนุมัติงบโฆษณาเพิ่มให้ช่องทางที่คุ้มที่สุด"),
  ],
  marketing_get_brief: [
    P("Performer", "now", "ส่ง Lead ที่ค้างให้ Sales วันนี้ และตามว่าคุยแล้วหรือยัง"),
    P("Marketing", "month", "เพิ่มคำถามคัดกรองในฟอร์ม (งบ, ธุรกิจ, ช่วงเวลา)"),
    P("Business", "ask", "ขอหัวหน้าช่วยตกลงกับทีม Sales เรื่องเวลาตอบ Lead"),
  ],
  marketing_tiktok_views: [
    P("Marketing", "now", "ดูสถิติคลิปสัปดาห์ที่แล้ว ทำซ้ำรูปแบบที่ได้ผล"),
    P("Marketing", "month", "ลงสม่ำเสมอ + Hook 3 วินาทีแรก + จับเทรนด์"),
  ],
  revenue_seo_250k: [
    P("Business", "month", "ขาย SEO ต่อสัญญารายปีให้ลูกค้าเดิม และ Upsell บทความ/Technical SEO"),
    P("Marketing", "month", "ใช้กราฟ Traffic/อันดับที่ดีขึ้นของลูกค้าเดิมเป็นหลักฐานในการขาย"),
  ],
  revenue_influencer_200k: [
    P("Business", "month", "เสนอ Influencer เป็นส่วนเสริมในแคมเปญ Media ของ AM"),
    P("Marketing", "month", "ทำฐาน KOL ตามหมวดสินค้าพร้อมผลงานเก่า"),
    P("Business", "ask", "ขอหัวหน้าช่วยให้ AM ส่งต่อลูกค้าที่เหมาะกับ Influencer"),
  ],
  campaign_per_quarter_30: [
    P("Performer", "now", "แตกเป้าเป็นรายสัปดาห์ (ประมาณ 2–3 แคมเปญ) และเช็กทุกวันจันทร์"),
    P("Business", "month", "ทำแพ็กเกจแคมเปญขนาดเล็ก ราคาเข้าถึงง่าย"),
  ],
  recruiting_rate: [
    P("Performer", "now", "อัปเดตสถานะทุกตำแหน่งใน ForeTalent วันนี้ ตัวเลขดึงอัตโนมัติจากระบบ"),
    P("HR", "month", "ทุก Request ต้องมี Shortlist ภายใน 7 วัน และเคลียร์ Backlog ที่ค้าง"),
    P("HR", "month", "เปิด Pipeline ล่วงหน้าสำหรับตำแหน่งที่จ้างบ่อย (AM, PPM, Graphic)"),
    P("HR", "ask", "ขอหัวหน้าทีมที่เปิดตำแหน่งให้นัดสัมภาษณ์ภายใน 48 ชั่วโมงหลังผ่านคัด"),
  ],
  lead_acquisition_resume: [
    P("HR", "now", "รีโพสต์งานทุกช่องทาง (JobsDB, LinkedIn, Facebook groups)"),
    P("Marketing", "month", "ทำโพสต์ Employer branding (ชีวิตในทีม, ผลงาน)"),
    P("HR", "ask", "ขออนุมัติรางวัล Referral ให้พนักงานแนะนำคน"),
  ],
  retention_rate: [
    P("HR", "now", "นัด 1:1 กับพนักงานใหม่ที่ใกล้ครบทดลองงาน"),
    P("HR", "month", "ทำ Onboarding plan 30/60/90 วัน และพี่เลี้ยงทุกคน"),
    P("HR", "ask", "พนักงานใหม่ที่มีแววไม่ผ่าน ขอหัวหน้าทีมร่วมวางแผนพัฒนา"),
  ],
  reconcile_income_expense: [
    P("Performer", "now", "กระทบยอดรายการที่ค้างของเดือนนี้ รายการที่ไม่ตรงให้ตามภายใน 3 วัน"),
    P("HR", "month", "ทำ Checklist ปิดงบรายเดือน กำหนดวันส่งเอกสารให้ทุกทีม"),
    P("Business", "ask", "ทีมที่ส่งเอกสารช้า ขอหัวหน้าช่วยกำกับ"),
  ],
  tax_penalty_cap: [
    P("Performer", "now", "ทำปฏิทินยื่นภาษี (ภ.ง.ด.1/3/53, ภ.พ.30) และตั้งเตือนล่วงหน้า 5 วันทำการ"),
    P("Business", "month", "ตรวจเอกสารภาษีซื้อ/ขายให้ครบก่อนยื่น"),
  ],
  overdue_debt_ratio: [
    P("Performer", "now", "ทำ AR aging วันนี้ ยอดเกิน 30 วันต้องมีคนตามและวันที่ลูกค้าสัญญาจ่าย"),
    P("Business", "month", "ส่ง Invoice ทันทีที่งานจบ และเตือนลูกค้าก่อนครบกำหนด 3 วัน"),
    P("Business", "ask", "หนี้ค้างเกิน 60 วัน ขอหัวหน้า/AM เจ้าของลูกค้าตามร่วม"),
  ],
};

const GENERIC: Play[] = [
  P("Performer", "now", "เปิดหน้า บันทึก KPI เช็กว่ากรอกครบทุกเดือนพร้อมหลักฐาน"),
  P("Performer", "month", "แตกเป้าเดือนเป็นรายสัปดาห์ แล้วเช็กตัวเลขตัวเองทุกวันจันทร์"),
  P("HR", "ask", "นัดคุยกับหัวหน้า 15 นาที: บอกว่า KPI ไหนติด ติดเพราะอะไร และขอให้ช่วยอะไร"),
];

export type CoachItem = {
  topicId: string;
  label: string;
  /** This quarter's % now, 0..100 */
  pctNow: number | null;
  /** Points the quarter score gains if the rest of the quarter goes to plan (100%) */
  quarterGain: number;
  /** Plain-language reason this KPI is a priority */
  why: string;
  /** Concrete number to hit, when it can be computed */
  need: string | null;
  plays: Play[];
};

export type Coach = {
  quarter: number;
  quarterScore: number | null;
  /** Quarter score if every priority below reaches its plan */
  potential: number | null;
  /** Year score if that happens */
  yearPotential: number | null;
  items: CoachItem[];
  strengths: string[];
  blanks: string[];
  habits: Play[];
  /** Every move for the priority KPIs, grouped by when: now · this month · ask the manager */
  plan: Record<When, (Play & { kpi: string | null })[]>;
};

const pct100 = (p: number | null | undefined) => (p == null ? null : p * 100);

/** Build advice from the person's own numbers. `today` = YYYY-MM-DD (Bangkok). */
export function buildCoach(core: CoreResult, today: string, quarterSum: boolean): Coach | null {
  const nowMk = today.slice(0, 7);
  const qNow = Math.ceil(Number(nowMk.slice(5)) / 3);
  const open = core.quarters.find((q) => q.q === qNow && !q.closed) ?? [...core.quarters].reverse().find((q) => !q.closed);
  if (!open) return null;
  const qMonths = [1, 2, 3].map((i) => `${nowMk.slice(0, 4)}-${String((open.q - 1) * 3 + i).padStart(2, "0")}`);
  const rows = core.rows.filter((r) => r.quarters.some((q) => q.q === open.q && q.pct !== null));
  const n = rows.length;
  if (!n) return null;

  const items: CoachItem[] = [];
  const strengths: string[] = [];
  const blanks: string[] = [];
  let gainSum = 0;

  for (const r of rows) {
    const c = r.quarters.find((q) => q.q === open.q)!;
    const p = c.pct ?? 0;
    const label = r.topic.shortLabel ?? r.topic.label;
    const done = new Set(c.months.filter((m) => m.actual !== null && !m.missing).map((m) => m.month));
    const missing = c.months.filter((m) => m.missing).map((m) => m.month);
    const left = qMonths.filter((mk) => mk >= nowMk && !done.has(mk) && !missing.includes(mk));
    for (const m of missing) blanks.push(`${label} เดือน ${Number(m.slice(5))}`);

    let newP = p;
    let need: string | null = null;
    const lastTarget = [...c.months].reverse().find((m) => m.target !== null)?.target ?? null;
    if (r.rule.period === "quarter") {
      newP = 1;
      if (c.target != null) need = `ไตรมาสนี้ต้องได้ ${formatValue(c.target, r.topic.kind)}${c.actual != null ? ` (ตอนนี้ ${formatValue(c.actual, r.topic.kind)})` : ""}`;
    } else if (r.rule.agg === "sum" && quarterSum) {
      // judged on the quarter total: what the remaining months must bring in
      const fullTarget = (c.target ?? 0) + left.length * (lastTarget ?? 0);
      const gap = fullTarget - (c.actual ?? 0);
      newP = fullTarget > 0 ? Math.min(1, ((c.actual ?? 0) + Math.max(0, gap)) / fullTarget) : p;
      if (left.length && gap > 0) need = `อีก ${left.length} เดือนที่เหลือ ต้องทำให้ได้ ${formatValue(gap / left.length, r.topic.kind)} ต่อเดือน (รวม ${formatValue(gap, r.topic.kind)})`;
    } else {
      // each month scored on its own and averaged: a 100% month is added to the average
      const k = c.months.length;
      newP = (p * k + left.length) / (k + left.length || 1);
      if (left.length && lastTarget != null) need = `เดือนที่เหลือ: ${r.topic.direction === "down_good" ? "ไม่เกิน" : "ให้ได้"} ${formatValue(lastTarget, r.topic.kind)} ต่อเดือน`;
    }
    // filling a blank month back in is worth the most per minute of work
    if (missing.length) {
      const k = c.months.length;
      newP = Math.max(newP, (p * k + missing.length * 0.8) / k);
    }
    const quarterGain = ((newP - p) * 100) / n;
    gainSum += quarterGain;

    // trend across closed quarters
    const prev = r.quarters.filter((q) => q.q < open.q && q.pct !== null).map((q) => q.pct!);
    const trend = prev.length ? p - prev[prev.length - 1] : 0;

    if (p >= 0.95 && !missing.length) {
      strengths.push(`${label} ${Math.round(p * 100)}%`);
      continue;
    }
    const why = [
      missing.length ? `มีเดือนที่ไม่ได้กรอก (${missing.map((m) => Number(m.slice(5))).join(", ")}) ซึ่งนับเป็น 0` : null,
      `ไตรมาสนี้ได้ ${Math.round(p * 100)}%`,
      trend <= -0.1 ? `ลดลงจากไตรมาสก่อน ${Math.round(-trend * 100)} จุด` : trend >= 0.1 ? `ดีขึ้นจากไตรมาสก่อน ${Math.round(trend * 100)} จุด รักษาไว้` : null,
      prev.length >= 2 && prev.every((x) => x < 0.6) && p < 0.6 ? "ต่ำกว่า 60% มาตลอดปี เป็นจุดอ่อนหลัก" : null,
    ].filter(Boolean).join(" · ");
    const plays = [
      ...(missing.length ? [P("Performer", "now", `กรอกตัวเลขเดือนที่ขาด (${missing.map((m) => Number(m.slice(5))).join(", ")}) ในหน้า บันทึก KPI พร้อมหลักฐาน — เพิ่มคะแนนได้เร็วที่สุด`)] : []),
      ...(PLAYBOOK[r.topic.id] ?? GENERIC),
    ];
    items.push({ topicId: r.topic.id, label, pctNow: pct100(c.pct), quarterGain, why, need, plays });
  }

  items.sort((a, b) => b.quarterGain - a.quarterGain);
  const quarterScore = open.score;
  const potential = quarterScore == null ? null : Math.min(100, quarterScore + gainSum);
  const scored = core.quarters.filter((q) => q.score !== null);
  const yearPotential = potential == null || !scored.length ? null
    : scored.reduce((s, q) => s + (q.q === open.q ? potential : q.score!), 0) / scored.length;

  return {
    quarter: open.q,
    quarterScore,
    potential,
    yearPotential,
    items: items.slice(0, 3),
    plan: groupPlan(items.slice(0, 3), GENERIC),
    strengths,
    blanks,
    habits: GENERIC,
  };
}

function groupPlan(items: CoachItem[], generic: Play[]): Coach["plan"] {
  const plan: Coach["plan"] = { now: [], month: [], ask: [] };
  const seen = new Set<string>();
  for (const it of items) for (const p of it.plays) {
    if (seen.has(p.text)) continue;
    seen.add(p.text);
    plan[p.when].push({ ...p, kpi: it.label });
  }
  for (const p of generic) if (!seen.has(p.text)) plan[p.when].push({ ...p, kpi: null });
  return plan;
}

/** C-Level: advice on the teams they own — the weakest team weighted by months is the lever. */
export function buildClevelCoach(teams: { name: string; score: number | null; months: number }[], teamScore: number | null, teamMin: number) {
  const total = teams.reduce((s, t) => s + t.months, 0) || 1;
  const levers = teams
    .filter((t) => t.score !== null && t.score < 80)
    .map((t) => ({ ...t, weight: t.months / total, gainIf70: Math.max(0, 70 - t.score!) * (t.months / total) }))
    .sort((a, b) => b.gainIf70 - a.gainIf70)
    .slice(0, 3);
  const gap = teamScore == null ? null : Math.max(0, teamMin - teamScore);
  const plays: Play[] = [
    P("HR", "now", "ให้หัวหน้าทีมเช็กว่าทุกคนกรอก KPI ครบ — คนที่ไม่กรอกทำให้ทีมได้ 0 ในเดือนนั้น"),
    P("Business", "now", "นัดหัวหน้าทีมที่อ่อนที่สุด 15 นาทีในสัปดาห์นี้: KPI ไหนต่ำ ใครทำอะไร เสร็จเมื่อไร"),
    P("Marketing", "month", "ให้ทีมที่ได้ผลดีแบ่งวิธีทำงานให้ทีมที่อ่อน (Show & tell)"),
    P("HR", "month", "คนที่ต่ำกว่า 50% สองไตรมาสติด ต้องมีแผนพัฒนา (PIP) พร้อมพี่เลี้ยง"),
    P("Performer", "month", "ตั้งเป้ารายเดือนของทีมให้ทุกคนเห็นตรงกัน และฉลองเมื่อทีมถึงเป้า"),
  ];
  return { gap, levers, plays };
}
