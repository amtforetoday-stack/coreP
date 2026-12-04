import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { parseHTML } from "linkedom";

/**
 * Runs Vichaya's "AM Core Perf" calculation (foretoday-dashboard, js/am-core-perf.js) unchanged,
 * on the same PEAK-derived rows its /api/sheet serves (Supabase reporting.* via corep.am_sheet_*),
 * so Core P's AM numbers equal the dashboard's to the baht.
 *
 * The scripts are a pinned copy in vendor/am-core-perf (see scripts/update-am-engine.sh);
 * `engineDrift()` tells when the live dashboard has changed and the copy needs refreshing.
 */

export const DASHBOARD_URL = "https://foretoday-dashboard.vichaya.workers.dev";
const VENDOR = path.join(process.cwd(), "vendor", "am-core-perf");
const FILES = ["staff", "shared", "departures", "am-core-perf"] as const;

export type SheetValues = string[][];
/** Returns a tab's values (header row first) or null when the tab is not available. */
export type TabProvider = (tab: string) => Promise<SheetValues | null>;

export type AmEngineResult = {
  /** am email → month key → service-fee actual (baht). */
  actual: Map<string, Map<string, number>>;
  /** am email → month key → Media billed (pass-through, before VAT) on the AM's invoices. */
  media: Map<string, Map<string, number>>;
  /** am email → roster info → monthly goal via the dashboard's own computeGoal. */
  roster: { email: string; name: string; team: string | null; goal: (mk: string) => number }[];
  /** PPM "Active Rate" per person per closed month (the dashboard's สรุป Account Status → PPM page). */
  ppm: PpmMonth[];
  /**
   * AM Portfolio Retention per closed month, as the dashboard's Account Status view computes it
   * (cmEntityPeriodFigures over the quarter): one row per AM, plus one per team (key = the team's
   * Senior, members = everyone in the team incl. the Senior).
   */
  amRetention: { email: string; mk: string; provisional: boolean; active: number; inactive: number; rate: number | null }[];
  amTeams: { mk: string; provisional: boolean; team: string; lead: string | null; members: string[]; active: number; inactive: number; rate: number | null }[];
  /** Last month the dashboard counts as closed (billing summarised). */
  lastClosedMonth: string | null;
  /** Service type (SEO, Content, Influ, MKT Fee, …) → month → revenue, by the dashboard's rules, all people. */
  byService: Map<string, Map<string, number>>;
  /** Person (email) → month → service type → service-fee revenue, by the dashboard's rules. */
  serviceByPerson: Map<string, Map<string, Map<string, number>>>;
  /** Every service-fee line (after the dashboard's spreading) with its project. */
  serviceLines: { st: string; projKey: string | null; projName: string | null; mk: string; amount: number }[];
  /** Credit notes the dashboard deducted, with the invoice they refer to. */
  serviceCredits: { st: string; refInv: string | null; projKey: string | null; mk: string; amount: number }[];
};

export type PpmMonth = {
  nick: string;
  email: string | null;
  team: string;
  mk: string;
  active: number;
  inactive: number;
  /** active / (active + inactive) × 100 */
  rate: number | null;
};

async function readVendor() {
  const src = Object.fromEntries(
    await Promise.all(FILES.map(async (f) => [f, await readFile(path.join(VENDOR, `${f}.js`), "utf8")] as const)),
  ) as Record<(typeof FILES)[number], string>;
  const html = await readFile(path.join(VENDOR, "page.html"), "utf8");
  return { src, html };
}

/** sha256 of each vendored script vs the live dashboard's; any `false` means the copy is stale. */
export async function engineDrift(): Promise<Record<string, boolean>> {
  const { src } = await readVendor();
  const out: Record<string, boolean> = {};
  for (const f of FILES) {
    try {
      const live = await (await fetch(`${DASHBOARD_URL}/js/${f}.js`, { cache: "no-store" })).text();
      const h = (s: string) => createHash("sha256").update(s).digest("hex");
      out[f] = h(live) === h(src[f]);
    } catch {
      out[f] = true; // dashboard unreachable → not evidence of drift
    }
  }
  return out;
}

