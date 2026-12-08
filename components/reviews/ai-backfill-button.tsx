"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Loader2 } from "lucide-react";
import { backfillCycleAiAnalysis } from "@/app/performance-360/actions";

/**
 * Admin-only: run AI comment analysis over every not-yet-analysed answer in a
 * closed cycle, one batch at a time until none remain. Resumable — safe to
 * click again if it stops (each answer's result is saved as it completes).
 */
export function AiBackfillButton({ cycleId }: { cycleId: string }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setError(null);
    setStatus("กำลังเริ่ม…");
    let total = 0;
    // Loop batches until the server reports nothing left (or an error).
    for (let i = 0; i < 200; i++) {
      const res = await backfillCycleAiAnalysis(cycleId, 8);
      if (!res.ok) {
        setError(res.error ?? "วิเคราะห์ไม่สำเร็จ");
        break;
      }
      total += res.processed;
      setStatus(`วิเคราะห์แล้ว ${total} ข้อ · เหลือ ${res.remaining}`);
      if (res.processed === 0 || res.remaining === 0) {
        setStatus(`เสร็จแล้ว — วิเคราะห์ทั้งหมด ${total} ข้อ ✅`);
        break;
      }
    }
    setRunning(false);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <button
        type="button"
        onClick={run}
        disabled={running}
        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-[12px] font-medium text-foreground hover:bg-background disabled:opacity-50"
      >
        {running ? (
          <Loader2 size={13} className="animate-spin" />
        ) : (
          <Sparkles size={13} className="text-primary" />
        )}
        วิเคราะห์คอมเมนต์ด้วย AI (ย้อนหลัง)
      </button>
      {status && <span className="text-[11px] text-text-secondary">{status}</span>}
      {error && <span className="text-[11px] text-red-600">{error}</span>}
    </div>
  );
}
