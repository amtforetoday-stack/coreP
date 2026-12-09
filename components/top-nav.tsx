"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  TrendingUp,
  Users,
  CalendarCheck,
  Building2,
  UserCog,
  PencilLine,
  Target,
  LogOut,
  ChevronDown,
  Settings2,
  Award,
  LayoutGrid,
  ClipboardCheck,
  Paperclip,
  Scale,
  PieChart,
  ListChecks,
  FlaskConical,
} from "lucide-react";
import { logoutAction } from "@/lib/auth-actions";
import type { SessionPayload } from "@/lib/types";
import { TEAMS } from "@/lib/teams";
import { useState, useRef, useEffect } from "react";
import { ViewAsPicker } from "./view-as-picker";

type Role = SessionPayload["role"];

/** Performance 360 admin pages live under "จัดการ", not under the Performance 360 tab. */
const ADMIN_360 = ["/performance-360/admin", "/performance-360/calibration", "/performance-360/overview", "/performance-360/demo"];

type SubItem = { href: string; label: string; icon?: React.ElementType };

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  roles?: Role[];
  /** Extra path prefixes that mark this tab as active. */
  match?: string[];
  /** Paths under `match` that belong to another item. */
  exclude?: string[];
  menu?: { title: string; items: SubItem[] }[];
};

const NAV: NavItem[] = [
  { href: "/my-performance", label: "My Performance", icon: TrendingUp },
  { href: "/core-performance", label: "Core Performance", icon: Award },
  { href: "/kpi-setup", label: "KPI รายไตรมาส", icon: ClipboardCheck },
  { href: "/kpi-entry", label: "บันทึก KPI", icon: Paperclip },
  { href: "/performance-360", label: "Performance 360", icon: Users, exclude: ADMIN_360 },
  { href: "/team-attendance", label: "Team Attendance", icon: CalendarCheck },
  {
    href: "/teams",
    label: "ทีม",
    icon: Building2,
    roles: ["admin", "executive", "supervisor"],
    match: ["/teams"],
    menu: [
      {
        title: `ทีมทั้งหมด (${TEAMS.length})`,
        items: [
          { href: "/teams", label: "ภาพรวมทุกทีม", icon: LayoutGrid },
          ...TEAMS.map((t) => ({ href: `/teams/${t.id}`, label: t.name })),
        ],
      },
    ],
  },
  {
    href: "/input",
    label: "จัดการ",
    icon: Settings2,
    roles: ["admin", "executive", "supervisor"],
    match: ["/input", "/employees", "/targets", "/admin", "/kpi-quarter", ...ADMIN_360],
    menu: [
      {
        title: "จัดการข้อมูล",
        items: [
          { href: "/input", label: "Input KPI รายสัปดาห์", icon: PencilLine },
          { href: "/employees", label: "พนักงาน", icon: UserCog },
          { href: "/targets", label: "เป้าหมาย (Targets)", icon: Target },
          { href: "/kpi-quarter", label: "ปรับ KPI รายไตรมาส", icon: Target },
        ],
      },
      {
        title: "Performance 360",
        items: [
          { href: "/performance-360/admin", label: "รอบประเมิน · วันที่ · อีเมล", icon: ClipboardCheck },
          { href: "/performance-360/calibration", label: "Calibration (HR + C-Level)", icon: Scale },
          { href: "/performance-360/overview", label: "ภาพรวมคะแนนทั้งบริษัท", icon: PieChart },
          { href: "/performance-360/admin/questions", label: "คำถามและสเกล", icon: ListChecks },
          { href: "/performance-360/demo", label: "Demo จำลองรอบ", icon: FlaskConical },
        ],
      },
    ],
  },
];

/** HR + C-Level only (decided per person, not by role). */
const CALIBRATOR_ONLY = new Set(["/performance-360/calibration", "/performance-360/overview"]);

/** Sub-items that only some roles may open. */
const SUB_ROLES: Record<string, Role[]> = {
  "/employees": ["admin", "executive"],
  "/targets": ["admin", "executive"],
  "/kpi-quarter": ["admin", "executive"],
  "/performance-360/admin": ["admin"],
  "/performance-360/admin/questions": ["admin"],
  "/performance-360/demo": ["admin"],
};

const under = (pathname: string, p: string) => (p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(p + "/"));

function isActive(item: NavItem, pathname: string) {
  const prefixes = item.match ?? [item.href];
  if (item.exclude?.some((p) => under(pathname, p))) return false;
  return prefixes.some((p) => under(pathname, p));
}

