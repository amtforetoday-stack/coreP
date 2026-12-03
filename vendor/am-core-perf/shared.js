// ══════════════════════════════════════════════════════════════
//  shared.js — constants, globals, fetch helpers, UI helpers
//  NOTE: SHEET_ID is declared in index.html inline script and is a
//        global here. Data is fetched through the Worker gateway
//        (js/gateway.js sheetUrl → worker.js /api/sheet); no API key
//        lives in the browser any more.
// ══════════════════════════════════════════════════════════════

// ══════════════════════════════════════════════════════════════
//  CONFIG
// ══════════════════════════════════════════════════════════════
const RANGE               = 'ac-invoice!A1:BA';          // BA = col 53 — header row 1, data row 2+
                                                        // Was A1:AX, which stopped one column short of
                                                        // AY ผู้ดูแลเพิ่มเติม and AZ เจ้าของ Qo.
const CDC_RANGE           = 'cdc!A1:N';                  // up to col N (Payment Deals)
// ac-pause: the form gained a column, so the sheet is now A:G, not A:E.
// Verified against live data 2026-09-16 (77 data rows, every row 7 cells
// wide): A Timestamp · B Email Address · C Project name · D เดือนที่ Pause
// Project (M/D/YYYY, UNPADDED — "3/1/2026") · E เดือนที่ Project จะกลับมารัน
// (blank in ALL 77 rows) · F reason · G "Approve หรือไม่" (exactly
// 'Approved' ×62 / 'Disapproved' ×15 — no blanks, no variants, no Thai).
// The old A:E range didn't even FETCH the status column, so
// approvedPauseMap came back empty on every load and every
// approved-pause code path below was dead. See PAUSE_COL.
const PAUSE_RANGE         = 'ac-pause!A:G';
const INSTALLMENT_RANGE   = 'ac-invoice-installment!A:N'; // Annual IV split to monthly
const ALIAS_RANGE         = 'ac-alias!A:B';              // Project name aliases: old_name → canonical_name

// ac-pause column indices (0-based, A=0). The three the parser reads
// moved right by one when the form gained its extra column — the old
// code read 1/2/4 (B/C/E), which pointed at Email Address / Project name
// / the always-blank return-month column.
const PAUSE_COL = {
  PROJ:   2,  // C — Project name e.g. "[THFTD] Foretoday"
  MONTH:  3,  // D — เดือนที่ Pause Project, M/D/YYYY (unpadded)
  RETURN: 4,  // E — เดือนที่ Project จะกลับมารัน — BLANK in all 77 live rows
  REASON: 5,  // F — เหตุผลที่ลูกค้าขอ Pause Project
  STATUS: 6,  // G — "Approve หรือไม่" → 'Approved' | 'Disapproved'
};

// cdc column indices (0-based)
const CDC_COL = {
  PROJ_NAME: 4,   // E — Project name e.g. "[THFTD] Foretoday"
  PROJ_TYPE: 12,  // M — Project Type  e.g. "Project based"
  PAYMENT:   13,  // N — Payment Deals e.g. "จ่ายก่อน" / "จ่ายหลัง"
};

// Column indices (0-based, A=0)
const COL = {
  DATE:    2,   // C — วันที่ออก DD/MM/YYYY
  STATUS:  7,   // H — สถานะ
  CUST_ID: 8,   // I — รหัสผู้ติดต่อ
  CUST_NM: 9,   // J — ชื่อลูกค้า
  TAX_ID:  10,  // K — taxID
  DESC:    16,  // Q — คำอธิบาย (extract [THxxx] ProjectName)
  TOTAL:   31,  // AF — ทั้งหมด
  PAYABLE: 33,  // AH — ต้องชำระ
  TAG:     44,  // AS — แท็ก (AM email, fallback)
  SELLER:  49,  // AX — พนักงานขาย e.g. "Koson (Khing)" or "Koson (Khing) Chanklar"
};

// pp-empinfo column indices
const EMP = {
  EMAIL:    9,  // J — work email
  NAME_TH:  1,  // B — ชื่อจริง (ภาษาไทย)
  NAME_ENG: 3,  // D — Name (Eng)
  NICKNAME: 22, // W — Nickname (ย้ายจาก U→W)
  STATUS:   23, // X — Status (Active / Non-Active)
  TEAM:     6,  // G — Team
  LAST_DATE: 24, // Y — Last Date (last working day; from HR on Supabase, 'YYYY-MM-DD')
  START_DATE: 26, // AA — Start Date (HR hire_date on Supabase, 'YYYY-MM-DD')
  // AB..AD exist only when pp-empinfo comes from Supabase (migration 29); a Sheets read has 27 cells and these come back ''
  MANAGER:  27, // AB — Manager Email (work email of the person they report to; HR manager_id)
  LEVEL:    28, // AC — Level (intern / junior / specialist / senior_specialist / supervisor / manager / head / management)
  HR_DEPT:  29, // AD — HR Department as HR spells it (G is the Sheet-team alias of it)
};

// ac-service column indices (0-based)
const SRV = {
  NAME:    0,   // A — ชื่อบริการ
  CODE:    1,   // B — รหัส service (map กับ ac-receipts col M)
  RATE_AM: 18,  // S — AM rate % (เช่น "3%", "0%") ไม่มี tier A/B/C
  TYPE:    20,  // U — Service Type (เช่น "Media", "Social", "Outsource", "Promotion") — ใช้กรอง service-fee ใน AM Core Perf
};

// AM Commission tier rates (legacy — ไม่ใช้แล้ว แต่เก็บไว้ไม่ให้ ReferenceError)
const COMMISSION_RATES = { A: 0.03, B: 0.01, C: 0.00 };

const PIE_COLORS = [
  '#ff582d','#fe6d00','#ffab24','#2980b9','#8e44ad',
  '#27ae60','#e67e22','#16a085','#c0392b','#1a5276',
  '#7d6608','#117864','#4a235a','#1b4f72',
];

const MONTH_NAMES_TH = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.',
                        'ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];

