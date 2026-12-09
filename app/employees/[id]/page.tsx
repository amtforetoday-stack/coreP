import { requireSeeOthers } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getEmployee, listEmployees } from "@/lib/db";
import { deleteEmployeeAction, updateEmployeeAction } from "@/lib/actions";
import { EmployeeForm } from "@/components/employee-form";
import { Button } from "@/components/ui";
import { ArrowLeft, Trash2 } from "lucide-react";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function EditEmployeePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSeeOthers();
  const { id } = await params;
  const employeeId = Number(id);
  const employee = await getEmployee(employeeId);
  if (!employee) return notFound();
  const employees = await listEmployees();
  const update = updateEmployeeAction.bind(null, employeeId);
  const remove = async () => {
    "use server";
    await deleteEmployeeAction(employeeId);
    redirect("/employees");
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-10">
      <Link href="/employees" className="inline-flex items-center gap-1 text-xs text-muted hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> Employees
      </Link>
      <div className="mt-4 mb-8 flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-ft-mid">Registry · Edit</p>
          <h1 className="mt-1 text-3xl font-medium tracking-tight">{employee.name}</h1>
          <p className="mt-1 text-sm text-muted">{employee.email}</p>
        </div>
        <form action={remove}>
          <Button variant="outline" type="submit" className="text-rose-600 hover:text-rose-700">
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </Button>
        </form>
      </div>
      <EmployeeForm employees={employees} initial={employee} action={update} />
    </div>
  );
}
