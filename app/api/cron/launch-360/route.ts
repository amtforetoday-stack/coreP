import { NextResponse } from "next/server";
import { runLaunch360 } from "@/lib/launch-360/send";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/** One-off 360 launch mail, Thu 10 Dec 2026 11:00 Bangkok (pg_cron + Vercel cron). Only sends that day, once per person. */
export async function GET() {
  try {
    return NextResponse.json(await runLaunch360());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
