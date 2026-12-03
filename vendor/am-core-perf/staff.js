// ══════════════════════════════════════════════════════════════
//  STAFF LOOKUP — one way to turn a name into a pp-empinfo record.
//
//  Every page builds `empEmailMap` (email → { nameEng, nickname, status,
//  team, lastDate, … }) from pp-empinfo and then needs the reverse: Peak
//  prints people as "Firstname (Nick) Lastname" (invoice seller AX,
//  quotation AP, receipt AW, installment "AM Full"), parc-ppm and the
//  installment tab carry a bare nickname. Until 2026-10-30 every page
//  kept its own `nickEmailMap[nick] = row` built in pp-empinfo row
//  order, last row wins — and nicknames are NOT unique: "New" is Tianrat
//  (Account Manager, Active) and two ex-staff, "Boat" is Natthapong (AM)
//  and Sirawit. Whichever row the source happened to list last took the
//  nickname, so a whole AM's receipts could vanish from the commission
//  page when the row order changed (Sheet → Supabase, parity 2026-10-30).
//
//  Rules, in order:
//    1. first name + nickname both match              → that person
//    2. first name matches exactly one person          → that person
//       (HR has no nickname for some staff, and Peak's nickname spelling
//       can differ from HR's: "Natthapong (Boat)" with HR nickname blank)
//    3. nickname matches                               → the best-ranked
//       holder: Active, then Intern/Freelance, then Non-Active
//    4. a bare word that is a unique first name        → that person
//
//  `staffNickMap()` also returns the plain nick → best-holder object the
//  pages still use for bare-nickname lookups, so rule 3 applies there too.
//
//  `staffPaidFor(info, 'YYYY-MM')` is the one place that knows the pay rule:
//  commission for month M is paid with M+1's payroll, and only to people
//  still employed on that payday (pp-empinfo Y "Last Date" from HR).
//
//  Loaded as a classic script before js/shared.js / the page script; it
//  declares only the five `staff*` globals below (no `const EMP` etc.),
//  so it can sit next to pages that declare their own top-level names.
// ══════════════════════════════════════════════════════════════
(function (root) {
  const RANK = { active: 0, intern: 1, freelance: 1 };
  const norm = s => (s == null ? '' : String(s)).trim().toLowerCase();
  const rank = i => { const s = norm(i && i.status); return s in RANK ? RANK[s] : (s ? 2 : 3); };
  const firstOf = i => norm(((i && i.nameEng) || '').split(/\s+/)[0]);
  const best = arr => (arr && arr.length ? arr.slice().sort((a, b) => rank(a) - rank(b))[0] : null);

  let byNick = {}, byFirst = {}, byEmail = {};

  // Index `empEmailMap` and return nick.lower → best holder (the shape the
  // pages' `nickEmailMap` always had), with the email copied onto each entry.
  function staffNickMap(empEmailMap) {
    byNick = {}; byFirst = {}; byEmail = {};
    const top = {};
    for (const [email, info] of Object.entries(empEmailMap || {})) {
      const v = { ...info, email: norm(email) };
      byEmail[v.email] = v;
      const nick = norm(v.nickname), first = firstOf(v);
      if (nick) {
        (byNick[nick] = byNick[nick] || []).push(v);
        if (!top[nick] || rank(v) < rank(top[nick])) top[nick] = v;
      }
      if (first) (byFirst[first] = byFirst[first] || []).push(v);
    }
    return top;
  }

  // raw: email | "First (Nick) Last" | "First (Nick)" | "Nick" | "First"
  // → { email, nameEng, nickname, status, team, lastDate, … } or null
  function staffLookup(raw) {
    const s = (raw == null ? '' : String(raw)).trim();
    if (!s) return null;
    if (s.includes('@')) return byEmail[norm(s)] || null;
    const m = s.match(/^([^\s(]+)\s*\(([^)]+)\)/);
    const first = m ? norm(m[1]) : '';
    const nick  = m ? norm(m[2]) : norm(s);
    const nickC = byNick[nick] || [];
    if (first) {
      const both = nickC.filter(v => firstOf(v) === first);
      if (both.length) return best(both);
      const firstC = byFirst[first] || [];
      if (firstC.length === 1) return firstC[0];
      if (firstC.length > 1) {
        const noNick = firstC.filter(v => !norm(v.nickname));
        if (noNick.length === 1) return noNick[0];
      }
    }
    if (nickC.length) return best(nickC);
    if (!m) { const fc = byFirst[nick] || []; if (fc.length === 1) return fc[0]; }
    return null;
  }

  // '2026-09-30' | '9/30/2026' (Sheet "Last Date", M/D/YYYY) → 'YYYY-MM-DD' or ''
  function staffIsoDate(v) {
    const s = (v == null ? '' : String(v)).trim();
    if (!s) return '';
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    return '';
  }

  // Last day of the month after `monthKey` ('YYYY-MM') → 'YYYY-MM-DD', or ''
  // when monthKey is not a month.
  function staffPayday(monthKey) {
    const m = (monthKey == null ? '' : String(monthKey)).trim().match(/^(\d{4})-(\d{2})$/);
    if (!m) return '';
    const d = new Date(+m[1], +m[2] + 1, 0);           // day 0 of M+2 = last day of M+1
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // Last day of `monthKey` itself ('YYYY-MM') → 'YYYY-MM-DD', or ''.
  function staffMonthEnd(monthKey) {
    const m = (monthKey == null ? '' : String(monthKey)).trim().match(/^(\d{4})-(\d{2})$/);
    if (!m) return '';
    const d = new Date(+m[1], +m[2], 0);               // day 0 of M+1 = last day of M
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // Is this person paid the commission earned in month `monthKey` ('YYYY-MM')?
  // Commission is paid one month in arrears, with the payroll of M+1
  // (staffPayday), to everyone who WORKED THROUGH month M — leaving after
  // the month ends does not forfeit it (Peach, 2026-11-09: "ถ้าทำงานในเดือน
  // นั้นจะยังได้ commission เดือนนั้นอยู่", said of Nattakrit, last day 4 Nov,
  // whose October commission stays payable). This replaces the 2026-10-30
  // reading that required being employed on payday. Someone who leaves
  // part-way through M is not paid for M, which is what HR did for Jakkarin
  // (left 18 Sep, no September commission).
  //   lastDate set (pp-empinfo Y)  → lastDate ≥ last day of M
  //                                  (status ignored: HR keeps a resignation
  //                                  Active until the last day, and a known
  //                                  last day inside M still means no pay)
  //   lastDate blank               → status Active decides
  // e.g. left 31 Aug → August's commission is paid (end of Sep), September's is not;
  //      left 30 Sep → September's is paid; left 18 Sep → September's is not.
  function staffPaidFor(info, monthKey) {
    if (!info) return false;
    const monthEnd = staffMonthEnd(monthKey);
    if (!monthEnd) return false;
    const last = staffIsoDate(info.lastDate);
    if (last) return last >= monthEnd;
    return norm(info.status) === 'active';
  }

  // The display name the commission pages build for a staff row and key
  // their team sets on: "First (Nick)", else the nickname, else the first
  // name, else the Thai name.
  function staffDisplay(info) {
    if (!info) return '';
    const first = ((info.nameEng || '').trim().split(/\s+/)[0]) || '';
    const nick  = (info.nickname || '').trim();
    if (first && nick) return `${first} (${nick})`;
    return nick || first || (info.nameTh || '').trim();
  }

  // raw owner text → the display name of the PERSON it names, '' when nobody
  // matches. Peak prints an owner as "First (Nick)"; when HR has no nickname
  // for that person the staff row's display name is just "First", so a
  // text comparison against the team set fails although it is the same
  // person (Chayaporn (Raemi), Carrier HVAC, 2026-11-05). Look the person
  // up first, then compare.
  function staffCanon(raw) { return staffDisplay(staffLookup(raw)); }

  root.staffNickMap  = staffNickMap;
  root.staffLookup   = staffLookup;
  root.staffDisplay  = staffDisplay;
  root.staffCanon    = staffCanon;
  root.staffPaidFor  = staffPaidFor;
  root.staffPayday   = staffPayday;
  root.staffMonthEnd = staffMonthEnd;
  root.staffIsoDate  = staffIsoDate;
})(typeof window !== 'undefined' ? window : globalThis);