// ══════════════════════════════════════════════════════════════
//  STATE
// ══════════════════════════════════════════════════════════════
let rawRows          = [];   // raw rows from ac-invoice (excluding header)
let empEmailMap      = {};   // email → { nameTh, nameEng, nickname, status } from pp-empinfo
let nickEmailMap     = {};   // nickname.toLowerCase() → { email, ...empInfo } — for seller→email lookup
let projectBasedSet  = new Set(); // project codes e.g. "[THXXX]" that are "Project based" → exclude from Churn
let projPaymentMap   = {};        // project codes e.g. "[THXXX]" → payment deal string ("จ่ายก่อน" / "จ่ายหลัง")
let cdcNormToCanonical = {};      // normalize(cdc_name) → canonical projKey — ใช้ resolve projKey จาก invoice → cdc
let approvedPauseMap = {};        // projKey → Set<monthKey> — approved pauses from ac-pause
let amStatusFilter   = 'active';  // 'active' | 'non-active' | 'all'  — filter for AM Performance & Personal Dashboard
let currentAmMap           = null; // latest rangeAmMap (preserved for re-render when filter changes)
let currentRangeProjLastMk = {};   // projKey → churn month, from last updateChartsForRange call
let currentRangePausedProjs        = new Set(); // ALL Pause (Approved + ไม่มี IV) from last updateChartsForRange
let currentRangePauseApprovedProjs = new Set(); // Pause (Approved) only
let currentRangePauseNoIVProjs     = new Set(); // Pause (ไม่มี IV) only — gap months where future IV exists
let currentRangeActiveProjs        = new Set(); // Active projects from last updateChartsForRange
let currentRangeChurnProjs         = new Set(); // Churn projects from last updateChartsForRange
let currentRangePauseChurnProjs    = new Set(); // subset of Churn: came from Pause→Churn path
let currentEffectiveFrom   = '';
let currentEffectiveTo     = '';
let processedData = null; // computed analytics
let lineChart     = null;
let barChart      = null;
let pieInvoiceChart = null;
let pieReceiveChart = null;
let pieGrowthChart  = null;
let currentLinePeriod = 6;
let filterFrom    = null; // YYYY-MM string or null
let filterTo      = null;
let roleTeamCategoryMap  = {}; // email → Team Category (col H of role-website)
let currentTeamFilter    = null; // null = ทั้งหมด
let installmentInvoices  = []; // synthetic monthly IV entries from ac-invoice-installment
let projAliasMap         = {}; // old_name → canonical_name from ac-alias sheet
let monthlyExpandedInvoices  = []; // extra monthly presence entries from ac-invoice "เดือน" rows (months 2-N)
let expandedProjDurationMap  = {}; // projKey → N months (for badge display)

// ══════════════════════════════════════════════════════════════
//  UI HELPERS
// ══════════════════════════════════════════════════════════════
function showLoading(show) {
  document.getElementById('loadingOverlay').classList.toggle('hidden', !show);
}

function showError(msg) {
  document.getElementById('errorMsg').textContent = msg;
  document.getElementById('errorBanner').classList.remove('hidden');
}

