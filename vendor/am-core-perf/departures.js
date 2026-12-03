// ══════════════════════════════════════════════════════════════
//  departures.js — ONE HOME FOR "HAS THIS PERSON LEFT, AND WHEN"
//                                        (Peach, 2026-10-03)
//
//  Two pages need the same five facts and used to be able to reach only
//  one of them:
//
//    · am-core-perf.html — AM v2's departed-row marker and its row
//      truncation (cmDepartureOf → cmAfterDeparture / dropsRow).
//    · index.html — the เอกสารผิดพลาด rule `E1_LEFT`, which asks whether
//      an invoice's พนักงานขาย had already left IN THAT INVOICE'S OWN
//      MONTH. See the ⚠️ MONTH-SPECIFIC block in docerr-core.js.
//
//  The months are stated HERE and nowhere else, and `AM_ROSTER` in
//  js/am-core-perf.js reads them from here. AM_ROSTER is still the
//  source of truth for the ROSTER — teams, goal windows, `noGoal` — and
//  keeps its shape; what moved is only the five departure months, so
//  that "when did X leave" has a single answer rather than two copies
//  that can drift. DO NOT re-type a month into AM_ROSTER: a fork is the
//  one failure this file exists to prevent.
//
//  ⚠️ WHY THE TWO FIELD NAMES SURVIVE THE MOVE. `endMk` and `beforeMk`
//  are the same two facts AM_ROSTER's `goalEndMonth` and
//  `departedBefore` hold, and the distinction is load-bearing — see the
//  long ⚠️ on `departedBefore` in am-core-perf.js, which explains why a
//  BOUND cannot be collapsed into a DATE. Restated in one line each:
//
//    · `endMk`    — INCLUSIVE. The month containing the person's LAST
//                   WORKING DAY. They were employed for all of it, and
//                   AM v2 prints it as `เดือนสุดท้าย <month>`.
//    · `beforeMk` — EXCLUSIVE. The FIRST month they were NOT employed.
//                   Which month was actually their last is NOT KNOWN,
//                   so nothing may print one.
//
//  ⚠️ AM-ONLY, AND THAT IS A DATA LIMIT RATHER THAN A CHOICE. These are
//  the AMs Peach has given months for. `pp-empinfo` carries a Status
//  column (X — Active / Non-Active) and NO DATE anywhere, so no SP,
//  Content Creator or Management person can be month-scoped at all: a
//  status with no date can only say "gone now", which would flag a
//  departed person's ENTIRE billing history instead of the months after
//  they left. Peach has requested a resignation-date column on
//  pp-empinfo (2026-10-03); when it lands, THAT becomes the source for
//  every role and this table shrinks to whatever it still has to
//  override. Until then `E1_LEFT` reports AMs and says so on the page.
// ══════════════════════════════════════════════════════════════

// nickname → departure fact. Exactly one of `endMk` / `beforeMk`.
//
// ⚠️ SINCE 2026-11-09 THIS TABLE DOES NOT GROW FOR AM v2. pp-empinfo now
// carries HR's last_working_day (column Y, migration 26) and
// am-core-perf.js fills a roster member's goalEndMonth from it at load
// (rosterGoalEndFromHr) — Peach: "รอ HR ใส่เข้ามาในระบบ ไม่ต้องใส่เป็น fix
// code มันไม่ยั่งยืน". The entries below stay for the people typed before
// HR had the date and for `E1_LEFT` on index.html, which still reads
// only this table. HR verified 2026-11-09: Raemi 2026-08-31 and Zelo
// 2026-09-18 agree with the months here; Mon's HR date (2026-02-12) is
// before his bound; Muay and Khing have no HR date.
const FT_DEPARTURES = {
  'Raemi': { endMk:    '2026-08' },  // resigning — last counted month ส.ค. 2026
  'Zelo':  { endMk:    '2026-09' },  // last working day 18 ก.ย. 2026 → ก.ย. counts in full (CEO 2026-10-01)
  'Muay':  { beforeMk: '2026-07' },  // Thitima (Muay) — "ออกก่อนเข้า Q3" (Peach 2026-10-02)
  'Mon':   { beforeMk: '2026-07' },  // Manocha (Mon)  — "ออกก่อนเข้า Q3" (Peach 2026-10-02)
  'Khing': { beforeMk: '2026-07' },  // Koson (Khing)  — "ออกก่อนเข้า Q3" (Peach 2026-10-02)
};

