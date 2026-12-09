import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { getSql } from "@/lib/pg";
import { isRealAdmin } from "@/lib/review-360";
import { ReviewShell } from "@/components/reviews/shell";
import { allQuestions, anchorHints, questionsForSubject, scaleLabels, type LiveQuestion } from "@/lib/review-questions";
import { SECTION_LABEL, type QSection } from "@/lib/review-question-bank";
import { JOB_FAMILIES, JOB_LEVELS, familyLabel, levelLabel, type JobFamily, type JobLevel } from "@/lib/job-profile";
import { REVIEW_TYPE_LABEL_TH, type ReviewFormKey } from "@/lib/review-constants";
import { saveQuestionGroup, saveScaleLabel, setJobProfile } from "./actions";

export const metadata = { title: "คำถามและสเกล · Performance 360" };
export const dynamic = "force-dynamic";

const FORM_LABEL: Record<ReviewFormKey, string> = {
  downward: "หัวหน้า→ลูกน้อง",
  peer: "Peer",
  self_ic: "ตัวเอง",
  self_manager: "ตัวเอง (หัวหน้า)",
  upward: "ลูกน้อง→หัวหน้า",
};

type Group = { code: string; first: LiveQuestion; forms: ReviewFormKey[]; active: boolean };

const field = "rounded-lg border border-border-strong bg-white px-2.5 py-1.5 text-xs shadow-sm focus:border-primary focus:outline-none";
const input = "w-full rounded-lg border border-border-strong bg-white px-2.5 py-1.5 text-xs shadow-sm focus:border-primary focus:outline-none";
const btn = "rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white hover:opacity-90";

