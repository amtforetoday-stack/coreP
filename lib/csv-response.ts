import { NextResponse } from "next/server";
import { csvEscape } from "./csv";

/** UTF-8 (BOM, so Excel detects Thai) CSV download response. `pre` lines are written verbatim (e.g. '#' notes). */
export function csvResponse(filename: string, rows: string[][], pre: string[] = []): NextResponse {
  const csv = "﻿" + [...pre, ...rows.map((r) => r.map(csvEscape).join(","))].join("\r\n");
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
