/**
 * Performance 360 question set v2 (Culture + JD, approved 2026-12-08).
 * Seed source only — the live wording lives in review_questions and admins edit it at
 * /performance-360/admin/questions. Re-seeding never overwrites edited rows.
 */
import type { JobFamily, JobLevel } from "./job-profile";
import type { ReviewFormKey } from "./review-constants";

export type QSection = "A" | "B" | "C" | "D" | "E";
export type QAxis = "integrity" | "communication" | "accountability" | "role" | "leadership" | "overall" | "written";

export type BankQuestion = {
  code: string;
  section: QSection;
  axis: QAxis;
  family?: JobFamily;
  type: "scale" | "text";
  scaleKind?: "level" | "agree";
  countsInScore?: boolean;
  prompt: string;
  /** A/C: {"1","3","5"} · B: what a 3 looks like per level {"L1".."L4"} */
  anchors?: Record<string, string>;
  forms: ReviewFormKey[];
};

export const AXIS_LABEL: Record<QAxis, string> = {
  integrity: "Integrity",
  communication: "In Communication",
  accountability: "In Accountability",
  role: "งานตามตำแหน่ง",
  leadership: "ภาวะผู้นำ",
  overall: "ภาพรวม",
  written: "เขียนตอบ",
};

export const SECTION_LABEL: Record<QSection, string> = {
  A: "A · Core Value (ทุกคน)",
  B: "B · งานตามตำแหน่ง (แยกทีม แยกระดับ)",
  C: "C · ภาวะผู้นำ (คนที่มีลูกน้อง)",
  D: "D · ภาพรวม (ไม่นับเข้าคะแนน)",
  E: "E · เขียนตอบ Continue / Start / Stop",
};

const ALL: ReviewFormKey[] = ["downward", "peer", "self_ic", "self_manager", "upward"];
const ROLE_FORMS: ReviewFormKey[] = ["downward", "peer", "self_ic", "self_manager"];

/** Level bar with gaps filled from the nearest level that has text. */
function lv(l1?: string, l2?: string, l3?: string, l4?: string): Record<JobLevel, string> {
  const arr = [l1, l2, l3, l4];
  const pick = (i: number) => {
    for (let d = 0; d < 4; d++) {
      if (arr[i - d]) return arr[i - d]!;
      if (arr[i + d]) return arr[i + d]!;
    }
    return "";
  };
  return { L1: pick(0), L2: pick(1), L3: pick(2), L4: pick(3) };
}

const a = (one: string, three: string, five: string) => ({ "1": one, "3": three, "5": five });

const role = (family: JobFamily, code: string, prompt: string, anchors: Record<JobLevel, string>): BankQuestion => ({
  code, section: "B", axis: "role", family, type: "scale", prompt, anchors, forms: ROLE_FORMS,
});

