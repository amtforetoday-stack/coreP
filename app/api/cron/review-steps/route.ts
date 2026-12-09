import { NextRequest, NextResponse } from "next/server";
import { runDueSteps } from "@/lib/review-steps";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** Daily Vercel Cron (08:00 Bangkok): runs every Performance 360 step whose HR-set date has come. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const ran = await runDueSteps();
  return NextResponse.json({ ok: ran.every((r) => r.ok), ran }, { status: ran.every((r) => r.ok) ? 200 : 500 });
}
