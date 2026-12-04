"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "./auth";
import { getSql } from "./pg";
import { TOPIC_MAP, type KpiTopic } from "./kpi";
import { getTeam } from "./teams";
import { ensureSetupTables, KPI_PER_QUARTER } from "./kpi-setup";
import { quarterOpen } from "./quarter-store";
import { can, nextStatus, topicPreset, type SetupAction, type SetupStatus } from "./kpi-setup-rules";
import { RATIO, type Scoring } from "./quarter-score";

export type SetupResult = { ok: true; message: string } | { ok: false; error: string };

const clip = (v: FormDataEntryValue | null, n: number) => String(v ?? "").trim().slice(0, n);

/**
 * Add or edit one KPI of a team's quarter (owner 2026-12-04: set at the start of the year, editable —
 * name, measurement, formula, goal — until the quarter closes; at most 3 per team per quarter).
 * Saved KPI count straight away (status approved); every change is logged.
 */
export async function saveSetupAction(form: FormData): Promise<SetupResult> {
  const s = await getSession();
  if (!s) return { ok: false, error: "กรุณาเข้าสู่ระบบ" };
  if (!can(s.role, "edit", "draft")) return { ok: false, error: "เฉพาะ C-Level และ Admin ตั้ง KPI ได้" };
  await ensureSetupTables();
  const sql = getSql();

  const id = Number(form.get("id")) || null;
  const year = Number(form.get("year"));
  const quarter = Number(form.get("quarter"));
  const teamId = clip(form.get("team_id"), 60);
  const topicRaw = clip(form.get("topic"), 60);
  const topic = topicRaw && TOPIC_MAP[topicRaw as KpiTopic] ? (topicRaw as KpiTopic) : null;
  let name = clip(form.get("name"), 200);
  let measure = clip(form.get("measure"), 1000);
  let formula = clip(form.get("formula"), 2000);
  const when = clip(form.get("measure_when"), 300);
  let source = clip(form.get("source"), 300);

  if (!Number.isInteger(year) || year < 2025 || year > 2100 || ![1, 2, 3, 4].includes(quarter)) return { ok: false, error: "เลือกไตรมาสให้ถูกต้อง" };
  if (!getTeam(teamId)) return { ok: false, error: "เลือกทีม" };
  if (!(await quarterOpen(year, quarter))) return { ok: false, error: `Q${quarter}/${year} ปิดแล้ว แก้ไม่ได้` };
  if (topic) {
    const p = topicPreset(topic);
    name ||= p.name;
    measure ||= p.measure;
    formula ||= p.formula;
    source ||= p.source;
  }
  const targetRaw = clip(form.get("target"), 40).replace(/[,\s฿%]/g, "");
  const target = targetRaw === "" ? null : Number(targetRaw);
  if (target !== null && !Number.isFinite(target)) return { ok: false, error: "เป้าต้องเป็นตัวเลข" };
  if (!name) return { ok: false, error: "ใส่ชื่อ KPI" };
  if (!measure) return { ok: false, error: "ใส่ว่าวัดจากอะไร" };
  if (!formula) return { ok: false, error: "ใส่ว่าวัดอย่างไร" };
  if (!when) return { ok: false, error: "ใส่ว่าวัดเมื่อไหร่" };
  if (!source) return { ok: false, error: "ใส่ว่าข้อมูลมาจากไหน" };

  try {
    if (id) {
      const [cur] = await sql`SELECT * FROM kpi_setup WHERE id = ${id}`;
      if (!cur) return { ok: false, error: "ไม่พบ KPI นี้" };
      if (!(await quarterOpen(cur.year, cur.quarter))) return { ok: false, error: `Q${cur.quarter}/${cur.year} ปิดแล้ว แก้ไม่ได้` };
      await sql.begin(async (tx) => {
        const [after] = await tx`
          UPDATE kpi_setup SET name = ${name}, measure = ${measure}, formula = ${formula}, measure_when = ${when}, source = ${source}, target = ${target},
                 status = 'approved', approved_by = ${s.email}, approved_at = now(), return_note = NULL,
                 updated_by = ${s.email}, updated_at = now()
          WHERE id = ${id} RETURNING *`;
        await tx`INSERT INTO kpi_setup_log (setup_id, action, by_email, before, after) VALUES (${id}, 'edit', ${s.email}, ${tx.json(cur)}, ${tx.json(after)})`;
      });
    } else {
      const [{ n }] = await sql`SELECT count(*)::int AS n FROM kpi_setup WHERE year = ${year} AND quarter = ${quarter} AND team_id = ${teamId}`;
      if (n >= KPI_PER_QUARTER) return { ok: false, error: `ทีมนี้มี KPI ครบ ${KPI_PER_QUARTER} ข้อใน Q${quarter} แล้ว` };
      const scoring: Scoring = RATIO;
      await sql.begin(async (tx) => {
        const [row] = await tx`
          INSERT INTO kpi_setup (year, quarter, team_id, topic, name, measure, formula, measure_when, source, target, scoring, status, created_by, updated_by, approved_by, approved_at)
          VALUES (${year}, ${quarter}, ${teamId}, ${topic}, ${name}, ${measure}, ${formula}, ${when}, ${source}, ${target}, ${tx.json(scoring)}, 'approved', ${s.email}, ${s.email}, ${s.email}, now()) RETURNING *`;
        await tx`INSERT INTO kpi_setup_log (setup_id, action, by_email, after) VALUES (${row.id}, 'create', ${s.email}, ${tx.json(row)})`;
      });
    }
  } catch (e) {
    if (String(e).includes("kpi_setup_topic_uq")) return { ok: false, error: "ทีมนี้มี KPI หัวข้อนี้ในไตรมาสนี้แล้ว" };
    throw e;
  }
  revalidatePath("/kpi-setup");
  revalidatePath("/core-performance");
  return { ok: true, message: id ? "บันทึกแล้ว" : "เพิ่ม KPI แล้ว" };
}

