// @ts-nocheck — SQLite-era seed script, superseded by Supabase migration
/**
 * Seed the database from the real ForeToday Google Sheet exports
 * (dropped under data/sheets/*.csv).
 *
 *   Run with: npm run seed
 *
 * Employees come from pp-empinfo.csv + pp-hirarchy.csv (active staff only).
 * Weekly reports come from cdc.csv (client projects) and sp-main.csv (leads).
 */
import fs from "node:fs";
import path from "node:path";
import { TEAMS, allMetrics } from "../lib/teams";
import {
  createEmployee,
  createUser,
  isoMonday,
  upsertActual,
  upsertReport,
  upsertTarget,
  upsertTeamTarget,
  upsertReviewPeriod,
  getDb,
} from "../lib/db";
import bcrypt from "bcryptjs";
import { TOPIC_MAP, monthKey, defaultTopicsForTeam, type KpiTopic } from "../lib/kpi";

const SHEETS_DIR = path.join(process.cwd(), "data", "sheets");

/* ----------------------------- CSV helpers ----------------------------- */

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else {
      if (c === '"') {
        inQuotes = true;
      } else if (c === ",") {
        row.push(field);
        field = "";
      } else if (c === "\n") {
        row.push(field);
        field = "";
        rows.push(row);
        row = [];
      } else if (c === "\r") {
        // ignore
      } else {
        field += c;
      }
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

function loadCsvAsObjects(name: string): Record<string, string>[] {
  const full = path.join(SHEETS_DIR, name);
  if (!fs.existsSync(full)) {
    console.warn(`[seed] missing CSV: ${full}`);
    return [];
  }
  const text = fs.readFileSync(full, "utf8");
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => {
    const o: Record<string, string> = {};
    header.forEach((h, i) => (o[h] = (r[i] ?? "").trim()));
    return o;
  });
}

/* --------------------------- Team ID mapping --------------------------- */

/** Map sheet team labels → app TEAMS ids (9 teams). */
function mapSheetTeamToAppTeam(sheetTeam: string): string | null {
  const t = sheetTeam.trim().toLowerCase();
  if (!t) return null;
  if (t === "management") return null; // not a dashboard team
  if (t === "people") return "hr";
  if (t.includes("accounting") || t === "finance" || t.includes("finance")) return "accounting";
  if (t === "seo") return "seo";
  if (t.includes("influencer")) return "influencer";
  if (t === "strategic planner" || t === "sp") return "sales";
  if (t === "account manager" || t === "am") return "account";
  if (t.includes("social media")) return "account";
  if (
    t.includes("content") ||
    t.includes("graphic") ||
    t.includes("video") ||
    t.includes("cameraman") ||
    t === "cg" ||
    t === "c&c"
  )
    return "creative";
  if (
    t.includes("performance marketing") ||
    t.includes("analytics") ||
    t === "mps" ||
    t === "amt" ||
    t === "ecppm" ||
    t === "lgppm" ||
    t === "ppm"
  )
    return "ad";
  return null;
}

/* --------------------------- Seed employees --------------------------- */

