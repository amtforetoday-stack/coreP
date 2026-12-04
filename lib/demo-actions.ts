"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getSession } from "./auth";
import { VIEW_AS_COOKIE } from "./demo";

/** Switch "view as" to an employee id, or back to yourself (null). Admin / executive only. */
export async function setViewAsAction(employeeId: number | null): Promise<void> {
  const s = await getSession();
  if (!s || (s.role !== "admin" && s.role !== "executive")) throw new Error("เฉพาะ Admin / ผู้บริหาร");
  const store = await cookies();
  if (employeeId && Number.isInteger(employeeId) && employeeId > 0) {
    store.set(VIEW_AS_COOKIE, String(employeeId), {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7,
    });
  } else {
    store.delete(VIEW_AS_COOKIE);
  }
  revalidatePath("/", "layout");
}