function hideError() {
  document.getElementById('errorBanner').classList.add('hidden');
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function upArrow() {
  return `<svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M3.293 9.707a1 1 0 010-1.414l6-6a1 1 0 011.414 0l6 6a1 1 0 01-1.414 1.414L11 5.414V17a1 1 0 11-2 0V5.414L4.707 9.707a1 1 0 01-1.414 0z" clip-rule="evenodd"/></svg>`;
}

function downArrow() {
  return `<svg width="12" height="12" viewBox="0 0 20 20" fill="currentColor"><path fill-rule="evenodd" d="M16.707 10.293a1 1 0 010 1.414l-6 6a1 1 0 01-1.414 0l-6-6a1 1 0 111.414-1.414L9 14.586V3a1 1 0 012 0v11.586l4.293-4.293a1 1 0 011.414 0z" clip-rule="evenodd"/></svg>`;
}

// ══════════════════════════════════════════════════════════════
//  INSTALLMENT HELPERS
// ══════════════════════════════════════════════════════════════
const EN_MONTHS = {
  'january':'01','february':'02','march':'03','april':'04',
  'may':'05','june':'06','july':'07','august':'08',
  'september':'09','october':'10','november':'11','december':'12'
};

function parseEnglishMonth(str) {
  const parts = (str || '').trim().split(/\s+/);
  if (parts.length !== 2) return null;
  const mm = EN_MONTHS[parts[0].toLowerCase()];
  const yyyy = parts[1];
  if (!mm || yyyy.length !== 4) return null;
  return `${yyyy}-${mm}`;
}

// Parse ac-invoice-installment response → populate installmentInvoices global
// Col D(3)=projName, E(4)=AMnick, F(5)=Month, K(10)=value/mo, N(13)=status
async function parseInstallmentSheet(instResp) {
  installmentInvoices = [];
  if (!instResp.ok) return;
  const instJson = await instResp.json();
  const instRows = (instJson.values || []).slice(1);
  for (const row of instRows) {
    const status = (row[13] || '').trim();
    if (status !== 'รับชำระแล้ว') continue;
    const projRaw  = (row[2] || '').trim(); // Column C: "[THNPS] Airdog SEO"
    const monthRaw = (row[5] || '').trim();
    const amNick  = (row[4] || '').trim();
    const total   = parseNum(row[10] || '0');
    if (!projRaw || !monthRaw) continue;
    const mk = parseEnglishMonth(monthRaw);
    if (!mk) continue;
    const projKey = resolveCanonical(projRaw) || projRaw;
    const amInfo   = nickEmailMap[amNick.toLowerCase()];
    const amEmail  = amInfo?.email || null;
    // ใช้ buildAMName เพื่อให้ได้ "Firstname (Nickname)" เหมือน invoice ปกติ
    const amName   = buildAMName('', amEmail || '');
    installmentInvoices.push({
      date:          mk + '-01',
      monthKey:      mk,
      status:        'รับชำระแล้ว',
      amEmail,
      amName,
      proj:          { key: projKey, label: projRaw },
      projKey,
      total,
      payable:       0,
      isReceived:    true,
      isOutstanding: false,
      isInstallment: true,
    });
  }
  console.log(`[Dashboard] Installment IVs: ${installmentInvoices.length}`);
}

// Build monthly presence entries from rawRows where col S = "เดือน" and col R >= 2
// Month 1 stays as normal invoice entry; months 2-N are synthetic entries (total=0)
// so the project appears Active for N months without double-counting revenue.
function buildMonthlyExpandedInvoices() {
  monthlyExpandedInvoices = [];
  expandedProjDurationMap = {};

  // Pre-pass: collect per-invoice metadata (same pattern as processAndRender pre-pass)
  const invDescMap   = {};
  const invSellerMap = {};
  const invEmailMap  = {};
  const invStartMap  = {};
  const invStatusMap = {};
  for (const row of rawRows) {
    const invNo     = (row[1] || '').trim();
    if (!invNo) continue;
    const tagRaw    = getCell(row, COL.TAG).trim();
    const sellerRaw = getCell(row, COL.SELLER).trim();
    const desc      = getCell(row, COL.DESC).trim();
    const status    = getCell(row, COL.STATUS);
    if (tagRaw.includes('@') && !invEmailMap[invNo])  invEmailMap[invNo]  = tagRaw.toLowerCase();
    if (sellerRaw && !invSellerMap[invNo])             invSellerMap[invNo] = sellerRaw;
    if (desc && !invDescMap[invNo])                    invDescMap[invNo]   = desc;
    if (!invStatusMap[invNo])                          invStatusMap[invNo] = status;
    if (!invStartMap[invNo] && desc) {
      const sd = parseDescDate(desc);
      if (sd) invStartMap[invNo] = sd;
    }
  }

  // Second pass: find rows with col S = "เดือน" and expand
  const processed = new Set();
  for (const row of rawRows) {
    const invNo = (row[1] || '').trim();
    if (!invNo || processed.has(invNo)) continue;
    const status = getCell(row, COL.STATUS);
    if (status === 'ร่าง') continue;

    const qty  = parseNum(row[17] || '');   // col R (0-based)
    const unit = (row[18] || '').trim();    // col S (0-based)
    if (!(qty >= 2 && unit === 'เดือน')) continue;
    processed.add(invNo);

    const N         = Math.round(qty);
    const sellerRaw = invSellerMap[invNo] || '';
    const tagRaw    = invEmailMap[invNo]  || '';
    const desc      = invDescMap[invNo]   || '';
    const dateStr   = getCell(row, COL.DATE);
    const issueDate = parseDate(dateStr);
    const startDate = invStartMap[invNo] || issueDate;
    if (!startDate) continue;

    const amName  = buildAMName(sellerRaw, tagRaw);
    const amEmail = buildAMEmail(sellerRaw, tagRaw);
    const proj    = extractProject(desc);
    if (!proj) continue;
    const projKey = resolveCanonical(proj.key) || proj.key;

    // Store duration for badge display
    expandedProjDurationMap[projKey] = N;

    // Create entries for months 2..N (month 1 already exists in rawRows)
    for (let i = 1; i < N; i++) {
      const moDate = new Date(Date.UTC(
        startDate.getUTCFullYear(),
        startDate.getUTCMonth() + i,
        1
      ));
      monthlyExpandedInvoices.push({
        date:          moDate,
        monthKey:      monthKey(moDate),
        status:        invStatusMap[invNo] || status,
        amEmail,
        amName,
        proj,
        projKey,
        total:         0,
        payable:       0,
        isReceived:    (invStatusMap[invNo] || status) === 'รับชำระแล้ว',
        isOutstanding: false,
        isMonthlyExpanded: true,
      });
    }
  }
  console.log(`[Dashboard] Monthly expanded entries (months 2-N): ${monthlyExpandedInvoices.length}`);
}

// ══════════════════════════════════════════════════════════════
//  REFERENCE-SHEET PARSERS (cdc / ac-alias / ac-pause)
//
//  Extracted out of fetchSheetData()'s body so the AM Core Perf page
//  — which does NOT call fetchSheetData() (it runs its own narrower
//  parallel fetch, see loadAmCorePerf) — can populate the EXACT same
//  globals from the EXACT same parsing code. These three sheets decide
//  Pause/Churn classification (approvedPauseMap, projectBasedSet,
//  projPaymentMap, projAliasMap + cdcNormToCanonical for
//  resolveCanonical), so a second, hand-rolled copy of this parsing on
//  the other page is precisely the kind of divergence that turns into a
//  reporting bug. One parser, two callers.
//
//  CALL ORDER MATTERS and is the caller's responsibility:
//  cdc → alias → pause. parsePauseValues() resolves project names
//  through resolveCanonical(), which reads projAliasMap (alias) and
//  cdcNormToCanonical/projPaymentMap/projectBasedSet (cdc).
// ══════════════════════════════════════════════════════════════

// cdc → projectBasedSet + projPaymentMap + cdcNormToCanonical
function parseCdcValues(values) {
  projectBasedSet    = new Set();
  projPaymentMap     = {};
  cdcNormToCanonical = {};
  const rows = (values || []).slice(1); // skip header row
  for (const row of rows) {
    const projName = (row[CDC_COL.PROJ_NAME] || '').trim();
    const projType = (row[CDC_COL.PROJ_TYPE] || '').trim().toLowerCase();
    const payment  = (row[CDC_COL.PAYMENT]   || '').trim();
    if (!projName) continue;
    // ใช้ชื่อเต็ม e.g. "[THAAA] Urban Studio" เป็น key เพราะ code เดียวอาจมีหลาย project
    if (projType === 'project based') projectBasedSet.add(projName);
    if (payment) projPaymentMap[projName] = payment;
    // Build normalize lookup: lowercase+collapse-spaces → canonical projKey
    cdcNormToCanonical[projName.toLowerCase().replace(/\s+/g, ' ')] = projName;
  }
}

// ac-alias → projAliasMap (old_name → canonical_name)
function parseAliasValues(values) {
  projAliasMap = {};
  const rows = (values || []).slice(1); // skip header
  for (const row of rows) {
    const oldName = (row[0] || '').trim();
    const newName = (row[1] || '').trim();
    if (oldName && newName) projAliasMap[oldName] = newName;
  }
}

// ac-pause → approvedPauseMap (canonical projKey → Set<'YYYY-MM'>)
//
// Column mapping is PAUSE_COL (C/D/G) — see that constant for the live
// verification of the sheet's current shape. The status test stays an
// exact-equality check against 'Approved': live column G holds only
// 'Approved' (62) and 'Disapproved' (15), with no blanks, no casing
// variants and no Thai, so exact equality is both correct and the
// strictest reading — a future unrecognised value fails closed (not
// approved) rather than silently counting as an approved pause.
//
// Column D is M/D/YYYY with an UNPADDED month ("3/1/2026", not
// "03/01/2026"). The split('/') + padStart(2,'0') below already handles
// that correctly — verified against the live values rather than
// rewritten. The 2-digit-year branch is likewise kept: no live row uses
// it today, but it costs nothing and the column is free-typed.
function parsePauseValues(values) {
  approvedPauseMap = {};
  const parseMDY = raw => {
    const parts = (raw || '').trim().split('/');
    if (parts.length < 3) return null;
    const mm   = parts[0].padStart(2, '0');
    const yyyy = parts[2].length === 4 ? parts[2] : '20' + parts[2];
    return `${yyyy}-${mm}`;
  };
  const rows = (values || []).slice(1); // skip header
  for (const row of rows) {
    const projRaw   = (row[PAUSE_COL.PROJ]   || '').trim();
    const monthRaw  = (row[PAUSE_COL.MONTH]  || '').trim();
    const returnRaw = (row[PAUSE_COL.RETURN] || '').trim();
    const status    = (row[PAUSE_COL.STATUS] || '').trim();
    if (!projRaw || !monthRaw || status !== 'Approved') continue;
    const canonicalKey = resolveCanonical(projRaw) || projRaw;
    const startMk = parseMDY(monthRaw);
    if (!startMk) continue;
    const endMk = parseMDY(returnRaw) || startMk; // ถ้าไม่มีเดือนสิ้นสุด ใช้เดือนเริ่มต้นเลย
    if (!approvedPauseMap[canonicalKey]) approvedPauseMap[canonicalKey] = new Set();
    // เพิ่มทุกเดือนระหว่าง start–end
    let mk = startMk;
    while (mk <= endMk) {
      approvedPauseMap[canonicalKey].add(mk);
      const [y, m] = mk.split('-').map(Number);
      const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
      mk = next;
    }
  }
}

// ══════════════════════════════════════════════════════════════
//  FETCH
// ══════════════════════════════════════════════════════════════
async function fetchSheetData() {
  showLoading(true);
  hideError();
  try {
    // Fetch ac-invoice + pp-empinfo + cdc + ac-pause + role-website + ac-alias in parallel
    const [invResp, empResp, cdcResp, pauseResp, roleResp, instResp, aliasResp] = await Promise.all([
      fetch(sheetUrl(RANGE)),
      fetch(sheetUrl('pp-empinfo!A1:AA500')),
      fetch(sheetUrl(CDC_RANGE)),
      fetch(sheetUrl(PAUSE_RANGE)),
      fetch(sheetUrl('role-website!A:H')),
      fetch(sheetUrl(INSTALLMENT_RANGE)),
      fetch(sheetUrl(ALIAS_RANGE))
    ]);

    if (!invResp.ok) {
      const body = await invResp.json().catch(() => ({}));
      throw new Error((body.error && body.error.message) || `HTTP ${invResp.status}`);
    }

    // Build email → name map from pp-empinfo
    if (empResp.ok) {
      const empJson = await empResp.json();
      const empRows = (empJson.values || []).slice(1); // skip header row
      empEmailMap = {};
      for (const row of empRows) {
        const email = (row[EMP.EMAIL] || '').trim().toLowerCase();
        if (email && email.includes('@')) {
          empEmailMap[email] = {
            nameTh:   (row[EMP.NAME_TH]  || '').trim(),
            nameEng:  (row[EMP.NAME_ENG] || '').trim(),
            nickname: (row[EMP.NICKNAME] || '').trim(),
            status:   (row[EMP.STATUS]   || '').trim(),
            team:     (row[EMP.TEAM]     || '').trim(),
            lastDate: (row[EMP.LAST_DATE] || '').trim(),
          };
        }
      }
    }

    // Reverse map: nickname.toLowerCase() → best holder (js/staff.js — nicknames
    // are not unique; Active wins, and full "First (Nick)" strings go through staffLookup)
    nickEmailMap = staffNickMap(empEmailMap);

    // Build lookup maps from cdc sheet (Project Type + Payment Deals)
    parseCdcValues(cdcResp.ok ? (await cdcResp.json()).values : []);
    console.log(`[Dashboard] Project based: ${projectBasedSet.size}`, [...projectBasedSet]);
    console.log(`[Dashboard] Payment map:`, projPaymentMap);

    // Build alias map from ac-alias (old_name → canonical_name) — must be before pause parse
    parseAliasValues(aliasResp.ok ? (await aliasResp.json()).values : []);
    console.log(`[Dashboard] Alias map (${Object.keys(projAliasMap).length} entries):`, projAliasMap);

    // Parse pause data from ac-pause — see parsePauseValues / PAUSE_COL.
    // approvedPauseMap keyed by canonical projKey (from cdc) so it matches invoice projKey exactly.
    parsePauseValues(pauseResp.ok ? (await pauseResp.json()).values : []);
    console.log(`[Dashboard] Pause map (${Object.keys(approvedPauseMap).length} projects):`, approvedPauseMap);

    // Build email → Team Category map from role-website (col C=email, col H=teamCategory)
    roleTeamCategoryMap = {};
    if (roleResp.ok) {
      const roleJson = await roleResp.json();
      const roleRows = (roleJson.values || []).slice(1);
      for (const row of roleRows) {
        const email   = (row[2] || '').trim().toLowerCase();
        const teamCat = (row[7] || '').trim();
        if (email && teamCat) roleTeamCategoryMap[email] = teamCat;
      }
      console.log('[Dashboard] Team categories:', [...new Set(Object.values(roleTeamCategoryMap))]);
    }

    // Parse installment sheet (needs nickEmailMap ready)
    await parseInstallmentSheet(instResp);

    // Parse invoice data (row 0 = header, skip it)
    const invJson = await invResp.json();
    rawRows = (invJson.values || []).slice(1);
    buildMonthlyExpandedInvoices();
    processAndRender();
  } catch (err) {
    showError('ไม่สามารถโหลดข้อมูลได้: ' + err.message);
  } finally {
    showLoading(false);
  }
}

function retryFetch() { fetchSheetData(); }

// ── Team Category Filter ───────────────────────────────────────
function renderTeamFilter() {
  const container = document.getElementById('team-filter-bar');
  const pane      = document.getElementById('team-pills');
  if (!container || !pane) return;

  const categories = ['Ecommerce', 'Lead Gen'];

  pane.innerHTML = '';

  const allBtn = document.createElement('button');
  allBtn.className = 'period-pill' + (currentTeamFilter === null ? ' active' : '');
  allBtn.textContent = 'ทั้งหมด';
  allBtn.onclick = () => setTeamFilter(null, allBtn);
  pane.appendChild(allBtn);

  categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'period-pill' + (currentTeamFilter === cat ? ' active' : '');
    btn.textContent = cat;
    btn.onclick = () => setTeamFilter(cat, btn);
    pane.appendChild(btn);
  });

  container.style.display = '';
}