function seedRealEmployees() {
  const db = getDb();
  db.prepare("DELETE FROM kpi_targets").run();
  db.prepare("DELETE FROM kpi_actuals").run();
  db.prepare("DELETE FROM employees").run();

  const empInfo = loadCsvAsObjects("pp-empinfo.csv");
  const hierarchy = loadCsvAsObjects("pp-hirarchy.csv");

  // Active employees from pp-empinfo
  const active = empInfo.filter(
    (r) => (r["Status"] || "").toLowerCase().startsWith("active")
  );

  // index hierarchy by email for level/grade lookup
  const byEmail: Record<string, Record<string, string>> = {};
  for (const h of hierarchy) {
    const em = (h["Email"] || "").toLowerCase().trim();
    if (em) byEmail[em] = h;
  }

  // choose a supervisor per app team (first "Senior"/"Management" in the team)
  const execByAppTeam: Record<string, { name: string; email: string }> = {};
  for (const h of hierarchy) {
    const level = (h["Level"] || "").toLowerCase();
    if (!level.includes("senior") && !level.includes("management") && level !== "mangement") continue;
    const appTeam = mapSheetTeamToAppTeam(h["Team"] || "");
    if (!appTeam) continue;
    const email = (h["Email"] || "").toLowerCase().trim();
    if (!email) continue;
    if (!execByAppTeam[appTeam]) {
      execByAppTeam[appTeam] = {
        name: `${h["Name"] || ""} ${h["Surname"] || ""}`.trim(),
        email,
      };
    }
  }

  const created: Record<string, number> = {};
  let createdCount = 0;

  // First pass: create employees
  for (const row of active) {
    const email = (row["Email"] || "").toLowerCase().trim();
    if (!email) continue;
    const appTeam = mapSheetTeamToAppTeam(row["Team"] || "");
    if (!appTeam) continue; // skip Management / unmapped
    const fullName = `${row["Name (Eng) "] || row["ชื่อจริง (ภาษาไทย)"] || ""} ${row["Surname (Eng)"] || row["นามสกุล (ภาษาไทย)"] || ""}`.trim() || email.split("@")[0];
    const nickname = (row["Nickname"] || "").trim();
    const displayName = nickname ? `${fullName} (${nickname})` : fullName;
    const posLevel = (byEmail[email]?.["Level"] || row["Position"] || "").toLowerCase();
    const isExec =
      posLevel.includes("management") ||
      posLevel === "mangement" ||
      (execByAppTeam[appTeam]?.email === email);
    const isSupervisor = !isExec && posLevel.includes("senior");
    try {
      const id = createEmployee({
        name: displayName,
        email,
        team_id: appTeam,
        role: isExec ? "executive" : isSupervisor ? "supervisor" : "staff",
        topics: defaultTopicsForTeam(appTeam),
      });
      created[email] = id;
      createdCount++;
    } catch (e) {
      // ignore duplicates
      void e;
    }
  }

  // Second pass: set supervisor_id
  for (const email in created) {
    const empId = created[email];
    // find the team's exec in the hierarchy
    const row = active.find((r) => (r["Email"] || "").toLowerCase().trim() === email);
    if (!row) continue;
    const appTeam = mapSheetTeamToAppTeam(row["Team"] || "");
    if (!appTeam) continue;
    const exec = execByAppTeam[appTeam];
    if (exec && exec.email !== email && created[exec.email]) {
      db.prepare("UPDATE employees SET supervisor_id = ? WHERE id = ?").run(
        created[exec.email],
        empId
      );
    }
  }

  console.log(`seeded employees from pp-empinfo · ${createdCount} active staff`);
}

/* ----------------------- Seed KPI actuals / targets ----------------------- */

function seedKpiActualsAndTargets() {
  const db = getDb();
  const year = new Date().getFullYear();
  const all = db
    .prepare("SELECT id, email, team_id FROM employees")
    .all() as Array<{ id: number; email: string; team_id: string }>;
  for (const e of all) {
    const topics = defaultTopicsForTeam(e.team_id);
    for (const t of topics) {
      const td = TOPIC_MAP[t as KpiTopic];
      if (!td) continue;
      for (let m = 1; m <= 3; m++) {
        const mk = monthKey(year, m);
        upsertTarget(e.id, t as KpiTopic, mk, td.defaultGoal);
        const actualMultiplier = 0.7 + Math.random() * 0.6;
        const actual =
          td.kind === "percent"
            ? Math.round(Math.random() * td.defaultGoal * 1.2 * 100) / 100
            : Math.round(td.defaultGoal * actualMultiplier);
        upsertActual(e.id, t as KpiTopic, mk, actual);
      }
    }
  }
  console.log(`seeded kpi targets + actuals · ${all.length} employees × 3 months`);
}

