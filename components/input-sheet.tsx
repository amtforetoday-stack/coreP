"use client";

import { useRef } from "react";
import type { Team, Metric } from "@/lib/teams";
import type { ReportData } from "@/lib/db";
import { HelpCircle } from "lucide-react";

export function InputSheet({
  team,
  accent,
  existing,
}: {
  team: Team;
  accent: string;
  existing: ReportData;
}) {
  const formRef = useRef<HTMLDivElement>(null);

  // Keyboard nav: Enter moves down, Tab is native horizontal.
  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Enter") return;
    const target = e.target as HTMLElement;
    if (target.tagName === "TEXTAREA") return; // Enter in textarea = newline
    if (target.tagName !== "INPUT") return;
    e.preventDefault();
    const all = Array.from(
      (formRef.current?.querySelectorAll<HTMLInputElement>('input[data-cell="1"]') ?? [])
    );
    const idx = all.indexOf(target as HTMLInputElement);
    if (idx < 0) return;
    const next = all[idx + 1];
    if (next) next.focus();
  }

  return (
    <div
      ref={formRef}
      onKeyDown={onKeyDown}
      className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_1px_0_rgba(0,0,0,0.02)]"
    >
      {/* Sheet header row */}
      <div
        className="grid items-center gap-0 border-b border-border bg-surface-muted text-[11px] font-semibold uppercase tracking-wider text-muted"
        style={{ gridTemplateColumns: "44px minmax(180px, 1.2fr) minmax(220px, 1.6fr) minmax(260px, 2fr) minmax(240px, 2fr)" }}
      >
        <Cell className="text-center">#</Cell>
        <Cell>หัวข้อการประชุม</Cell>
        <Cell>ข้อมูลที่ต้องเตรียมมาอัปเดต</Cell>
        <Cell>ค่า (Input)</Cell>
        <Cell>คำถามที่ CLVL จะ &ldquo;ถามจี้&rdquo;</Cell>
      </div>

      <div className="divide-y divide-border">
        {team.agendas.map((agenda, idx) => (
          <div
            key={agenda.id}
            className="grid items-stretch transition-colors hover:bg-[rgba(255,171,36,0.035)]"
            style={{ gridTemplateColumns: "44px minmax(180px, 1.2fr) minmax(220px, 1.6fr) minmax(260px, 2fr) minmax(240px, 2fr)" }}
          >
            <Cell className="items-center justify-center">
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                style={{ background: accent }}
              >
                {idx + 1}
              </span>
            </Cell>
            <Cell>
              <div className="min-w-0">
                <p className="text-sm font-medium leading-snug">{agenda.label}</p>
              </div>
            </Cell>
            <Cell>
              <p className="text-xs leading-relaxed text-muted">{agenda.hint ?? "—"}</p>
            </Cell>
            <Cell className="bg-white/80">
              <MetricInputs metrics={agenda.metrics} existing={existing} />
            </Cell>
            <Cell className="bg-surface-muted/40">
              <div className="flex gap-2">
                <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ft-mid" />
                <p className="text-xs leading-relaxed text-foreground/85">{agenda.question}</p>
              </div>
            </Cell>
          </div>
        ))}
      </div>
    </div>
  );
}

function Cell({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex min-h-[64px] flex-col justify-center border-r border-border px-4 py-3 last:border-r-0 ${className}`}>
      {children}
    </div>
  );
}

function MetricInputs({ metrics, existing }: { metrics: Metric[]; existing: ReportData }) {
  return (
    <div className="flex flex-col gap-2">
      {metrics.map((m) => {
        const val = existing[m.id];
        const stringVal = val === null || val === undefined ? "" : String(val);
        if (m.kind === "text") {
          return (
            <label key={m.id} className="flex flex-col gap-0.5">
              <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-soft">
                {m.label}
              </span>
              <textarea
                name={m.id}
                defaultValue={stringVal}
                rows={2}
                placeholder="Type here…"
                className="ft-focus w-full resize-y rounded-md border border-border bg-white px-2 py-1.5 text-sm placeholder:text-muted-soft"
              />
            </label>
          );
        }

        const step = m.kind === "percent" ? "0.1" : m.kind === "currency" ? "1" : "any";
        const placeholder =
          m.kind === "currency" ? "0" : m.kind === "percent" ? "0.0" : "0";
        const unit =
          m.kind === "currency" ? "฿" :
          m.kind === "percent" ? "%" :
          null;

        return (
          <label key={m.id} className="grid grid-cols-[1fr_auto] items-center gap-2">
            <div className="flex flex-col gap-0.5">
              <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-soft">
                {m.label}
                {m.hero && (
                  <span className="rounded-full bg-[rgba(254,109,0,0.1)] px-1.5 py-0.5 text-[9px] tracking-normal text-[#c85200]">
                    Hero
                  </span>
                )}
              </span>
              <div className="relative">
                {unit && (
                  <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-soft">
                    {unit}
                  </span>
                )}
                <input
                  data-cell="1"
                  type="number"
                  name={m.id}
                  step={step}
                  defaultValue={stringVal}
                  placeholder={placeholder}
                  className={`ft-focus w-full rounded-md border border-border bg-white py-1.5 text-sm placeholder:text-muted-soft tabular-nums ${
                    unit ? "pl-6 pr-2" : "px-2"
                  }`}
                />
              </div>
            </div>
          </label>
        );
      })}
    </div>
  );
}
