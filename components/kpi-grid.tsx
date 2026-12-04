"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, Loader2, UserPlus } from "lucide-react";
import Link from "next/link";
import {
  TOPICS,
  TOPIC_MAP,
  formatValue,
  monthKey,
  monthLabel,
  parseValue,
  quarterAccent,
  quarterOf,
  quarterTextAccent,
  type KpiTopic,
} from "@/lib/kpi";
import type { Employee } from "@/lib/db";
import { saveTargetAction } from "@/lib/actions";
import { cn } from "@/lib/utils";

type Mode = "actual" | "target";

type Props = {
  mode: Mode;
  employees: Employee[];
  supervisorMap: Record<number, string>; // supervisor_id -> display name
  values: Record<string, number>; // "emp_id:topic:YYYY-MM" -> value
  targets?: Record<string, number>; // only used when mode=actual, for color hint
  year: number;
  months: number[];
};

type Row = { employee: Employee; topic: KpiTopic };

type SaveStatus = "idle" | "saving" | "saved" | "error";

export function KpiGrid({ mode, employees, supervisorMap, values, targets, year, months }: Props) {
  const [localValues, setLocalValues] = useState<Record<string, number>>(values);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [filterPerson, setFilterPerson] = useState("");
  const [filterSupervisor, setFilterSupervisor] = useState("");
  const [filterTopic, setFilterTopic] = useState<KpiTopic | "all">("all");

  const allRows: Row[] = useMemo(() => {
    const out: Row[] = [];
    for (const e of employees) {
      for (const t of e.topics) {
        if (TOPIC_MAP[t as KpiTopic]) out.push({ employee: e, topic: t as KpiTopic });
      }
    }
    return out;
  }, [employees]);

  const visibleRows = useMemo(() => {
    return allRows.filter((r) => {
      if (filterTopic !== "all" && r.topic !== filterTopic) return false;
      if (
        filterPerson &&
        !`${r.employee.name} ${r.employee.email}`.toLowerCase().includes(filterPerson.toLowerCase())
      )
        return false;
      if (filterSupervisor) {
        const sup = r.employee.supervisor_id ? supervisorMap[r.employee.supervisor_id] ?? "" : "";
        if (!sup.toLowerCase().includes(filterSupervisor.toLowerCase())) return false;
      }
      return true;
    });
  }, [allRows, filterPerson, filterSupervisor, filterTopic, supervisorMap]);

  function flashSaved() {
    setStatus("saved");
    window.setTimeout(() => setStatus((s) => (s === "saved" ? "idle" : s)), 1200);
  }

  function cellKey(emp_id: number, topic: string, mk: string): string {
    return `${emp_id}:${topic}:${mk}`;
  }

  function saveCell(emp_id: number, topic: KpiTopic, mk: string, next: number | null) {
    const key = cellKey(emp_id, topic, mk);
    setLocalValues((v) => {
      const copy = { ...v };
      if (next === null) delete copy[key];
      else copy[key] = next;
      return copy;
    });
    setStatus("saving");
    const action = saveTargetAction;
    startTransition(async () => {
      try {
        await action(emp_id, topic, mk, next === null ? "" : String(next));
        flashSaved();
      } catch {
        setStatus("error");
      }
    });
  }

  const stickyCols = "44px 200px 200px 200px 200px";

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted">Filter</span>
          <input
            placeholder="Person / email"
            value={filterPerson}
            onChange={(e) => setFilterPerson(e.target.value)}
            className="ft-focus h-8 rounded-md border border-border bg-white px-2 text-xs"
          />
          <input
            placeholder="Supervisor"
            value={filterSupervisor}
            onChange={(e) => setFilterSupervisor(e.target.value)}
            className="ft-focus h-8 rounded-md border border-border bg-white px-2 text-xs"
          />
          <select
            value={filterTopic}
            onChange={(e) => setFilterTopic(e.target.value as KpiTopic | "all")}
            className="ft-focus h-8 rounded-md border border-border bg-white px-2 text-xs"
          >
            <option value="all">All topics</option>
            {TOPICS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="ml-auto flex items-center gap-2 text-xs text-muted">
          <StatusBadge status={status} pending={pending} />
          <Link
            href="/employees/new"
            className="ft-focus inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-medium hover:border-border-strong"
          >
            <UserPlus className="h-3.5 w-3.5" /> Register employee
          </Link>
        </div>
      </div>

      {/* Spreadsheet */}
      <div className="overflow-x-auto rounded-2xl border border-border bg-white shadow-[0_1px_0_rgba(0,0,0,0.02)]">
        <div className="inline-block min-w-full">
          {/* Header */}
          <div
            className="grid border-b border-border bg-surface-muted text-[11px] font-semibold uppercase tracking-wider text-muted"
            style={{
              gridTemplateColumns: `${stickyCols} repeat(${months.length}, minmax(108px, 1fr))`,
            }}
          >
            <HeaderCell className="text-center">#</HeaderCell>
            <HeaderCell>Employee</HeaderCell>
            <HeaderCell>Email</HeaderCell>
            <HeaderCell>Supervisor</HeaderCell>
            <HeaderCell>Topic · Monthly Goal</HeaderCell>
            {months.map((m) => {
              const q = quarterOf(m);
              return (
                <HeaderCell
                  key={m}
                  className="text-center"
                  style={{ background: quarterAccent(q), color: quarterTextAccent(q) }}
                >
                  {monthLabel(year, m)}
                </HeaderCell>
              );
            })}
          </div>

          {/* Rows */}
          {visibleRows.length === 0 ? (
            <EmptyState />
          ) : (
            visibleRows.map((row, idx) => {
              const td = TOPIC_MAP[row.topic];
              const supervisor =
                row.employee.supervisor_id ? supervisorMap[row.employee.supervisor_id] ?? "—" : "—";
              return (
                <div
                  key={`${row.employee.id}-${row.topic}`}
                  className="grid items-stretch border-b border-border transition-colors hover:bg-[rgba(255,171,36,0.03)]"
                  style={{
                    gridTemplateColumns: `${stickyCols} repeat(${months.length}, minmax(108px, 1fr))`,
                  }}
                >
                  <BodyCell className="items-center justify-center text-xs text-muted">{idx + 1}</BodyCell>
                  <BodyCell>
                    <div className="flex flex-col">
                      <span className="text-sm font-medium truncate">{row.employee.name}</span>
                      <span className="text-[10px] uppercase tracking-wider text-muted-soft">
                        {row.employee.role} · {row.employee.team_id}
                      </span>
                    </div>
                  </BodyCell>
                  <BodyCell>
                    <span className="truncate text-xs text-muted">{row.employee.email}</span>
                  </BodyCell>
                  <BodyCell>
                    <span className="truncate text-xs text-muted">{supervisor}</span>
                  </BodyCell>
                  <BodyCell>
                    <div className="flex flex-col">
                      <span className="text-sm font-medium truncate">{td.label}</span>
                      <span className="text-[10px] uppercase tracking-wider text-muted-soft">
                        Goal: {formatValue(td.defaultGoal, td.kind)}
                      </span>
                    </div>
                  </BodyCell>
                  {months.map((m) => {
                    const mk = monthKey(year, m);
                    const q = quarterOf(m);
                    const key = cellKey(row.employee.id, row.topic, mk);
                    const val = localValues[key] ?? null;
                    const target = targets?.[key];
                    const toneClass = tone(mode, val, target, td.kind);
                    return (
                      <BodyCell
                        key={mk}
                        className={cn("justify-end p-0", toneClass)}
                        style={{ background: `${quarterAccent(q)}4D` }}
                      >
                        {mode === "actual" ? (
                          // Actuals only change on /kpi-entry, with evidence (owner 2026-12-04).
                          <span className="block w-full px-2.5 py-2 text-right text-sm tabular-nums">
                            {val === null ? "" : formatValue(val, td.kind)}
                          </span>
                        ) : (
                          <GridNumber
                            kind={td.kind}
                            value={val}
                            onCommit={(v) => saveCell(row.employee.id, row.topic, mk, v)}
                          />
                        )}
                      </BodyCell>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/** Color hint when showing actuals vs targets (lower is worse for % churn; up_good for revenue). */
function tone(
  mode: Mode,
  val: number | null,
  target: number | undefined,
  kind: "percent" | "currency" | "number"
): string {
  if (mode === "target") return "";
  if (val === null || target === undefined) return "";
  // For "churn_rate" / percent: lower is better. For currency: higher is better.
  // We don't have direction per topic here; assume currency=up_good, percent=down_good (churn)
  // except qcs where up_good. Keep simple: if kind=currency -> val >= target = good.
  if (kind === "currency") {
    return val >= target ? "ring-1 ring-emerald-100" : "ring-1 ring-rose-100";
  }
  // percent fallthrough — neutral (too topic-dependent)
  return "";
}

function HeaderCell({
  children,
  className = "",
  style,
}: {
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={cn("flex h-11 items-center border-r border-border px-2.5 text-[11px] last:border-r-0", className)}
      style={style}
    >
      {children}
    </div>
  );
}

function BodyCell({
  children,
  className = "",
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={cn("flex min-h-[52px] items-center border-r border-border px-2.5 last:border-r-0", className)}
      style={style}
    >
      {children}
    </div>
  );
}

function GridNumber({
  kind,
  value,
  onCommit,
}: {
  kind: "percent" | "currency" | "number";
  value: number | null;
  onCommit: (v: number | null) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [local, setLocal] = useState<string>(value === null ? "" : String(value));
  const displayValue = focused ? local : value === null ? "" : formatValue(value, kind);

  return (
    <input
      data-grid-cell
      inputMode="decimal"
      value={displayValue}
      onFocus={(e) => {
        setFocused(true);
        setLocal(value === null ? "" : String(value));
        e.currentTarget.select();
      }}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={() => {
        setFocused(false);
        const parsed = parseValue(local, kind);
        if (parsed !== value) onCommit(parsed);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          (e.target as HTMLInputElement).blur();
        }
      }}
      className="h-full w-full border-0 bg-transparent px-2.5 py-2 text-right text-sm tabular-nums outline-none placeholder:text-muted-soft"
    />
  );
}

function EmptyState() {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-sm text-muted">ยังไม่มีพนักงานลงทะเบียน</p>
      <Link
        href="/employees/new"
        className="mt-4 inline-flex items-center gap-1.5 rounded-full ft-gradient px-4 py-2 text-sm font-medium text-white"
      >
        <UserPlus className="h-3.5 w-3.5" /> ลงทะเบียนพนักงาน
      </Link>
    </div>
  );
}

function StatusBadge({ status, pending }: { status: SaveStatus; pending: boolean }) {
  if (pending || status === "saving") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-1 text-xs text-muted">
        <Loader2 className="h-3 w-3 animate-spin" /> Saving…
      </span>
    );
  }
  if (status === "saved") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs text-emerald-700">
        <Check className="h-3 w-3" /> Saved
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs text-rose-700">
        Error
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2.5 py-1 text-xs text-muted">
      Auto-save ready
    </span>
  );
}
