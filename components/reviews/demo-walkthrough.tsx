"use client";

import { useMemo, useState } from "react";
import { Bot, CheckCircle2, ChevronLeft, ChevronRight, Clock, FlaskConical, Sparkles, UserCheck } from "lucide-react";
import { matchPeers, pairKey } from "@/lib/peer-match";
import { joinReason } from "@/lib/review-reason";
import { ManagerCuration, type CurationCandidate, type CurationReport } from "./manager-curation";
import { ReviewForm, type FormQuestion } from "./review-form";
import { SummaryCard, type SummaryCompetency } from "./summary-card";
import {
  CURATE_TARGET,
  PEER_REVIEW_MAX,
  REVIEWER_LABEL_TH,
  REVIEW_TYPE_COLOR,
  REVIEW_TYPE_LABEL_TH,
  REVIEW_WEIGHT_GROUPS,
  computeEffectiveRating,
  formKeyFor,
  type Rating,
  type ReviewFormKey,
  type ReviewType,
} from "@/lib/review-constants";
import { anchorHints, questionsForSubject, type QAxis, type QSection } from "@/lib/review-question-bank";
import { buildReport } from "@/lib/review-report";
import { RadarReport } from "./radar-report";
import { familyLabel, levelLabel } from "@/lib/job-profile";
import type { JobFamily, JobLevel } from "@/lib/job-profile";
import type { ScaleLabels } from "@/lib/review-questions";

export type DemoPerson = {
  id: number;
  name: string;
  job_title: string | null;
  job_family?: string | null;
  job_level?: JobLevel | null;
  team_id: string | null;
  team_name: string | null;
  supervisor_id: number | null;
  hire_date: string | null;
  passed_on: string | null;
  eligible: boolean;
};
export type DemoQuestion = {
  id: string;
  formKey: ReviewFormKey;
  type: "scale" | "text";
  prompt: string;
  section?: QSection | null;
  code?: string | null;
  axis?: QAxis | null;
  job_family?: string | null;
  scaleKind?: "level" | "agree";
  countsInScore?: boolean;
  anchors?: Record<string, string>;
};

type Answers = Record<string, { rating: Rating | "na"; comment: string }>;
type Texts = Record<string, string>;
type Received = { reviewerId: number; type: ReviewType; formKey: ReviewFormKey; answers: Answers; texts: Texts; fromYou?: boolean };

const STEPS = ["ใครได้ประเมิน (ผ่านโปร)", "Bot เลือก peer (ClickUp)", "หัวหน้าคอนเฟิร์ม", "แบบประเมินที่ต้องทำ", "คนอื่นประเมินเรา", "ผลลัพธ์"];

