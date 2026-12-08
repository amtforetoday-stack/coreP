"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, FlaskConical, Sparkles, UserCheck } from "lucide-react";
import { PeerPicker, type PeerCandidate } from "./peer-picker";
import { ManagerCuration, type CurationCandidate, type CurationReport } from "./manager-curation";
import { ReviewForm, type FormQuestion } from "./review-form";
import { SummaryCard, type SummaryCompetency } from "./summary-card";
import {
  CURATE_TARGET,
  PEER_TOTAL,
  REVIEWER_LABEL_TH,
  REVIEW_TYPE_COLOR,
  REVIEW_TYPE_LABEL_TH,
  REVIEW_WEIGHT_GROUPS,
  SAME_TEAM_MAX,
  computeEffectiveRating,
  formKeyFor,
  type Rating,
  type ReviewFormKey,
  type ReviewType,
} from "@/lib/review-constants";

export type DemoPerson = {
  id: number;
  name: string;
  job_title: string | null;
  team_id: string | null;
  team_name: string | null;
  supervisor_id: number | null;
  hire_date: string | null;
  passed_on: string | null;
  eligible: boolean;
};
export type DemoQuestion = { id: string; formKey: ReviewFormKey; type: "scale" | "text"; prompt: string };

type Answers = Record<string, { rating: Rating; comment: string }>;
type Texts = Record<string, string>;
type Received = { reviewerId: number; type: ReviewType; formKey: ReviewFormKey; answers: Answers; texts: Texts; fromYou?: boolean };

const STEPS = ["ใครได้ประเมิน (ผ่านโปร)", "เลือกเพื่อนร่วมงาน", "หัวหน้าคัด peer", "แบบประเมินที่ต้องทำ", "คนอื่นประเมินเรา", "ผลลัพธ์"];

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
  "ช่วยทีมปิดงานลูกค้าเร่งด่วนได้ทันกำหนด ทีมไม่ต้องทำ OT",
  "ทำ template รายงานใหม่ ทีมใช้ต่อได้ทั้งทีม ลดเวลาทำรายงานลงครึ่งหนึ่ง",
  "สอนน้องใหม่ในทีมจนรับงานเองได้ภายใน 2 สัปดาห์",
];
const COMMENT_5 = [
  "เสนอวิธีตั้งแคมเปญแบบใหม่ บริษัทนำไปใช้กับลูกค้าทุกราย",
  "ดูแลลูกค้ารายใหญ่จนต่อสัญญาทั้งปี เป็นรายได้หลักของบริษัท",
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

/** 5 picks, at most SAME_TEAM_MAX from the subject's own team. */
function autoPicks(subject: DemoPerson, pool: DemoPerson[], seed: number): number[] {
  const r = rng(seed);
  const others = shuffle(pool.filter((p) => p.id !== subject.id), r);
  const out: number[] = [];
  let same = 0;
  for (const p of others) {
    if (out.length >= PEER_TOTAL) break;
    const isSame = !!subject.team_id && p.team_id === subject.team_id;
    if (isSame && same >= SAME_TEAM_MAX) continue;
    if (isSame) same++;
    out.push(p.id);
  }
  return out;
}

const fmtDate = (d: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }) : "—");
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

// ---------------------------------------------------------------------------

