import { getSql } from "./pg";
import { clickupConfigured, syncCollaborationFromClickup, type ClickupSyncResult } from "./clickup";
import { eligiblePeople, getCycle } from "./review-360";
import { matchPeers, pairKey } from "./peer-match";
import { CURATE_TARGET, PEER_REVIEW_MAX } from "./review-constants";

/**
 * Peer sets per subject for a cycle:
 *   confirmed = the manager's 'manager_pick' rows; otherwise the bot's proposal ('employee_pick', auto_matched).
 * generate_assignments_for_cycle uses the same precedence.
 */
export async function peerSets(cycleId: string) {
  const rows = await getSql()<{ subject_id: number; peer_id: number; source: string }[]>`
    SELECT subject_id::int, peer_id::int, source::text FROM peer_selections WHERE cycle_id = ${cycleId}`;
  const confirmed = new Map<number, number[]>();
  const proposed = new Map<number, number[]>();
  for (const r of rows) {
    const m = r.source === "manager_pick" ? confirmed : proposed;
    m.set(r.subject_id, [...(m.get(r.subject_id) ?? []), r.peer_id]);
  }
  const effective = new Map<number, number[]>(proposed);
  for (const [k, v] of confirmed) effective.set(k, v);
  /** how many people each person reviews as a peer, optionally ignoring one subject */
  const loadOf = (peerId: number, exceptSubject?: number) => {
    let n = 0;
    for (const [s, ids] of effective) if (s !== exceptSubject && ids.includes(peerId)) n++;
    return n;
  };
  return { confirmed, proposed, effective, loadOf };
}

export type PeerBotResult = { sync: ClickupSyncResult | null; syncError: string | null; full: number; short: number };

/** Sync ClickUp (when configured), then (re)propose peers for everyone not yet confirmed by a manager. */
export async function runPeerBot(cycleId: string): Promise<PeerBotResult> {
  const cycle = await getCycle(cycleId);
  if (!cycle) throw new Error("ไม่พบรอบนี้");
  let sync: ClickupSyncResult | null = null;
  let syncError: string | null = null;
  if (clickupConfigured()) {
    try {
      sync = await syncCollaborationFromClickup(cycle.start_date, cycle.end_date);
    } catch (e) {
      syncError = e instanceof Error ? e.message : String(e);
      console.error("[peer-bot] ClickUp sync failed:", syncError);
    }
  } else syncError = "ยังไม่ได้ตั้งค่า CLICKUP_API_TOKEN";

  const sql = getSql();
  const people = await eligiblePeople(cycleId);
  const ids = new Set(people.map((p) => p.id));
  const { confirmed } = await peerSets(cycleId);
  const fixed = new Map([...confirmed].filter(([s]) => ids.has(s)));

  const pairs = await sql<{ a: number; b: number; score: number }[]>`
    SELECT person_id::int AS a, collaborator_id::int AS b, score::float8 AS score FROM collaboration_pairs`;
  const scores = new Map<string, number>();
  for (const p of pairs) scores.set(pairKey(p.a, p.b), Math.max(scores.get(pairKey(p.a, p.b)) ?? 0, p.score));

  // Forms besides peer reviews: self + upward (has a boss in the round) + downward (reports in the round).
  const baseLoad = new Map<number, number>();
  for (const p of people) {
    const reports = people.filter((x) => x.supervisor_id === p.id && x.id !== p.id).length;
    const up = p.supervisor_id && p.supervisor_id !== p.id && ids.has(p.supervisor_id) ? 1 : 0;
    baseLoad.set(p.id, 1 + up + reports);
  }

  const proposals = matchPeers({ people, scores, fixed, baseLoad, target: CURATE_TARGET, cap: PEER_REVIEW_MAX });
  const subjects = [...proposals.keys()];
  await sql.begin(async (tx) => {
    await tx`DELETE FROM peer_selections WHERE cycle_id = ${cycleId} AND source = 'employee_pick'
             AND NOT (subject_id = ANY(${[...fixed.keys()]}::bigint[]))`;
    const s: number[] = [];
    const p: number[] = [];
    for (const [subj, peers] of proposals)
      for (const peer of peers) {
        s.push(subj);
        p.push(peer);
      }
    if (s.length)
      await tx`
        INSERT INTO peer_selections (cycle_id, subject_id, peer_id, source, auto_matched)
        SELECT ${cycleId}::uuid, x.s, x.p, 'employee_pick', true FROM unnest(${s}::bigint[], ${p}::bigint[]) AS x(s, p)
        ON CONFLICT DO NOTHING`;
  });
  const target = (n: number) => Math.min(CURATE_TARGET, n);
  const full = subjects.filter((id) => (proposals.get(id)?.length ?? 0) >= target(people.length - 1)).length;
  return { sync, syncError, full, short: subjects.length - full };
}
