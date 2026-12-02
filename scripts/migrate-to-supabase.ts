/**
 * Migrate data from SQLite (data/clvl.db) → Supabase PostgreSQL
 *
 * Usage:
 *   DATABASE_URL="postgresql://..." tsx scripts/migrate-to-supabase.ts
 */

import Database from "better-sqlite3";
import postgres from "postgres";
import path from "node:path";
import fs from "node:fs";

// Auto-load .env.local
const envFile = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf-8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq < 1) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

const DB_PATH = path.join(process.cwd(), "data", "clvl.db");
const sqlite = new Database(DB_PATH, { readonly: true });

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  console.error("❌  DATABASE_URL not set");
  process.exit(1);
}

const sql = postgres(dbUrl, { ssl: "require", max: 1 });

async function migrate() {
  console.log("🚀 Starting migration SQLite → Supabase\n");

  // employees — insert without supervisor_id first (self-referential FK), then update
  const employees = sqlite.prepare("SELECT * FROM employees").all() as any[];
  if (employees.length) {
    for (const e of employees) {
      await sql`
        INSERT INTO employees (id, name, email, team_id, supervisor_id, role, topics_json, active, created_at)
        VALUES (${e.id}, ${e.name}, ${e.email}, ${e.team_id}, ${null},
                ${e.role}, ${e.topics_json}, ${e.active}, ${e.created_at})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    // Now update supervisor_id
    for (const e of employees) {
      if (e.supervisor_id != null) {
        await sql`UPDATE employees SET supervisor_id = ${e.supervisor_id} WHERE id = ${e.id}`;
      }
    }
    await sql`SELECT setval('employees_id_seq', (SELECT MAX(id) FROM employees))`;
    console.log(`✅  employees: ${employees.length} rows`);
  }

  // users
  const users = sqlite.prepare("SELECT * FROM users").all() as any[];
  if (users.length) {
    for (const u of users) {
      await sql`
        INSERT INTO users (id, email, password_hash, employee_id, role, created_at)
        VALUES (${u.id}, ${u.email}, ${u.password_hash}, ${u.employee_id ?? null},
                ${u.role}, ${u.created_at})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    await sql`SELECT setval('users_id_seq', (SELECT MAX(id) FROM users))`;
    console.log(`✅  users: ${users.length} rows`);
  }

  // reports
  const reports = sqlite.prepare("SELECT * FROM reports").all() as any[];
  if (reports.length) {
    for (const r of reports) {
      await sql`
        INSERT INTO reports (id, team_id, week_start, data_json, author, created_at)
        VALUES (${r.id}, ${r.team_id}, ${r.week_start}, ${r.data_json}, ${r.author ?? null}, ${r.created_at})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    await sql`SELECT setval('reports_id_seq', (SELECT MAX(id) FROM reports))`;
    console.log(`✅  reports: ${reports.length} rows`);
  }

  // kpi_actuals
  const actuals = sqlite.prepare("SELECT * FROM kpi_actuals").all() as any[];
  if (actuals.length) {
    for (const a of actuals) {
      await sql`
        INSERT INTO kpi_actuals (id, employee_id, topic, month_key, value, updated_at)
        VALUES (${a.id}, ${a.employee_id}, ${a.topic}, ${a.month_key}, ${a.value ?? null}, ${a.updated_at})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    await sql`SELECT setval('kpi_actuals_id_seq', (SELECT MAX(id) FROM kpi_actuals))`;
    console.log(`✅  kpi_actuals: ${actuals.length} rows`);
  }

  // kpi_targets
  const targets = sqlite.prepare("SELECT * FROM kpi_targets").all() as any[];
  if (targets.length) {
    for (const t of targets) {
      await sql`
        INSERT INTO kpi_targets (id, employee_id, topic, month_key, value, updated_at)
        VALUES (${t.id}, ${t.employee_id}, ${t.topic}, ${t.month_key}, ${t.value ?? null}, ${t.updated_at})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    await sql`SELECT setval('kpi_targets_id_seq', (SELECT MAX(id) FROM kpi_targets))`;
    console.log(`✅  kpi_targets: ${targets.length} rows`);
  }

  // team_kpi_targets
  const teamTargets = sqlite.prepare("SELECT * FROM team_kpi_targets").all() as any[];
  if (teamTargets.length) {
    for (const t of teamTargets) {
      await sql`
        INSERT INTO team_kpi_targets (id, team_id, topic, month_key, value, updated_at)
        VALUES (${t.id}, ${t.team_id}, ${t.topic}, ${t.month_key}, ${t.value ?? null}, ${t.updated_at})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    await sql`SELECT setval('team_kpi_targets_id_seq', (SELECT MAX(id) FROM team_kpi_targets))`;
    console.log(`✅  team_kpi_targets: ${teamTargets.length} rows`);
  }

  // review_periods
  const periods = sqlite.prepare("SELECT * FROM review_periods").all() as any[];
  if (periods.length) {
    for (const p of periods) {
      await sql`
        INSERT INTO review_periods (id, period_key, name, start_date, end_date, status, created_at)
        VALUES (${p.id}, ${p.period_key}, ${p.name}, ${p.start_date}, ${p.end_date}, ${p.status}, ${p.created_at})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    await sql`SELECT setval('review_periods_id_seq', (SELECT MAX(id) FROM review_periods))`;
    console.log(`✅  review_periods: ${periods.length} rows`);
  }

  // reviews_360
  const reviews = sqlite.prepare("SELECT * FROM reviews_360").all() as any[];
  if (reviews.length) {
    for (const r of reviews) {
      await sql`
        INSERT INTO reviews_360 (id, period_key, reviewer_id, reviewee_id, relationship, scores_json, overall_score, comments, submitted_at, created_at)
        VALUES (${r.id}, ${r.period_key}, ${r.reviewer_id}, ${r.reviewee_id}, ${r.relationship},
                ${r.scores_json}, ${r.overall_score ?? null}, ${r.comments ?? null},
                ${r.submitted_at ?? null}, ${r.created_at})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    await sql`SELECT setval('reviews_360_id_seq', (SELECT MAX(id) FROM reviews_360))`;
    console.log(`✅  reviews_360: ${reviews.length} rows`);
  }

  // attendance_records
  const attendance = sqlite.prepare("SELECT * FROM attendance_records").all() as any[];
  if (attendance.length) {
    for (const a of attendance) {
      await sql`
        INSERT INTO attendance_records (id, employee_id, record_date, type, deduction, notes, created_at)
        VALUES (${a.id}, ${a.employee_id}, ${a.record_date}, ${a.type}, ${a.deduction},
                ${a.notes ?? null}, ${a.created_at})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    await sql`SELECT setval('attendance_records_id_seq', (SELECT MAX(id) FROM attendance_records))`;
    console.log(`✅  attendance_records: ${attendance.length} rows`);
  }

  // performance_scores
  const scores = sqlite.prepare("SELECT * FROM performance_scores").all() as any[];
  if (scores.length) {
    for (const s of scores) {
      await sql`
        INSERT INTO performance_scores (id, employee_id, period_key, team_score, review_score, attendance_score, total_score, updated_at)
        VALUES (${s.id}, ${s.employee_id}, ${s.period_key}, ${s.team_score ?? null},
                ${s.review_score ?? null}, ${s.attendance_score ?? null}, ${s.total_score ?? null}, ${s.updated_at})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    await sql`SELECT setval('performance_scores_id_seq', (SELECT MAX(id) FROM performance_scores))`;
    console.log(`✅  performance_scores: ${scores.length} rows`);
  }

  console.log("\n🎉 Migration complete!");
  await sql.end();
}

migrate().catch((err) => {
  console.error("❌ Migration failed:", err);
  process.exit(1);
});
