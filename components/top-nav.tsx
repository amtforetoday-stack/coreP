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
} from "lucide-react";
import { logoutAction } from "@/lib/auth-actions";
import type { SessionPayload } from "@/lib/types";
import { TEAMS } from "@/lib/teams";
import { useState, useRef, useEffect } from "react";
import { ViewAsPicker } from "./view-as-picker";

type Role = SessionPayload["role"];

/** Performance 360 admin pages live under "จัดการ", not under the Performance 360 tab. */
const ADMIN_360 = ["/performance-360/admin", "/performance-360/calibration", "/performance-360/overview"];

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
    match: ["/input", "/employees", "/targets", "/admin", "/kpi-quarter", "/kpi-setup", "/clevel-performance", ...ADMIN_360],
    menu: [
      {
        title: "จัดการข้อมูล",
        items: [
          { href: "/input", label: "Input KPI รายสัปดาห์", icon: PencilLine },
          { href: "/employees", label: "พนักงาน", icon: UserCog },
          { href: "/targets", label: "เป้าหมาย (Targets)", icon: Target },
          { href: "/kpi-setup", label: "KPI รายไตรมาส", icon: ClipboardCheck },
          { href: "/kpi-quarter", label: "ปรับ KPI รายไตรมาส", icon: Target },
        ],
      },
      {
        title: "C-Level",
        items: [{ href: "/clevel-performance", label: "C-Level Performance", icon: Award }],
      },
      {
        title: "Performance 360",
        items: [
          { href: "/performance-360/admin", label: "รอบประเมิน · วันที่ · อีเมล", icon: ClipboardCheck },
          { href: "/performance-360/calibration", label: "Calibration (HR + C-Level)", icon: Scale },
          { href: "/performance-360/overview", label: "ภาพรวมคะแนนทั้งบริษัท", icon: PieChart },
          { href: "/performance-360/admin/questions", label: "คำถามและสเกล", icon: ListChecks },
        ],
      },
    ],
  },
];

/** Tabs still in beta (owner 2026-12-09): everything except Performance 360 and the จัดการ menu. */
const BETA = new Set(["/my-performance", "/core-performance", "/kpi-entry", "/team-attendance", "/teams"]);

/** HR + C-Level only (decided per person, not by role). */
const CALIBRATOR_ONLY = new Set(["/performance-360/calibration", "/performance-360/overview", "/clevel-performance"]);

/** Sub-items that only some roles may open. */
const SUB_ROLES: Record<string, Role[]> = {
  "/employees": ["admin", "executive"],
  "/targets": ["admin", "executive"],
  "/kpi-quarter": ["admin", "executive"],
  "/kpi-setup": ["admin"],
  "/performance-360/admin": ["admin"],
  "/performance-360/admin/questions": ["admin"],
};

const under = (pathname: string, p: string) => (p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(p + "/"));

function isActive(item: NavItem, pathname: string) {
  const prefixes = item.match ?? [item.href];
  if (item.exclude?.some((p) => under(pathname, p))) return false;
  return prefixes.some((p) => under(pathname, p));
}

/** 360° mark (owner 2026-12-09: replaces the ForeToday leaf), white on the orange header. */
function LeafMark() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/360-white.png" alt="" width={57} height={29} aria-hidden="true" style={{ display: "block" }} />;
}

export function TopNav({ session, viewAs, calibrator = false, cLevel = false }: { session: SessionPayload | null; viewAs: React.ComponentProps<typeof ViewAsPicker> | null; calibrator?: boolean; cLevel?: boolean }) {
  const pathname = usePathname();
  const role: Role = session?.role ?? "employee";
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // C-Level (owner 2026-12-09): "My Performance" becomes the overall of the 4 C-Levels + company revenue
  const visible = NAV.filter((item) => !item.roles || item.roles.includes(role) || (calibrator && item.label === "จัดการ"))
    .map((item) => (cLevel && item.href === "/my-performance" ? { ...item, href: "/clevel-performance", label: "Overall C-Level", match: ["/clevel-performance"] } : item));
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
                <span className="cp-lbl">
                  {item.label}
                  {BETA.has(item.href) && <sup className="cp-beta">beta</sup>}
                </span>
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
