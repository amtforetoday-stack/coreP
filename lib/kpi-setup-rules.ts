import { TOPIC_MAP, TOPIC_RULES, formatValue, type KpiTopic } from "./kpi";
import type { SessionPayload } from "./types";

/**
 * KPI setup per team per quarter (user 2026-12-04).
 *  · C-Level (executive) sets each team's KPI: name, how it is measured, formula.
 *  · They send the team's set for approval; Admin approves → locked. After approval the C-Level
 *    cannot change it themselves — only Admin can unlock (with a reason, logged) or send it back.
 *  · A KPI can be one of the existing topics (scored by the Core Performance engine; formula
 *    comes from the engine and can't be typed over) or a new one (recorded only, not scored yet).
 */

export type SetupStatus = "draft" | "pending" | "approved";
export type SetupAction = "edit" | "delete" | "submit" | "approve" | "return" | "unlock";
type Role = SessionPayload["role"];

export const STATUS_LABEL: Record<SetupStatus, string> = {
  draft: "ร่าง",
  pending: "รออนุมัติ",
  approved: "อนุมัติแล้ว · ล็อก",
};

const RULES: Record<SetupAction, { from: SetupStatus; roles: Role[] }> = {
  edit: { from: "draft", roles: ["executive", "admin"] },
  delete: { from: "draft", roles: ["executive", "admin"] },
  submit: { from: "draft", roles: ["executive", "admin"] },
  approve: { from: "pending", roles: ["admin"] },
  return: { from: "pending", roles: ["admin"] },
  unlock: { from: "approved", roles: ["admin"] },
};

export function can(role: Role, action: SetupAction, status: SetupStatus): boolean {
  const r = RULES[action];
  return r.from === status && r.roles.includes(role);
}

export function nextStatus(action: SetupAction): SetupStatus | null {
  return action === "submit" ? "pending" : action === "approve" ? "approved" : action === "return" || action === "unlock" ? "draft" : null;
}

const KIND = { percent: "เปอร์เซ็นต์ (%)", currency: "จำนวนเงิน (บาท)", number: "จำนวน" } as const;
const DIR = { up_good: "ยิ่งมากยิ่งดี", down_good: "ยิ่งน้อยยิ่งดี", neutral: "ติดตาม" } as const;

/** Name / measurement / formula of an existing topic — prefilled when C-Level picks it. */
export function topicPreset(topic: KpiTopic): { name: string; measure: string; formula: string; source: string } {
  const d = TOPIC_MAP[topic];
  const r = TOPIC_RULES[topic];
  const goal = `${d.direction === "down_good" ? "ไม่เกิน" : "เป้า"} ${formatValue(d.defaultGoal, d.kind)}${d.kind === "currency" ? " บาท" : ""}`;
  const period = r.agg === "last" ? "วัดเป็นไตรมาส (ใช้เดือนล่าสุดที่ปิดยอด)" : r.period === "quarter" ? "วัดเป็นไตรมาส" : `วัดรายเดือน · ไตรมาส = ${r.agg === "sum" ? "รวม" : "เฉลี่ย"} 3 เดือน`;
  return {
    name: d.label,
    measure: `${KIND[d.kind]} · ${DIR[d.direction]} · ${goal} · ${period}`,
    formula: r.formula,
    source: r.source,
  };
}
