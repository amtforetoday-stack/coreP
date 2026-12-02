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
  ChevronDown,
} from "lucide-react";
import { logoutAction } from "@/lib/auth-actions";
import type { SessionPayload } from "@/lib/types";
import { useState, useRef, useEffect } from "react";

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  roles?: SessionPayload["role"][];
};

const NAV: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/my-performance", label: "My Performance", icon: TrendingUp },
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
  const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
  return (
    <Link
      href={item.href}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "6px 12px",
        borderRadius: 999,
        fontSize: 13.5,
        fontWeight: active ? 500 : 400,
        textDecoration: "none",
        color: active ? "#fe6d00" : "#4b4a48",
        background: active ? "rgba(254,109,0,.08)" : "transparent",
        transition: "background 150ms, color 150ms",
        whiteSpace: "nowrap",
      }}
    >
      <Icon
        style={{
          width: 15,
          height: 15,
          flexShrink: 0,
          color: active ? "#fe6d00" : "#9e9b97",
        }}
      />
      {item.label}
    </Link>
  );
}

export function TopNav({ session }: { session: SessionPayload | null }) {
  const pathname = usePathname();
  const role = session?.role ?? "employee";
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const visibleAdmin = ADMIN_NAV.filter(
    (item) => !item.roles || item.roles.includes(role)
  );

  const initials = session?.name
    ? session.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase()
    : "?";

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 40,
        background: "rgba(255,255,255,.88)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        borderBottom: "1px solid #ebe8e4",
        display: "flex",
        alignItems: "center",
        gap: 0,
        padding: "0 20px",
        height: 54,
      }}
    >
      {/* Logo */}
      <Link
        href="/"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 7,
          textDecoration: "none",
          marginRight: 24,
          flexShrink: 0,
        }}
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="28" height="28" aria-label="Jetray">
          <defs>
            <clipPath id="tn-clip">
              <path d="M32 12 L35.4 8.8 Q50 6.5 63.5 23.5 Q48.5 22.5 40.5 33 L33.2 43.5 L30.8 43.5 L23.5 33 Q15.5 22.5 0.5 23.5 Q14 6.5 28.6 8.8 Z" />
            </clipPath>
            <linearGradient id="tn-tail" x1="31" y1="42" x2="38" y2="80" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#fe6d00" />
              <stop offset=".55" stopColor="#ffab24" />
              <stop offset="1" stopColor="#ffab24" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g transform="translate(32 32) rotate(-30) scale(.9) translate(-32 -34)">
            <path d="M30.8 42 Q31.2 60 38.5 80 Q33.6 60 33.2 42 Z" fill="url(#tn-tail)" />
            <g clipPath="url(#tn-clip)">
              <path d="M32 12 L28 7.5 L21 9.5 Z" fill="#ff6a2a" />
              <path d="M32 12 L21 9.5 L19 21 Z" fill="#e8401b" />
              <path d="M21 9.5 L10 14.5 L19 21 Z" fill="#c9381a" />
              <path d="M10 14.5 L-1 24 L19 21 Z" fill="#b22f14" />
              <path d="M19 21 L14 25.5 L25 33.5 Z" fill="#c9381a" />
              <path d="M32 12 L19 21 L32 26 Z" fill="#ff582d" />
              <path d="M19 21 L25 33.5 L32 26 Z" fill="#e8401b" />
              <path d="M25 33.5 L32 26 L32 43.5 Z" fill="#f04e22" />
              <path d="M32 12 L36 7.5 L43 9.5 Z" fill="#ffab24" />
              <path d="M32 12 L43 9.5 L45 21 Z" fill="#fe8a1e" />
              <path d="M43 9.5 L54 14.5 L45 21 Z" fill="#ffab24" />
              <path d="M54 14.5 L65 24 L45 21 Z" fill="#ffc15a" />
              <path d="M45 21 L50 25.5 L39 33.5 Z" fill="#ffab24" />
              <path d="M32 12 L45 21 L32 26 Z" fill="#fe6d00" />
              <path d="M45 21 L39 33.5 L32 26 Z" fill="#fe8a1e" />
              <path d="M39 33.5 L32 26 L32 43.5 Z" fill="#ff7a14" />
            </g>
          </g>
        </svg>
        <span style={{ fontSize: 14.5, fontWeight: 600, color: "#2d2b2b", letterSpacing: "-0.01em" }}>
          Core Performance
        </span>
      </Link>

      {/* Main nav */}
      <nav style={{ display: "flex", alignItems: "center", gap: 2, flex: 1, overflowX: "auto" }}>
        {NAV.map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} />
        ))}

        {visibleAdmin.length > 0 && (
          <>
            <div
              style={{ width: 1, height: 18, background: "#ebe8e4", margin: "0 6px", flexShrink: 0 }}
            />
            {visibleAdmin.map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} />
            ))}
          </>
        )}
      </nav>

      {/* User menu */}
      <div ref={menuRef} style={{ position: "relative", flexShrink: 0 }}>
        <button
          onClick={() => setMenuOpen((v) => !v)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "none",
            border: "1px solid #ebe8e4",
            borderRadius: 999,
            padding: "4px 10px 4px 4px",
            cursor: "pointer",
            fontFamily: "inherit",
            transition: "background 150ms",
          }}
        >
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: "50%",
              background: "linear-gradient(135deg,#ff582d,#fe6d00)",
              display: "grid",
              placeItems: "center",
              fontSize: 11,
              fontWeight: 700,
              color: "#fff",
              flexShrink: 0,
            }}
          >
            {initials}
          </div>
          <span style={{ fontSize: 13, color: "#2d2b2b", maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {session?.name ?? session?.email ?? ""}
          </span>
          <ChevronDown style={{ width: 13, height: 13, color: "#9e9b97" }} />
        </button>

        {menuOpen && (
          <div
            style={{
              position: "absolute",
              right: 0,
              top: "calc(100% + 6px)",
              background: "#fff",
              border: "1px solid #ebe8e4",
              borderRadius: 14,
              boxShadow: "0 8px 32px rgba(45,43,43,.12)",
              minWidth: 200,
              overflow: "hidden",
              zIndex: 50,
            }}
          >
            <div style={{ padding: "12px 14px 10px", borderBottom: "1px solid #f3f1ee" }}>
              <p style={{ fontSize: 13, fontWeight: 500, color: "#2d2b2b", margin: 0 }}>
                {session?.name}
              </p>
              <p style={{ fontSize: 12, color: "#9e9b97", margin: "2px 0 0" }}>
                {session?.email} · {session?.role}
              </p>
            </div>
            <form action={logoutAction} style={{ padding: "6px" }}>
              <button
                type="submit"
                style={{
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  background: "none",
                  border: "none",
                  borderRadius: 8,
                  padding: "8px 10px",
                  fontFamily: "inherit",
                  fontSize: 13,
                  color: "#ef4444",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <LogOut style={{ width: 14, height: 14 }} />
                ออกจากระบบ
              </button>
            </form>
          </div>
        )}
      </div>
    </header>
  );
}