/** Remove one KPI while its quarter is still open (logged). */
export async function deleteSetupAction(id: number): Promise<SetupResult> {
  const s = await getSession();
  if (!s || !can(s.role, "edit", "draft")) return { ok: false, error: "เฉพาะ C-Level และ Admin" };
  await ensureSetupTables();
  const sql = getSql();
  const [cur] = await sql`SELECT * FROM kpi_setup WHERE id = ${id}`;
  if (!cur) return { ok: false, error: "ไม่พบ KPI นี้" };
  if (!(await quarterOpen(cur.year, cur.quarter))) return { ok: false, error: `Q${cur.quarter}/${cur.year} ปิดแล้ว ลบไม่ได้` };
  await sql.begin(async (tx) => {
    await tx`DELETE FROM kpi_setup WHERE id = ${id}`;
    await tx`INSERT INTO kpi_setup_log (setup_id, action, by_email, before) VALUES (${id}, 'delete', ${s.email}, ${tx.json(cur)})`;
  });
  revalidatePath("/kpi-setup");
  revalidatePath("/core-performance");
  return { ok: true, message: "ลบแล้ว" };
}

/**
 * Status change for one KPI (id) or a whole team's quarter (team_id + year + quarter):
 * delete / submit / approve / return (needs note) / unlock (needs reason).
 */
export async function setupStatusAction(input: {
  action: Exclude<SetupAction, "edit">;
  id?: number;
  team_id?: string;
  year?: number;
  quarter?: number;
  note?: string;
}): Promise<SetupResult> {
  const s = await getSession();
  if (!s) return { ok: false, error: "กรุณาเข้าสู่ระบบ" };
  await ensureSetupTables();
  const sql = getSql();
  const { action } = input;
  const note = (input.note ?? "").trim().slice(0, 1000) || null;
  if ((action === "return" || action === "unlock") && !note) return { ok: false, error: "ต้องใส่เหตุผล" };

  const rows = input.id
    ? await sql`SELECT * FROM kpi_setup WHERE id = ${input.id}`
    : await sql`SELECT * FROM kpi_setup WHERE team_id = ${input.team_id ?? ""} AND year = ${input.year ?? 0} AND quarter = ${input.quarter ?? 0}`;
  const targets = rows.filter((r) => can(s.role, action, r.status as SetupStatus));
  if (!targets.length) return { ok: false, error: "ไม่มี KPI ที่ทำรายการนี้ได้ (สถานะหรือสิทธิ์ไม่ตรง)" };

  await sql.begin(async (tx) => {
    for (const cur of targets) {
      if (action === "delete") {
        await tx`DELETE FROM kpi_setup WHERE id = ${cur.id}`;
        await tx`INSERT INTO kpi_setup_log (setup_id, action, by_email, before) VALUES (${cur.id}, 'delete', ${s.email}, ${tx.json(cur)})`;
        continue;
      }
      const to = nextStatus(action)!;
      const [after] = await tx`
        UPDATE kpi_setup SET status = ${to}, updated_at = now(),
          submitted_by = ${action === "submit" ? s.email : cur.submitted_by},
          submitted_at = ${action === "submit" ? sql`now()` : cur.submitted_at},
          approved_by = ${action === "approve" ? s.email : null},
          approved_at = ${action === "approve" ? sql`now()` : null},
          return_note = ${action === "return" || action === "unlock" ? note : null}
        WHERE id = ${cur.id} AND status = ${cur.status} RETURNING *`;
      await tx`INSERT INTO kpi_setup_log (setup_id, action, by_email, note, before, after) VALUES (${cur.id}, ${action}, ${s.email}, ${note}, ${tx.json(cur)}, ${tx.json(after)})`;
    }
  });
  revalidatePath("/kpi-setup");
  revalidatePath("/core-performance");
  const msg: Record<typeof action, string> = {
    delete: "ลบแล้ว",
    submit: "ส่งขออนุมัติแล้ว — แก้ไม่ได้จนกว่า Admin จะส่งกลับ",
    approve: "อนุมัติแล้ว · ล็อก",
    return: "ส่งกลับให้แก้ไขแล้ว",
    unlock: "ปลดล็อกแล้ว — กลับเป็นร่าง",
  };
  return { ok: true, message: `${msg[action]} (${targets.length} รายการ)` };
}

/** Admin: freeze the quarter again with today's numbers (after late entries / fixes). Logged. */
export async function recalcQuarterAction(input: { year: number; quarter: number; note: string }): Promise<SetupResult> {
  const s = await getSession();
  if (!s || s.role !== "admin") return { ok: false, error: "เฉพาะ Admin" };
  const note = (input.note ?? "").trim().slice(0, 1000);
  if (!note) return { ok: false, error: "ต้องใส่เหตุผล" };
  const { closeQuarter } = await import("./quarter-close");
  const r = await closeQuarter(input.year, input.quarter, s.email, note);
  revalidatePath("/kpi-setup");
  revalidatePath("/core-performance");
  return { ok: true, message: `ปิดไตรมาสใหม่แล้ว · ${r.people} คน · ${r.cells} ช่อง` };
}
