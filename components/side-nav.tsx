"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  TrendingUp,
  Users,
  CalendarCheck,
  Building2,
  UserCog,
  PencilLine,
  Target,
  LogOut,
  ChevronRight,
  ClipboardCheck,
  Paperclip,
} from "lucide-react";
import { JetrayLogo } from "./jetray-logo";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/lib/auth-actions";
import type { SessionPayload } from "@/lib/types";

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  roles?: SessionPayload["role"][];
};

const NAV: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/my-performance", label: "My Performance", icon: TrendingUp },
  { href: "/kpi-setup", label: "KPI รายไตรมาส", icon: ClipboardCheck },
  { href: "/kpi-entry", label: "บันทึก KPI", icon: Paperclip },
  { href: "/review", label: "360 Review", icon: Users },
  { href: "/attendance", label: "Attendance", icon: CalendarCheck },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/teams", label: "Teams", icon: Building2, roles: ["admin", "executive", "supervisor"] },
  { href: "/employees", label: "Employees", icon: UserCog, roles: ["admin", "executive"] },
  { href: "/input", label: "Input KPI", icon: PencilLine, roles: ["admin", "executive", "supervisor"] },
  { href: "/targets", label: "Targets", icon: Target, roles: ["admin", "executive"] },
];

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  const active =
    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

  return (
    <Link
      href={item.href}
      className={cn(
        "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150",
        active
          ? "bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)]"
          : "text-[var(--sidebar-text)] hover:bg-[var(--sidebar-bg-hover)] hover:text-white"
      )}
    >
      <Icon
        className={cn(
          "h-4 w-4 shrink-0 transition-colors",
          active
            ? "text-[var(--jr-orange)]"
            : "text-[var(--sidebar-text-muted)] group-hover:text-white"
        )}
      />
      <span className="flex-1">{item.label}</span>
      {active && (
        <ChevronRight className="h-3 w-3 text-[var(--jr-orange)] opacity-70" />
      )}
    </Link>
  );
}

export function SideNav({ session }: { session: SessionPayload | null }) {
  const pathname = usePathname();
  const role = session?.role ?? "employee";

  const visibleAdmin = ADMIN_NAV.filter(
    (item) => !item.roles || item.roles.includes(role)
  );

  const initials = session?.name
    ? session.name
        .split(" ")
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()
    : "?";

  return (
    <aside
      className="flex flex-col shrink-0 overflow-hidden"
      style={{
        width: 240,
        background: "var(--sidebar-bg)",
        borderRight: "1px solid var(--sidebar-border)",
      }}
    >
      {/* Logo */}
      <div
        className="flex items-center px-4 py-5"
        style={{ borderBottom: "1px solid var(--sidebar-border)" }}
      >
        <JetrayLogo size="sm" variant="white" />
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV.map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} />
        ))}

        {visibleAdmin.length > 0 && (
          <>
            <div className="pt-4 pb-1 px-3">
              <span
                className="text-[10px] font-semibold uppercase tracking-widest"
                style={{ color: "var(--sidebar-text-muted)" }}
              >
                Management
              </span>
            </div>
            {visibleAdmin.map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} />
            ))}
          </>
        )}
      </nav>

      {/* User footer */}
      <div
        className="px-3 py-4"
        style={{ borderTop: "1px solid var(--sidebar-border)" }}
      >
        {session && (
          <div className="flex items-center gap-3 mb-2 px-1">
            <div
              className="h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 jr-gradient"
            >
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <p
                className="text-sm font-medium truncate"
                style={{ color: "var(--sidebar-text)" }}
              >
                {session.name}
              </p>
              <p
                className="text-xs truncate"
                style={{ color: "var(--sidebar-text-muted)" }}
              >
                {session.role}
              </p>
            </div>
          </div>
        )}
        <form action={logoutAction}>
          <button
            type="submit"
            className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-[var(--sidebar-bg-hover)]"
            style={{ color: "var(--sidebar-text-muted)" }}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>ออกจากระบบ</span>
          </button>
        </form>
      </div>
    </aside>
  );
}