// ---------------------------------------------------------------------------
// Deterministic simulated data
// ---------------------------------------------------------------------------
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(arr: T[], r: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const COMMENT_4 = [
  joinReason({ what: "ช่วยทีมปิดงานลูกค้าเร่งด่วน", when: "ต.ค. 2026", result: "ส่งทันกำหนด ทีมไม่ต้องทำ OT", other: "" }),
  joinReason({ what: "ทำ template รายงานใหม่ให้ทีม", when: "ส.ค. 2026", result: "ทีมใช้ต่อได้ ลดเวลาทำรายงานลงครึ่งหนึ่ง", other: "" }),
  joinReason({ what: "สอนน้องใหม่ในทีม", when: "ก.ย. 2026", result: "น้องรับงานเองได้ภายใน 2 สัปดาห์", other: "" }),
];
const COMMENT_5 = [
  joinReason({ what: "เสนอวิธีตั้งแคมเปญแบบใหม่", when: "Q3 2026", result: "บริษัทนำไปใช้กับลูกค้าทุกราย", other: "" }),
  joinReason({ what: "ดูแลลูกค้ารายใหญ่", when: "ทั้งครึ่งปี", result: "ลูกค้าต่อสัญญาทั้งปี เป็นรายได้หลักของบริษัท", other: "" }),
];
const TEXT_ANSWERS = [
  "ตั้งใจทำงาน ตอบเร็ว ประสานงานกับลูกค้าดีมาก",
  "อยากให้แชร์ข้อมูลกับทีมให้เร็วขึ้นอีกนิด จะช่วยให้วางแผนง่ายขึ้น",
  "อยากให้ทำงานร่วมกันแบบนี้ต่อไป และนัดคุยสั้น ๆ ทุกสัปดาห์",
];

/** Simulated answers: mostly 3–4, some 5 with a reason, and now and then a 4 with no reason (→ counts as 3). */
function simulateAnswers(seed: number, scale: DemoQuestion[], text: DemoQuestion[]): { answers: Answers; texts: Texts } {
  const r = rng(seed);
  const answers: Answers = {};
  for (const q of scale) {
    const x = r();
    const rating: Rating = x < 0.06 ? 2 : x < 0.5 ? 3 : x < 0.86 ? 4 : 5;
    let comment = "";
    if (rating === 4) comment = r() < 0.8 ? COMMENT_4[Math.floor(r() * COMMENT_4.length)] : "";
    if (rating === 5) comment = COMMENT_5[Math.floor(r() * COMMENT_5.length)];
    answers[q.id] = { rating, comment };
  }
  const texts: Texts = {};
  text.forEach((q, i) => (texts[q.id] = TEXT_ANSWERS[i % TEXT_ANSWERS.length]));
  return { answers, texts };
}

const fmtDate = (d: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : "—");
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// ---------------------------------------------------------------------------

export function DemoWalkthrough({
  demoId,
  meId,
  people,
  questions,
  scaleLabels,
  cutoff,
  probationDays,
}: {
  demoId: string;
  meId: number;
  people: DemoPerson[];
  questions: DemoQuestion[];
  scaleLabels?: ScaleLabels;
  cutoff: string;
  probationDays: number;
}) {
  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const me = byId.get(meId)!;
  const eligible = useMemo(() => people.filter((p) => p.eligible), [people]);
  const notYet = useMemo(() => people.filter((p) => !p.eligible), [people]);
  const boss = me.supervisor_id && me.supervisor_id !== me.id ? byId.get(me.supervisor_id) ?? null : null;

  // Real reports first; top up to 2 with simulated ones from the same team so the manager steps always have an example.
  const reports = useMemo(() => {
    const real = eligible.filter((p) => p.supervisor_id === me.id && p.id !== me.id).map((p) => ({ ...p, simulated: false }));
    if (real.length >= 2) return real;
    const extra = shuffle(
      eligible.filter((p) => p.id !== me.id && p.id !== boss?.id && !real.some((x) => x.id === p.id) && p.team_id === me.team_id),
      rng(me.id * 7),
    )
      .slice(0, 2 - real.length)
      .map((p) => ({ ...p, supervisor_id: me.id, simulated: true }));
    return [...real, ...extra];
  }, [eligible, me, boss]);

  const myManages = reports.length > 0;
  /** Questions this form shows for this subject: role questions by team, leadership only for people with reports. */
  const qsFor = (k: ReviewFormKey, subjectId: number) => {
    const p = byId.get(subjectId);
    const manages = subjectId === me.id ? myManages : people.some((x) => x.supervisor_id === subjectId);
    const rows = questionsForSubject(
      questions.filter((q) => q.formKey === k).map((q) => ({ ...q, form_key: q.formKey, section: q.section ?? null, job_family: q.job_family ?? null })),
      { family: (p?.job_family ?? null) as JobFamily | null, level: p?.job_level ?? null, manages },
    );
    return { scale: rows.filter((q) => q.type === "scale"), text: rows.filter((q) => q.type === "text"), level: p?.job_level ?? null };
  };

  // ---- Simulated ClickUp: shared tasks per pair (same team works together more). The last report is "new" with
  // a single collaborator, so the manager has to fill the gap.
  const matchPeople = useMemo(() => {
    const rep = new Map(reports.map((r) => [r.id, r]));
    return eligible.map((p) => rep.get(p.id) ?? p);
  }, [eligible, reports]);
  const sharedTasks = useMemo(() => {
    const r = rng(me.id * 101);
    const m = new Map<string, number>();
    const lonely = reports.length ? reports[reports.length - 1].id : -1;
    for (const a of matchPeople)
      for (const b of matchPeople) {
        if (a.id >= b.id) continue;
        const same = !!a.team_id && a.team_id === b.team_id;
        let n = same ? Math.floor(r() * 12) : r() < 0.25 ? 1 + Math.floor(r() * 4) : 0;
        if (a.id === lonely || b.id === lonely) n = 0;
        if (n > 0) m.set(pairKey(a.id, b.id), n);
      }
    if (lonely > 0) {
      const buddy = matchPeople.find((p) => p.id !== lonely && p.id !== me.id && p.team_id === me.team_id && !reports.some((x) => x.id === p.id));
      if (buddy) m.set(pairKey(lonely, buddy.id), 6);
    }
    return m;
  }, [matchPeople, reports, me]);
  const baseLoad = useMemo(() => {
    const ids = new Set(matchPeople.map((p) => p.id));
    return new Map(
      matchPeople.map((p) => [
        p.id,
        1 + (p.supervisor_id && ids.has(p.supervisor_id) ? 1 : 0) + matchPeople.filter((x) => x.supervisor_id === p.id && x.id !== p.id).length,
      ]),
    );
  }, [matchPeople]);
  const proposals = useMemo(() => matchPeers({ people: matchPeople, scores: sharedTasks, baseLoad }), [matchPeople, sharedTasks, baseLoad]);

  const [step, setStep] = useState(0);
  const [reportCuration, setReportCuration] = useState<Record<number, number[]>>({});
  const [myForms, setMyForms] = useState<Record<string, { answers: Answers; texts: Texts }>>({});

  const effective = useMemo(() => {
    const m = new Map(proposals);
    for (const [k, v] of Object.entries(reportCuration)) m.set(Number(k), v);
    return m;
  }, [proposals, reportCuration]);
  const loads = useMemo(() => {
    const m = new Map<number, number>();
    for (const ids of effective.values()) for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [effective]);
  const myPeers = useMemo(() => effective.get(me.id) ?? [], [effective, me.id]);
  // People I review as a peer = everyone whose peer set contains me.
  const iReview = [...effective].filter(([, ids]) => ids.includes(me.id)).map(([s]) => s);

  type MyForm = { key: string; type: ReviewType; formKey: ReviewFormKey; subjectId: number; note?: string };
  const forms: MyForm[] = [
    { key: "self", type: "self", formKey: formKeyFor("self", myManages), subjectId: me.id },
    ...(boss ? [{ key: `up-${boss.id}`, type: "upward" as const, formKey: "upward" as const, subjectId: boss.id }] : []),
    ...reports.map((r) => ({ key: `down-${r.id}`, type: "downward" as const, formKey: "downward" as const, subjectId: r.id, note: r.simulated ? "ลูกน้องสมมติ" : undefined })),
    ...iReview.map((id) => ({ key: `peer-${id}`, type: "peer" as const, formKey: "peer" as const, subjectId: id, note: "Bot จับคู่จาก ClickUp" })),
  ];

  // What I receive: boss (downward), reports (upward), my 3 peers, and my own self form.
  const received: Received[] = useMemo(() => {
    const out: Received[] = [];
    const add = (reviewerId: number, type: ReviewType, formKey: ReviewFormKey) => {
      const q = qsFor(formKey, me.id);
      out.push({ reviewerId, type, formKey, ...simulateAnswers(reviewerId * 1009 + me.id, q.scale, q.text) });
    };
    if (boss) add(boss.id, "downward", "downward");
    for (const r of reports) add(r.id, "upward", "upward");
    for (const id of myPeers) add(id, "peer", "peer");
    const selfKey = formKeyFor("self", myManages);
    const mine = myForms.self;
    if (mine) out.push({ reviewerId: me.id, type: "self", formKey: selfKey, answers: mine.answers, texts: mine.texts, fromYou: true });
    else add(me.id, "self", selfKey);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boss, reports, myPeers, myForms.self, me.id, myManages, questions]);

  const result = useMemo(() => computeResult(received, questions), [received, questions]);
  const report = useMemo(() => {
    const qById = new Map(questions.map((q) => [q.id, q]));
    return buildReport(
      received.flatMap((r) =>
        Object.entries(r.answers).flatMap(([qid, a]) => {
          const q = qById.get(qid);
          if (!q || a.rating === "na") return [];
          return [{
            type: r.type, code: q.code ?? q.id, axis: q.axis ?? null, prompt: q.prompt, rating: computeEffectiveRating(a.rating, a.comment),
            comment: a.comment || null, countsInScore: q.countsInScore !== false, anchors: q.anchors ?? null, section: q.section ?? null,
          }];
        }),
      ),
      me.job_level ?? null,
    );
  }, [received, questions, me.job_level]);

  const curationPool: CurationCandidate[] = eligible
    .filter((p) => p.id !== me.id)
    .map((p) => ({ id: p.id, name: p.name, job_title: p.job_title, team_name: p.team_name, pick_count: loads.get(p.id) ?? 0 }));
  const curationReports: CurationReport[] = reports.map((r) => ({
    id: r.id,
    name: r.simulated ? `${r.name} (ลูกน้องสมมติ)` : r.name,
    job_title: r.job_title,
    team_name: r.team_name,
    employee_picks: (proposals.get(r.id) ?? []).map((id) => curationPool.find((c) => c.id === id)).filter((c): c is CurationCandidate => !!c),
    manager_picks: reportCuration[r.id] ?? [],
    exclude: matchPeople.filter((p) => p.id === r.supervisor_id || p.supervisor_id === r.id).map((p) => p.id),
  }));
  const loadValues = matchPeople.map((p) => loads.get(p.id) ?? 0);
  const shortCount = [...proposals.values()].filter((ids) => ids.length < CURATE_TARGET).length;

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
        <FlaskConical size={18} className="mt-0.5 shrink-0" />
        <p>
          <strong>โหมดจำลอง</strong> — ทุกปุ่มบันทึก/ส่ง ทำงานเหมือนจริงแต่ไม่เขียนลงระบบ. รีเฟรชหน้า = เริ่มใหม่. รายชื่อคน คำถาม และสเกล 1–5 ดึงจากระบบจริง ·
          คำตอบของคนอื่นเป็นข้อมูลจำลอง
        </p>
      </div>

      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => setStep(i)}
              className={`w-full rounded-xl border px-3 py-2 text-left text-[11px] leading-tight transition ${
                i === step ? "border-primary bg-primary/10 font-bold text-primary" : i < step ? "border-border bg-surface text-foreground" : "border-border bg-surface text-text-secondary"
              }`}
            >
              <span className="block text-[10px] font-bold uppercase tracking-wider opacity-70">ขั้น {i + 1}</span>
              {s}
            </button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card title="ใครได้ประเมินรอบนี้" icon={<UserCheck size={18} className="text-primary" />}>
          <p className="text-xs leading-relaxed text-text-secondary">
            HR ไม่ต้องเลือกคน — ระบบดูจากวันเริ่มงานใน HR: ผ่านทดลองงาน = วันเริ่มงาน + {probationDays} วัน ต้องไม่เกินวันตัด (<strong>{fmtDate(cutoff)}</strong>)
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="ผ่านโปร · ได้ประเมิน" value={eligible.length} tone="green" />
            <Stat label="ยังไม่ผ่านโปร" value={notYet.length} tone="amber" />
            <Stat label="พนักงาน active" value={people.length} />
          </div>
          <div className="rounded-xl border border-border bg-background p-3 text-xs">
            <p className="font-bold">{me.name}</p>
            <p className="text-text-secondary">
              เริ่มงาน {fmtDate(me.hire_date)} · ผ่านโปร {fmtDate(me.passed_on)} ·{" "}
              {me.eligible ? <span className="font-bold text-green-700">ได้ประเมินรอบนี้</span> : <span className="font-bold text-amber-700">ยังไม่ผ่านโปร</span>}
            </p>
          </div>
          {notYet.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-secondary">ยังไม่ผ่านโปร (ไม่อยู่ในรอบนี้)</p>
              <ul className="grid gap-1 text-xs sm:grid-cols-2">
                {notYet.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 rounded-lg border border-border bg-background px-2 py-1.5">
                    <Clock size={12} className="shrink-0 text-amber-600" />
                    <span className="truncate">{p.name}</span>
                    <span className="ml-auto shrink-0 text-[10px] text-text-secondary">ผ่าน {fmtDate(p.passed_on)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <Card title="Bot เลือก peer ให้ทุกคนจาก ClickUp" icon={<Bot size={18} className="text-primary" />}>
            <p className="text-xs leading-relaxed text-text-secondary">
              พนักงานไม่ต้องเลือกเอง — ตอนเปิดรอบ Bot ดึงงานใน ClickUp ช่วงรอบประเมิน นับว่าใครทำงานเดียวกันกี่งาน (assignee / คนสร้างงาน) แล้วเลือกคนที่ทำงานด้วยกันมากที่สุด{" "}
              {CURATE_TARGET} คนต่อคน · ไม่เลือกหัวหน้า/ลูกน้องของตัวเอง (ประเมินกันอยู่แล้ว) · <strong>กฎเหล็ก: คนหนึ่งประเมิน peer ไม่เกิน {PEER_REVIEW_MAX} คน</strong>{" "}
              ถ้าใครเต็มแล้ว Bot ข้ามไปคนถัดไป และเลือกคนที่ภาระน้อยกว่าก่อน
            </p>
            <p className="text-[11px] text-amber-700">ในหน้า Demo จำนวนงานที่ทำร่วมกันเป็นตัวเลขจำลอง — ของจริงดึงจาก ClickUp</p>
          </Card>
          <Card title={`peer ที่ Bot เลือกให้ ${me.name}`}>
            <ul className="space-y-1.5">
              {(proposals.get(me.id) ?? []).map((id) => {
                const p = byId.get(id);
                return (
                  <li key={id} className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2 text-xs">
                    <span className="font-bold">{p?.name}</span>
                    <span className="text-text-secondary">{p?.team_name ?? ""}</span>
                    <span className="ml-auto text-[10px] font-bold text-blue-700">ทำงานร่วมกัน {sharedTasks.get(pairKey(me.id, id)) ?? 0} งาน</span>
                  </li>
                );
              })}
            </ul>
          </Card>
          <Card title="ภาระการประเมิน peer ของทุกคน (หลัง Bot เลือก)">
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label={`มากสุด (เพดาน ${PEER_REVIEW_MAX})`} value={Math.max(0, ...loadValues)} tone="green" />
              <Stat label="เฉลี่ยต่อคน" value={(loadValues.reduce((a, b) => a + b, 0) / Math.max(1, loadValues.length)).toFixed(1)} />
              <Stat label="คนที่ Bot หาไม่ครบ" value={shortCount} tone="amber" />
            </div>
            <ul className="grid grid-cols-2 gap-1 text-[11px] sm:grid-cols-3">
              {[...matchPeople]
                .sort((a, b) => (loads.get(b.id) ?? 0) - (loads.get(a.id) ?? 0))
                .map((p) => {
                  const n = loads.get(p.id) ?? 0;
                  return (
                    <li key={p.id} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      <span className="flex shrink-0 gap-0.5">
                        {Array.from({ length: PEER_REVIEW_MAX }, (_, i) => (
                          <span key={i} className={`h-2 w-3 rounded-sm ${i < n ? "bg-primary" : "bg-border"}`} />
                        ))}
                      </span>
                    </li>
                  );
                })}
            </ul>
          </Card>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <Card title={boss ? `หัวหน้าของคุณ (${boss.name}) คอนเฟิร์ม peer ของคุณ` : "ไม่มีหัวหน้า — ผู้บริหารเป็นคนคอนเฟิร์ม"}>
            <ul className="space-y-1.5">
              {myPeers.map((id) => {
                const p = byId.get(id);
                return (
                  <li key={id} className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs">
                    <span className="font-bold">{p?.name}</span>
                    <span className="text-text-secondary">{p?.team_name ?? ""}</span>
                    <span className="ml-auto text-[10px] font-bold text-green-700">คอนเฟิร์มแล้ว (จำลอง) → จะประเมินคุณ</span>
                  </li>
                );
              })}
            </ul>
          </Card>
          <ManagerCuration
            cycleId={demoId}
            cycleName="Demo จำลอง"
            reports={curationReports}
            pool={curationPool}
            readOnly={false}
            isLeadership={false}
            onDemoSave={(rid, ids) => setReportCuration((p) => ({ ...p, [rid]: ids }))}
          />
        </div>
      )}

      {step === 3 && (
        <FormsStep
          forms={forms}
          byId={byId}
          qsFor={qsFor}
          scaleLabels={scaleLabels}
          done={myForms}
          onDone={(key, v) => setMyForms((p) => ({ ...p, [key]: v }))}
        />
      )}

      {step === 4 && <ReceivedStep received={received} byId={byId} questions={questions} />}

      {step === 5 && <ResultStep me={me} result={result} report={report} />}

      <div className="flex items-center justify-between">
        <button type="button" disabled={step === 0} onClick={() => setStep((s) => s - 1)} className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-bold disabled:opacity-40">
          <ChevronLeft size={14} /> ก่อนหน้า
        </button>
        <button
          type="button"
          disabled={step === STEPS.length - 1}
          onClick={() => setStep((s) => s + 1)}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
        >
          ถัดไป: {STEPS[Math.min(step + 1, STEPS.length - 1)]} <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function FormsStep({
  forms,
  byId,
  qsFor,
  scaleLabels,
  done,
  onDone,
}: {
  forms: { key: string; type: ReviewType; formKey: ReviewFormKey; subjectId: number; note?: string }[];
  byId: Map<number, DemoPerson>;
  qsFor: (k: ReviewFormKey, subjectId: number) => { scale: DemoQuestion[]; text: DemoQuestion[]; level: JobLevel | null };
  scaleLabels?: ScaleLabels;
  done: Record<string, { answers: Answers; texts: Texts }>;
  onDone: (key: string, v: { answers: Answers; texts: Texts }) => void;
}) {
  const [open, setOpen] = useState<string>(forms[0]?.key ?? "");
  const [prefill, setPrefill] = useState<Record<string, number>>({});
  const f = forms.find((x) => x.key === open);
  const q = f ? qsFor(f.formKey, f.subjectId) : null;
  const toFQ = (xs: DemoQuestion[]): FormQuestion[] =>
    xs.map((x) => ({
      id: x.id,
      prompt: x.prompt,
      section: x.section ?? null,
      scaleKind: x.scaleKind,
      countsInScore: x.countsInScore,
      hints: anchorHints({ section: x.section ?? null, anchors: x.anchors ?? null }, q?.level ?? null),
    }));
  const seed = prefill[open];
  const sim = f && q && seed ? simulateAnswers(seed, q.scale, q.text) : null;

  return (
    <div className="space-y-3">
      <Card title="แบบประเมินที่คุณต้องทำ">
        <p className="text-xs text-text-secondary">คำถามจริงจากระบบ · สเกล 1–5 · คะแนน 1, 4, 5 ต้องเขียนเหตุผล ไม่งั้นระบบนับเป็น 3</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {forms.map((x) => {
            const p = byId.get(x.subjectId);
            return (
              <li key={x.key}>
                <button
                  type="button"
                  onClick={() => setOpen(x.key)}
                  className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs ${open === x.key ? "border-primary bg-primary/5" : "border-border bg-background"}`}
                >
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${REVIEW_TYPE_COLOR[x.type]}`}>{REVIEW_TYPE_LABEL_TH[x.type]}</span>
                  <span className="min-w-0 flex-1 truncate font-bold">{x.type === "self" ? "ตัวเอง" : p?.name}</span>
                  {x.note && <span className="shrink-0 text-[10px] text-text-secondary">{x.note}</span>}
                  {done[x.key] && <CheckCircle2 size={14} className="shrink-0 text-green-700" />}
                </button>
              </li>
            );
          })}
        </ul>
      </Card>
      {f && q && (
        <div className="space-y-2">
          {!done[f.key] && (
            <button type="button" onClick={() => setPrefill((p) => ({ ...p, [f.key]: Date.now() % 100000 }))} className="rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-bold">
              <Sparkles size={12} className="mr-1 inline" /> เติมคำตอบตัวอย่าง
            </button>
          )}
          <ReviewForm
            key={`${f.key}:${seed ?? 0}:${done[f.key] ? 1 : 0}`}
            assignmentId="demo"
            scaleQuestions={toFQ(q.scale)}
            textQuestions={toFQ(q.text)}
            initialScale={Object.fromEntries(Object.entries(done[f.key]?.answers ?? sim?.answers ?? {}).map(([k, v]) => [k, { rating: v.rating, comment: v.comment || null, ai_analysis: null }]))}
            initialText={done[f.key]?.texts ?? sim?.texts ?? {}}
            scaleLabels={scaleLabels}
            alreadySubmitted={!!done[f.key]}
            locked={false}
            onDemoSubmit={(answers, texts) => onDone(f.key, { answers, texts })}
          />
        </div>
      )}
    </div>
  );
}

function ReceivedStep({ received, byId, questions }: { received: Received[]; byId: Map<number, DemoPerson>; questions: DemoQuestion[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const qById = new Map(questions.map((q) => [q.id, q]));
  return (
    <Card title="คนที่ประเมินคุณ (ข้อมูลจำลอง)">
      <p className="text-xs text-text-secondary">ตัวจริงพนักงานจะไม่เห็นชื่อผู้ประเมิน — หน้านี้แสดงเพื่อ demo เท่านั้น · คะแนนที่ขีดฆ่า = ให้ 1/4/5 แต่ไม่เขียนเหตุผล ระบบนับเป็น 3</p>
      <div className="space-y-2">
        {received.map((r, i) => {
          const vals = Object.values(r.answers).flatMap((v) => (v.rating === "na" ? [] : [{ rating: v.rating, comment: v.comment }]));
          const eff = vals.map((v) => computeEffectiveRating(v.rating, v.comment));
          const downgraded = vals.filter((v) => computeEffectiveRating(v.rating, v.comment) !== v.rating).length;
          return (
            <div key={i} className="rounded-xl border border-border bg-background">
              <button type="button" onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs">
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${REVIEW_TYPE_COLOR[r.type]}`}>{REVIEWER_LABEL_TH[r.type]}</span>
                <span className="min-w-0 flex-1 truncate font-bold">
                  {byId.get(r.reviewerId)?.name}
                  {r.fromYou && <span className="ml-1 font-normal text-primary">(คำตอบที่คุณกรอก)</span>}
                </span>
                {downgraded > 0 && <span className="shrink-0 text-[10px] text-orange-700">ถูกปรับเป็น 3: {downgraded} ข้อ</span>}
                <span className="shrink-0 font-bold tabular-nums">{avg(eff)?.toFixed(2) ?? "—"}</span>
                <ChevronRight size={14} className={`shrink-0 transition ${open === i ? "rotate-90" : ""}`} />
              </button>
              {open === i && (
                <ul className="space-y-1 border-t border-border px-3 py-2 text-[11px]">
                  {Object.entries(r.answers).map(([qid, a]) => {
                    const e = a.rating === "na" ? "ไม่ได้เห็น" : computeEffectiveRating(a.rating, a.comment);
                    return (
                      <li key={qid} className="flex gap-2">
                        <span className="w-10 shrink-0 font-bold tabular-nums">
                          {e !== a.rating ? (
                            <>
                              <s className="text-text-secondary">{a.rating}</s>→{e}
                            </>
                          ) : (
                            a.rating
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          {qById.get(qid)?.prompt}
                          {a.comment && <span className="block whitespace-pre-line text-text-secondary">{a.comment}</span>}
                        </span>
                      </li>
                    );
                  })}
                  {Object.entries(r.texts).map(([qid, t]) => (
                    <li key={qid} className="pt-1">
                      <span className="font-bold">{qById.get(qid)?.prompt}</span> <span className="text-text-secondary">{t}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

type Result = ReturnType<typeof computeResult>;

/** Mirror of _recompute_cycle_summaries: boss 60 · reports+peers pooled 30 · self 10, missing groups re-weighted. */
function computeResult(received: Received[], questions: DemoQuestion[]) {
  const counts = new Map(questions.map((q) => [q.id, q.countsInScore !== false]));
  const base = received.flatMap((r) =>
    Object.entries(r.answers).flatMap(([qid, a]) =>
      a.rating === "na" || counts.get(qid) === false ? [] : [{ type: r.type, qid, er: computeEffectiveRating(a.rating, a.comment) }],
    ),
  );
  const groupOf = (t: ReviewType) => (t === "self" ? "self" : t === "downward" ? "boss" : "others") as keyof typeof REVIEW_WEIGHT_GROUPS;
  const groups = (Object.keys(REVIEW_WEIGHT_GROUPS) as (keyof typeof REVIEW_WEIGHT_GROUPS)[]).map((g) => ({
    g,
    avg: avg(base.filter((b) => groupOf(b.type) === g).map((b) => b.er)),
    weight: REVIEW_WEIGHT_GROUPS[g],
  }));
  const present = groups.filter((x) => x.avg !== null);
  const wSum = present.reduce((s, x) => s + x.weight, 0);
  const overall = wSum ? Math.round((present.reduce((s, x) => s + x.avg! * x.weight, 0) / wSum) * 100) / 100 : null;
  const perReviewType: Partial<Record<ReviewType, number>> = {};
  const submittedByType: Partial<Record<ReviewType, number>> = {};
  for (const t of ["self", "peer", "upward", "downward"] as ReviewType[]) {
    const a = avg(base.filter((b) => b.type === t).map((b) => b.er));
    if (a !== null) perReviewType[t] = Math.round(a * 100) / 100;
    const n = received.filter((r) => r.type === t).length;
    if (n) submittedByType[t] = n;
  }
  const qById = new Map(questions.map((q) => [q.id, q]));
  const perCompetency: SummaryCompetency[] = [...new Set(base.map((b) => b.qid))].map((qid) => ({
    id: qid,
    name: qById.get(qid)?.prompt ?? qid,
    name_th: null,
    score: Math.round(avg(base.filter((b) => b.qid === qid).map((b) => b.er))! * 100) / 100,
  }));
  return { overall, groups: groups.map((x) => ({ ...x, effWeight: x.avg !== null && wSum ? x.weight / wSum : 0 })), perReviewType, submittedByType, perCompetency };
}

const GROUP_LABEL: Record<string, string> = { boss: "หัวหน้า", others: "ลูกน้อง + เพื่อนร่วมงาน", self: "ตัวเอง" };

function ResultStep({ me, result, report }: { me: DemoPerson; result: Result; report: ReturnType<typeof buildReport> }) {
  return (
    <div className="space-y-4">
      <Card title="คิดคะแนนอย่างไร">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wider text-text-secondary">
              <th className="py-1">กลุ่ม</th>
              <th className="py-1 text-right">คะแนนเฉลี่ย</th>
              <th className="py-1 text-right">น้ำหนัก</th>
              <th className="py-1 text-right">ได้</th>
            </tr>
          </thead>
          <tbody>
            {result.groups.map((g) => (
              <tr key={g.g} className="border-t border-border">
                <td className="py-1.5 font-bold">{GROUP_LABEL[g.g]}</td>
                <td className="py-1.5 text-right tabular-nums">{g.avg?.toFixed(2) ?? "—"}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {Math.round(g.weight * 100)}%{g.effWeight && Math.abs(g.effWeight - g.weight) > 0.001 ? ` → ${Math.round(g.effWeight * 100)}%` : ""}
                </td>
                <td className="py-1.5 text-right tabular-nums">{g.avg !== null ? (g.avg * g.effWeight).toFixed(2) : "—"}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-border font-bold">
              <td className="py-1.5" colSpan={3}>
                คะแนนรวม
              </td>
              <td className="py-1.5 text-right tabular-nums text-primary">{result.overall?.toFixed(2) ?? "—"}</td>
            </tr>
          </tbody>
        </table>
        <p className="text-[11px] text-text-secondary">ถ้ากลุ่มไหนไม่มีคนประเมิน น้ำหนักของกลุ่มนั้นจะแบ่งให้กลุ่มที่เหลือตามสัดส่วน · ระบบจริงคิดด้วยสูตรเดียวกันใน DB</p>
      </Card>
      <RadarReport report={report} levelNote={me.job_family ? `${familyLabel(me.job_family)} · ${levelLabel(me.job_level)}` : null} />
      <SummaryCard
        subjectName={me.name}
        subjectRole={me.team_name}
        overallScore={result.overall}
        perCompetency={result.perCompetency}
        perReviewType={result.perReviewType}
        submittedByType={result.submittedByType}
      />
    </div>
  );
}

function Card({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5">
      <div className="flex items-center gap-2">
        {icon}
        <h2 className="text-base font-bold">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: "green" | "amber" }) {
  const c = tone === "green" ? "text-green-700" : tone === "amber" ? "text-amber-700" : "text-foreground";
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">{label}</p>
      <p className={`text-2xl font-bold tabular-nums ${c}`}>{value}</p>
    </div>
  );
}
