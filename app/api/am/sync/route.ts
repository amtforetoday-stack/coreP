import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { syncDashboardKpis } from "@/lib/am";
import { syncWeenioKpis } from "@/lib/weenio";
import { syncTalentKpis } from "@/lib/talent";
import { syncContentRevenue } from "@/lib/content";
import { syncAccountingKpis } from "@/lib/accounting";
import { engineDrift } from "@/lib/am-engine";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Admin: re-run the AM Core Perf engine now and write AM Service Fee + PPM churn into Core P. */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || (s.role !== "admin" && s.role !== "executive")) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }
  const year = Number(new URL(req.url).searchParams.get("year")) || undefined;
  try {
    const [res, weenio, talent, content, accounting, drift] = await Promise.all([syncDashboardKpis({ year }), syncWeenioKpis({ year }), syncTalentKpis({ year }), syncContentRevenue({ year }), syncAccountingKpis({ year }), engineDrift()]);
    const stale = Object.entries(drift).filter(([, same]) => !same).map(([f]) => f);
    return NextResponse.json({ ok: true, ...res, weenio, talent, content, accounting, engineStale: stale });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