function LeafMark() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="40" height="40" aria-hidden="true">
      <defs>
        <clipPath id="cp-leaf-clip">
          <path d="M32 12 L35.4 8.8 Q50 6.5 63.5 23.5 Q48.5 22.5 40.5 33 L33.2 43.5 L30.8 43.5 L23.5 33 Q15.5 22.5 0.5 23.5 Q14 6.5 28.6 8.8 Z" />
        </clipPath>
      </defs>
      <g transform="translate(32 32) rotate(-30) scale(.9) translate(-32 -34)" fill="#fff">
        <path d="M30.8 42 Q31.2 60 38.5 80 Q33.6 60 33.2 42 Z" opacity=".75" />
        <g clipPath="url(#cp-leaf-clip)">
          <path d="M32 12 L28 7.5 L21 9.5 Z" />
          <path d="M32 12 L21 9.5 L19 21 Z" opacity=".92" />
          <path d="M21 9.5 L10 14.5 L19 21 Z" opacity=".85" />
          <path d="M10 14.5 L-1 24 L19 21 Z" opacity=".8" />
          <path d="M19 21 L14 25.5 L25 33.5 Z" opacity=".85" />
          <path d="M32 12 L19 21 L32 26 Z" />
          <path d="M19 21 L25 33.5 L32 26 Z" opacity=".9" />
          <path d="M25 33.5 L32 26 L32 43.5 Z" opacity=".95" />
          <path d="M32 12 L36 7.5 L43 9.5 Z" />
          <path d="M32 12 L43 9.5 L45 21 Z" opacity=".92" />
          <path d="M43 9.5 L54 14.5 L45 21 Z" opacity=".85" />
          <path d="M54 14.5 L65 24 L45 21 Z" opacity=".8" />
          <path d="M45 21 L50 25.5 L39 33.5 Z" opacity=".85" />
          <path d="M32 12 L45 21 L32 26 Z" />
          <path d="M45 21 L39 33.5 L32 26 Z" opacity=".9" />
          <path d="M39 33.5 L32 26 L32 43.5 Z" opacity=".95" />
        </g>
      </g>
    </svg>
  );
}

export function TopNav({ session, viewAs, calibrator = false }: { session: SessionPayload | null; viewAs: React.ComponentProps<typeof ViewAsPicker> | null; calibrator?: boolean }) {
  const pathname = usePathname();
  const role: Role = session?.role ?? "employee";
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const visible = NAV.filter((item) => !item.roles || item.roles.includes(role) || (calibrator && item.label === "จัดการ"));
  const canLog = role === "admin" || role === "executive" || role === "supervisor";

  const initials = session?.name
    ? session.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase()
    : "?";

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  // Close the menu on navigation (state reset during render — no effect needed).
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }

  return (
    <header className="cp-top">
      <div className="cp-band">
        <div className="cp-in">
          <Link href="/my-performance" className="cp-brand" title="Core Performance by ForeToday">
            <LeafMark />
            <div>
              <b>Core Performance</b>
              <small>by ForeToday</small>
            </div>
          </Link>
          <span className="cp-vsep" />
          <span className="cp-tagline">Better Performance, Start Today</span>
          <div className="cp-gap" />

          {viewAs && <ViewAsPicker {...viewAs} />}

          {canLog && (
            <Link href="/input" className="cp-cta">
              <PencilLine />
              Log this week
            </Link>
          )}

          <div className="cp-me-wrap" ref={menuRef}>
            <button
              type="button"
              className="cp-me"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <span className="cp-av">{initials}</span>
              <ChevronDown className="cp-me-cv" />
            </button>

            {menuOpen && (
              <div className="cp-me-menu" role="menu">
                <div className="cp-me-head">
                  <span className="cp-av lg">{initials}</span>
                  <div>
                    <b>{session?.name}</b>
                    <small>{session?.email}</small>
                    <span className="cp-role">{session?.role}</span>
                  </div>
                </div>
                <Link href="/my-performance" role="menuitem">
                  <TrendingUp />
                  ผลงานของฉัน
                </Link>
                <form action={logoutAction}>
                  <button type="submit" role="menuitem" className="cp-logout">
                    <LogOut />
                    ออกจากระบบ
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>

      <nav className="cp-nav" aria-label="Main">
        {visible.map((item) => {
          const Icon = item.icon;
          const active = isActive(item, pathname);
          return (
            <div key={item.href} className={`cp-nav-it${active ? " on" : ""}`}>
              <Link href={item.href} aria-current={active ? "page" : undefined}>
                <Icon />
                <span>{item.label}</span>
                {item.menu && <ChevronDown className="cp-cv" />}
              </Link>
              {item.menu && (
                <div className="cp-dd">
                  {item.menu.map((group) => (
                    <div key={group.title}>
                      <h6>{group.title}</h6>
                      <div className={group.items.length > 8 ? "cp-dd-cols" : undefined}>
                        {group.items
                          .filter((s) => (CALIBRATOR_ONLY.has(s.href) ? calibrator : !SUB_ROLES[s.href] || SUB_ROLES[s.href].includes(role)))
                          .map((s) => {
                            const SubIcon = s.icon;
                            const subActive = pathname === s.href;
                            return (
                              <Link key={s.href} href={s.href} className={subActive ? "on" : undefined}>
                                {SubIcon ? <SubIcon /> : <span className="cp-dot" />}
                                {s.label}
                              </Link>
                            );
                          })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </header>
  );
}
