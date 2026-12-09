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
export type Play = { lens: Lens; text: string };

/** 3–4 concrete moves per KPI. Keep each line an action someone can start this week. */
const PLAYBOOK: Partial<Record<KpiTopic, Play[]>> = {
  churn_rate: [
    { lens: "Business", text: "ทำ Account Health ทุกต้นเดือน: ลูกค้าที่ผลงานต่ำกว่าเป้า 2 เดือนติด หรือเงียบเกิน 2 สัปดาห์ = เสี่ยงหลุด ต้องมีแผนกู้ภายใน 7 วัน" },
    { lens: "Business", text: "นัด Review ผลงานกับลูกค้าทุกเดือน พร้อมตัวเลขและสิ่งที่จะทำต่อ อย่ารอให้ลูกค้าเป็นฝ่ายถาม" },
    { lens: "Marketing", text: "เสนอไอเดีย/ช่องทางใหม่ให้ลูกค้าเดิมอย่างน้อยไตรมาสละ 1 ครั้ง ลูกค้าที่เห็นของใหม่ต่อเนื่องอยู่นานกว่า" },
    { lens: "Performer", text: "จด Red flag ของลูกค้าทุกรายใน ClickUp แล้วแจ้งหัวหน้าก่อนลูกค้าแจ้งยกเลิก ไม่ใช่หลัง" },
  ],
  portfolio_retention: [
    { lens: "Business", text: "ลิสต์สัญญาที่จะหมดใน 90 วัน แล้วคุยต่อสัญญาก่อนหมดอย่างน้อย 45 วัน" },
    { lens: "Business", text: "ผูกลูกค้าด้วยแผนรายไตรมาส (Quarter plan) แทนงานรายครั้ง ให้ลูกค้าเห็นภาพยาว" },
    { lens: "Performer", text: "ลูกค้าทุกรายต้องมีผู้ติดต่อฝั่งเรามากกว่า 1 คน กันลูกค้าหลุดตอนคนลา/ลาออก" },
  ],
  media_spending: [
    { lens: "Business", text: "ดูลูกค้าที่ Spend ต่ำกว่างบที่ตกลงทุกสัปดาห์ ไม่ใช่สิ้นเดือน — งบที่ไม่ได้ใช้คือยอดที่หายไปเลย" },
    { lens: "Marketing", text: "เสนอ Scale แคมเปญที่ ROAS/CPL ดีกว่าเป้า พร้อมตัวเลขยืนยัน ลูกค้าเพิ่มงบเมื่อเห็นผล" },
    { lens: "Marketing", text: "วางแผนเทศกาล/ซีซันล่วงหน้า 1 เดือน (11.11, 12.12, ปีใหม่) ให้ลูกค้าอนุมัติงบเพิ่มทัน" },
    { lens: "Performer", text: "เช็ก Pacing ทุกวันจันทร์: Spend จริง vs งบรายวัน ปรับก่อนหลุด" },
  ],
  management_fee: [
    { lens: "Business", text: "ทบทวนลูกค้าที่ค่าบริการต่ำกว่าปริมาณงานจริง แล้วเสนอปรับแพ็กเกจในรอบต่อสัญญา" },
    { lens: "Business", text: "ขาย Service เสริมให้ลูกค้าเดิม (Content, Social, SEO) — ปิดง่ายกว่าหาลูกค้าใหม่" },
    { lens: "Performer", text: "ตามวางบิลให้ตรงรอบ ยอดที่ยังไม่ออก Invoice ไม่ถูกนับ" },
  ],
  am_media_fee: [
    { lens: "Business", text: "เป้าเป็นรายเดือน: ดูยอดสะสมกลางเดือนทุกครั้ง ถ้าต่ำกว่าครึ่งเป้า ต้องหาแผนเพิ่มทันที" },
    { lens: "Business", text: "ลูกค้าที่ Spend โตแต่ค่า Media Fee คงที่ ให้คุยปรับ % หรือขั้นค่าบริการ" },
    { lens: "Marketing", text: "เสนอแพลตฟอร์มใหม่ (TikTok, LINE, Shopee Ads) ให้ลูกค้าเดิม เพิ่มทั้ง Spend และ Fee" },
    { lens: "Performer", text: "ปิด Invoice ทุกสิ้นเดือนให้ครบ ยอดนับจาก PEAK" },
  ],
  am_social_fee: [
    { lens: "Business", text: "เสนอ Social retainer รายเดือนให้ลูกค้า Media ที่ยังไม่มี Social กับเรา" },
    { lens: "Marketing", text: "ทำตัวอย่างคอนเทนต์ 2–3 ชิ้นให้ลูกค้าเห็นก่อนขาย ปิดง่ายกว่าเสนอแค่ราคา" },
    { lens: "Performer", text: "ตั้งเป้าเสนอ Social อย่างน้อย 2 ลูกค้าต่อเดือน และติดตามจนได้คำตอบ" },
  ],
  content_fee: [
    { lens: "Business", text: "รวมงาน Content รายครั้งเป็นแพ็กเกจรายเดือน ยอดนิ่งกว่าและวางแผนทีมได้" },
    { lens: "Marketing", text: "ใช้ผลงานที่ยอดวิวดีเป็น Case study ขายต่อให้ลูกค้ารายอื่น" },
  ],
  qcs: [
    { lens: "Business", text: "ถามความพึงพอใจสั้น ๆ ทุกเดือน ไม่ต้องรอแบบประเมินรายไตรมาส จะได้แก้ทัน" },
    { lens: "HR", text: "ตอบลูกค้าภายในวันทำการเดียวกัน และสรุปงาน/ตัวเลขให้ลูกค้าทุกสัปดาห์" },
    { lens: "Performer", text: "ทุกคำติชมของลูกค้า ต้องมีงานแก้และวันเสร็จ แล้วแจ้งลูกค้ากลับเมื่อแก้เสร็จ" },
  ],
  kpi_hit_100: [
    { lens: "Business", text: "เรียงลูกค้าจากห่างเป้ามากสุด แล้วโฟกัส 3 รายแรกก่อน — ได้คะแนนคืนเร็วที่สุด" },
    { lens: "Marketing", text: "ลูกค้าที่ไม่ถึงเป้า: ทดสอบ Creative/Audience ใหม่อย่างน้อย 2 ชุดต่อสัปดาห์ ตัดชุดที่แพ้ทิ้งเร็ว" },
    { lens: "Business", text: "ถ้าเป้าลูกค้าไม่สมจริง ให้คุยปรับเป้ากับลูกค้าตั้งแต่ต้นเดือน ไม่ใช่ปลายเดือน" },
    { lens: "Performer", text: "เช็ก KPI ลูกค้าทุกวันจันทร์ ทำ Action list รายลูกค้า" },
  ],
  client_retention_ecom: [
    { lens: "Business", text: "ลูกค้า eCom ที่ยอดขายลด 2 เดือนติด ต้องมีแผนกู้ (Promotion, Feed, Shopping Ads) ส่งภายในสัปดาห์" },
    { lens: "Performer", text: "ตรวจเว็บ/ร้านค้าลูกค้าทุกสัปดาห์ เจอปัญหาให้แจ้งก่อนลูกค้าเจอเอง" },
  ],
  client_retention_lg: [
    { lens: "Business", text: "ลูกค้า Lead Gen สนใจคุณภาพ Lead มากกว่าจำนวน — ขอ Feedback ยอดปิดจากลูกค้าทุกเดือน" },
    { lens: "Marketing", text: "ปรับฟอร์ม/คำถามคัดกรอง ลด Lead ขยะ ให้ลูกค้าเห็นต้นทุนต่อการปิดการขายดีขึ้น" },
  ],
  website_performance: [
    { lens: "Performer", text: "ตรวจความเร็ว/Uptime เว็บลูกค้าทุกสัปดาห์ (PageSpeed, Search Console) และกรอกผลทุกเดือน — เดือนที่ไม่กรอกคือ 0" },
    { lens: "Business", text: "เว็บที่คะแนนต่ำ ให้เสนองานปรับปรุงเป็น Project แยก ได้ทั้งคะแนนและรายได้" },
  ],
  client_retention: [
    { lens: "Business", text: "นัดคุยลูกค้าทุกรายก่อนหมดรอบงาน พร้อมผลงานและไอเดียรอบถัดไป" },
    { lens: "Performer", text: "ลูกค้าที่ส่งงานแก้หลายรอบ = สัญญาณเสี่ยง แจ้งหัวหน้าและปรับ Brief ให้ชัด" },
  ],
  organic_view_highest: [
    { lens: "Marketing", text: "3 วินาทีแรกต้องมี Hook ชัด (คำถาม, ผลลัพธ์, ความขัดแย้ง) — วัดจาก Retention 3s ของคลิปเก่า" },
    { lens: "Marketing", text: "ทำซ้ำรูปแบบที่เคยได้วิวสูงสุด แล้วเปลี่ยนแค่หัวข้อ ดีกว่าคิดใหม่ทุกครั้ง" },
    { lens: "Marketing", text: "จับเทรนด์/เสียงที่กำลังมาภายใน 48 ชั่วโมง และโพสต์ช่วงคนดูเยอะ" },
    { lens: "Performer", text: "ตั้งเป้าลงคลิปสม่ำเสมอ สัปดาห์ละอย่างน้อย 3 คลิป — โอกาสได้คลิปพีคมาจากจำนวน" },
  ],
  creative_done: [
    { lens: "Performer", text: "แบ่งงานเป็นชุด (Batch) ทำแบบเดียวกันต่อเนื่อง ลดเวลาสลับงาน" },
    { lens: "HR", text: "เก็บ Template/Asset ที่ใช้ซ้ำได้ไว้ที่เดียว ลดเวลาเริ่มงานใหม่" },
    { lens: "Business", text: "Brief ไม่ครบอย่าเพิ่งเริ่ม — งานแก้ซ้ำคือสาเหตุหลักที่ทำให้จำนวนงานไม่ถึง" },
  ],
  seo_content_completed: [
    { lens: "Performer", text: "วางปฏิทินคอนเทนต์ล่วงหน้า 1 เดือน และปิดงานให้ได้ทุกสัปดาห์ ไม่สะสมไว้ปลายเดือน" },
    { lens: "Marketing", text: "ใช้ Outline มาตรฐาน + Keyword cluster เดียวกันหลายบทความ เขียนเร็วขึ้นและติดอันดับดีขึ้น" },
  ],
  seo_quotation: [
    { lens: "Business", text: "เสนอ SEO Audit ฟรีให้ลูกค้า Media ที่ยังไม่มี SEO — เป็นประตูไปสู่ใบเสนอราคา" },
    { lens: "Marketing", text: "เตรียม Case study SEO ที่มีกราฟ Traffic ขึ้นจริง 2–3 เคส ใช้ทุกการเสนอขาย" },
  ],
  revenue_content_1_5m: [
    { lens: "Business", text: "ขายแพ็กเกจ Content รายเดือนให้ลูกค้าเดิม — รายได้ทีมนับรวม ทุกคนช่วยเพิ่มได้" },
    { lens: "Marketing", text: "ใช้ผลงานที่ได้ผลดีของทีมเป็น Portfolio ให้ AM เอาไปเสนอ" },
  ],
  non_media_quotation: [
    { lens: "Business", text: "ทุกใบเสนอราคา Media ให้แนบ Non-media อย่างน้อย 1 รายการ (Content, SEO, KOL)" },
  ],
  total_quotation: [
    { lens: "Business", text: "เติม Pipeline ให้ได้ 3 เท่าของเป้า — ใบเสนอราคาที่ปิดได้จริงมักราว 1 ใน 3" },
    { lens: "Business", text: "ตาม Lead ภายใน 24 ชั่วโมง และนัดคุยให้ได้ภายในสัปดาห์เดียวกัน" },
    { lens: "Marketing", text: "ขอ Referral จากลูกค้าที่พอใจทุกราย — ปิดง่ายกว่า Lead เย็น" },
    { lens: "Performer", text: "Follow-up ทุกใบเสนอราคาที่ค้างเกิน 7 วัน จนได้คำตอบ ใช่หรือไม่ใช่" },
  ],
  kickoff_new_project: [
    { lens: "Business", text: "ใบเสนอราคาที่ลูกค้าตอบรับแล้ว ให้นัด Kickoff ภายใน 7 วัน อย่าปล่อยให้เย็น" },
    { lens: "Performer", text: "เตรียมเอกสาร Kickoff มาตรฐาน (Scope, Timeline, ผู้ติดต่อ) ให้พร้อมก่อนปิดดีล" },
  ],
  marketing_leads: [
    { lens: "Marketing", text: "ดูว่าช่องทางไหนได้ Lead ถูกสุด แล้วย้ายงบ/เวลาไปที่ช่องทางนั้น" },
    { lens: "Marketing", text: "ทำ Lead magnet (Checklist, Case study, Webinar) ให้คนมีเหตุผลกรอกฟอร์ม" },
    { lens: "Performer", text: "โพสต์และยิงแอดสม่ำเสมอทุกสัปดาห์ Lead มาจากความต่อเนื่อง" },
  ],
  marketing_get_brief: [
    { lens: "Business", text: "ส่ง Lead ให้ Sales ภายในวัน และตามว่าคุยแล้วหรือยังภายใน 48 ชั่วโมง" },
    { lens: "Marketing", text: "คัดกรอง Lead ตั้งแต่ฟอร์ม (งบ, ธุรกิจ, ช่วงเวลา) เพิ่มอัตราได้ Brief" },
  ],
  marketing_tiktok_views: [
    { lens: "Marketing", text: "Hook 3 วินาทีแรก + ลงสม่ำเสมอ + จับเทรนด์ — 3 อย่างนี้ขับยอดวิวมากที่สุด" },
    { lens: "Performer", text: "ดูสถิติคลิปทุกสัปดาห์ ทำซ้ำรูปแบบที่ได้ผล ตัดรูปแบบที่ไม่ได้ผล" },
  ],
  revenue_seo_250k: [
    { lens: "Business", text: "ขาย SEO ต่อสัญญารายปีให้ลูกค้าเดิม และ Upsell บทความ/Technical SEO" },
    { lens: "Marketing", text: "ใช้กราฟ Traffic/อันดับที่ดีขึ้นของลูกค้าเดิมเป็นหลักฐานในการขาย" },
  ],
  revenue_influencer_200k: [
    { lens: "Business", text: "เสนอ Influencer เป็นส่วนเสริมในทุกแคมเปญ Media ของ AM" },
    { lens: "Marketing", text: "ทำฐาน KOL ตามหมวดสินค้าพร้อมผลงานเก่า เสนอได้เร็วและน่าเชื่อถือ" },
  ],
  campaign_per_quarter_30: [
    { lens: "Performer", text: "แตกเป้าเป็นรายสัปดาห์ (ประมาณ 2–3 แคมเปญ/สัปดาห์) และเช็กทุกวันจันทร์" },
    { lens: "Business", text: "ทำแพ็กเกจแคมเปญขนาดเล็กราคาเข้าถึงง่าย เพิ่มจำนวนแคมเปญที่ปิดได้" },
  ],
  recruiting_rate: [
    { lens: "HR", text: "ทุก Request ต้องมีวันที่ต้องได้คนและ Shortlist ภายใน 7 วัน — Backlog ที่ค้างทำให้ Rate ตก" },
    { lens: "HR", text: "เปิด Pipeline ล่วงหน้าสำหรับตำแหน่งที่จ้างบ่อย (AM, PPM, Graphic) ไม่ต้องเริ่มจากศูนย์ทุกครั้ง" },
    { lens: "HR", text: "นัดหัวหน้าทีมสัมภาษณ์ภายใน 48 ชั่วโมงหลังผ่านคัด ลดเวลาที่ผู้สมัครหลุดไปที่อื่น" },
    { lens: "Performer", text: "อัปเดตสถานะใน ForeTalent ทุกวัน ตัวเลขดึงอัตโนมัติจากระบบ" },
  ],
  lead_acquisition_resume: [
    { lens: "HR", text: "โพสต์งานหลายช่องทาง (JobsDB, LinkedIn, Facebook groups, มหาวิทยาลัย) และรีโพสต์ทุกสัปดาห์" },
    { lens: "Marketing", text: "ทำโพสต์รับสมัครแบบ Employer branding (ชีวิตในทีม, ผลงาน) ได้ Resume มากกว่าโพสต์แค่ JD" },
    { lens: "HR", text: "ให้พนักงานแนะนำคน (Referral) พร้อมรางวัล — ได้คนเร็วและอยู่นาน" },
  ],
  retention_rate: [
    { lens: "HR", text: "คุย 1:1 กับพนักงานใหม่สัปดาห์ที่ 2, เดือนที่ 1 และก่อนครบทดลองงาน จับปัญหาก่อนลาออก" },
    { lens: "HR", text: "มี Onboarding plan 30/60/90 วัน และพี่เลี้ยงทุกคน" },
  ],
  reconcile_income_expense: [
    { lens: "Performer", text: "กระทบยอดทุกสัปดาห์ ไม่สะสมไว้ปลายเดือน รายการที่ไม่ตรงให้ตามภายใน 3 วัน" },
    { lens: "HR", text: "ทำ Checklist ปิดงบรายเดือน และกำหนดวันส่งเอกสารให้ทุกทีมชัดเจน" },
  ],
  tax_penalty_cap: [
    { lens: "Performer", text: "ทำปฏิทินยื่นภาษี (ภ.ง.ด.1/3/53, ภ.พ.30) และเตือนล่วงหน้า 5 วันทำการ" },
    { lens: "Business", text: "ตรวจเอกสารภาษีซื้อ/ขายให้ครบก่อนยื่น เบี้ยปรับส่วนใหญ่มาจากยื่นช้าหรือเอกสารไม่ครบ" },
  ],
  overdue_debt_ratio: [
    { lens: "Business", text: "ทำ AR aging ทุกสัปดาห์ ยอดเกิน 30 วันต้องมีคนตามและวันที่ลูกค้าสัญญาจ่าย" },
    { lens: "Business", text: "ส่ง Invoice ทันทีที่งานจบ และเตือนก่อนครบกำหนด 3 วัน" },
    { lens: "HR", text: "ให้ AM เป็นเจ้าของการตามหนี้ลูกค้าตัวเองร่วมกับบัญชี" },
  ],
};