function setTeamFilter(category, clickedBtn) {
  currentTeamFilter = category;
  document.querySelectorAll('#team-pills .period-pill').forEach(b => b.classList.remove('active'));
  if (clickedBtn) clickedBtn.classList.add('active');
  if (typeof refreshForTeamFilter === 'function') refreshForTeamFilter();
}

// Resolve projKey (from invoice description) → canonical cdc name
// ลอง exact match ก่อน ถ้าไม่เจอให้ normalize (lowercase+trim) แล้ว lookup จาก cdcNormToCanonical
function resolveCanonical(projKey) {
  if (!projKey) return projKey;
  // 0. alias map — เปลี่ยนชื่อบริษัท/โปรเจกต์ → canonical name
  const aliased = projAliasMap[projKey];
  if (aliased) return resolveCanonical(aliased); // recursive เผื่อ rename หลายครั้ง
  // 1. exact match — ถูกต้องอยู่แล้ว
  if (projPaymentMap[projKey] !== undefined || projectBasedSet.has(projKey)) return projKey;
  // 2. normalize match — รองรับ capitalization/spacing ต่าง
  const norm = projKey.toLowerCase().replace(/\s+/g, ' ');
  return cdcNormToCanonical[norm] || projKey;
}

// Returns true if the projKey (full name e.g. "[THAAA] Urban Studio") is "Project based"
// ใช้ชื่อเต็มเป็น key เพื่อแยก project ที่ใช้ code เดียวกันได้
function isProjectBased(projKey) {
  return projectBasedSet.has(resolveCanonical(projKey) || '');
}

// Returns true if the project's Payment Deal is "จ่ายหลัง"
function isPayAfter(projKey) {
  return (projPaymentMap[resolveCanonical(projKey) || ''] || '').includes('จ่ายหลัง');
}

// Returns the payment deal string for a projKey (used in project list rendering)
function getPayment(projKey) {
  return projPaymentMap[resolveCanonical(projKey) || ''] || '';
}

