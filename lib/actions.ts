"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { allMetrics, getTeam } from "./teams";
import {
  addAttendanceRecord,
  createEmployee,
  deleteEmployee as dbDeleteEmployee,
  isoMonday,
  updateEmployee,
  upsertActual,
  upsertReport,
  upsertTarget,
  upsertTeamTarget,
  upsertReview360,
  type AttendanceRecord,
  type EmployeeRole,
  type ReportData,
} from "./db";
import type { KpiTopic } from "./kpi";

/* --------------------- Weekly team report --------------------- */

export async function submitReport(teamId: string, formData: FormData): Promise<void> {
  const team = getTeam(teamId);
  if (!team) throw new Error(`Unknown team: ${teamId}`);

  const weekStartRaw = formData.get("week_start");
  const weekStart = typeof weekStartRaw === "string" && weekStartRaw ? isoMonday(weekStartRaw) : isoMonday();

  const authorRaw = formData.get("author");
  const author = typeof authorRaw === "string" ? authorRaw : undefined;

  const data: ReportData = {};
  for (const metric of allMetrics(team)) {
    const raw = formData.get(metric.id);
    if (raw === null) {
      data[metric.id] = null;
      continue;
    }
    const s = String(raw).trim();
    if (s === "") {
      data[metric.id] = null;
      continue;
    }
    if (metric.kind === "text") {
      data[metric.id] = s;
    } else {
      const cleaned = s.replace(/,/g, "");
      const n = Number(cleaned);
      data[metric.id] = Number.isFinite(n) ? n : null;
    }
  }

  await upsertReport(teamId, weekStart, data, author);

  revalidatePath("/");
  revalidatePath(`/teams/${teamId}`);
  revalidatePath(`/input/weekly/${teamId}`);
  redirect(`/teams/${teamId}?saved=1`);
}

/* -------------------------- Employees -------------------------- */

function parseEmployeeForm(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const team_id = String(formData.get("team_id") ?? "").trim();
  const supervisor_raw = formData.get("supervisor_id");
  const supervisor_id =
    typeof supervisor_raw === "string" && supervisor_raw.trim() !== ""
      ? Number(supervisor_raw)
      : null;
  const role = (String(formData.get("role") ?? "staff").trim() as EmployeeRole) || "staff";
  const topics = formData.getAll("topics").map((t) => String(t)) as KpiTopic[];
  return { name, email, team_id, supervisor_id, role, topics };
}

export async function createEmployeeAction(formData: FormData): Promise<void> {
  const input = parseEmployeeForm(formData);
  if (!input.name || !input.email || !input.team_id) {
    throw new Error("Missing name, email, or team");
  }
  await createEmployee(input);
  revalidatePath("/employees");
  revalidatePath("/input");
  revalidatePath("/targets");
  redirect("/employees?saved=1");
}

export async function updateEmployeeAction(id: number, formData: FormData): Promise<void> {
  const input = parseEmployeeForm(formData);
  const activeRaw = formData.get("active");
  const active = activeRaw === "1" || activeRaw === "on" || activeRaw === "true";
  await updateEmployee(id, { ...input, active });
  revalidatePath("/employees");
  revalidatePath(`/employees/${id}`);
  revalidatePath("/input");
  revalidatePath("/targets");
  redirect("/employees?saved=1");
}

export async function deleteEmployeeAction(id: number): Promise<void> {
  await dbDeleteEmployee(id);
  revalidatePath("/employees");
  revalidatePath("/input");
  revalidatePath("/targets");
}

/* -------------------- KPI actuals & targets -------------------- */