export const QUESTION_BANK: BankQuestion[] = [
  // ---------------------------------------------------------------- A · Core Value
  { code: "A1", section: "A", axis: "integrity", type: "scale", forms: ALL,
    prompt: "ทำตามที่รับปากไว้ ครบ และตรงเวลา",
    anchors: a("พลาดกำหนดบ่อย หรือต้องถูกทวงถึงจะรู้ว่าไม่เสร็จ", "ส่งตามที่รับปากเกือบทุกครั้ง", "ไว้ใจได้เต็มที่ ไม่ต้องตาม รับปากเท่าที่ทำได้จริงเสมอ") },
  { code: "A2", section: "A", axis: "integrity", type: "scale", forms: ALL,
    prompt: "เมื่อรู้ว่าจะทำไม่ได้: แจ้ง → เก็บกวาดผลกระทบ → ตั้งคำมั่นใหม่",
    anchors: a("เงียบจนเลยกำหนด", "แจ้งก่อนกำหนด พร้อมเสนอวันใหม่", "แจ้งทันทีที่รู้ รับผิดชอบผลกระทบ และทำตามคำมั่นใหม่ได้") },
  { code: "A3", section: "A", axis: "communication", type: "scale", forms: ALL,
    prompt: "สื่อสารสั้น ชัด บอกเรื่องสำคัญที่สุดก่อน แล้วค่อยลงรายละเอียด",
    anchors: a("วกวน ต้องถามกลับหลายรอบ หรือเกิดงานผิดเพราะเข้าใจไม่ตรงกัน", "สื่อสารเข้าใจได้ บางครั้งต้องถามเพิ่ม", "ชัดจนแทบไม่ต้องถามกลับ คนอื่นเอาไปเป็นตัวอย่าง") },
  { code: "A4", section: "A", axis: "communication", type: "scale", forms: ALL,
    prompt: "ฟังจนเข้าใจ เช็คความเข้าใจ และตกลงความคาดหวังกันตั้งแต่ต้น",
    anchors: a("คิดไปเอง ผลงานไม่ตรงที่อีกฝ่ายต้องการ", "ถามเมื่อไม่แน่ใจ", "สรุปทวนและตกลงขอบเขต เวลา และผลลัพธ์ที่คาดไว้ตั้งแต่เริ่มงาน ไม่มีเซอร์ไพรส์") },
  { code: "A5", section: "A", axis: "accountability", type: "scale", forms: ALL,
    prompt: "เห็นปัญหาแล้วรับเป็นเจ้าของ ไม่โทษคนอื่น ไม่หาข้ออ้าง ไม่เพิกเฉย",
    anchors: a("โทษคนอื่นหรือระบบ หรือทำเป็นไม่เห็น", "รับผิดชอบปัญหาในงานของตัวเอง", "เห็นปัญหาก่อนคนอื่นแล้วลงมือเอง แม้อยู่ขอบงาน พร้อมดึงคนที่เกี่ยวข้องมาแก้") },
  { code: "A6", section: "A", axis: "accountability", type: "scale", forms: ALL,
    prompt: "โฟกัสที่ผลลัพธ์ของลูกค้าหรือทีม ไม่ใช่แค่ทำงานให้เสร็จ",
    anchors: a("ทำตามสั่งแล้วจบ ไม่ติดตามผล", "ติดตามผลงานของตัวเองและรายงานได้", "เชื่อมงานกับเป้าธุรกิจหรือ ROI บอกข้อจำกัด และเสนอสิ่งที่จะปรับรอบถัดไปเอง") },

  // ---------------------------------------------------------------- B · Role (per family, per level)
  role("am", "AM1", "เข้าใจธุรกิจลูกค้าและวางแผนล่วงหน้า (20 คำถามใน Nerve, แผน 6 เดือน, Timeline)",
    lv(undefined, "ทำ Nerve ครบทุกลูกค้าที่ดูแล แผนอัปเดตตามรอบ", "ใช้ข้อมูลธุรกิจลูกค้าหาโอกาสขายเพิ่ม (upsell / ต่อสัญญา)", "วางมาตรฐาน Nerve และแผนของทั้งทีม ตรวจคุณภาพให้ AM คนอื่น")),
  role("am", "AM2", "บรีฟและประสานทีม Client Success จนได้ KPI ที่ตกลงกับลูกค้า",
    lv(undefined, "บรีฟครบ ชัด ทันเวลา ติดตามงานจนส่งมอบ", "จัดการลูกค้ายากหรือเคสขัดแย้งได้เอง กันปัญหาก่อนถึงทีม", "ทำให้ทุกบัญชีในทีมเดินตาม KPI ช่วยเคสที่เสี่ยงเสียลูกค้า")),
  role("am", "AM3", "งานเอกสาร การวางบิล และรายงานลูกค้า (QO/IV ตามรอบ, สรุปรายเดือน)",
    lv(undefined, "QO/IV ถูกต้องตามรอบ ส่งรายงานลูกค้าตรงเวลา", "ไม่มีบิลค้าง ตามเก็บเงินได้เอง รายงานมี insight ไม่ใช่แค่ตัวเลข", "ทั้งทีมวางบิลตรงรอบ ดูแลยอดค้างรับของทีมไม่ให้ค้าง")),

  role("strategy", "ST1", "แผนกลยุทธ์เชื่อมกับเป้าธุรกิจลูกค้าและวัดผลได้",
    lv("ทำ research และร่างแผนตาม framework ที่ได้รับ", "วางแผนเองได้ทั้งแผน มี KPI ชัด", "วางกลยุทธ์ข้ามหลายช่องทางให้ลูกค้ารายใหญ่")),
  role("strategy", "ST2", "นำ insight หรือโอกาสใหม่มาเสนอลูกค้า",
    lv("หา data, trend หรือคู่แข่งมาประกอบได้ถูกต้อง", "เสนอไอเดียใหม่ที่ลูกค้านำไปใช้", "สร้าง insight ที่กลายเป็นบริการหรือ pitch ใหม่ของบริษัท")),
  role("strategy", "ST3", "แผนนำไปทำต่อได้จริง ทีมปฏิบัติไม่ต้องตีความเอง",
    lv("แผนมีรายละเอียดครบตาม template", "ทีมปฏิบัติไม่ต้องตีความเอง", "ช่วยทีมปฏิบัติแก้แผนเมื่อผลไม่ได้ตามเป้า")),

  role("performance", "PF1", "optimize แคมเปญตาม KPI / ROI ที่ตกลง",
    lv("ตั้งค่าแคมเปญถูกต้องตามบรีฟ ทำ optimization พื้นฐานตามที่สอน", "optimize เองได้ทุกแพลตฟอร์มที่ดูแล ถึง KPI ส่วนใหญ่", "แก้บัญชีที่ผลไม่ดีให้กลับมาได้ ทดลองวิธีใหม่ และแชร์ให้ทีม")),
  role("performance", "PF2", "คุมงบโฆษณา ไม่ให้เกินหรือค้าง",
    lv("เช็คงบทุกวันตามรอบ เห็นผิดปกติแล้วแจ้งทันที", "คุมงบเองได้ ตั้งระบบเตือนก่อนเกิดปัญหา", "วางระบบคุมงบให้ทีม แก้เคสใช้งบเกินได้พร้อมแผนชดเชย")),
  role("performance", "PF3", "รายงานว่าอะไรได้ผล อะไรไม่ได้ผล และจะทำอะไรต่อ",
    lv("รายงานตัวเลขถูกต้องตรงเวลา", "อธิบายเหตุผลของผลลัพธ์และเสนอ next step ได้", "ใช้รายงานเป็นเครื่องมือคุยกับลูกค้าจนเกิดการลงทุนเพิ่ม")),

  role("seo", "SE1", "เลือก keyword และกลยุทธ์ตามเป้าธุรกิจลูกค้า",
    lv(undefined, "ทำ keyword research และแผนได้เองทั้งโปรเจกต์", "วางกลยุทธ์ SEO และ AEO ระยะยาว เชื่อมกับยอดขายของลูกค้า")),
  role("seo", "SE2", "งาน On-page / Off-page / Content ถูกต้องตามมาตรฐาน",
    lv(undefined, "Audit และแก้ตาม checklist ครบ ไม่ต้องแก้ซ้ำ", "วางมาตรฐานและ checklist ให้ทีม ตรวจงานคนอื่นได้")),
  role("seo", "SE3", "ติดตามอันดับและ traffic แล้วปรับแผน",
    lv(undefined, "รายงานตามรอบพร้อมสิ่งที่จะปรับ", "เห็นสัญญาณ (algorithm update หรืออันดับตก) ก่อน และแก้ทันที")),

  role("creative", "CR1", "ตีโจทย์บรีฟถูก ไอเดียตอบเป้าการสื่อสาร",
    lv("ทำคอนเทนต์ตามบรีฟได้ตรงโจทย์", "คิดไอเดียเองที่ตอบทั้งแบรนด์และ KPI", "สร้างแคมเปญหรือ concept ใหญ่ที่ลูกค้าเลือก")),
  role("creative", "CR2", "คุณภาพและความถูกต้องก่อนส่ง (แก้น้อยรอบ)",
    lv("เช็คคำผิด ข้อมูล และ CI ก่อนส่ง", "ส่งงานที่แก้ไม่เกิน 1–2 รอบ", "ตรวจและยกระดับงานคนอื่นในทีม")),
  role("creative", "CR3", "ส่งงานตาม timeline ที่ตกลง",
    lv("ส่งตรงเวลาตามที่ได้รับ", "วางแผนคอนเทนต์ทั้งเดือนและส่งตามแผน", "บริหาร timeline ของหลายลูกค้าหรือทั้งทีม")),

  role("cg", "CG1", "ชิ้นงานตรงบรีฟและ CI ของแบรนด์",
    lv("ทำตามบรีฟและ CI ถูกต้อง", undefined, "เสนอแนวทางภาพที่ดีกว่าบรีฟ และลูกค้ายอมรับ")),
  role("cg", "CG2", "คุณภาพงานและจำนวนรอบแก้",
    lv("งานเรียบร้อย แก้ตาม feedback ได้ครบในรอบเดียว", undefined, "วางมาตรฐานงาน (template, asset) ให้ทีม")),
  role("cg", "CG3", "ส่งงานตามกำหนด และแจ้งเมื่อคิวเต็ม",
    lv("ส่งตรงเวลา แจ้งล่วงหน้าเมื่อรับงานไม่ทัน", undefined, "จัดคิวงานของทีมให้ไม่ชนกัน")),

  role("influencer", "IF1", "เลือก KOL ที่ตรงแบรนด์และกลุ่มเป้าหมาย",
    lv("คัด KOL ตามเกณฑ์ที่ตกลง มีข้อมูลประกอบ", undefined, "สร้าง pool KOL ของบริษัท และต่อรองราคาได้ดี")),
  role("influencer", "IF2", "บริหาร KOL และคอนเทนต์ให้ตรงบรีฟและตรงกำหนด",
    lv("ตามงาน KOL จนโพสต์ครบตามสัญญา", undefined, "จัดการแคมเปญหลาย KOL พร้อมกัน แก้ปัญหาเฉพาะหน้าได้")),
  role("influencer", "IF3", "วัดผลและรายงาน ROI ของแคมเปญ",
    lv("สรุปผลแต่ละแคมเปญครบตามรอบ", undefined, "ใช้ผลเลือก KOL รอบถัดไป และพิสูจน์ ROI ให้ลูกค้าได้")),

  role("amt", "AT1", "tracking และข้อมูลถูกต้อง เชื่อถือได้ (GA4, pixel, dashboard)",
    lv(undefined, "ติดตั้งและตรวจ tracking ถูกต้อง แก้เมื่อพบปัญหา", "วางสถาปัตยกรรมข้อมูลและมาตรฐาน tracking ของบริษัท")),
  role("amt", "AT2", "ช่วยทีมอื่นใช้ข้อมูลได้จริง",
    lv(undefined, "ทำ dashboard ตามที่ขอ อธิบายให้ทีมใช้เป็น", "สร้างเครื่องมือหรือระบบอัตโนมัติที่ลดงานทีมอื่นได้ชัด")),
  role("amt", "AT3", "ส่งมอบตามกำหนด พร้อมเอกสารให้คนอื่นใช้ต่อ",
    lv(undefined, "ส่งตรงเวลา มีเอกสารให้คนอื่นใช้ต่อ", "วางลำดับความสำคัญของงานทั้งทีมตามผลกระทบ")),

  role("support", "SP1", "งานตามรอบถูกต้องและตรงกำหนด (บัญชี: วางบิล รับชำระ จ่าย Expense · HR: เงินเดือน เอกสาร onboarding · MKT Exec: แผนการตลาดบริษัท)",
    lv("ทำตามรอบได้ถูกต้อง ไม่ต้องแก้ซ้ำ", undefined, "ทั้งหน่วยงานตรงรอบ ปิดงานสำคัญ (ปิดงบ ภาษี สัญญา) ไม่พลาด")),
  role("support", "SP2", "ตอบและช่วยเหลือทีมอื่นได้รวดเร็ว ชัดเจน",
    lv("ตอบภายในวันทำการ ให้คำตอบที่ใช้ได้จริง", undefined, "ตัดสินใจเคสยกเว้นได้เร็ว พร้อมเหตุผล")),
  role("support", "SP3", "ปรับปรุงกระบวนการให้คนอื่นทำงานง่ายขึ้น",
    lv("เสนอจุดที่ควรปรับจากงานประจำ", undefined, "ออกแบบหรือนำระบบใหม่มาใช้ (ฟอร์ม, automation, policy)")),

  // ---------------------------------------------------------------- C · Leadership
  { code: "C1", section: "C", axis: "leadership", type: "scale", forms: ["downward", "self_manager"],
    prompt: "ให้ feedback สม่ำเสมอ เจาะจง นำไปใช้ได้ (1on1 / Check-in อย่างน้อยเดือนละครั้ง)",
    anchors: a("แทบไม่มี 1on1", "มี 1on1 ตามรอบ ได้ feedback ทั่วไป", "feedback เจาะจงทั้งเรื่องที่ดีและเรื่องที่ต้องปรับ ทันเวลา ใช้ได้ทันที") },
  { code: "C2", section: "C", axis: "leadership", type: "scale", forms: ["downward", "self_manager"],
    prompt: "ทำให้ทีมรู้ชัดว่าเป้าคืออะไร และวัดจากอะไร",
    anchors: a("ลูกน้องไม่รู้ว่า Core Performance วัดอะไร", "รู้เป้าของตัวเอง", "รู้เป้าตัวเอง เป้าทีม และเป้าบริษัท และรู้ว่างานตัวเองส่งผลอย่างไร") },
  { code: "C3", section: "C", axis: "leadership", type: "scale", forms: ["downward", "self_manager"],
    prompt: "ทีมกล้าบอกปัญหาหรือข่าวร้ายโดยไม่ถูกตำหนิ",
    anchors: a("ลูกน้องปิดปัญหาเพราะกลัว", "รับฟังได้ แต่บางครั้งตำหนิ", "ลูกน้องแจ้งปัญหาตั้งแต่เนิ่น ๆ หัวหน้าโฟกัสที่การแก้") },
  { code: "C4", section: "C", axis: "leadership", type: "scale", forms: ["downward", "self_manager"],
    prompt: "ปลดล็อกเมื่อทีมติด ให้อำนาจตัดสินใจ ไม่คุมทุกขั้นตอน",
    anchors: a("รอนาน หรือถูกคุมทุกขั้นตอน", "ช่วยเมื่อถูกขอ", "ถามเองว่าต้องการ support อะไร และไว้ใจให้ตัดสินใจ") },
  { code: "C5", section: "C", axis: "leadership", type: "scale", forms: ["downward", "self_manager"],
    prompt: "ใส่ใจการเติบโตและอาชีพของลูกน้อง",
    anchors: a("ไม่เคยคุยเรื่องการพัฒนา", "คุยบ้างในรอบประเมิน", "มีแผนพัฒนาชัด มอบงานที่ช่วยให้โต และผลักดันโอกาสให้") },
  { code: "C1u", section: "C", axis: "leadership", type: "scale", scaleKind: "agree", forms: ["upward"],
    prompt: "หัวหน้าให้ feedback ที่ช่วยให้ฉันทำงานดีขึ้นอย่างสม่ำเสมอ" },
  { code: "C2u", section: "C", axis: "leadership", type: "scale", scaleKind: "agree", forms: ["upward"],
    prompt: "ฉันรู้ชัดว่าเป้าของฉันคืออะไร และเชื่อมกับเป้าทีมอย่างไร" },
  { code: "C3u", section: "C", axis: "leadership", type: "scale", scaleKind: "agree", forms: ["upward"],
    prompt: "ฉันกล้าบอกปัญหากับหัวหน้าโดยไม่กลัวถูกตำหนิ" },
  { code: "C4u", section: "C", axis: "leadership", type: "scale", scaleKind: "agree", forms: ["upward"],
    prompt: "เมื่อฉันติดปัญหา หัวหน้าช่วยปลดล็อกได้ และไว้ใจให้ฉันตัดสินใจ" },
  { code: "C5u", section: "C", axis: "leadership", type: "scale", scaleKind: "agree", forms: ["upward"],
    prompt: "หัวหน้าใส่ใจการเติบโตในอาชีพของฉัน" },

  // ---------------------------------------------------------------- D · Overall (not in the score)
  { code: "D1", section: "D", axis: "overall", type: "scale", countsInScore: false, forms: ["downward", "peer"],
    prompt: "ถ้าเลือกได้ คุณอยากให้คนนี้อยู่ในทีมโปรเจกต์ถัดไปของคุณแค่ไหน",
    anchors: a("ไม่อยากเลย", "ได้ ไม่มีปัญหา", "อยากได้มากที่สุด") },
  { code: "D1u", section: "D", axis: "overall", type: "scale", countsInScore: false, scaleKind: "agree", forms: ["upward"],
    prompt: "ฉันจะแนะนำให้เพื่อนมาทำงานกับหัวหน้าคนนี้" },

  // ---------------------------------------------------------------- E · Written
  { code: "E1", section: "E", axis: "written", type: "text", forms: ["downward", "peer", "upward"], prompt: "Continue — สิ่งที่คนนี้ทำได้ดีและควรทำต่อ" },
  { code: "E2", section: "E", axis: "written", type: "text", forms: ["downward", "peer", "upward"], prompt: "Start — สิ่งหนึ่งที่ถ้าเริ่มทำ จะช่วยทีมหรือลูกค้าได้มากที่สุด" },
  { code: "E3", section: "E", axis: "written", type: "text", forms: ["downward", "peer", "upward"], prompt: "Stop — สิ่งที่ควรเลิกทำหรือลดลง" },
  { code: "E1s", section: "E", axis: "written", type: "text", forms: ["self_ic", "self_manager"], prompt: "Continue — สิ่งที่ฉันทำได้ดีและจะทำต่อ" },
  { code: "E2s", section: "E", axis: "written", type: "text", forms: ["self_ic", "self_manager"], prompt: "Start — สิ่งที่ฉันจะเริ่มทำในรอบหน้า" },
  { code: "E3s", section: "E", axis: "written", type: "text", forms: ["self_ic", "self_manager"], prompt: "Stop — สิ่งที่ฉันจะเลิกทำ" },
];

