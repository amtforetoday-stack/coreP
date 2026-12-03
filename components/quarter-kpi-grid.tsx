"use client";

import { useMemo, useState, useTransition } from "react";
import { AlertTriangle, Check, Loader2, Lock } from "lucide-react";
import { TEAMS } from "@/lib/teams";
import { TOPIC_MAP, formatValue, parseValue, type KpiTopic } from "@/lib/kpi";
import { AUTO_TOPICS } from "@/lib/kpi-quarter-rules";
import { saveQuarterTargetAction } from "@/lib/actions";

type Emp = { id: number; name: string; team_id: string; topics: KpiTopic[] };

type Props = {
  months: string[];
  employees: Emp[];
  /** "employee_id:topic:YYYY-MM" → value */
  values: Record<string, number>;
  locked: boolean;
};

const MONTH_TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

export function QuarterKpiGrid({ months, employees, values, locked }: Props) {
  const [local, setLocal] = useState(values);
  const [team, setTeam] = useState<string>("all");
  const [changeMode, setChangeMode] = useState(false);
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState<{ kind: "idle" | "saving" | "saved" | "error"; msg?: string }>({ kind: "idle" });
  const [pending, start] = useTransition();

  const teamName = useMemo(() => Object.fromEntries(TEAMS.map((t) => [t.id, t.name])), []);
  const teamsPresent = useMemo(
    () => TEAMS.filter((t) => employees.some((e) => e.team_id === t.id)),
    [employees],
  );
  const rows = useMemo(
    () =>
      employees
        .filter((e) => team === "all" || e.team_id === team)
        .sort((a, b) => (a.team_id + a.name).localeCompare(b.team_id + b.name))
        .flatMap((e) => e.topics.filter((t) => TOPIC_MAP[t]).map((t) => ({ e, topic: t }))),
    [employees, team],
  );

  const editable = !locked || (changeMode && reason.trim().length >= 5);

  function save(e: Emp, topic: KpiTopic, mk: string, raw: string) {
    const key = `${e.id}:${topic}:${mk}`;
    const next = parseValue(raw, TOPIC_MAP[topic].kind);
    if ((local[key] ?? null) === next) return;
    const before = local[key];
    setLocal((v) => {
      const c = { ...v };
      if (next === null) delete c[key];
      else c[key] = next;
      return c;
    });
    setStatus({ kind: "saving" });
    start(async () => {
      const r = await saveQuarterTargetAction({
        employee_id: e.id, topic, month_key: mk, raw: next === null ? "" : String(next),
        reason: locked ? reason : undefined,
      }).catch(() => ({ ok: false as const, error: "บันทึกไม่สำเร็จ" }));
      if (r.ok) setStatus({ kind: "saved" });
      else {
        setStatus({ kind: "error", msg: r.error });
        setLocal((v) => {
          const c = { ...v };
          if (before === undefined) delete c[key];
          else c[key] = before;
          return c;
        });
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-white px-4 py-3">
        <select value={team} onChange={(e) => setTeam(e.target.value)} className="ft-focus h-8 rounded-md border border-border bg-white px-2 text-xs">
          <option value="all">ทุกทีม</option>
          {teamsPresent.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        {locked && (
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={changeMode} onChange={(e) => setChangeMode(e.target.checked)} />
            เปลี่ยน KPI กลางไตรมาส
          </label>
        )}
        {locked && changeMode && (
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="เหตุผลการเปลี่ยน (บังคับ)"
            className="ft-focus h-8 min-w-[280px] flex-1 rounded-md border border-border px-2 text-xs"
          />
        )}
        <div className="ml-auto text-xs">
          {pending || status.kind === "saving" ? (
            <span className="inline-flex items-center gap-1 text-muted"><Loader2 className="h-3 w-3 animate-spin" /> กำลังบันทึก</span>
          ) : status.kind === "saved" ? (
            <span className="inline-flex items-center gap-1 text-emerald-600"><Check className="h-3 w-3" /> บันทึกแล้ว</span>
          ) : status.kind === "error" ? (
            <span className="inline-flex items-center gap-1 text-red-600"><AlertTriangle className="h-3 w-3" /> {status.msg}</span>
          ) : locked && !editable ? (
            <span className="inline-flex items-center gap-1 text-muted"><Lock className="h-3 w-3" /> ล็อก — ติ๊ก “เปลี่ยน KPI กลางไตรมาส” และใส่เหตุผลเพื่อแก้</span>
          ) : null}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted text-left text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-3 py-2">ทีม</th>
              <th className="px-3 py-2">พนักงาน</th>
              <th className="px-3 py-2">Topic</th>
              {months.map((mk) => (
                <th key={mk} className="px-3 py-2 text-right">{MONTH_TH[Number(mk.slice(5)) - 1]} {mk.slice(0, 4)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ e, topic }, i) => {
              const def = TOPIC_MAP[topic];
              const auto = AUTO_TOPICS[topic];
              const first = i === 0 || rows[i - 1].e.id !== e.id;
              return (
                <tr key={`${e.id}:${topic}`} className={first ? "border-t border-border" : ""}>
                  <td className="px-3 py-1.5 text-xs text-muted">{first ? teamName[e.team_id] ?? e.team_id : ""}</td>
                  <td className="px-3 py-1.5">{first ? e.name : ""}</td>
                  <td className="px-3 py-1.5 text-xs">
                    {def.shortLabel ?? def.label}
                    {auto && <span className="ml-1 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] text-muted" title={auto}>PEAK auto</span>}
                  </td>
                  {months.map((mk) => {
                    const key = `${e.id}:${topic}:${mk}`;
                    const v = local[key];
                    return (
                      <td key={mk} className="px-2 py-1 text-right">
                        {auto || !editable ? (
                          <span className="tabular-nums text-muted">{v === undefined ? "–" : formatValue(v, def.kind)}</span>
                        ) : (
                          <input
                            key={`${key}:${v ?? ""}`}
                            defaultValue={v === undefined ? "" : String(v)}
                            placeholder={String(def.defaultGoal)}
                            onBlur={(ev) => save(e, topic, mk, ev.target.value)}
                            onKeyDown={(ev) => { if (ev.key === "Enter") (ev.target as HTMLInputElement).blur(); }}
                            className="ft-focus h-8 w-28 rounded-md border border-border px-2 text-right tabular-nums"
                            inputMode="decimal"
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
