import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { syncMeet } from "@/lib/meet";
import { syncDashboardKpis } from "@/lib/am";
import { syncWeenioKpis } from "@/lib/weenio";
import { syncTalentKpis } from "@/lib/talent";
import { syncContentRevenue } from "@/lib/content";
import { syncAccountingKpis } from "@/lib/accounting";
import { syncOrganicTraffic } from "@/lib/ga";
import { autoCloseDue } from "@/lib/quarter-close";
import { syncCompanySales } from "@/lib/clevel";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Daily Vercel Cron (Authorization: Bearer CRON_SECRET). */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
  const meet = await syncMeet().then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: msg(e) }));
  // AM Service Fee + PPM churn (Vichaya's AM Core Perf dashboard engine) ride on the same daily cron.
  const am = await syncDashboardKpis().then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: msg(e) }));
  // SC + Marketing from Weenio.
  const weenio = await syncWeenioKpis().then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: msg(e) }));
  // People team from ForeTalent.
  const talent = await syncTalentKpis().then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: msg(e) }));
  // Creative team Revenue (Content) from PEAK.
  const content = await syncContentRevenue().then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: msg(e) }));
  const accounting = await syncAccountingKpis().then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: msg(e) }));
  // Marketing Organic Traffic from GA4 (same Google connection as Meet).
  const organic = await syncOrganicTraffic().then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: msg(e) }));
  // Company sales (PEAK before VAT) for the C-Level page.
  const sales = await syncCompanySales().then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: msg(e) }));
  // Close any quarter whose close date (10th of the following month) has passed — after the syncs.
  const quarterClose = await autoCloseDue().then((r) => ({ ok: true, ...r }), (e) => ({ ok: false, error: msg(e) }));
  const ok = meet.ok && am.ok && weenio.ok && talent.ok && content.ok && accounting.ok && organic.ok && sales.ok && quarterClose.ok;
  return NextResponse.json({ ok, meet, am, weenio, talent, content, accounting, organic, sales, quarterClose }, { status: ok ? 200 : 500 });
}

/** "Sync now" button (admin session). */
export async function POST() {
  const appUrl = process.env.APP_URL ?? "http://localhost:3210";
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  let flag = "synced";
  try {
    await syncMeet();
  } catch {
    flag = "sync_failed";
  }
  return NextResponse.redirect(new URL(`/team-attendance?meet=${flag}`, appUrl), 303);
}
