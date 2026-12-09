"use client";

import { usePathname } from "next/navigation";
import { TopNav } from "./top-nav";
import type { SessionPayload } from "@/lib/types";
import type { ViewAsPicker } from "./view-as-picker";

export function SidebarLayout({
  children,
  session,
  viewAs,
  calibrator = false,
  cLevel = false,
}: {
  children: React.ReactNode;
  session: SessionPayload | null;
  viewAs?: React.ComponentProps<typeof ViewAsPicker> | null;
  /** Performance 360 calibration + company overview (HR / C-Level). */
  calibrator?: boolean;
  /** Viewer is a C-Level: My Performance becomes the C-Level overall. */
  cLevel?: boolean;
}) {
  const pathname = usePathname();

  if (pathname === "/login") {
    return <>{children}</>;
  }

  return (
    <div className="ft-page-bg" style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <TopNav session={session} viewAs={viewAs ?? null} calibrator={calibrator} cLevel={cLevel} />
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