function seedTeamTargets() {
  const db = getDb();
  db.prepare("DELETE FROM team_kpi_targets").run();
  const year = new Date().getFullYear();
  for (const team of TEAMS) {
    const topics = defaultTopicsForTeam(team.id);
    for (const t of topics) {
      const td = TOPIC_MAP[t as KpiTopic];
      if (!td) continue;
      for (let m = 1; m <= 3; m++) {
        upsertTeamTarget(team.id, t as KpiTopic, monthKey(year, m), td.defaultGoal);
      }
    }
  }
  console.log("seeded team_kpi_targets · Jan–Mar");
}

/* ------------------------ Weekly reports (mocked) ------------------------ */

function weekBack(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - 7 * n);
  return isoMonday(d);
}

function rand(min: number, max: number): number {
  return Math.round((Math.random() * (max - min) + min) * 10) / 10;
}

const trajectory = (base: number, variance: number, weeks: number): number[] =>
  Array.from({ length: weeks }, (_, i) => {
    const drift = (i - weeks / 2) * (base * 0.02);
    return Math.max(0, base + drift + rand(-variance, variance));
  });

function seedWeeklyReportsFromSheets() {
  const WEEKS = 8;
  const weekStarts = Array.from({ length: WEEKS }, (_, i) => weekBack(WEEKS - 1 - i));

  // Compute real aggregates from CDC (client projects).
  const cdc = loadCsvAsObjects("cdc.csv");
  const cdcByAppTeam: Record<string, Record<string, string>[]> = {};
  for (const row of cdc) {
    const appTeam = mapSheetTeamToAppTeam(row["Team ของผู้กรอกผู้กรอก"] || "");
    if (!appTeam) continue;
    (cdcByAppTeam[appTeam] ||= []).push(row);
  }

  // Real pipeline / budget per team (active projects only)
  function teamRealMetrics(appTeamId: string) {
    const rows = cdcByAppTeam[appTeamId] || [];
    let pipeline = 0;
    let activeProjects = 0;
    let churn = 0;
    let paused = 0;
    for (const r of rows) {
      const status = (r["Status"] || "").trim().toLowerCase();
      const budget = Number((r["Total Budget Exclude VAT"] || "0").replace(/,/g, "")) || 0;
      if (status === "active") {
        pipeline += budget;
        activeProjects++;
      } else if (status === "churn" || status === "miss match") {
        churn++;
      } else if (status === "paused") {
        paused++;
      }
    }
    return { pipeline, activeProjects, churn, paused };
  }

  for (const team of TEAMS) {
    const real = teamRealMetrics(team.id);
    const trends: Record<string, number[]> = {};

    for (const m of allMetrics(team)) {
      if (m.kind === "text") continue;
      let base = 100;

      // --- real numbers where we have them ---
      if (m.id === "pipeline_value") base = real.pipeline || 4_500_000;
      else if (m.id === "red_flag_accounts") base = Math.min(real.churn, 5) || 1;
      else if (m.id === "active_onboardings") base = real.activeProjects || 4;
      else if (m.id === "overdue_onboardings") base = Math.ceil(real.paused / 4) || 1;
      // --- fallbacks keep previous logic ---
      else if (m.id.includes("cash_balance")) base = 3_800_000;
      else if (m.id.includes("ar_over_30")) base = 420_000;
      else if (m.id.includes("ap_scheduled")) base = 280_000;
      else if (m.id.includes("projected_revenue_loss")) base = 80_000;
      else if (m.id.includes("unbilled")) base = 25_000;
      else if (m.id === "csat") base = 86;
      else if (m.id === "enps") base = 24;
      else if (m.id === "margin_pct" || m.id === "prepaid_compliance_pct") base = 78;
      else if (m.id.endsWith("_pct")) base = 42;
      else if (m.id === "avg_roas") base = 3.4;
      else if (m.id === "avg_revisions") base = 1.4;
      else if (m.id === "cash_runway_weeks") base = 9;
      else if (m.id === "avg_time_to_fill_days") base = 38;
      else if (m.id === "avg_days_in_pipeline") base = 11;
      else if (m.id.includes("deals_")) base = 6;
      else if (m.id.includes("meetings")) base = 12;
      else if (m.id.includes("kickoffs")) base = 4;
      else if (m.id.includes("campaigns_in_progress")) base = 18;
      else if (m.id.includes("articles_delivered")) base = 22;
      else if (m.id.includes("clients_growing")) base = 14;
      else if (m.id.includes("clients_declining")) base = 3;
      else if (m.id.includes("overdue")) base = 2;
      else if (m.id.includes("risk") || m.id.includes("conflicts")) base = 1;
      else if (m.id === "utilization_pct") base = 82;
      else base = 5;

      trends[m.id] = trajectory(base, Math.max(1, base * 0.08), WEEKS);
    }

    const notes: Record<string, string> = {
      sales: `Pipeline สด ${new Intl.NumberFormat("th-TH").format(Math.round(real.pipeline))} · active ${real.activeProjects} จาก CDC`,
      account: `${real.activeProjects} active · ${real.churn} churn/miss-match จาก CDC`,
      ad: `Active projects ${real.activeProjects} · paused ${real.paused}`,
      creative: "Creative team — data placeholder",
      accounting: "Pre-paid compliance ขึ้นตามกติกาใหม่",
      hr: "People team — data placeholder",
      influencer: "Seeding margin & KOC cost under watch",
      seo: "AI SEO Trial Pack pipeline ยังเคลื่อน",
      onboarding: `${real.activeProjects} onboarding active · ${real.paused} paused`,
    };

    for (let i = 0; i < WEEKS; i++) {
      const data: Record<string, number | string | null> = {};
      for (const m of allMetrics(team)) {
        if (m.kind === "text") {
          data[m.id] = i === WEEKS - 1 ? notes[team.id] ?? "" : "";
          continue;
        }
        const raw = trends[m.id]?.[i] ?? 0;
        if (m.kind === "currency") data[m.id] = Math.round(raw);
        else if (m.kind === "percent") data[m.id] = Math.round(raw * 10) / 10;
        else if (m.id === "avg_roas" || m.id === "avg_revisions" || m.id === "cash_runway_weeks")
          data[m.id] = Math.round(raw * 10) / 10;
        else data[m.id] = Math.round(raw);
      }
      upsertReport(team.id, weekStarts[i], data, "seed");
    }
    console.log(`seeded ${team.id} · ${WEEKS} weeks (pipeline=${Math.round(real.pipeline)})`);
  }
}

