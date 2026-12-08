import { EyeOff, Lightbulb, Radar as RadarIcon, Target, TrendingUp } from "lucide-react";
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
          แต่ละแกนคือค่าเฉลี่ยของข้อในหมวดนั้น · ยื่นออกนอกวงเทา = เกินมาตรฐานระดับตำแหน่ง{levelNote ? ` (${levelNote})` : ""} · เส้นประห่างจากเส้นทึบ = มองตัวเองต่างจากที่คนอื่นเห็น
        </p>
        {empty ? (
          <p className="text-sm text-text-secondary">ยังไม่มีคะแนนที่ใช้วาดกราฟได้</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-4 text-xs text-text-secondary">
              <Legend color="#257de0" label="คนอื่นประเมิน" />
              <Legend color="#f47230" label="ประเมินตัวเอง" dashed />
              <Legend color="#b4b2a9" label="มาตรฐานระดับตำแหน่ง = 3" />
            </div>
            <ScoreRadar data={data} />
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {report.axes.map((a) => (
                <div key={a.axis} className="rounded-xl border border-border bg-background p-2 text-center">
                  <p className="truncate text-[10px] font-bold text-text-secondary">{a.label}</p>
                  <p className="text-lg font-bold tabular-nums">{a.others?.toFixed(2) ?? "—"}</p>
                  <p className="text-[10px] text-text-secondary">ตัวเอง {a.self?.toFixed(2) ?? "—"}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ItemsCard
          title="จุดแข็ง"
          icon={<TrendingUp size={16} />}
          tone="text-green-700"
          items={report.strengths}
          emptyText="ยังไม่มีข้อที่คนอื่นให้ตั้งแต่ 3.5 ขึ้นไป"
          render={(i) => i.evidence && <Evidence text={i.evidence} />}
        />
        <ItemsCard
          title="ควรพัฒนา"
          icon={<Target size={16} />}
          tone="text-orange-700"
          items={report.develop}
          emptyText="ไม่มีข้อที่ต่ำกว่า 3.5"
          render={(i) => i.nextStep && <p className="mt-1 text-[11px] text-text-secondary"><strong className="text-foreground">ก้าวต่อไป:</strong> {i.nextStep}</p>}
        />
        <ItemsCard
          title="จุดบอด — มองตัวเองสูงกว่าที่คนอื่นเห็น"
          icon={<EyeOff size={16} />}
          tone="text-red-700"
          items={report.blindSpots}
          emptyText="ไม่มีข้อที่ตัวเองให้สูงกว่าคนอื่นเกิน 1 คะแนน"
          showSelf
        />
        <ItemsCard
          title="จุดแข็งที่ยังไม่รู้ตัว — คนอื่นเห็นดีกว่าที่ตัวเองคิด"
          icon={<Lightbulb size={16} />}
          tone="text-blue-700"
          items={report.hiddenStrengths}
          emptyText="ไม่มีข้อที่คนอื่นให้สูงกว่าตัวเองเกิน 1 คะแนน"
          showSelf
        />
      </div>
      <p className="text-[11px] text-text-secondary">
        นับเฉพาะข้อที่มีคนอื่นตอบอย่างน้อย {MIN_OTHERS} คน · ไม่นับ &quot;ไม่ได้เห็น&quot; และข้อภาพรวม · ใช้คุยใน 1on1 ร่วมกับ Core Performance เสมอ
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
  showSelf,
}: {
  title: string;
  icon: React.ReactNode;
  tone: string;
  items: ReportItem[];
  emptyText: string;
  render?: (i: ReportItem) => React.ReactNode;
  showSelf?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <p className={`mb-2 flex items-center gap-1.5 text-sm font-bold ${tone}`}>
        {icon} {title}
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-text-secondary">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((i) => (
            <li key={i.code} className="text-xs">
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 font-medium">{i.prompt}</span>
                <span className="shrink-0 font-bold tabular-nums">
                  {showSelf ? `ตัวเอง ${i.self?.toFixed(1)} · คนอื่น ${i.others?.toFixed(1)}` : i.others?.toFixed(2)}
                </span>
              </div>
              {render?.(i)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