const GENERIC: Play[] = [
  { lens: "Performer", text: "แตกเป้าไตรมาสเป็นรายสัปดาห์ แล้วเช็กตัวเลขตัวเองทุกวันจันทร์" },
  { lens: "HR", text: "คุยกับหัวหน้าทุก 2 สัปดาห์ว่าติดอะไร และขอความช่วยเหลือให้เร็ว" },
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
      ...(missing.length ? [{ lens: "Performer" as Lens, text: `กรอกตัวเลขเดือนที่ขาดในหน้า บันทึก KPI พร้อมหลักฐาน — เป็นวิธีเพิ่มคะแนนที่เร็วที่สุด` }] : []),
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
    strengths,
    blanks,
    habits: GENERIC,
  };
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
    { lens: "Business", text: "ทุกสัปดาห์ดู KPI ของทีมที่อ่อนที่สุด กับหัวหน้าทีม 15 นาที — ตัวเลขไหนต่ำ ใครทำอะไร เสร็จเมื่อไร" },
    { lens: "HR", text: "คนที่ไม่กรอกตัวเลขทำให้ทีมได้ 0 ในเดือนนั้น ให้หัวหน้าทีมเช็กการกรอกทุกวันที่ 5 ของเดือน" },
    { lens: "HR", text: "คนที่ต่ำกว่า 50% สองไตรมาสติด ต้องมีแผนพัฒนา (PIP) ชัดเจน พร้อมพี่เลี้ยง" },
    { lens: "Marketing", text: "ให้ทีมที่ได้ผลดีแบ่งวิธีทำงานให้ทีมที่อ่อน (Show & tell เดือนละครั้ง)" },
    { lens: "Performer", text: "ตั้งเป้ารายเดือนของทีมให้ทุกคนเห็นตรงกัน และฉลองเมื่อทีมถึงเป้า" },
  ];
  return { gap, levers, plays };
}
