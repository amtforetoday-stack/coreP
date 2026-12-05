"use client";

import { useState, useTransition, useMemo } from "react";
import { CheckCircle2, Search, X, ChevronDown, Users } from "lucide-react";
import { savePeerPicks } from "@/app/reviews/actions";

type Candidate = {
  id: number;
  name: string;
  job_title: string | null;
  team_id: string | null;
  team_name: string | null;
};

const SAME_TEAM_MAX = 3;
const OTHER_TEAM_MAX = 2;
const TOTAL = 5;

export function PeerPickerV2Client({
  cycleId,
  myEmployeeId,
  myTeamId,
  candidates,
  initialPicks,
}: {
  cycleId: string;
  myEmployeeId: number;
  myTeamId: string | null;
  candidates: Candidate[];
  initialPicks: number[];
}) {
  const [picks, setPicks] = useState<number[]>(() =>
    initialPicks.slice(0, TOTAL),
  );
  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [submitted, setSubmitted] = useState(initialPicks.length === TOTAL);
  const [error, setError] = useState<string | null>(null);

  const candidateMap = useMemo(
    () => new Map(candidates.map((c) => [c.id, c])),
    [candidates],
  );

  const pickedCandidates = picks.map((id) => candidateMap.get(id)!).filter(Boolean);

  const sameTeamCount = pickedCandidates.filter(
    (c) => c.team_id !== null && c.team_id === myTeamId,
  ).length;
  const otherTeamCount = pickedCandidates.filter(
    (c) => c.team_id === null || c.team_id !== myTeamId,
  ).length;

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return candidates.filter(
      (c) =>
        !picks.includes(c.id) &&
        (c.name.toLowerCase().includes(q) ||
          (c.job_title ?? "").toLowerCase().includes(q) ||
          (c.team_name ?? "").toLowerCase().includes(q)),
    );
  }, [candidates, picks, query]);

  function canAdd(c: Candidate): boolean {
    if (picks.length >= TOTAL) return false;
    const isSame = c.team_id !== null && c.team_id === myTeamId;
    if (isSame && sameTeamCount >= SAME_TEAM_MAX) return false;
    if (!isSame && otherTeamCount >= OTHER_TEAM_MAX) return false;
    return true;
  }

  function add(c: Candidate) {
    if (!canAdd(c)) return;
    setError(null);
    setSubmitted(false);
    setPicks((p) => [...p, c.id]);
    setQuery("");
    setDropdownOpen(false);
  }

  function remove(id: number) {
    setSubmitted(false);
    setError(null);
    setPicks((p) => p.filter((x) => x !== id));
  }

  function handleSubmit() {
    if (picks.length !== TOTAL) return;
    startTransition(async () => {
      try {
        await savePeerPicks(cycleId, myEmployeeId, picks);
        setSubmitted(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
      }
    });
  }

  const ready = picks.length === TOTAL;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-lg font-bold">เลือก peer ที่ประเมินคุณ</h2>
        <p className="text-sm text-text-secondary mt-1">
          เลือก 5 คนที่ทำงานด้วยบ่อย —{" "}
          <span className={sameTeamCount > SAME_TEAM_MAX ? "text-red-600 font-bold" : ""}>
            ทีมเดียวกัน {sameTeamCount}/{SAME_TEAM_MAX}
          </span>{" "}
          ·{" "}
          <span className={otherTeamCount > OTHER_TEAM_MAX ? "text-red-600 font-bold" : ""}>
            ทีมอื่น {otherTeamCount}/{OTHER_TEAM_MAX}
          </span>
        </p>
      </div>

      {/* 5 Slots */}
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: TOTAL }).map((_, i) => {
          const c = pickedCandidates[i];
          const isSame = c ? (c.team_id !== null && c.team_id === myTeamId) : false;
          return (
            <div
              key={i}
              className={[
                "relative flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-center transition-colors",
                c
                  ? "border-primary/40 bg-primary/5"
                  : "border-dashed border-border bg-background",
              ].join(" ")}
            >
              {c ? (
                <>
                  <div className="w-9 h-9 rounded-full jr-gradient flex items-center justify-center text-white text-xs font-bold shrink-0">
                    {c.name[0].toUpperCase()}
                  </div>
                  <p className="text-[10px] font-bold leading-tight line-clamp-2 w-full">
                    {c.name.split(" ")[0]}
                  </p>
                  <span
                    className={[
                      "text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full",
                      isSame
                        ? "bg-blue-50 text-blue-700"
                        : "bg-purple-50 text-purple-700",
                    ].join(" ")}
                  >
                    {isSame ? "ทีมเดียวกัน" : "ทีมอื่น"}
                  </span>
                  <button
                    type="button"
                    onClick={() => remove(c.id)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-white border border-border flex items-center justify-center hover:bg-red-50 hover:border-red-200 transition-colors"
                  >
                    <X size={10} className="text-text-secondary" />
                  </button>
                </>
              ) : (
                <>
                  <div className="w-9 h-9 rounded-full bg-background border-2 border-dashed border-border flex items-center justify-center">
                    <span className="text-lg text-border">+</span>
                  </div>
                  <p className="text-[10px] text-text-secondary">คนที่ {i + 1}</p>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Dropdown search */}
      {picks.length < TOTAL && (
        <div className="relative">
          <div
            className="flex items-center gap-2 px-3 py-2.5 bg-background border border-border rounded-xl cursor-text"
            onClick={() => { setDropdownOpen(true); }}
          >
            <Search size={14} className="text-text-secondary shrink-0" />
            <input
              type="text"
              placeholder="ค้นหาชื่อ, ตำแหน่ง, หรือทีม..."
              value={query}
              onChange={(e) => { setQuery(e.target.value); setDropdownOpen(true); }}
              onFocus={() => setDropdownOpen(true)}
              className="flex-1 bg-transparent text-sm outline-none"
            />
            <ChevronDown size={14} className="text-text-secondary shrink-0" />
          </div>

          {dropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setDropdownOpen(false)}
              />
              <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-border rounded-2xl shadow-lg overflow-hidden max-h-72 overflow-y-auto">
                {/* Team constraint hint */}
                <div className="px-3 py-2 bg-surface border-b border-border flex items-center gap-3 text-[11px] text-text-secondary">
                  <Users size={12} />
                  <span className={sameTeamCount >= SAME_TEAM_MAX ? "text-orange-600 font-bold" : ""}>
                    ทีมเดียวกันได้อีก {SAME_TEAM_MAX - sameTeamCount} คน
                  </span>
                  ·
                  <span className={otherTeamCount >= OTHER_TEAM_MAX ? "text-orange-600 font-bold" : ""}>
                    ทีมอื่นได้อีก {OTHER_TEAM_MAX - otherTeamCount} คน
                  </span>
                </div>

                {filtered.length === 0 ? (
                  <p className="text-center text-sm text-text-secondary py-6">
                    {query ? "ไม่พบพนักงาน" : "เลือกครบแล้ว"}
                  </p>
                ) : (
                  <ul>
                    {filtered.map((c) => {
                      const isSame = c.team_id !== null && c.team_id === myTeamId;
                      const addable = canAdd(c);
                      return (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => add(c)}
                            disabled={!addable}
                            className={[
                              "w-full flex items-center gap-3 px-4 py-3 text-left transition-colors border-b border-border/50 last:border-0",
                              addable
                                ? "hover:bg-primary/5 cursor-pointer"
                                : "opacity-40 cursor-not-allowed",
                            ].join(" ")}
                          >
                            <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                              {c.name[0].toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold truncate">{c.name}</p>
                              <p className="text-[11px] text-text-secondary truncate">
                                {c.job_title ?? "—"}
                                {c.team_name ? ` · ${c.team_name}` : ""}
                              </p>
                            </div>
                            <span
                              className={[
                                "text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full shrink-0",
                                isSame
                                  ? "bg-blue-50 text-blue-700"
                                  : "bg-purple-50 text-purple-700",
                              ].join(" ")}
                            >
                              {isSame ? "ทีมฉัน" : "ทีมอื่น"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Error */}
      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {/* Success */}
      {submitted && (
        <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-100 rounded-xl px-4 py-3">
          <CheckCircle2 size={16} />
          บันทึก peer picks เรียบร้อยแล้ว — สามารถแก้ไขได้จนกว่า HR จะปิด phase นี้
        </div>
      )}

      {/* Submit */}
      <button
        type="button"
        onClick={handleSubmit}
        disabled={!ready || isPending}
        className="w-full py-3 jr-gradient text-white font-bold rounded-2xl text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
      >
        {isPending
          ? "กำลังส่ง..."
          : ready
            ? "ยืนยันส่ง Peer Picks →"
            : `เลือกอีก ${TOTAL - picks.length} คน`}
      </button>
    </div>
  );
}
