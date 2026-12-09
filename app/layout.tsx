import { getSql } from "@/lib/pg";
import type { Metadata } from "next";
import "./globals.css";
import { SidebarLayout } from "@/components/sidebar-layout";
import { getViewer, roleOfEmployee } from "@/lib/demo";
import { listEmployees } from "@/lib/db";
import { TEAMS } from "@/lib/teams";
import { hrConfigured, listHrEmployees } from "@/lib/hr";
import type { ViewAsPerson } from "@/components/view-as-picker";
import { realAccess } from "@/lib/review-360";

export const metadata: Metadata = {
  title: "Core Performance — Better Performance, Start Today",
  description: "Better Performance, Start Today — ระบบประเมินผลการทำงาน โดย ForeToday",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getViewer();
  // "View as" picker data — only for a real admin / executive login.
  let viewAs: { people: ViewAsPerson[]; teams: { id: string; name: string }[]; current: { id: number; name: string; role: string; teamName: string | null } | null } | null = null;
  if (session && (session.realRole === "admin" || session.realRole === "executive")) {
    const [emps, hr] = await Promise.all([
      listEmployees({ activeOnly: true }),
      hrConfigured() ? listHrEmployees().catch(() => []) : Promise.resolve([]),
    ]);
    const hired = new Map(hr.map((h) => [h.email.toLowerCase(), h.hire_date]));
    const teamName = new Map(TEAMS.map((t) => [t.id, t.name]));
    viewAs = {
      people: emps.map((e) => ({ id: e.id, name: e.name, teamId: e.team_id, teamName: teamName.get(e.team_id) ?? e.team_id, role: roleOfEmployee(e.role), hireDate: hired.get(e.email.toLowerCase()) ?? null })),
      teams: TEAMS.filter((t) => emps.some((e) => e.team_id === t.id)).map((t) => ({ id: t.id, name: t.name })),
      current: session.demoOf && session.employeeId
        ? { id: session.employeeId, name: session.name, role: session.role, teamName: teamName.get(emps.find((e) => e.id === session.employeeId)?.team_id ?? "") ?? null }
        : null,
    };
  }

  const calibrator = session ? (await realAccess().catch(() => null))?.calibrator ?? false : false;
  const [cl] = session?.employeeId ? await getSql()<{ c: boolean }[]>`SELECT COALESCE(is_c_level, false) AS c FROM employees WHERE id = ${session.employeeId}`.catch(() => []) : [];
  const cLevel = !!cl?.c;

  return (
    <html lang="th" className="h-full">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Noto+Sans+Thai:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        className="h-full antialiased"
        suppressHydrationWarning
      >
        <SidebarLayout session={session} viewAs={viewAs} calibrator={calibrator} cLevel={cLevel}>{children}</SidebarLayout>
      </body>
    </html>
  );
}