// Month-key arithmetic, integer rather than Date so it cannot drift
// across a DST or leap boundary. Behaviourally identical to
// am-core-perf.js's `pcShift`, which is passed in below on that page so
// the two can never diverge even if one is later changed.
function ftShiftMk(mk, n) {
  const [y, m] = String(mk).split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

// ── THE INCLUSIVE/EXCLUSIVE BOUNDARY, DERIVED IN ONE PLACE ────────
//
//  Takes the two roster fields and returns the departure as:
//
//    · `endMk`  — the last EMPLOYED month, or null when only a bound is
//                 known. Anything that PRINTS a last month must read
//                 this and must print nothing when it is null.
//    · `fromMk` — the FIRST month they were NOT employed. Always set.
//
//  Collapsing both kinds of departure onto `fromMk` is what lets every
//  caller be ONE test (`mk >= fromMk`) instead of branching on which
//  field was filled — and it is the reason an inclusive `endMk` cannot
//  be compared against directly by mistake. `endMk` is a month the
//  person WAS here for, so `fromMk` is endMk + 1; `beforeMk` already IS
//  the first month they were absent, so it passes straight through.
//
//  ⚠️ NO "IS IT DEPARTED YET" GATE HERE, ON PURPOSE. Callers ask about
//  different months — AM v2 asks about the CURRENT month, `E1_LEFT`
//  asks about each INVOICE's own month — so gating here would bake one
//  caller's question into the shared answer. See `ftLeftByMk`.
//
//  `shiftMk` is injectable only so am-core-perf.js can hand in its own
//  `pcShift`; it defaults to the identical local implementation.
function ftDepartureFromMk(info, shiftMk) {
  if (!info) return null;
  const shift = shiftMk || ftShiftMk;
  // THE EXACT FACT WINS when both are somehow set: a named last month is
  // strictly more information than a bound, so a stale leftover bound is
  // harmless rather than a contradiction on screen.
  const end = info.endMk || info.goalEndMonth || null;
  if (end) return { endMk: end, fromMk: shift(end, 1) };
  const before = info.beforeMk || info.departedBefore || null;
  if (before) return { endMk: null, fromMk: before };
  return null;
}

// nickname (any case) → the departure fact, or null for a current employee.
function ftDepartureByNick(nick) {
  const k = String(nick || '').trim().toLowerCase();
  if (!k) return null;
  for (const name of Object.keys(FT_DEPARTURES)) {
    if (name.toLowerCase() === k) return FT_DEPARTURES[name];
  }
  return null;
}

// ── HAD THIS PERSON ALREADY LEFT, IN THE MONTH `mk` ITSELF? ───────
//
//  THE ONE TEST BEHIND `E1_LEFT`. True only when `mk` is at or after the
//  first month they were not employed, so:
//
//    · Zelo (endMk ก.ย. 2026) — ก.ย. invoice FALSE (he worked to the
//      18th and that month is his), ต.ค. invoice TRUE.
//    · Muay/Mon/Khing (beforeMk ก.ค. 2026) — ก.ค. invoice TRUE, มิ.ย.
//      and earlier FALSE.
//    · anyone not in the table — FALSE, always.
//
//  Returns the departure alongside the verdict so a caller that needs to
//  NAME the month does not look it up a second time.
function ftLeftByMk(nick, mk, shiftMk) {
  if (!mk) return null;
  const dep = ftDepartureFromMk(ftDepartureByNick(nick), shiftMk);
  if (!dep) return null;
  return String(mk) >= dep.fromMk ? dep : null;
}

/* ─── node/browser dual export ─── */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FT_DEPARTURES, ftShiftMk, ftDepartureFromMk,
                     ftDepartureByNick, ftLeftByMk };
}
