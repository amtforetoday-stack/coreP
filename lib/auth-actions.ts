"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { createSession, destroySession } from "./auth";
import { getSql } from "./pg";
import type { SessionPayload } from "./auth";

export type LoginState = { error: string | null };

export async function loginAction(
  _prev: LoginState,
  formData: FormData
): Promise<LoginState> {
  const email = ((formData.get("email") as string) ?? "").toLowerCase().trim();
  const password = (formData.get("password") as string) ?? "";

  if (!email || !password) {
    return { error: "กรุณากรอกอีเมลและรหัสผ่าน" };
  }

  const sql = getSql();
  const rows = await sql<{
    id: number;
    email: string;
    password_hash: string;
    role: string;
    employee_id: number | null;
    employee_name: string | null;
  }[]>`
    SELECT u.id, u.email, u.password_hash, u.role, u.employee_id,
           e.name AS employee_name
    FROM users u
    LEFT JOIN employees e ON u.employee_id = e.id
    WHERE u.email = ${email}
  `;

  const row = rows[0];
  if (!row) return { error: "ไม่พบอีเมลนี้ในระบบ" };

  const valid = await bcrypt.compare(password, row.password_hash);
  if (!valid) return { error: "รหัสผ่านไม่ถูกต้อง" };

  await createSession({
    userId: Number(row.id),
    email: row.email,
    role: row.role as SessionPayload["role"],
    employeeId: row.employee_id ? Number(row.employee_id) : null,
    name: row.employee_name ?? row.email,
  });

  redirect("/");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}