export default async function QuestionAdminPage(props: { searchParams: Promise<{ person?: string; form?: string }> }) {
  const sp = await props.searchParams;
  if (!(await isRealAdmin())) redirect("/");
  const sql = getSql();
  const [rows, labels, people] = await Promise.all([
    allQuestions(),
    scaleLabels(),
    sql<{ id: number; name: string; job_title: string | null; job_family: string | null; job_level: JobLevel | null; job_profile_locked: boolean; manages: boolean }[]>`
      SELECT e.id::int, e.name, e.job_title, e.job_family, e.job_level, e.job_profile_locked,
             EXISTS (SELECT 1 FROM employees r WHERE r.review_manager_id = e.id AND r.active = 1) AS manages
      FROM employees e WHERE e.active = 1 ORDER BY e.job_family NULLS FIRST, e.job_level, e.name`,
  ]);

  const groups = new Map<string, Group>();
  for (const q of rows) {
    if (!q.code) continue;
    const g = groups.get(q.code) ?? { code: q.code, first: q, forms: [], active: false };
    g.forms.push(q.form_key);
    g.active ||= q.active;
    groups.set(q.code, g);
  }
  const bySection = (s: QSection) => [...groups.values()].filter((g) => g.first.section === s).sort((a, b) => a.first.sort_order - b.first.sort_order);
  const missing = people.filter((p) => !p.job_family || !p.job_level);
  const countIn = (fam: string) => people.filter((p) => p.job_family === fam).length;

  // Preview: what one person sees in one form.
  const pv = people.find((p) => p.id === Number(sp.person));
  const pvForm = (Object.keys(FORM_LABEL) as ReviewFormKey[]).includes(sp.form as ReviewFormKey) ? (sp.form as ReviewFormKey) : "downward";
  const pvKey: ReviewFormKey = pvForm === "self_ic" || pvForm === "self_manager" ? (pv?.manages ? "self_manager" : "self_ic") : pvForm;
  const pvQs = pv
    ? questionsForSubject(rows.filter((q) => q.active && q.form_key === pvKey), { family: pv.job_family as JobFamily | null, level: pv.job_level, manages: pv.manages })
    : [];

  return (
    <ReviewShell
      title="คำถามและสเกล 360"
      subtitle="ตรวจและแก้ข้อความคำถาม คำอธิบายคะแนน และทีม/ระดับของแต่ละคน"
      back={{ href: "/performance-360/admin", label: "กลับไปจัดการรอบประเมิน" }}
      wide
    >
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        แก้แล้วมีผลกับแบบประเมินทันที รวมถึงรอบที่กำลังประเมินอยู่ — ถ้าแก้ระหว่างรอบ ให้แก้แค่คำผิดหรือความชัดเจน อย่าเปลี่ยนความหมาย
        · ลองดูแบบที่พนักงานเห็นได้ที่{" "}
        <Link href="/performance-360/demo" className="font-bold underline">
          Demo
        </Link>
      </div>

      {/* ---------------------------------------------------------------- Preview */}
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-base font-bold">ดูว่าแต่ละคนจะเจอคำถามอะไร</h2>
        <form className="flex flex-wrap items-center gap-2 text-xs">
          <span>เมื่อ</span>
          <select name="person" defaultValue={pv?.id ?? ""} className={field} aria-label="คนที่ถูกประเมิน">
            <option value="">— เลือกคน —</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <span>ถูกประเมินโดย</span>
          <select name="form" defaultValue={pvForm} className={field} aria-label="ใครประเมิน">
            <option value="downward">หัวหน้า</option>
            <option value="peer">Peer</option>
            <option value="self_ic">ตัวเอง</option>
            <option value="upward">ลูกน้อง</option>
          </select>
          <button className={btn}>ดู</button>
        </form>
        {pv && (
          <div className="space-y-2">
            <p className="text-xs text-text-secondary">
              {pv.name} · {familyLabel(pv.job_family)} · {levelLabel(pv.job_level)}
              {pv.manages ? " · มีลูกน้อง" : ""} — {pvQs.filter((q) => q.question_type === "scale").length} ข้อให้คะแนน + {pvQs.filter((q) => q.question_type === "text").length} ข้อเขียนตอบ
              {pvForm === "upward" && !pv.manages && <strong className="ml-1 text-orange-700">(คนนี้ไม่มีลูกน้อง จึงไม่มีใครได้ฟอร์มนี้)</strong>}
            </p>
            <ol className="space-y-1.5">
              {pvQs.map((q, i) => (
                <li key={q.id} className="rounded-lg border border-border bg-background px-3 py-2 text-xs">
                  <p className="font-bold">
                    <span className="text-text-secondary">{i + 1}. </span>
                    {q.prompt_th}
                    <span className="ml-2 font-mono text-[10px] font-normal text-text-secondary">{q.code}</span>
                  </p>
                  {anchorHints(q, pv.job_level).map((h) => (
                    <p key={h.score} className="text-[11px] text-text-secondary">
                      ได้ {h.score}: {h.text}
                    </p>
                  ))}
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      {/* ---------------------------------------------------------------- Scale */}
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-base font-bold">สเกลคะแนน</h2>
        <p className="text-xs text-text-secondary">
          กฎคงที่: ให้ 1, 4 หรือ 5 ต้องมีเหตุผล ไม่งั้นระบบนับเป็น 3 · ทุกข้อมีตัวเลือก &quot;ไม่ได้เห็น&quot; ที่ไม่นับเข้าคะแนน
        </p>
        <div className="grid gap-4 xl:grid-cols-2">
          {(["level", "agree"] as const).map((kind) => (
            <div key={kind} className="space-y-2">
              <p className="text-xs font-bold">{kind === "level" ? "สเกลพฤติกรรม (ใช้กับเกือบทุกข้อ)" : "สเกลเห็นด้วย (ลูกน้องประเมินหัวหน้า)"}</p>
              {labels[kind].map((l) => (
                <form key={l.value} action={saveScaleLabel} className="flex items-center gap-2">
                  <input type="hidden" name="kind" value={kind} />
                  <input type="hidden" name="value" value={l.value} />
                  <span className="w-5 shrink-0 text-center text-sm font-bold">{l.value}</span>
                  <input name="label" defaultValue={l.label_th} className={`${field} w-36 shrink-0`} aria-label={`ชื่อคะแนน ${l.value}`} />
                  <input name="hint" defaultValue={l.hint_th} placeholder="คำอธิบาย" className={`${field} min-w-0 flex-1`} aria-label={`คำอธิบายคะแนน ${l.value}`} />
                  <button className={btn}>บันทึก</button>
                </form>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- Questions */}
      {(["A", "B", "C", "D", "E"] as QSection[]).map((s) => {
        const gs = bySection(s);
        return (
          <section key={s} className="space-y-2 rounded-2xl border border-border bg-surface p-4">
            <h2 className="text-base font-bold">{SECTION_LABEL[s]}</h2>
            {s === "B" && <p className="text-xs text-text-secondary">แต่ละคนเห็นเฉพาะ 3 ข้อของทีมตัวเอง · ช่อง L1–L4 = พฤติกรรมที่ได้ 3 ของระดับนั้น (ช่องว่างใช้ระดับที่ใกล้ที่สุด)</p>}
            {s === "B"
              ? JOB_FAMILIES.filter((f) => f.key !== "management").map((f) => (
                  <div key={f.key} className="space-y-2">
                    <p className="pt-2 text-xs font-bold text-primary">
                      {f.label} <span className="font-normal text-text-secondary">· {countIn(f.key)} คน</span>
                    </p>
                    {gs.filter((g) => g.first.job_family === f.key).map((g) => (
                      <QuestionEditor key={g.code} g={g} />
                    ))}
                  </div>
                ))
              : gs.map((g) => <QuestionEditor key={g.code} g={g} />)}
          </section>
        );
      })}

      {/* ---------------------------------------------------------------- People */}
      <section className="space-y-3 rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-base font-bold">ทีมและระดับของพนักงาน</h2>
        <p className="text-xs text-text-secondary">
          ดึงอัตโนมัติจากแผนกและชื่อตำแหน่งใน HR · ใช้เลือกคำถามส่วน B และเกณฑ์ &quot;ได้ 3&quot; · ถ้าแก้เอง ระบบจะล็อกไว้ ไม่ทับตอน sync
          {missing.length > 0 && <strong className="ml-1 text-orange-700">· ยังไม่ครบ {missing.length} คน (จะไม่เห็นคำถามส่วน B)</strong>}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-text-secondary">
                <th className="py-1">ชื่อ</th>
                <th className="py-1">ตำแหน่ง (HR)</th>
                <th className="py-1">ทีม · ระดับ</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className="border-t border-border align-middle">
                  <td className="py-1.5 pr-2 font-bold">
                    {p.name}
                    {p.manages && <span className="ml-1 rounded-full bg-emerald-50 px-1.5 text-[10px] text-emerald-700">มีลูกน้อง</span>}
                  </td>
                  <td className="py-1.5 pr-2 text-text-secondary">{p.job_title ?? "—"}</td>
                  <td className="py-1.5 pr-2">
                    <form action={setJobProfile} className="flex flex-wrap items-center gap-1.5">
                      <input type="hidden" name="employee_id" value={p.id} />
                      <select name="family" defaultValue={p.job_family ?? ""} className={field} aria-label={`ทีมของ ${p.name}`}>
                        <option value="">— ยังไม่ระบุ —</option>
                        {JOB_FAMILIES.map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                      <select name="level" defaultValue={p.job_level ?? ""} className={field} aria-label={`ระดับของ ${p.name}`}>
                        <option value="">—</option>
                        {JOB_LEVELS.map((l) => (
                          <option key={l.key} value={l.key}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                      <button className={btn}>บันทึก</button>
                      {p.job_profile_locked && (
                        <>
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-700">
                            <Lock size={10} /> แก้เอง
                          </span>
                          <button name="auto" value="1" className="text-[10px] text-text-secondary underline">
                            คืนค่าจาก HR
                          </button>
                        </>
                      )}
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </ReviewShell>
  );
}

function QuestionEditor({ g }: { g: Group }) {
  const q = g.first;
  const keys: string[] =
    q.question_type === "text" || q.scale_kind === "agree" ? [] : q.section === "B" ? ["L1", "L2", "L3", "L4"] : ["1", "3", "5"];
  return (
    <details className={`rounded-xl border bg-background ${g.active ? "border-border" : "border-dashed border-border opacity-60"}`}>
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2 text-xs">
        <span className="w-10 shrink-0 font-mono text-[10px] text-text-secondary">{g.code}</span>
        <span className="min-w-0 flex-1 font-bold">{q.prompt_th}</span>
        {!q.counts_in_score && <span className="rounded-full bg-slate-100 px-1.5 text-[10px] text-slate-600">ไม่นับคะแนน</span>}
        {q.scale_kind === "agree" && <span className="rounded-full bg-blue-50 px-1.5 text-[10px] text-blue-700">สเกลเห็นด้วย</span>}
        {q.question_type === "text" && <span className="rounded-full bg-slate-100 px-1.5 text-[10px] text-slate-600">เขียนตอบ</span>}
        {!g.active && <span className="rounded-full bg-red-50 px-1.5 text-[10px] text-red-700">ปิดอยู่</span>}
        <span className="flex flex-wrap gap-1">
          {g.forms.map((f) => (
            <span key={f} title={REVIEW_TYPE_LABEL_TH[f === "self_ic" || f === "self_manager" ? "self" : f]} className="rounded-full bg-primary/10 px-1.5 text-[10px] text-primary">
              {FORM_LABEL[f]}
            </span>
          ))}
        </span>
      </summary>
      <form action={saveQuestionGroup} className="space-y-2 border-t border-border px-3 py-3">
        <input type="hidden" name="code" value={g.code} />
        <label className="block text-[11px] font-bold">
          ข้อความคำถาม
          <textarea name="prompt" defaultValue={q.prompt_th} rows={2} className={`${input} mt-0.5`} />
        </label>
        {keys.length > 0 && (
          <div className={`grid gap-2 ${keys.length === 4 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
            {keys.map((k) => (
              <label key={k} className="block text-[11px] font-bold">
                {q.section === "B" ? `${JOB_LEVELS.find((l) => l.key === k)?.label} — ได้ 3 เมื่อ` : `ได้ ${k} เมื่อ`}
                <textarea name={`anchor_${k}`} defaultValue={q.anchors?.[k] ?? ""} rows={2} className={`${input} mt-0.5 font-normal`} />
              </label>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" name="active" defaultChecked={g.active} /> ใช้งานข้อนี้
          </label>
          <button className={btn}>บันทึก (ทุกฟอร์มที่ใช้ข้อนี้)</button>
        </div>
      </form>
    </details>
  );
}
