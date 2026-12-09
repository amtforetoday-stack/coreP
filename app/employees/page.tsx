import { requireSeeOthers } from "@/lib/auth";
import Link from "next/link";
import { listEmployees } from "@/lib/db";
import { TEAMS, accentHex } from "@/lib/teams";
import { TOPIC_MAP } from "@/lib/kpi";
import { Badge, Card, CardSubtle, CardTitle, SectionHeading } from "@/components/ui";
import * as Icons from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Pencil, UserPlus, Check, Users } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  await requireSeeOthers();
  const { saved } = await searchParams;
  const employees = await listEmployees();
  const byId: Record<number, string> = {};
  for (const e of employees) byId[e.id] = e.name;

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-ft-mid">
            Registry
          </p>
          <h1 className="mt-2 text-3xl font-medium tracking-tight">
            พนักงาน <span className="ft-gradient-text font-semibold">{employees.length}</span> คน
          </h1>
          <p className="mt-2 text-sm text-muted">ลงทะเบียนพนักงาน กำหนดทีม หัวหน้า และ KPI topics</p>
        </div>
        <Link
          href="/employees/new"
          className="ft-focus inline-flex items-center gap-1.5 rounded-full ft-gradient px-4 py-2 text-sm font-medium text-white shadow-[0_6px_20px_-8px_rgba(255,88,45,0.6)]"
        >
          <UserPlus className="h-3.5 w-3.5" /> Register employee
        </Link>
      </div>

      {saved && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <Check className="h-4 w-4" /> บันทึกเรียบร้อย
        </div>
      )}

      {employees.length === 0 ? (
        <Card className="border-dashed text-center py-12">
          <Users className="mx-auto h-8 w-8 text-muted-soft" />
          <CardTitle className="mt-3">ยังไม่มีพนักงาน</CardTitle>
          <CardSubtle className="mt-1">เริ่มต้นด้วยการลงทะเบียนพนักงานคนแรก</CardSubtle>
          <Link
            href="/employees/new"
            className="mt-4 inline-flex items-center gap-1.5 rounded-full ft-gradient px-4 py-2 text-sm font-medium text-white"
          >
            <UserPlus className="h-3.5 w-3.5" /> Register
          </Link>
        </Card>
      ) : (
        <>
          <SectionHeading eyebrow="By team" title="ดูพนักงานตามทีม" />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {TEAMS.map((team) => {
              const members = employees.filter((e) => e.team_id === team.id);
              if (members.length === 0) return null;
              const iconMap = Icons as unknown as Record<string, LucideIcon>;
              const Icon: LucideIcon = iconMap[team.icon] ?? Icons.Briefcase;
              const color = accentHex(team.accent);
              return (
                <Card key={team.id} className="relative overflow-hidden">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-[0.08]"
                    style={{ background: color }}
                  />
                  <div className="flex items-start gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                      style={{ background: color }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <CardTitle>{team.name}</CardTitle>
                      <CardSubtle>{members.length} คน</CardSubtle>
                    </div>
                  </div>
                  <ul className="mt-4 space-y-2">
                    {members.map((m) => (
                      <li key={m.id} className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{m.name}</p>
                          <p className="truncate text-[11px] text-muted">
                            {m.email}
                            {m.supervisor_id && byId[m.supervisor_id] && (
                              <> · reports to {byId[m.supervisor_id]}</>
                            )}
                          </p>
                        </div>
                        <Link
                          href={`/employees/${m.id}`}
                          className="ft-focus inline-flex h-7 items-center gap-1 rounded-md border border-border bg-white px-2 text-xs text-muted hover:text-foreground"
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              );
            })}
          </div>

          <SectionHeading eyebrow="Table" title="ทั้งหมด" />
          <Card className="overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted text-[11px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Name</th>
                    <th className="px-4 py-3 text-left font-semibold">Email</th>
                    <th className="px-4 py-3 text-left font-semibold">Team</th>
                    <th className="px-4 py-3 text-left font-semibold">Supervisor</th>
                    <th className="px-4 py-3 text-left font-semibold">Role</th>
                    <th className="px-4 py-3 text-left font-semibold">Topics</th>
                    <th className="px-4 py-3 text-left font-semibold">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {employees.map((e) => {
                    const team = TEAMS.find((t) => t.id === e.team_id);
                    return (
                      <tr key={e.id} className="hover:bg-surface-muted/40">
                        <td className="px-4 py-3 font-medium">{e.name}</td>
                        <td className="px-4 py-3 text-muted">{e.email}</td>
                        <td className="px-4 py-3">
                          <Badge tone="brand">{team?.name ?? e.team_id}</Badge>
                        </td>
                        <td className="px-4 py-3 text-muted">
                          {e.supervisor_id ? byId[e.supervisor_id] ?? `#${e.supervisor_id}` : "—"}
                        </td>
                        <td className="px-4 py-3 capitalize">{e.role}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {e.topics.map((t) => (
                              <Badge key={t} tone="muted">
                                {TOPIC_MAP[t as keyof typeof TOPIC_MAP]?.label ?? t}
                              </Badge>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {e.active ? (
                            <Badge tone="success">Active</Badge>
                          ) : (
                            <Badge tone="muted">Inactive</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/employees/${e.id}`}
                            className="inline-flex items-center gap-1 text-xs text-muted hover:text-foreground"
                          >
                            <Pencil className="h-3 w-3" /> Edit
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