export async function runAmEngine(provider: TabProvider): Promise<AmEngineResult> {
  const { src, html } = await readVendor();

  const patched = src["am-core-perf"]
    .replace("const perf = {};", "const perf = {}; (window.__perfs = window.__perfs || []).push(perf);")
    // every service-fee line with its project, so a team's revenue can be limited to the projects it serves
    .replace(
      "function addLine(key, name, mk, amount, projKey, projName, isInstallment, serviceType) {",
      "function addLine(key, name, mk, amount, projKey, projName, isInstallment, serviceType) {" +
        " if (key && amount && mk) (window.__svcLines = window.__svcLines || []).push({ perf, st: serviceType || 'Unspecified', projKey, projName, mk, amount });",
    )
    .replace(
      "addCreditNote(am.amKey, dedupeDisplayName(am.amName), cn.mk, cn.amount, cn.serviceType);",
      "addCreditNote(am.amKey, dedupeDisplayName(am.amName), cn.mk, cn.amount, cn.serviceType);" +
        " (window.__svcCredits = window.__svcCredits || []).push({ perf, st: cn.serviceType || 'Unspecified', refInv: cn.refInv, mk: cn.mk, amount: cn.amount," +
        " projKey: (extractProject(invoiceDescMap[cn.refInv] || '') || {}).key || invoiceCustNameMap[cn.refInv] || null });",
    )
    // Media pass-through per AM (the excluded half the dashboard keeps for GP%), for Core P's Media Spending
    .replace(
      "function addExcludedLine(key, name, mk, amount) {\n      if (!key || !amount || !mk) return;\n      const rec = ensure(key, name);\n      if (!rec.months[mk]) rec.months[mk] = newMonthRec();\n      rec.months[mk].excluded += amount;",
      "function addExcludedLine(key, name, mk, amount, st) {\n      if (!key || !amount || !mk) return;\n      const rec = ensure(key, name);\n      if (!rec.months[mk]) rec.months[mk] = newMonthRec();\n      rec.months[mk].excluded += amount;" +
        " if (st === 'Media') rec.months[mk].__media = (rec.months[mk].__media || 0) + amount;",
    )
    .replace(
      "if (lineExcluded) addExcludedLine(amKey, dedupeDisplayName(amName), lineMks[i], lineSlices[i]);",
      "if (lineExcluded) addExcludedLine(amKey, dedupeDisplayName(amName), lineMks[i], lineSlices[i], lineServiceType || ((invoiceSvcTypesMap[invNo] || new Set()).has('Media') ? 'Media' : null));",
    )
    .replace(
      "if (instExcluded) addExcludedLine(amKey, dedupeDisplayName(amName), mk, amount);",
      "if (instExcluded) addExcludedLine(amKey, dedupeDisplayName(amName), mk, amount, (invoiceSvcTypesMap[invNo] || new Set()).has('Media') ? 'Media' : null);",
    )
    .replace(
      /window\.retryFetch = loadAmCorePerf;[^\n]*\n\s*loadAmCorePerf\(\);/,
      "window.__core = { get amOrgMap() { return amOrgMap; }, computeGoal }; window.__load = loadAmCorePerf;" +
        " window.__cm = { cmQuarterRecords, ppmEntityPeriodFigures, ppmDeptContext, cmEntityPeriodFigures, buildRosterTeams, teamLeadKey, get PPM_TEAMS() { return PPM_TEAMS; }," +
        " get lastCompleteMonthKey() { return lastCompleteMonthKey; } };",
    );
  if (!patched.includes("rec.months[mk].__media") || (patched.match(/'Media' : null\)/g) ?? []).length < 2) {
    throw new Error("AM engine: dashboard script layout changed — Media hook not found");
  }
  if (!patched.includes("window.__perfs") || !patched.includes("window.__core") || !patched.includes("window.__svcLines") || !patched.includes("window.__svcCredits")) {
    throw new Error("AM engine: dashboard script layout changed — hooks not found");
  }

  const { window, document } = parseHTML(html);
  const noop = () => {};
  const loadErrors: string[] = [];
  const providerErrors: string[] = [];
  const served = new Map<string, number>();
  const respond = (values: SheetValues | null, range: string) =>
    values
      ? { ok: true, status: 200, json: async () => ({ range, majorDimension: "ROWS", values }), text: async () => JSON.stringify({ values }) }
      : { ok: false, status: 404, json: async () => ({}), text: async () => "" };

  const fakeFetch = async (url: unknown) => {
    const u = String(url);
    if (!u.startsWith("/api/sheet?range=")) return respond(null, "");
    const range = decodeURIComponent(u.slice("/api/sheet?range=".length));
    const tab = range.split("!")[0].replace(/'/g, "");
    try {
      const values = await provider(tab);
      if (values) served.set(tab, values.length);
      return respond(values, range);
    } catch (e) {
      providerErrors.push(`${tab}: ${(e as Error).message}`);
      return respond(null, range);
    }
  };

  const ctx: Record<string, unknown> = {
    document,
    console: { log: noop, warn: noop, info: noop, debug: noop, table: noop, group: noop, groupCollapsed: noop, groupEnd: noop,
      error: (...a: unknown[]) => loadErrors.push(a.map(String).join(" ")) },
    fetch: fakeFetch, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: noop,
    requestAnimationFrame: (f: () => void) => setTimeout(f, 0),
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    Chart: function () { return { destroy: noop, update: noop }; },
    navigator: { userAgent: "corep-engine" },
    location: { href: DASHBOARD_URL, search: "", hash: "", pathname: "/am-core-perf" },
    URL, URLSearchParams, Intl,
    HTMLElement: window.HTMLElement, Node: window.Node, Event: window.Event, CustomEvent: window.CustomEvent,
    getComputedStyle: () => ({}), matchMedia: () => ({ matches: false, addEventListener: noop }),
    addEventListener: (...a: Parameters<typeof window.addEventListener>) => window.addEventListener(...a),
    removeEventListener: noop,
    sheetUrl: (r: string) => "/api/sheet?range=" + encodeURIComponent(r),
    sheetBatchUrl: (rs: string[]) => "/api/sheet/batch?" + rs.map((r) => "ranges=" + encodeURIComponent(r)).join("&"),
    SHEET_ID: "supabase",
    API_KEY: "",
  };
  ctx.window = ctx;
  ctx.self = ctx;
  vm.createContext(ctx);
  ctx.globalThis = ctx;

  for (const f of FILES) {
    vm.runInContext(f === "am-core-perf" ? patched : src[f], ctx, { filename: `${f}.js`, timeout: 60_000 });
  }
  await (ctx.__load as () => Promise<void>)();

  // Never write numbers from a partial data set: any source failure or an empty invoice tab aborts the run.
  if (providerErrors.length) throw new Error(`AM engine: data source failed — ${providerErrors.join("; ")}`);
  if ((served.get("ac-invoice") ?? 0) < 100) throw new Error("AM engine: ac-invoice looks empty — not syncing");

  const perfs = (ctx.__perfs as Record<string, { name: string; months: Record<string, { actual: number }> }>[]) ?? [];
  if (!perfs.length) throw new Error(`AM engine: no result (${loadErrors[0] ?? "dashboard load failed"})`);
  const perf = perfs.reduce((a, b) => (Object.keys(b).length > Object.keys(a).length ? b : a));

  // service type → month → amount, summed over everyone the dashboard attributes revenue to
  const byService = new Map<string, Map<string, number>>();
  for (const rec of Object.values(perf) as { months: Record<string, { serviceDetail?: Map<string, number> }> }[]) {
    for (const [mk, m] of Object.entries(rec.months ?? {})) {
      for (const [st, amt] of m.serviceDetail ?? new Map()) {
        const per = byService.get(st) ?? new Map<string, number>();
        per.set(mk, (per.get(mk) ?? 0) + Number(amt));
        byService.set(st, per);
      }
    }
  }

  type Hooked = { perf: unknown };
  const serviceLines = ((ctx.__svcLines as (Hooked & AmEngineResult["serviceLines"][number])[]) ?? [])
    .filter((l) => l.perf === perf)
    .map(({ st, projKey, projName, mk, amount }) => ({ st, projKey: projKey ?? null, projName: projName ?? null, mk, amount: Number(amount) }));
  const serviceCredits = ((ctx.__svcCredits as (Hooked & AmEngineResult["serviceCredits"][number])[]) ?? [])
    .filter((l) => l.perf === perf)
    .map(({ st, refInv, projKey, mk, amount }) => ({ st, refInv: refInv ?? null, projKey: projKey ?? null, mk, amount: Number(amount) }));

  const actual = new Map<string, Map<string, number>>();
  const media = new Map<string, Map<string, number>>();
  const serviceByPerson = new Map<string, Map<string, Map<string, number>>>();
  for (const [key, rec] of Object.entries(perf) as [string, { months: Record<string, { serviceDetail?: Map<string, number> }> }][]) {
    if (!key.includes("@")) continue;
    serviceByPerson.set(key.toLowerCase(), new Map(Object.entries(rec.months ?? {}).map(([mk, m]) => [mk, new Map([...(m.serviceDetail ?? new Map())].map(([st, a]) => [st, Number(a)]))])));
  }
  for (const [key, rec] of Object.entries(perf)) {
    if (!key.includes("@")) continue; // "name:ไม่ระบุ" etc.
    actual.set(key.toLowerCase(), new Map(Object.entries(rec.months).map(([mk, m]) => [mk, Number(m.actual) || 0])));
    media.set(key.toLowerCase(), new Map(Object.entries(rec.months).map(([mk, m]) => [mk, Number((m as { __media?: number }).__media) || 0])));
  }

  const core = ctx.__core as {
    amOrgMap: Record<string, { rawName?: string; team?: string }>;
    computeGoal: (months: string[], info: unknown) => number;
  };
  const roster = Object.entries(core.amOrgMap ?? {}).map(([email, info]) => ({
    email: email.toLowerCase(),
    name: info?.rawName ?? email,
    team: info?.team ?? null,
    goal: (mk: string) => Number(core.computeGoal([mk], info)) || 0,
  }));
  // ── PPM: per person, per closed month, exactly as the quarter view computes it ──
  type Fig = { perMonth: { mk: string; active: Set<string>; total: number; rate: number | null; provisional?: boolean }[] };
  const cm = ctx.__cm as {
    cmQuarterRecords: (qk: string) => unknown[];
    ppmEntityPeriodFigures: (nicks: string[], recs: unknown[]) => Fig;
    ppmDeptContext: (recs: unknown[]) => { inTeam: Record<string, string[]> };
    cmEntityPeriodFigures: (amKeys: string[], recs: unknown[], personKey?: string) => Fig & { perMonth: { inactive?: Set<string> }[] };
    buildRosterTeams: (months: string[]) => Record<string, string[]>;
    teamLeadKey: (team: string, memberKeys: string[]) => string | null;
    lastCompleteMonthKey: string | null;
  };
  // shared.js: nickEmailMap[lower-cased nickname] = pp-empinfo row with .email
  const nickEmail = (vm.runInContext("typeof nickEmailMap === 'object' ? nickEmailMap : {}", ctx) ?? {}) as Record<string, { email?: string }>;
  const emailOfNick = (n: string) => {
    const e = nickEmail[n.toLowerCase()]?.email;
    return e ? String(e).trim().toLowerCase() : null;
  };
  const ppm: PpmMonth[] = [];
  const last = cm.lastCompleteMonthKey ?? null;
  if (last) {
    const ly = Number(last.slice(0, 4));
    for (const y of [ly - 1, ly]) for (const q of [1, 2, 3, 4]) {
      const recs = cm.cmQuarterRecords(`${y}-Q${q}`);
      const ctxQ = cm.ppmDeptContext(recs);
      for (const [team, nicks] of Object.entries(ctxQ.inTeam)) {
        for (const nick of nicks) {
          const fig = cm.ppmEntityPeriodFigures([nick], recs);
          for (const m of fig.perMonth) {
            if (m.provisional) continue;
            ppm.push({ nick, email: emailOfNick(nick), team, mk: m.mk, active: m.active.size,
              inactive: m.total - m.active.size, rate: typeof m.rate === "number" ? m.rate : null });
          }
        }
      }
    }
  }

  // ── AM Portfolio Retention: per person and per team, per closed month of each quarter ──
  const amRetention: AmEngineResult["amRetention"] = [];
  const amTeams: AmEngineResult["amTeams"] = [];
  if (last) {
    const ly = Number(last.slice(0, 4));
    for (const y of [ly - 1, ly]) for (const q of [1, 2, 3, 4]) {
      const recs = cm.cmQuarterRecords(`${y}-Q${q}`) as { mk: string; am: unknown }[];
      if (!recs.some((r) => r.am)) continue;
      const teams = cm.buildRosterTeams(recs.map((r) => r.mk));
      const row = (fig: Fig) => fig.perMonth.map((m) => ({ provisional: !!m.provisional,
        mk: m.mk, active: m.active.size, inactive: m.total - m.active.size,
        rate: m.total > 0 ? (m.active.size / m.total) * 100 : null,
      }));
      for (const [team, members] of Object.entries(teams)) {
        for (const k of members) {
          for (const m of row(cm.cmEntityPeriodFigures([k], recs, k))) amRetention.push({ email: k.toLowerCase(), ...m });
        }
        const lead = cm.teamLeadKey(team, members);
        for (const m of row(cm.cmEntityPeriodFigures(members, recs))) {
          amTeams.push({ team, lead: lead ? lead.toLowerCase() : null, members: members.map((x) => x.toLowerCase()), ...m });
        }
      }
    }
  }

  return { actual, media, roster, ppm, amRetention, amTeams, lastClosedMonth: last, byService, serviceByPerson, serviceLines, serviceCredits };
}
