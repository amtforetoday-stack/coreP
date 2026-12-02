"use client";

import { useMemo, useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import * as Icons from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { TEAMS, accentHex, type Team } from "@/lib/teams";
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
  defaultTopicsForTeam,
} from "@/lib/kpi";
import { saveTeamTargetAction } from "@/lib/actions";
import { cn } from "@/lib/utils";

type Props = {
  /** Map "team_id:topic:YYYY-MM" -> value */
  values: Record<string, number>;
  year: number;
  months: number[];
};

type Row = { team: Team; topic: KpiTopic };

type SaveStatus = "idle" | "saving" | "saved" | "error";

export function TeamTargetsGrid({ values, year, months }: Props) {
  const [localValues, setLocalValues] = useState<Record<string, number>>(values);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [filterTeam, setFilterTeam] = useState<string>("all");
  const [filterTopic, setFilterTopic] = useState<KpiTopic | "all">("all");

  const rows: Row[] = useMemo(() => {
    const out: Row[] = [];
    for (const team of TEAMS) {
      const topics = defaultTopicsForTeam(team.id);
      for (const t of topics) {
        if (TOPIC_MAP[t]) out.push({ team, topic: t });
      }
    }
    return out;
  }, []);

  const visibleRows = useMemo(
    () =>
      rows.filter((r) => {
        if (filterTeam !== "all" && r.team.id !== filterTeam) return false;
        if (filterTopic !== "all" && r.topic !== filterTopic) return false;
        return true;
      }),
    [rows, filterTeam, filterTopic]
  );

  function flashSaved() {
    setStatus("saved");
    window.setTimeout(() => setStatus((s) => (s === "saved" ? "idle" : s)), 1200);
  }

  function cellKey(teamId: string, topic: string, mk: string) {
    return `${teamId}:${topic}:${mk}`;
  }

  function saveCell(teamId: string, topic: KpiTopic, mk: string, next: number | null) {
    const key = cellKey(teamId, topic, mk);
    setLocalValues((v) => {
      const copy = { ...v };
      if (next === null) delete copy[key];
      else copy[key] = next;
      return copy;
    });
    setStatus("saving");
    startTransition(async () => {
      try {
        await saveTeamTargetAction(teamId, topic, mk, next === null ? "" : String(next));
        flashSaved();
      } catch {
        setStatus("error");
      }
    });
  }

  const stickyCols = "44px minmax(260px, 280px) minmax(260px, 280px)";

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-white px-4 py-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted">Filter</span>
        <select
          value={filterTeam}
          onChange={(e) => setFilterTeam(e.target.value)}
          className="ft-focus h-8 rounded-md border border-border bg-white px-2 text-xs"
        >
          <option value="all">All teams</option>
          {TEAMS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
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
        <div className="ml-auto">
          <StatusBadge status={status} pending={pending} />
        </div>
      </div>

      {/* Grid */}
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
            <HeaderCell>Team</HeaderCell>
            <HeaderCell>Topic · Default goal</HeaderCell>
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

          {/* Rows — grouped visually by team (first row of each team gets subtle divider) */}
          {visibleRows.map((row, idx) => {
            const td = TOPIC_MAP[row.topic];
            const iconMap = Icons as unknown as Record<string, LucideIcon>;
            const Icon: LucideIcon = iconMap[row.team.icon] ?? Icons.Briefcase;
            const color = accentHex(row.team.accent);
            const prev = visibleRows[idx - 1];
            const firstOfTeam = !prev || prev.team.id !== row.team.id;
            return (
              <div
                key={`${row.team.id}-${row.topic}`}
                className={cn(
                  "grid items-stretch border-b border-border transition-colors hover:bg-[rgba(255,171,36,0.03)]",
                  firstOfTeam && idx !== 0 && "border-t-2 border-t-border-strong"
                )}
                style={{
                  gridTemplateColumns: `${stickyCols} repeat(${months.length}, minmax(108px, 1fr))`,
                }}
              >
                <BodyCell className="items-center justify-center text-xs text-muted">{idx + 1}</BodyCell>
                <BodyCell>
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                      style={{ background: color }}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{row.team.name}</p>
                      <p className="truncate text-[11px] text-muted">{row.team.thaiName}</p>
                    </div>
                  </div>
                </BodyCell>
                <BodyCell>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">{td.label}</span>
                    <span className="text-[10px] uppercase tracking-wider text-muted-soft">
                      Default: {formatValue(td.defaultGoal, td.kind)}
                    </span>
                  </div>
                </BodyCell>
                {months.map((m) => {
                  const mk = monthKey(year, m);
                  const q = quarterOf(m);
                  const key = cellKey(row.team.id, row.topic, mk);
                  const val = localValues[key] ?? null;
                  return (
                    <BodyCell
                      key={mk}
                      className="justify-end p-0"
                      style={{ background: `${quarterAccent(q)}4D` }}
                    >
                      <GridNumber
                        kind={td.kind}
                        value={val}
                        onCommit={(v) => saveCell(row.team.id, row.topic, mk, v)}
                      />
                    </BodyCell>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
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
      className={cn("flex min-h-[56px] items-center border-r border-border px-2.5 last:border-r-0", className)}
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