// Filter amMap entries by amStatusFilter ('active' | 'non-active' | 'all')
// Returns sorted [ [amName, amData], ... ]
function getFilteredAmEntries(amMap) {
  return Object.entries(amMap)
    .sort((a, b) => b[1].invoice - a[1].invoice)
    .filter(([amName, am]) => {
      if (amName === 'ไม่ระบุ') return false;
      let emp = am.email ? empEmailMap[am.email.toLowerCase()] : null;
      if (!emp) {
        const nd = staffLookup(amName);   // "First (Nick)" → first name + nickname (js/staff.js)
        if (nd) emp = nd;
      }
      if (emp && emp.team && emp.team !== 'Account Manager') return false;
      if (amStatusFilter === 'all') return true;
      const isActive = emp ? emp.status.toLowerCase() === 'active' : true;
      return amStatusFilter === 'active' ? isActive : !isActive;
    });
}

// Switch AM status filter and re-render affected sections
function setAMFilter(value) {
  amStatusFilter = value;
  // Sync all .am-flt buttons (two groups: AM Performance + Personal Dashboard)
  document.querySelectorAll('.am-flt').forEach(b => {
    b.classList.toggle('active', b.dataset.filter === value);
  });
  if (processedData && currentAmMap) {
    renderAMPerformance(currentAmMap);
    renderPersonalDashboard(currentAmMap);
  }
}

// ══════════════════════════════════════════════════════════════
//  PARSE HELPERS
// ══════════════════════════════════════════════════════════════
function getCell(row, idx) {
  return (row[idx] || '').toString().trim();
}

// Parse DD/MM/YYYY → Date object (midnight UTC)
function parseDate(str) {
  if (!str) return null;
  // Handle YYYY-MM-DD (ISO format used in newer entries)
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const [y, m, d] = str.split('-').map(Number);
    if (!y || !m) return null;
    return new Date(Date.UTC(y, m - 1, d || 1));
  }
  // Handle DD/MM/YYYY
  const parts = str.split('/');
  if (parts.length !== 3) return null;
  const [d, m, y] = parts.map(Number);
  if (!d || !m || !y) return null;
  return new Date(Date.UTC(y, m - 1, d));
}

// Parse "Start: MM/DD/YYYY" or "Start: MM/DD/YY" from description text
function parseDescDate(descText) {
  if (!descText) return null;
  const m = descText.match(/Start:\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})/i);
  if (!m) return null;
  const mo = parseInt(m[1], 10);
  const dy = parseInt(m[2], 10);
  let yr  = parseInt(m[3], 10);
  if (yr < 100) yr += 2000; // 2-digit year → 20xx
  if (!mo || !yr) return null;
  const safeDay = Math.min(dy || 1, new Date(yr, mo, 0).getDate());
  return new Date(Date.UTC(yr, mo - 1, safeDay));
}