const SECTION_BASE: Record<QSection, number> = { A: 100, B: 200, C: 600, D: 700, E: 800 };

/** Stable sort order per form: section base + position of the code within the bank. */
export function bankSortOrder(code: string): number {
  const q = QUESTION_BANK.find((x) => x.code === code)!;
  const inSection = QUESTION_BANK.filter((x) => x.section === q.section);
  return SECTION_BASE[q.section] + inSection.indexOf(q) + 1;
}

// ---------------------------------------------------------------------------
// Pure helpers (client + server)
// ---------------------------------------------------------------------------
export type SubjectProfile = { family: JobFamily | null; level: JobLevel | null; manages: boolean };

/** Which of a form's questions apply to this subject: role questions by team, leadership in the boss form only for people with reports. */
export function questionsForSubject<T extends { form_key: ReviewFormKey; section: QSection | null; job_family: string | null }>(rows: T[], subject: SubjectProfile): T[] {
  return rows.filter((q) => {
    if (q.section === "B") return !!subject.family && q.job_family === subject.family;
    if (q.section === "C" && q.form_key === "downward") return subject.manages;
    return true;
  });
}

/** Behaviour hints shown under a question; role questions show the "3" bar for the subject's level. */
export function anchorHints(q: { section: QSection | null; anchors: Record<string, string> | null }, level: JobLevel | null): { score: string; text: string }[] {
  const an = q.anchors ?? {};
  if (q.section === "B") {
    const bar = (level && an[level]) || an.L2 || an.L1 || "";
    return bar ? [{ score: "3", text: bar }] : [];
  }
  return (["1", "3", "5"] as const).filter((k) => an[k]).map((k) => ({ score: k, text: an[k] }));
}