/* ------------------------- Seed admin user ------------------------- */

async function seedAdminUser() {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get("chakrit@foretoday.asia");
  if (existing) {
    console.log("admin user already exists — skipping");
    return;
  }
  const hash = await bcrypt.hash("foretoday2026", 10);
  createUser({ email: "chakrit@foretoday.asia", password_hash: hash, role: "admin" });
  console.log("seeded admin user: chakrit@foretoday.asia / foretoday2026");
}

/* ----------------------- Seed review period ----------------------- */

function seedReviewPeriod() {
  const year = new Date().getFullYear();
  const q = Math.ceil((new Date().getMonth() + 1) / 3);
  upsertReviewPeriod({
    period_key: `${year}-Q${q}`,
    name: `Q${q} ${year}`,
    start_date: `${year}-${String((q - 1) * 3 + 1).padStart(2, "0")}-01`,
    end_date: `${year}-${String(q * 3).padStart(2, "0")}-30`,
    status: "active",
  });
  console.log(`seeded review period: ${year}-Q${q}`);
}

/* ------------------------------ Run all ------------------------------ */

async function main() {
  seedRealEmployees();
  seedWeeklyReportsFromSheets();
  seedKpiActualsAndTargets();
  seedTeamTargets();
  seedReviewPeriod();
  await seedAdminUser();
  console.log("\n✅ Done. Start the dev server with: npm run dev");
}

main().catch(console.error);
