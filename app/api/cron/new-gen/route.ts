import { NextResponse } from "next/server";
import { runNewGen } from "@/lib/new-gen/send";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * New Gen series trigger (weekdays 03:00 UTC = 10:00 Bangkok, from Vercel Cron and Supabase pg_cron).
 * No secret on purpose: it only ever sends today's scheduled part, after 10:00, once per person.
 */
export async function GET() {
  try {
    return NextResponse.json(await runNewGen());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
