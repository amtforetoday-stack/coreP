import { requireSeeOthers } from "@/lib/auth";
import Link from "next/link";
import { listEmployees } from "@/lib/db";
import { createEmployeeAction } from "@/lib/actions";
import { EmployeeForm } from "@/components/employee-form";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function NewEmployeePage() {
  await requireSeeOthers();
  const employees = await listEmployees();
  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <Link href="/employees" className="inline-flex items-center gap-1 text-xs text-muted hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Employees
      </Link>
      <div className="mt-4 mb-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-ft-mid">Registry</p>
        <h1 className="mt-1 text-3xl font-medium tracking-tight">ลงทะเบียนพนักงาน</h1>
        <p className="mt-1 text-sm text-muted">เมื่อลงทะเบียน ชื่อจะขึ้นในหน้า Input และ Targets อัตโนมัติ</p>
      </div>
      <EmployeeForm employees={employees} action={createEmployeeAction} />
    </div>
  );
}