// Return "YYYY-MM" key from Date
function monthKey(date) {
  if (!date) return '';
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2,'0')}`;
}

// Format YYYY-MM → "พ.ค. 25" style
function formatMonthTH(ym) {
  if (!ym) return '';
  const [y, m] = ym.split('-').map(Number);
  return MONTH_NAMES_TH[m - 1] + String(y).slice(2);
}

// Extract [THxxx] ProjectName from description
// e.g. "Project name: [THALT] A-listic Clinic\nStart: ..." → "[THALT] A-listic Clinic"
function extractProject(desc) {
  if (!desc) return null;
  // Primary: bracket ครบ เช่น [THWRU] หมอวรัญญ
  let m = desc.match(/\[([A-Z][A-Z\d]{1,7})\]\s*([^\n\r]+)/m);
  // Fallback: ขาด [ เช่น "Project name: THWRU] หมอวรัญญ" (data entry error)
  if (!m) {
    m = desc.match(/Project\s+name:\s*([A-Z][A-Z\d]{1,7})\]\s*([^\n\r]+)/im);
  }
  if (m) {
    const code = m[1].trim();
    const name = m[2].trim();
    const key  = `[${code}] ${name}`;
    return { code, name, key };
  }
  return null;   // no project code found → row will use invoice fallback
}

// Extract AM short name from email like "chanon.s@foretoday.co.th"
function extractAMName(email) {
  if (!email) return email || 'Unknown';
  const local = email.split('@')[0] || email;
  // capitalise first part before dot
  const parts = local.split('.');
  const first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
  return first + (parts[1] ? ` ${parts[1].charAt(0).toUpperCase()}.` : '');
}

// ── AM Name resolution (3-condition logic) ──────────────────────
// sellerStr = column AX (พนักงานขาย), emailStr = column AS (แท็ก)
//
// 1. AX มี (Nickname) pattern → ใช้ "Firstname (Nickname)"
//    e.g. "Koson (Khing) Chanklar" → "Koson (Khing)"
//    e.g. "Koson (Khing)"          → "Koson (Khing)"
// 2. AX ว่าง หรือไม่มี (...) → fallback email AS → pp-empinfo → "Firstname (Nickname)"
// 3. ไม่เจอทั้งคู่ → "ไม่ระบุ"
function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

function buildAMName(sellerStr, emailStr) {
  if (sellerStr) {
    const m = sellerStr.match(/^(.*?\([^)]+\))/);
    if (m) return capFirst(m[1].trim()); // ตัด lastname ทิ้ง เหลือ "Firstname (Nickname)"
  }
  // Fallback: email → pp-empinfo (the seller cell itself when it is an
  // email, else the AS tag — same order as buildAMEmail)
  const sellerEmail = (sellerStr || '').trim().toLowerCase();
  const email = sellerEmail.includes('@') ? sellerEmail : (emailStr || '').toLowerCase().trim();
  const emp = email && email.includes('@') ? empEmailMap[email] : null;
  if (emp) {
    const firstname = capFirst(emp.nameEng ? emp.nameEng.split(' ')[0] : '');
    const nick = emp.nickname || '';
    if (firstname && nick) return `${firstname} (${nick})`;
    if (nick) return nick;
    if (firstname) return firstname;
  }
  return 'ไม่ระบุ';
}

// หา email สำหรับ active/non-active filter
// ถ้าดึงชื่อจาก AX → ใช้ nickname ใน () lookup nickEmailMap
// ถ้า fallback email → ใช้ email ตรงๆ
// Order: the seller resolved through pp-empinfo (js/staff.js: "First (Nick)
// Last", a bare name, or an email) → the seller string itself when it is an
// email the staff list does not know → the AS tag email → null.
// Until 2026-11-02 a seller WITH a nickname that pp-empinfo could not resolve
// returned null without trying the tag: harmless while pp-empinfo was the
// Sheet (every past AM is still listed there), but pp-empinfo from HR on
// Supabase has no row for AMs who left before HR existed (Manocha, …), so on
// AM Core Perf every invoice they sold fell to 'ไม่ระบุ' and out of the AM
// team's Account Status (Q3 2026: 46 accounts instead of 101). The tag on
// those invoices is the same person's email, which AM_ROSTER keys by email.
function buildAMEmail(sellerStr, emailStr) {
  const s = (sellerStr || '').trim();
  if (s) {
    const emp = staffLookup(s);
    if (emp) return emp.email;
    if (s.includes('@')) return s.toLowerCase();
  }
  const email = (emailStr || '').toLowerCase().trim();
  return email && email.includes('@') ? email : null;
}

// Parse number (handle commas / empty)
function parseNum(str) {
  if (!str) return 0;
  return parseFloat(str.replace(/,/g, '')) || 0;
}

// Format baht abbreviation
// Drop a fixed-decimal string's trailing zeros (and a bare trailing
// dot) so "1.17" stays "1.17" but "1.00" reads "1" and "780.0" reads
// "780". Guarded on the presence of a '.' so an integer-looking string
// like "100" is never mangled to "1".
function trimTrailingZeros(s) {
  if (s.indexOf('.') < 0) return s;
  return s.replace(/0+$/, '').replace(/\.$/, '');
}

// Abbreviated baht. Precision raised (Peach, 2026-09-12): the old
// 1-decimal millions rendered ฿1,170,000 as "฿1.2M", which reads as
// wrong and — worse — collapsed genuinely different goals into the
// same label (1,170,000 and 1,230,000 both became "฿1.2M"). Millions
// now carry 2 decimals (฿1.17M / ฿2.73M / ฿4.68M) and thousands 1
// (฿45.7K), i.e. ~3 significant digits at every scale, with trailing
// zeros trimmed so a round figure stays short ("฿5M", not "฿5.00M").
// Negative and sub-1,000 values keep their previous whole-baht form.
// Full-precision output is a SEPARATE function (formatBahtFull) and is
// untouched.
function formatBaht(val) {
  const v = val || 0;
  if (v >= 1_000_000) return '฿' + trimTrailingZeros((v / 1_000_000).toFixed(2)) + 'M';
  if (v >= 1_000)     return '฿' + trimTrailingZeros((v / 1_000).toFixed(1)) + 'K';
  return '฿' + v.toFixed(0);
}

// Format baht full precision, no abbreviation (e.g. ฿10,000.00)
function formatBahtFull(val) {
  return '฿' + (val || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ══════════════════════════════════════════════════════════════
//  PROJECT STATUS CLASSIFIER — Active / Pause / Churn
//
//  EXTRACTED VERBATIM (2026-09-16) out of churn.js's
//  updateChartsForRange() so the AM Core Perf page's new "Completed
//  Month" panel and the AM Dashboard's hero chips are computed by the
//  SAME code rather than two look-alike implementations. A divergence
//  between the two pages' churn definitions would be a reporting bug —
//  two numbers for the same question — so this is shared, not ported.
//  churn.js is now a thin caller; it kept nothing of this logic.
//
//  PURE except for two read-only globals it deliberately still reads:
//  the isPayAfter() / isProjectBased() predicates (which read
//  projPaymentMap / projectBasedSet). Callers must have populated those
//  first — on the AM Dashboard via fetchSheetData(), on AM Core Perf via
//  the parseCdc/Alias/PauseValues() calls in loadAmCorePerf().
//
//  The approved-pause map is NOT read off the global any more: it is an
//  explicit PARAMETER, because the two callers deliberately pass
//  different maps. See the `pauseMap` argument below and the comments at
//  both call sites (churn.js's updateChartsForRange,
//  am-core-perf.js's computeCompletedMonthStatus).
//
//  ARGUMENTS
//    invoices      [{ projKey, monthKey }, ...] — only these two fields
//                  are read; callers pass their own richer invoice
//                  objects and that's fine. projKey MUST already be
//                  canonical (resolveCanonical'd) or it won't match
//                  the pause map.
//    allMonths     sorted 'YYYY-MM' list the range is intersected with.
//    effFrom/effTo inclusive 'YYYY-MM' range bounds.
//    pauseMap      projKey → Set<'YYYY-MM'> of APPROVED pause months —
//                  normally the approvedPauseMap global, but passed in
//                  explicitly so a caller can opt OUT of approved-pause
//                  handling entirely by passing {}. An empty map makes
//                  every approved-pause branch below a no-op, which is
//                  exactly the behaviour the AM Dashboard shipped with
//                  for its whole life (the ac-pause column mapping was
//                  broken, so the global was empty on every load).
//                  REQUIRED at both call sites; the {} default exists
//                  only so a missing argument fails CLOSED (frozen
//                  behaviour) instead of throwing.
//    opts          { invoiceOverrulesPause } — see the Active-vs-Pause
//                  resolution block far below. Default false = the
//                  historical "latest status in the range wins"
//                  tie-break. Only AM Core Perf's single-month
//                  Completed Month panel passes true.
//
//  RETURNS { active, approvedPause, pauseNoIV, pause, churn,
//            pauseChurn, churnAtMonth } — Sets (+ one projKey→monthKey
//            object). `pause` is the merged Approved + ไม่มี IV set,
//            which is what the hero's Pause chip and the retention
//            denominator use.
// ══════════════════════════════════════════════════════════════

// ── END-OF-PAUSE CHURN PATH — DELIBERATELY DISABLED ──────────────
//
// (a) WHAT IT DOES. When on, the block guarded by this flag groups each
//     project's APPROVED pause months into consecutive clusters and
//     flags a Churn at the LAST month of a cluster when no invoice ever
//     returns after it — i.e. "the client paused and never came back",
//     dated to the final pause month rather than to the last invoice.
//
// (b) WHY IT IS OFF. Until the 2026-09-16 ac-pause column-mapping fix
//     (see PAUSE_RANGE / PAUSE_COL) approvedPauseMap was empty on every
//     single load, so this path had never once executed in production —
//     the mapping fix makes it reachable for the FIRST time, and it
//     immediately flags 26 projects as churned. Peach's call: ship the
//     mapping fix ALONE and review those 26 separately, so the flag
//     keeps the code in place and switched off rather than deleting it.
//     Two concrete reasons the 26 are not trustworthy as-is:
//       · It fires on projects that have ZERO invoices, ever — the live
//         example is `[THAAA] SayOhh x shopee`, which has an approved
//         pause and no invoice history at all, so "no invoice returned
//         after the pause" is vacuously true and it churns a project
//         that was never active to begin with.
//       · Column E (เดือนที่ Project จะกลับมารัน, the stated return
//         month) is BLANK in all 77 live rows, so the pause window
//         isn't stated anywhere — this code infers it from consecutive
//         column-D entries instead. One AM filing two adjacent months
//         and one filing a single month produce different cluster
//         shapes for the same real-world pause.
//
// (c) BEFORE ENABLING: the 26 flagged projects need review (at minimum,
//     excluding never-invoiced projects and deciding how a blank
//     column E should bound a pause). Flip to true only after that.
const ENABLE_PAUSE_CLUSTER_CHURN = false;

function classifyProjectStatuses(invoices, allMonths, effectiveFrom, effectiveTo,
                                 pauseMap = {}, opts = {}) {
  // Every approved-pause branch below reads THIS, never the global — see
  // the `pauseMap` argument note in the header. churn.js passes {} on
  // purpose (frozen AM Dashboard); am-core-perf.js passes the real map.
  const pauses = pauseMap || {};
  const invoiceOverrulesPause = !!opts.invoiceOverrulesPause;

  // ── Calendar month arithmetic helper ─────────────────────────────
  const shiftMonth = (mk, n) => {
    const [y, m] = mk.split('-').map(Number);
    const dt = new Date(y, m - 1 + n, 1);
    return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}`;
  };

  // ── Build per-project and per-month IV lookup maps ────────────────
  const ivsByProjMonth = {};  // projKey → Set<monthKey>
  const monthToProjs   = {};  // monthKey → Set<projKey>
  for (const iv of invoices) {
    const pk = iv.projKey;
    if (!pk) continue;
    if (!ivsByProjMonth[pk]) ivsByProjMonth[pk] = new Set();
    ivsByProjMonth[pk].add(iv.monthKey);
    if (!monthToProjs[iv.monthKey]) monthToProjs[iv.monthKey] = new Set();
    monthToProjs[iv.monthKey].add(pk);
  }
  const hasIV = (pk, mk) => !!(ivsByProjMonth[pk]?.has(mk));

  // ── Latest IV month per project — O(1) future-return check ───────
  // maxIVMonth[pk] = latest monthKey that has an IV in the FULL dataset
  // hasFutureIV(pk, afterMk) = true iff there is ANY IV strictly after afterMk
  const maxIVMonth = {};
  for (const [pk, monthSet] of Object.entries(ivsByProjMonth)) {
    const sorted = [...monthSet].sort();
    maxIVMonth[pk] = sorted[sorted.length - 1] || '';
  }
  const hasFutureIV = (pk, afterMk) => (maxIVMonth[pk] || '') > afterMk;
  const hasAnyFuturePause = (pk, fromMk) =>
    [...(pauses[pk] || [])].some(pm => pm >= fromMk);

  // ── Pause cluster → TRUE Churn detection ─────────────────────────
  // Group each project's approved pause months into consecutive clusters.
  // Churn at last pause P ONLY IF no IV ever returns after P (hasFutureIV = false).
  // If future IV exists → pause cluster is a gap, not Churn.
  // GATED OFF — see ENABLE_PAUSE_CLUSTER_CHURN above for what this does,
  // why it is disabled, and what must be reviewed before enabling it.
  const pauseChurnMonths = {}; // projKey → Set<lastPauseMk where truly Churn>
  if (ENABLE_PAUSE_CLUSTER_CHURN) {
    for (const [pk, pauseSet] of Object.entries(pauses)) {
      if (isProjectBased(pk)) continue;
      const sorted = [...pauseSet].sort();
      if (!sorted.length) continue;
      const clusters = [];
      let cluster = [sorted[0]];
      for (let i = 1; i < sorted.length; i++) {
        if (shiftMonth(sorted[i - 1], 1) === sorted[i]) {
          cluster.push(sorted[i]);
        } else {
          clusters.push([...cluster]);
          cluster = [sorted[i]];
        }
      }
      clusters.push(cluster);
      for (const cls of clusters) {
        const lastP = cls[cls.length - 1];
        // จ่ายก่อน: IV ออกต้นเดือน → เช็ค lastP+1
        // จ่ายหลัง: IV ออกหลังรันเดือนจบ → เช็ค lastP+2 (ต้องรอ 1 เดือนเพิ่ม)
        const checkMk = isPayAfter(pk) ? shiftMonth(lastP, 2) : shiftMonth(lastP, 1);
        if (!hasIV(pk, checkMk) && !hasFutureIV(pk, lastP)) {
          if (!pauseChurnMonths[pk]) pauseChurnMonths[pk] = new Set();
          pauseChurnMonths[pk].add(lastP);
        }
      }
    }
  }

  // ── Month-by-month Active / Churn / Pause (Approved) detection ───
  //
  // Churn rule (comeback = not Churn):
  //   จ่ายก่อน: มี IV เดือน M + ไม่มี IV M+1 + ไม่มี Pause M+1 + ไม่มี IV ใน dataset หลัง M → Churn ที่ M
  //             ถ้ามี IV กลับมาอนาคต → Active (gap จะถูก detect เป็น Pause ไม่มี IV)
  //   จ่ายหลัง: มี IV เดือน M-1 + ไม่มี IV M + ไม่มี Pause M + ไม่มี IV ใน dataset หลัง M → Churn ที่ M
  //             ถ้ามี IV กลับมา → ไม่ Churn (gap = Pause ไม่มี IV)
  //
  // Rule: Churn ตัด Active และ Pause ออก (ความสำคัญสูงสุด)
  const rangeMonths           = allMonths.filter(mk => mk >= effectiveFrom && mk <= effectiveTo);
  const rangeActiveSet        = new Set();
  const rangeChurnSet         = new Set();
  const rangePauseChurnSet    = new Set(); // subset: Churn ที่มาจาก Pause→Churn path
  const rangeApprovedPauseSet = new Set(); // Pause (Approved) only — distinct from Pause ไม่มี IV
  const churnAtMonthMap       = {};

  for (const mk of rangeMonths) {
    const mkPrev = shiftMonth(mk, -1);
    const mkNext = shiftMonth(mk, 1);

    // Pay-before: projects with IV in mk
    for (const pk of (monthToProjs[mk] || new Set())) {
      if (isPayAfter(pk)) continue;
      if (isProjectBased(pk)) { rangeActiveSet.add(pk); continue; }
      if (!hasIV(pk, mkNext) && !hasAnyFuturePause(pk, mkNext)) {
        if (!hasFutureIV(pk, mk)) {
          // No future IV → truly Churn at mk
          if (!rangeChurnSet.has(pk)) {
            rangeChurnSet.add(pk);
            churnAtMonthMap[pk] = mk;
          }
        } else {
          // Future IV exists → comeback project, not Churn; gap = Pause ไม่มี IV
          rangeActiveSet.add(pk);
        }
      } else {
        rangeActiveSet.add(pk);
      }
    }

    // Pay-after Active: projects with IV in mk
    for (const pk of (monthToProjs[mk] || new Set())) {
      if (!isPayAfter(pk)) continue;
      rangeActiveSet.add(pk);
    }

    // Pay-after Churn: IV in mk-1, no IV in mk, no pause in mk, no future IV
    for (const pk of (monthToProjs[mkPrev] || new Set())) {
      if (!isPayAfter(pk)) continue;
      if (isProjectBased(pk)) continue;
      if (!hasIV(pk, mk) && !hasAnyFuturePause(pk, mk)) {
        if (!hasFutureIV(pk, mk) && !rangeChurnSet.has(pk)) {
          // Truly no return → Churn at mk
          rangeChurnSet.add(pk);
          churnAtMonthMap[pk] = mk;
        }
        // If future IV exists → not Churn; gap handled by Pause ไม่มี IV below
      }
    }

    // Pause (Approved): projects with approved pause in mk
    for (const [pk, pauseSet] of Object.entries(pauses)) {
      if (!pauseSet.has(mk) || isProjectBased(pk)) continue;
      if (!rangeChurnSet.has(pk)) {
        rangeApprovedPauseSet.add(pk);
      }
    }

    // Pause→Churn: fires AT the last pause month (no IV in next month + no
    // future return). pauseChurnMonths is empty unless
    // ENABLE_PAUSE_CLUSTER_CHURN is on, so this loop is currently a no-op.
    for (const [pk, churnMkSet] of Object.entries(pauseChurnMonths)) {
      if (!churnMkSet.has(mk) || isProjectBased(pk)) continue;
      if (!rangeChurnSet.has(pk)) {
        rangeChurnSet.add(pk);
        rangePauseChurnSet.add(pk);
        churnAtMonthMap[pk] = mk;
      }
    }
  }

  // ── Resolve Active vs Pause conflict ────────────────────────────────
  //
  // TWO TIE-BREAKS LIVE HERE, selected by opts.invoiceOverrulesPause:
  //
  //   (default, false) LATEST STATUS IN THE RANGE WINS — the historical
  //     rule, and the one the AM Dashboard has always used. Compare the
  //     project's last IV month against its last approved-pause month
  //     inside the range; strictly-later pause wins, otherwise Active.
  //
  //   (true) AN INVOICE OVERRULES AN APPROVED PAUSE — the CEO's rule of
  //     2026-09-16, for AM Core Perf's Completed Month panel ONLY: "if
  //     the pause on that project is approved and there's invoice that
  //     make it active, it will over rule the pause." Any IV inside the
  //     range makes the project Active regardless of pause months. The
  //     panel's range is the single anchored month [mk, mk], so "inside
  //     the range" is exactly "in that month" — this flag is defined for
  //     that single-month use and is not meaningful over a wide range.
  //
  // Churn keeps ABSOLUTE precedence over both branches: a churned
  // project never enters rangeApprovedPauseSet in the first place, and
  // the "Churn overrides Active and both Pause types" sweep below runs
  // after this block, so nothing added to rangeActiveSet here can
  // survive as Active if the project churned.
  //
  // rangeMonths is sorted asc → iterate to find each project's last IV month and last pause month
  const projLastIVInRange    = {};
  const projLastPauseInRange = {};
  for (const mk of rangeMonths) {
    for (const pk of (monthToProjs[mk] || new Set())) projLastIVInRange[pk] = mk;
    for (const [pk, pauseSet] of Object.entries(pauses)) {
      if (pauseSet.has(mk) && rangeApprovedPauseSet.has(pk)) projLastPauseInRange[pk] = mk;
    }
  }
  for (const pk of [...rangeApprovedPauseSet]) {
    const lastActive = projLastIVInRange[pk]    || '';
    const lastPause  = projLastPauseInRange[pk] || '';

    if (invoiceOverrulesPause) {
      // Invoice present in the range → Active, pause overruled.
      // Otherwise the approved pause stands and the project stays Pause.
      if (lastActive) {
        rangeApprovedPauseSet.delete(pk);
        rangeActiveSet.add(pk);
      }
      continue;
    }

    if (!rangeActiveSet.has(pk)) continue; // no conflict
    if (lastPause > lastActive) {
      rangeActiveSet.delete(pk);        // Pause wins (strictly later month)
    } else {
      rangeApprovedPauseSet.delete(pk); // Active wins (same month or IV is later)
    }
  }

  // ── Active → Pause: IV สุดท้ายใน range ตามด้วย Approved Pause เดือนถัดไป ─
  // ถ้าโปรเจกต์ Active แต่เดือนหลัง IV ล่าสุดมี Approved Pause (ไม่มี IV) → ย้ายเป็น Pause
  for (const [pk, monthSet] of Object.entries(ivsByProjMonth)) {
    if (!rangeActiveSet.has(pk) || isProjectBased(pk)) continue;
    const lastIVInRange = [...monthSet].filter(mk => mk >= effectiveFrom && mk <= effectiveTo).sort().pop();
    if (!lastIVInRange) continue;
    const nextMk = shiftMonth(lastIVInRange, 1);
    if (!hasIV(pk, nextMk) && hasAnyFuturePause(pk, nextMk)) {
      rangeActiveSet.delete(pk);
      rangeApprovedPauseSet.add(pk);
    }
  }

  // ── Pause Approved + ไม่มี IV กลับมาหลัง end month → Churn ───────────
  // ใช้เดือนสิ้นสุด pause จริง (max ของ approvedPauseMap[pk]) เป็น reference
  // ถ้าไม่มี IV หลัง end month เลย → Churn ที่ end month นั้น
  for (const pk of [...rangeApprovedPauseSet]) {
    if (isProjectBased(pk)) continue;
    const pauseEndMk = pauses[pk] ? [...pauses[pk]].sort().pop() : (projLastPauseInRange[pk] || effectiveTo);
    if (pauseEndMk > effectiveTo) continue; // pause ยังไม่สิ้นสุด → ยังเป็น Pause ต่อไป
    if (!hasFutureIV(pk, pauseEndMk)) {
      rangeApprovedPauseSet.delete(pk);
      rangeChurnSet.add(pk);
      churnAtMonthMap[pk] = pauseEndMk;
    }
  }

  // ── Pause (ไม่มี IV): gap months — no IV in range, past IV + future IV ─
  // Projects not Active, not Churn, not Pause Approved, but have
  // IV history before the range AND IV in dataset after the range.
  const rangePauseNoIVSet = new Set();
  for (const [pk, monthSet] of Object.entries(ivsByProjMonth)) {
    if (isProjectBased(pk)) continue;
    if (rangeActiveSet.has(pk) || rangeChurnSet.has(pk) || rangeApprovedPauseSet.has(pk)) continue;
    // Must have no IV inside the range
    const hasIVInRange = [...monthSet].some(mk => mk >= effectiveFrom && mk <= effectiveTo);
    if (hasIVInRange) continue;
    // Must have IV before range AND IV after range
    const hasPast   = [...monthSet].some(mk => mk < effectiveFrom);
    const hasFuture = [...monthSet].some(mk => mk > effectiveTo);
    if (hasPast && hasFuture) rangePauseNoIVSet.add(pk);
  }

  // Rule: Churn overrides Active and both Pause types
  for (const pk of rangeChurnSet) {
    rangeActiveSet.delete(pk);
    rangeApprovedPauseSet.delete(pk);
    rangePauseNoIVSet.delete(pk);
  }

  return {
    active:        rangeActiveSet,
    approvedPause: rangeApprovedPauseSet,
    pauseNoIV:     rangePauseNoIVSet,
    // Combined Pause = Approved + ไม่มี IV (merged for chip count and table badge)
    pause:         new Set([...rangeApprovedPauseSet, ...rangePauseNoIVSet]),
    churn:         rangeChurnSet,
    pauseChurn:    rangePauseChurnSet,
    churnAtMonth:  churnAtMonthMap,
  };
}

function toggleDashboardMenu(el) {
  const submenu = document.getElementById('dashboard-submenu');
  const isOpen  = submenu.classList.contains('open');
  submenu.classList.toggle('open', !isOpen);
  el.classList.toggle('open', !isOpen);
}