function parseNumericCell(raw: string): number | null {
  const s = String(raw).trim().replace(/,/g, "").replace(/฿/g, "").replace(/%$/, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export async function saveActualAction(
  employee_id: number,
  topic: KpiTopic,
  month_key: string,
  raw: string
): Promise<{ ok: true }> {
  await upsertActual(employee_id, topic, month_key, parseNumericCell(raw));
  revalidatePath("/input");
  revalidatePath("/");
  return { ok: true };
}

export async function saveTargetAction(
  employee_id: number,
  topic: KpiTopic,
  month_key: string,
  raw: string
): Promise<{ ok: true }> {
  // Same rules as /kpi-quarter: login, no PEAK-auto topics, no edits after the quarter lock
  // (mid-quarter changes go through /kpi-quarter, which asks for a reason and logs it).
  const { getSession } = await import("./auth");
  const { AUTO_TOPICS, isQuarterLocked, quarterOfMonthKey } = await import("./kpi-quarter-rules");
  const s = await getSession();
  if (!s || (s.role !== "admin" && s.role !== "executive")) throw new Error("เฉพาะ Admin / ผู้บริหารแก้เป้าได้");
  if (AUTO_TOPICS[topic]) throw new Error("Topic นี้ดึงจาก PEAK อัตโนมัติ");
  const { year, q } = quarterOfMonthKey(month_key);
  if (isQuarterLocked(year, q)) throw new Error("ไตรมาสนี้ล็อกแล้ว — แก้ที่หน้า ปรับ KPI รายไตรมาส พร้อมเหตุผล");
  await upsertTarget(employee_id, topic, month_key, parseNumericCell(raw));
  revalidatePath("/targets");
  revalidatePath("/input");
  revalidatePath("/");
  return { ok: true };
}

export async function saveTeamTargetAction(
  team_id: string,
  topic: KpiTopic,
  month_key: string,
  raw: string
): Promise<{ ok: true }> {
  await upsertTeamTarget(team_id, topic, month_key, parseNumericCell(raw));
  revalidatePath("/targets");
  revalidatePath("/");
  return { ok: true };
}

/* ─────────────────────── 360 Review ─────────────────────── */

type Review360Relationship = "self" | "peer" | "supervisor" | "subordinate";

export async function submitReview360Action(input: {
  periodKey: string;
  reviewerId: number;
  revieweeId: number;
  relationship: Review360Relationship;
  scores: Record<string, number>;
  overall_score: number;
  comments?: string;
}): Promise<void> {
  await upsertReview360({
    period_key: input.periodKey,
    reviewer_id: input.reviewerId,
    reviewee_id: input.revieweeId,
    relationship: input.relationship as "self" | "peer" | "supervisor" | "subordinate",
    scores: input.scores,
    overall_score: input.overall_score,
    comments: input.comments,
  });
  revalidatePath("/review");
  revalidatePath("/my-performance");
}

/* ─────────────────────── Attendance ─────────────────────── */

export async function addAttendanceAction(formData: FormData): Promise<void> {
  const employee_id = Number(formData.get("employee_id"));
  const type = formData.get("type") as AttendanceRecord["type"];
  const record_date = formData.get("record_date") as string;
  const notes = (formData.get("notes") as string) || undefined;

  if (!employee_id || !type || !record_date) return;

  await addAttendanceRecord({ employee_id, type, record_date, notes });
  revalidatePath("/attendance");
  revalidatePath("/my-performance");
}

/* ───────────── Quarterly KPI targets (lock: day 10 18:30 of the quarter's 1st month) ───────────── */

export async function saveQuarterTargetAction(input: {
  employee_id: number;
  topic: KpiTopic;
  month_key: string;
  raw: string;
  reason?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { getSession } = await import("./auth");
  const { AUTO_TOPICS, isQuarterLocked, quarterOfMonthKey } = await import("./kpi-quarter-rules");
  const { ensureTargetChangeLog } = await import("./kpi-quarter");
  const { getSql } = await import("./pg");

  const s = await getSession();
  if (!s) return { ok: false, error: "ต้อง Login ก่อน" };
  if (s.role !== "admin" && s.role !== "executive") return { ok: false, error: "เฉพาะ Admin / ผู้บริหารแก้ KPI ได้" };
  if (AUTO_TOPICS[input.topic]) return { ok: false, error: "Topic นี้ดึงจาก PEAK อัตโนมัติ แก้ที่นี่ไม่ได้" };
  if (!/^\d{4}-\d{2}$/.test(input.month_key)) return { ok: false, error: "เดือนไม่ถูกต้อง" };

  const { year, q } = quarterOfMonthKey(input.month_key);
  const locked = isQuarterLocked(year, q);
  const reason = (input.reason ?? "").trim();
  if (locked && reason.length < 5) {
    return { ok: false, error: "เลยกำหนดแก้ KPI ของไตรมาสนี้แล้ว — เปลี่ยนกลางไตรมาสต้องใส่เหตุผล" };
  }

  const next = parseNumericCell(input.raw);
  const sql = getSql();
  await ensureTargetChangeLog();
  const [old] = await sql<{ value: number }[]>`
    SELECT value FROM kpi_targets WHERE employee_id = ${input.employee_id} AND topic = ${input.topic} AND month_key = ${input.month_key}`;
  const oldValue = old ? Number(old.value) : null;
  if (oldValue === next) return { ok: true };

  await upsertTarget(input.employee_id, input.topic, input.month_key, next);
  await sql`
    INSERT INTO kpi_target_changes (employee_id, topic, month_key, old_value, new_value, changed_by, reason, after_lock)
    VALUES (${input.employee_id}, ${input.topic}, ${input.month_key}, ${oldValue}, ${next}, ${s.email}, ${reason || null}, ${locked})`;
  revalidatePath("/kpi-quarter");
  revalidatePath("/core-performance");
  revalidatePath("/");
  return { ok: true };
}
