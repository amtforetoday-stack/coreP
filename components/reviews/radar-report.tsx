import { Lightbulb, MessagesSquare, Radar as RadarIcon, Sprout, ThumbsUp } from "lucide-react";
import { ScoreRadar } from "@/components/charts";
import { MIN_OTHERS, type Report, type ReportItem } from "@/lib/review-report";
import { REASON_PARTS, splitReason } from "@/lib/review-reason";

/** 360 report for one person: spider chart + strengths, development areas and blind spots. */
export function RadarReport({ report, levelNote }: { report: Report; levelNote?: string | null }) {
  const data = report.axes.map((a) => ({ label: a.label, others: a.others, self: a.self, bar: 3 }));
  const empty = report.axes.length === 0;
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-surface p-6">
        <div className="mb-1 flex items-center gap-2">
          <RadarIcon size={18} className="text-primary" />
          <h2 className="text-lg font-bold">ภาพรวม 360 (กราฟแมงมุม)</h2>
        </div>
        <p className="mb-2 text-xs text-text-secondary">
          ยื่นออกนอกวงเทา = ทำได้เกินมาตรฐานของระดับตำแหน่ง{levelNote ? ` (${levelNote})` : ""} · เส้นประห่างจากเส้นทึบ = มองตัวเองต่างจากที่คนอื่นเห็น
        </p>
        {empty ? (
          <p className="text-sm text-text-secondary">ยังไม่มีคะแนนที่ใช้วาดกราฟได้</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-4 text-xs text-text-secondary">
              <Legend color="#257de0" label="คนอื่นประเมิน" />
              <Legend color="#f47230" label="ประเมินตัวเอง" dashed />
              <Legend color="#b4b2a9" label="มาตรฐานของระดับตำแหน่ง" />
            </div>
            <ScoreRadar data={data} />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ItemsCard
          title="สิ่งที่ทำได้ดี"
          icon={<ThumbsUp size={16} />}
          tone="text-green-700"
          items={report.strengths}
          emptyText="รอบนี้ยังไม่มีเรื่องที่โดดเด่นชัดเจน"
          render={(i) => i.evidence && <Evidence text={i.evidence} />}
        />
        <ItemsCard
          title="สิ่งที่พัฒนาต่อได้"
          icon={<Sprout size={16} />}
          tone="text-amber-700"
          items={report.develop}
          emptyText="รอบนี้ทำได้ตามมาตรฐานทุกเรื่อง"
          render={(i) => <Guide text={i.nextStep} />}
        />
        <ItemsCard
          title="เรื่องที่คนรอบตัวอาจยังเห็นไม่ชัด"
          note="เรามองตัวเองในเรื่องนี้ดีกว่าที่คนอื่นเห็น ลองคุยกันว่าทำยังไงให้เห็นชัดขึ้น"
          icon={<MessagesSquare size={16} />}
          tone="text-sky-700"
          items={report.blindSpots}
          emptyText="ไม่มีเรื่องที่มองต่างกันมาก"
          render={(i) => <Guide text={i.nextStep} />}
        />
        <ItemsCard
          title="จุดแข็งที่คนอื่นเห็นชัดกว่าเรา"
          note="คนรอบตัวเห็นเรื่องนี้ดีกว่าที่เราให้ตัวเอง"
          icon={<Lightbulb size={16} />}
          tone="text-blue-700"
          items={report.hiddenStrengths}
          emptyText="ไม่มีเรื่องที่มองต่างกันมาก"
        />
      </div>
      <p className="text-[11px] text-text-secondary">
        นับเฉพาะเรื่องที่มีคนอื่นตอบอย่างน้อย {MIN_OTHERS} คน · ใช้คุยใน 1on1 ร่วมกับ Core Performance เสมอ
      </p>
    </div>
  );
}

function Legend({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block w-5 border-t-2" style={{ borderColor: color, borderStyle: dashed ? "dashed" : "solid" }} />
      {label}
    </span>
  );
}

function Guide({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="mt-1 text-[11px] text-text-secondary">
      <strong className="text-foreground">แนวทางการพัฒนา:</strong> {text}
    </p>
  );
}

function Evidence({ text }: { text: string }) {
  const parts = splitReason(text);
  const lines = REASON_PARTS.filter((p) => parts[p.key]).map((p) => `${p.label}: ${parts[p.key]}`);
  return <p className="mt-1 whitespace-pre-line rounded-lg bg-surface-muted px-2 py-1 text-[11px] text-text-secondary">{lines.join("\n") || text}</p>;
}

function ItemsCard({
  title,
  icon,
  tone,
  items,
  emptyText,
  render,
  note,
}: {
  title: string;
  icon: React.ReactNode;
  tone: string;
  items: ReportItem[];
  emptyText: string;
  render?: (i: ReportItem) => React.ReactNode;
  note?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <p className={`mb-2 flex items-center gap-1.5 text-sm font-bold ${tone}`}>
        {icon} {title}
      </p>
      {note && <p className="-mt-1 mb-2 text-[11px] text-text-secondary">{note}</p>}
      {items.length === 0 ? (
        <p className="text-xs text-text-secondary">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((i) => (
            <li key={i.code} className="text-xs">
              <p className="font-medium">{i.prompt}</p>
              {render?.(i)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
