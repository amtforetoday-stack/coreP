import { CURATE_TARGET, PEER_REVIEW_MAX } from "./review-constants";

/**
 * Peer bot (pure — used by the server and by the demo page).
 * Proposes up to CURATE_TARGET peers per person from collaboration scores (ClickUp shared tasks):
 *   - never self, own boss or own direct reports (they already review each other up/down)
 *   - nobody gets more than PEER_REVIEW_MAX peer reviews (picks already confirmed count first)
 *   - higher collaboration first; ties go to whoever has the lighter total load
 *   - people with the fewest collaborators are matched first so they aren't starved
 * People the bot can't fill are left short — their manager picks the rest.
 */
export type MatchPerson = { id: number; supervisor_id: number | null };

export const pairKey = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);

export function matchPeers({
  people,
  scores,
  fixed = new Map(),
  baseLoad = new Map(),
  target = CURATE_TARGET,
  cap = PEER_REVIEW_MAX,
}: {
  people: MatchPerson[];
  /** pairKey → score */
  scores: Map<string, number>;
  /** subjects whose peers are already confirmed (kept as is, counted in the load) */
  fixed?: Map<number, number[]>;
  /** forms each person already has besides peer reviews (self / upward / downward) */
  baseLoad?: Map<number, number>;
  target?: number;
  cap?: number;
}): Map<number, number[]> {
  const peerLoad = new Map<number, number>();
  for (const ids of fixed.values()) for (const id of ids) peerLoad.set(id, (peerLoad.get(id) ?? 0) + 1);
  const excluded = (s: MatchPerson, c: MatchPerson) => c.id === s.id || c.id === s.supervisor_id || c.supervisor_id === s.id;
  const scoreOf = (a: number, b: number) => scores.get(pairKey(a, b)) ?? 0;

  const todo = people.filter((p) => !fixed.has(p.id));
  const options = new Map(todo.map((s) => [s.id, people.filter((c) => !excluded(s, c) && scoreOf(s.id, c.id) > 0)]));
  todo.sort((a, b) => options.get(a.id)!.length - options.get(b.id)!.length || a.id - b.id);

  const out = new Map<number, number[]>();
  for (const s of todo) {
    const load = (id: number) => peerLoad.get(id) ?? 0;
    const picks = options
      .get(s.id)!
      .filter((c) => load(c.id) < cap)
      .sort(
        (a, b) =>
          scoreOf(s.id, b.id) - scoreOf(s.id, a.id) ||
          load(a.id) + (baseLoad.get(a.id) ?? 0) - (load(b.id) + (baseLoad.get(b.id) ?? 0)) ||
          a.id - b.id,
      )
      .slice(0, target)
      .map((c) => c.id);
    for (const id of picks) peerLoad.set(id, load(id) + 1);
    out.set(s.id, picks);
  }
  return out;
}