export function DemoWalkthrough({
  demoId,
  meId,
  people,
  questions,
  cutoff,
  probationDays,
}: {
  demoId: string;
  meId: number;
  people: DemoPerson[];
  questions: DemoQuestion[];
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
      .map((p) => ({ ...p, simulated: true }));
    return [...real, ...extra];
  }, [eligible, me, boss]);

  const qsFor = (k: ReviewFormKey) => ({
    scale: questions.filter((q) => q.formKey === k && q.type === "scale"),
    text: questions.filter((q) => q.formKey === k && q.type === "text"),
  });
  const myManages = reports.length > 0;

  const [step, setStep] = useState(0);
  const [myPicks, setMyPicks] = useState<number[] | null>(null);
  const [reportCuration, setReportCuration] = useState<Record<number, number[]>>({});
  const [myForms, setMyForms] = useState<Record<string, { answers: Answers; texts: Texts }>>({});

  const picks = useMemo(() => myPicks ?? autoPicks(me, eligible, me.id), [myPicks, me, eligible]);
  // My boss narrows my 5 picks to 3 (simulated).
  const bossKeeps = useMemo(() => shuffle(picks, rng(me.id * 13)).slice(0, CURATE_TARGET), [picks, me.id]);

  // People who will review me as a peer = the 3 my boss kept. People I review as a peer = 2 who picked me (simulated).
  const pickedMe = useMemo(
    () =>
      shuffle(eligible.filter((p) => p.id !== me.id && p.id !== boss?.id && !reports.some((x) => x.id === p.id)), rng(me.id * 31))
        .slice(0, 2)
        .map((p) => p.id),
    [eligible, me.id, boss, reports],
  );

  type MyForm = { key: string; type: ReviewType; formKey: ReviewFormKey; subjectId: number; note?: string };
  const forms: MyForm[] = [
    { key: "self", type: "self", formKey: formKeyFor("self", myManages), subjectId: me.id },
    ...(boss ? [{ key: `up-${boss.id}`, type: "upward" as const, formKey: "upward" as const, subjectId: boss.id }] : []),
    ...reports.map((r) => ({ key: `down-${r.id}`, type: "downward" as const, formKey: "downward" as const, subjectId: r.id, note: r.simulated ? "ลูกน้องสมมติ" : undefined })),
    ...pickedMe.map((id) => ({ key: `peer-${id}`, type: "peer" as const, formKey: "peer" as const, subjectId: id, note: "เขาเลือกคุณเป็น peer (จำลอง)" })),
  ];

  // What I receive: boss (downward), reports (upward), the 3 kept peers (peer), and my own self form.
  const received: Received[] = useMemo(() => {
    const out: Received[] = [];
    const add = (reviewerId: number, type: ReviewType, formKey: ReviewFormKey) => {
      const q = qsFor(formKey);
      out.push({ reviewerId, type, formKey, ...simulateAnswers(reviewerId * 1009 + me.id, q.scale, q.text) });
    };
    if (boss) add(boss.id, "downward", "downward");
    for (const r of reports) add(r.id, "upward", "upward");
    for (const id of bossKeeps) add(id, "peer", "peer");
    const selfKey = formKeyFor("self", myManages);
    const mine = myForms.self;
    if (mine) out.push({ reviewerId: me.id, type: "self", formKey: selfKey, answers: mine.answers, texts: mine.texts, fromYou: true });
    else add(me.id, "self", selfKey);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boss, reports, bossKeeps, myForms.self, me.id, myManages, questions]);

  const result = useMemo(() => computeResult(received, questions), [received, questions]);

  const candidates: PeerCandidate[] = eligible
    .filter((p) => p.id !== me.id)
    .map((p) => ({ id: p.id, name: p.name, job_title: p.job_title, team_id: p.team_id, team_name: p.team_name, pick_count: Math.floor(rng(p.id)() * 4) }));
  const curationPool: CurationCandidate[] = candidates.map((c) => ({ id: c.id, name: c.name, job_title: c.job_title, team_name: c.team_name, pick_count: c.pick_count }));
  const curationReports: CurationReport[] = reports.map((r) => ({
    id: r.id,
    name: r.simulated ? `${r.name} (ลูกน้องสมมติ)` : r.name,
    job_title: r.job_title,
    team_name: r.team_name,
    employee_picks: autoPicks(r, eligible, r.id * 3)
      .map((id) => curationPool.find((c) => c.id === id))
      .filter((c): c is CurationCandidate => !!c),
    manager_picks: reportCuration[r.id] ?? [],
  }));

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
          <Card title={`${me.name} เลือกเพื่อนร่วมงาน 5 คน`}>
            <p className="text-xs text-text-secondary">
              เลือกได้ทุกคนที่ผ่านโปรแล้ว ({candidates.length} คน) · ทีมเดียวกัน ({me.team_name ?? "—"}) ไม่เกิน {SAME_TEAM_MAX} คน · ที่เหลือจากทีมไหนก็ได้
            </p>
            <button type="button" onClick={() => setMyPicks(autoPicks(me, eligible, Date.now() % 100000))} className="self-start rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold">
              <Sparkles size={12} className="mr-1 inline" /> สุ่มเลือกให้ (ข้ามขั้นนี้)
            </button>
          </Card>
          <PeerPicker
            key={myPicks?.join(",") ?? "empty"}
            cycleId={demoId}
            myEmployeeId={me.id}
            myTeamId={me.team_id}
            myTeamName={me.team_name}
            demo
            candidates={candidates}
            initialPicks={myPicks ?? []}
            onDemoSubmit={(ids) => setMyPicks(ids)}
          />
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <Card title={boss ? `หัวหน้าของคุณ (${boss.name}) คัด peer ให้คุณเหลือ ${CURATE_TARGET} คน` : "ไม่มีหัวหน้า — 5 คนที่เลือกใช้ได้เลย"}>
            {!myPicks && <p className="text-xs font-bold text-amber-700">ยังไม่ได้เลือกในขั้นที่ 2 — ใช้รายชื่อสุ่มแทน</p>}
            <ul className="space-y-1.5">
              {picks.map((id) => {
                const p = byId.get(id);
                const kept = bossKeeps.includes(id);
                return (
                  <li key={id} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${kept ? "border-green-200 bg-green-50" : "border-border bg-background opacity-60"}`}>
                    <span className="font-bold">{p?.name}</span>
                    <span className="text-text-secondary">{p?.team_name ?? ""}</span>
                    <span className={`ml-auto text-[10px] font-bold ${kept ? "text-green-700" : "text-text-secondary"}`}>{kept ? "หัวหน้าคัดไว้ → จะประเมินคุณ" : "ไม่ได้ถูกคัด"}</span>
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
          done={myForms}
          onDone={(key, v) => setMyForms((p) => ({ ...p, [key]: v }))}
        />
      )}

      {step === 4 && <ReceivedStep received={received} byId={byId} questions={questions} />}

      {step === 5 && <ResultStep me={me} result={result} />}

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
  done,
  onDone,
}: {
  forms: { key: string; type: ReviewType; formKey: ReviewFormKey; subjectId: number; note?: string }[];
  byId: Map<number, DemoPerson>;
  qsFor: (k: ReviewFormKey) => { scale: DemoQuestion[]; text: DemoQuestion[] };
  done: Record<string, { answers: Answers; texts: Texts }>;
  onDone: (key: string, v: { answers: Answers; texts: Texts }) => void;
}) {
  const [open, setOpen] = useState<string>(forms[0]?.key ?? "");
  const [prefill, setPrefill] = useState<Record<string, number>>({});
  const f = forms.find((x) => x.key === open);
  const q = f ? qsFor(f.formKey) : null;
  const toFQ = (xs: DemoQuestion[]): FormQuestion[] => xs.map((x) => ({ id: x.id, prompt: x.prompt }));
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
          const vals = Object.values(r.answers);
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
                    const e = computeEffectiveRating(a.rating, a.comment);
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
                          {a.comment && <span className="block text-text-secondary">“{a.comment}”</span>}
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
  const base = received.flatMap((r) => Object.entries(r.answers).map(([qid, a]) => ({ type: r.type, qid, er: computeEffectiveRating(a.rating, a.comment) })));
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

function ResultStep({ me, result }: { me: DemoPerson; result: Result }) {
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

function Stat({ label, value, tone }: { label: string; value: number; tone?: "green" | "amber" }) {
  const c = tone === "green" ? "text-green-700" : tone === "amber" ? "text-amber-700" : "text-foreground";
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">{label}</p>
      <p className={`text-2xl font-bold tabular-nums ${c}`}>{value}</p>
    </div>
  );
}
