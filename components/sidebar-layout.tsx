"use client";

import { usePathname } from "next/navigation";
import { TopNav } from "./top-nav";
import type { SessionPayload } from "@/lib/types";
import type { ViewAsPicker } from "./view-as-picker";

export function SidebarLayout({
  children,
  session,
  viewAs,
}: {
  children: React.ReactNode;
  session: SessionPayload | null;
  viewAs?: React.ComponentProps<typeof ViewAsPicker> | null;
}) {
  const pathname = usePathname();

  if (pathname === "/login") {
    return <>{children}</>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh", background: "#f7f7f7" }}>
      <TopNav session={session} viewAs={viewAs ?? null} />
      <main style={{ flex: 1, overflow: "auto", padding: "32px 24px" }}>{children}</main>
      <footer
        style={{
          padding: "10px 24px",
          fontSize: 11.5,
          textAlign: "center",
          borderTop: "1px solid #ebe8e4",
          color: "#b8b4af",
          background: "#fff",
        }}
      >
        <span style={{ background: "linear-gradient(90deg,#ff582d,#fe6d00)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
          Core Performance
        </span>
        {" · "}Better Performance, Start Today{" · "}by ForeToday
      </footer>
    </div>
  );
}
