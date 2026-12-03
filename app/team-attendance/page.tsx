import { redirect } from "next/navigation";
import { Video, Building, AlertTriangle, CalendarCheck, RefreshCw, Link2 } from "lucide-react";
import { getSession } from "@/lib/auth";
import { hrConfigured, getHrEmployeeByEmail, displayName } from "@/lib/hr";
import { getAttendanceRows, type AttendanceRow } from "@/lib/performance";
import { meetStatus, type MeetStatus, CAMERA_PASS_RATIO, MIN_MEETING_SECONDS } from "@/lib/meet";
import { CAMERA_POINTS, OFFICE_POINTS, WARNING_DEDUCTION, WEEKS_PER_YEAR } from "@/lib/attendance-score";
import { PageHeader, Notice, YearPicker, Bar, parseYear, MANAGER_ROLES } from "@/components/perf-ui";

export const dynamic = "force-dynamic";

const fmt = (n: number | null, d = 1) => (n === null ? "—" : n.toFixed(d).replace(/\.0$/, ""));

function scoreTone(total: number | null) {
  if (total === null) return "#94a3b8";
  if (total >= 9) return "#10b981";
  if (total >= 8) return "#3b82f6";
  if (total >= 7) return "#f59e0b";
  return "#ef4444";
}

function MyCard({ row, year }: { row: AttendanceRow; year: number }) {
  const r = row.result;
  return (
    <div className="ft-card mb-8 p-6">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <p className="text-sm text-muted">คะแนน Team Attendance ของฉัน · ปี {year}</p>
          <p className="mt-1 text-5xl font-semibold tracking-tight" style={{ color: scoreTone(r.total) }}>
            {fmt(r.total)}
            <span className="text-2xl font-normal text-muted"> / 10</span>
          </p>
          {r.cameraPending && (
            <p className="mt-2 text-xs text-muted">ไม่พบ meeting ที่นับได้ในปีนี้ · คะแนนคิดจากการเข้าออฟฟิศเต็ม 10</p>
          )}
        </div>
        <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3 min-w-[280px]">
          <div className="rounded-xl border border-border p-4">
            <div className="flex items-center gap-2 text-sm font-medium"><Video className="h-4 w-4 text-[#ff582d]" />เปิดกล้องใน meeting</div>
            <p className="mt-2 text-2xl font-semibold">{r.cameraScore === null ? "ไม่มีข้อมูล" : `${fmt(r.cameraScore)} / ${CAMERA_POINTS}`}</p>
            <p className="mt-1 text-xs text-muted">
              {row.camera ? `เปิดกล้องเกิน 70% ใน ${row.camera.cameraOn} จาก ${row.camera.meetings} meeting` : "meeting ที่เปิดกล้องเกิน 70% ÷ meeting ทั้งหมด"}
            </p>
            {r.cameraPct !== null && <div className="mt-2"><Bar pct={r.cameraPct} /></div>}
          </div>
          <div className="rounded-xl border border-border p-4">
            <div className="flex items-center gap-2 text-sm font-medium"><Building className="h-4 w-4 text-[#ff582d]" />เข้าออฟฟิศตามกำหนด</div>
            <p className="mt-2 text-2xl font-semibold">{fmt(r.officeScore)} / {OFFICE_POINTS}</p>
            <p className="mt-1 text-xs text-muted">
              เข้าแล้ว {r.officeDays} จาก {r.requiredToDate} วัน (ถึงตอนนี้) · ถึงสิ้นปี {r.requiredFullYear} วัน
            </p>
            <div className="mt-2"><Bar pct={r.officePct} /></div>
          </div>
          <div className="rounded-xl border border-border p-4">
            <div className="flex items-center gap-2 text-sm font-medium"><AlertTriangle className="h-4 w-4 text-[#ff582d]" />หักจากใบเตือน</div>
            <p className="mt-2 text-2xl font-semibold" style={{ color: r.deduction ? "#c8321b" : undefined }}>{r.deduction ? `−${r.deduction}` : "0"}</p>
            <p className="mt-1 text-xs text-muted">วาจา {row.verbal} ครั้ง · หนังสือเตือน {row.written} ครั้ง</p>
          </div>
        </div>
      </div>
    </div>
  );
}

const MEET_FLASH: Record<string, { tone: "info" | "warn"; text: string }> = {
  connected: { tone: "info", text: "เชื่อม Google Meet สำเร็จ และดึงข้อมูลล่าสุดแล้ว" },
  synced: { tone: "info", text: "ดึงข้อมูล Google Meet ล่าสุดแล้ว" },
  sync_failed: { tone: "warn", text: "ดึงข้อมูล Google Meet ไม่สำเร็จ — ดูสาเหตุในกล่องด้านล่าง" },
  cancelled: { tone: "warn", text: "ยกเลิกการเชื่อม Google Meet" },
  token_failed: { tone: "warn", text: "Google ไม่ส่งสิทธิ์แบบออฟไลน์กลับมา ลองกดเชื่อมใหม่" },
  scope_missing: { tone: "warn", text: "ยังไม่ได้ติ๊กอนุญาตสิทธิ์อ่าน Audit log ของ Meet ลองกดเชื่อมใหม่" },
  forbidden: { tone: "warn", text: "เฉพาะผู้ดูแลระบบเท่านั้นที่เชื่อม Google Meet ได้" },
};

const thDate = (d: string | null) =>
  d ? new Date(d + (d.length === 10 ? "T00:00:00+07:00" : "")).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" }) : "—";

function MeetPanel({ status }: { status: MeetStatus }) {
  const last = status.lastSync;
  return (
    <div className="ft-card mb-6 flex flex-wrap items-center gap-4 p-5">
      <div className="flex-1 min-w-[260px]">
        <div className="flex items-center gap-2 text-sm font-medium"><Video className="h-4 w-4 text-[#ff582d]" />ข้อมูลกล้องจาก Google Meet (เฉพาะผู้ดูแล)</div>
        <p className="mt-1 text-xs text-muted">
          {status.connected ? `เชื่อมแล้วโดย ${status.connectedBy ?? "—"} · ดึงอัตโนมัติทุกวัน 03:00` : "ยังไม่ได้เชื่อม — ตอนนี้ใช้ข้อมูลจาก Sheet TATD2026 เท่านั้น"}
          {last && (
            <span style={{ color: last.ok ? undefined : "#c8321b" }}>
              {" "}· ดึงล่าสุด {new Date(last.at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" })}: {last.message}
            </span>
          )}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <a href="/api/meet/connect" className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-sm hover:border-border-strong">
          <Link2 className="h-3.5 w-3.5" /> {status.connected ? "เชื่อมใหม่" : "เชื่อม Google Meet"}
        </a>
        {status.connected && (
          <form action="/api/cron/meet-sync" method="post">
            <button className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm text-white" style={{ background: "#ff582d" }}>
              <RefreshCw className="h-3.5 w-3.5" /> ดึงข้อมูลตอนนี้
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default async function TeamAttendancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const sp = await searchParams;
  const year = parseYear(sp.year);
  const flash = MEET_FLASH[String(sp.meet ?? "")];
  const isManager = (MANAGER_ROLES as readonly string[]).includes(session.role);

  const header = (
    <PageHeader
      eyebrow="Team Attendance · เต็ม 10 คะแนน"
      title="Team Attendance"
      subtitle={`เปิดกล้อง ${CAMERA_POINTS} + เข้าออฟฟิศ ${OFFICE_POINTS} คะแนน · หักวาจา −${WARNING_DEDUCTION.verbal_warning}, หนังสือเตือน −${WARNING_DEDUCTION.written_warning}`}
      right={<YearPicker year={year} basePath="/team-attendance" />}
    />
  );

  if (!hrConfigured()) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-8">
        {header}
        <Notice tone="warn">ยังไม่ได้เชื่อมต่อระบบ HR (ตั้งค่า HR_DATABASE_URL) จึงยังคำนวณคะแนนไม่ได้</Notice>
      </div>
    );
  }

  let meet: MeetStatus | null = null;
  try {
    meet = await meetStatus();
  } catch (e) {
    console.error(e);
  }
  let me: AttendanceRow | null = null;
  let rows: AttendanceRow[] = [];
  let error: string | null = null;
  try {
    const hrMe = await getHrEmployeeByEmail(session.email);
    if (hrMe) me = (await getAttendanceRows(year, hrMe))[0] ?? null;
    if (isManager) {
      const all = await getAttendanceRows(year);
      rows =
        session.role === "supervisor" && hrMe
          ? all.filter((r) => r.employee.manager_id === hrMe.id || r.employee.id === hrMe.id)
          : all;
      rows.sort((a, b) => (a.result.total ?? -1) - (b.result.total ?? -1));
    }
  } catch (e) {
    console.error(e);
    error = "อ่านข้อมูลจากระบบ HR ไม่สำเร็จ ลองใหม่อีกครั้ง";
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      {header}
      {error && <Notice tone="warn">{error}</Notice>}
      {flash && <Notice tone={flash.tone}>{flash.text}</Notice>}
      {session.role === "admin" && meet && <MeetPanel status={meet} />}
      <Notice>
        การเข้าออฟฟิศนับเฉพาะวันที่เช็กอินและเช็กเอาต์ในรัศมีออฟฟิศทั้งสองครั้ง (จากระบบ HR) · วันที่ต้องเข้า = จำนวนวันต่อสัปดาห์ × {WEEKS_PER_YEAR} สัปดาห์
        นับตั้งแต่วันที่ระบบเช็กอิน HR เริ่มมีข้อมูล หรือวันเริ่มงาน (ถ้าเริ่มทีหลัง) ตามจำนวนสัปดาห์ที่ผ่านไปแล้ว · กล้อง: meeting ผ่านเมื่อเปิดกล้องเกิน {Math.round(CAMERA_PASS_RATIO * 100)}% ของเวลาที่อยู่ในห้อง ไม่นับ meeting ที่อยู่คนเดียวหรือสั้นกว่า {MIN_MEETING_SECONDS / 60} นาที
        {meet?.coverageFrom && <> · ข้อมูลกล้องมีตั้งแต่ {thDate(meet.coverageFrom)} ถึง {thDate(meet.coverageTo)}</>}
      </Notice>

      {me ? <MyCard row={me} year={year} /> : !error && <Notice tone="warn">ไม่พบอีเมล {session.email} ในระบบ HR</Notice>}

      {isManager && rows.length > 0 && (
        <div className="ft-card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-5 py-4">
            <CalendarCheck className="h-4 w-4 text-[#ff582d]" />
            <h2 className="font-medium">{session.role === "supervisor" ? "ทีมของฉัน" : "พนักงานทั้งหมด"} ({rows.length} คน)</h2>
            <span className="ml-auto text-xs text-muted">เรียงจากคะแนนต่ำสุด</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="px-5 py-3 font-normal">พนักงาน</th>
                  <th className="px-3 py-3 font-normal">แผนก</th>
                  <th className="px-3 py-3 text-right font-normal">วัน/สัปดาห์</th>
                  <th className="px-3 py-3 font-normal min-w-[160px]">เข้าออฟฟิศ (ถึงตอนนี้)</th>
                  <th className="px-3 py-3 text-right font-normal">ออฟฟิศ /5</th>
                  <th className="px-3 py-3 text-right font-normal">กล้อง /5</th>
                  <th className="px-3 py-3 text-right font-normal">ใบเตือน</th>
                  <th className="px-5 py-3 text-right font-normal">รวม /10</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const r = row.result;
                  return (
                    <tr key={row.employee.id} className="border-t border-border">
                      <td className="px-5 py-3">
                        <div className="font-medium">{displayName(row.employee)}</div>
                        <div className="text-xs text-muted">{row.employee.email}</div>
                      </td>
                      <td className="px-3 py-3 text-muted">{row.employee.department ?? "—"}</td>
                      <td className="px-3 py-3 text-right">{row.employee.required_office_days}</td>
                      <td className="px-3 py-3">
                        <div className="mb-1 text-xs text-muted">{r.officeDays} / {r.requiredToDate} วัน</div>
                        <Bar pct={r.officePct} />
                      </td>
                      <td className="px-3 py-3 text-right">{fmt(r.officeScore)}</td>
                      <td className="px-3 py-3 text-right">
                        {r.cameraScore === null ? <span className="text-muted">ไม่มีข้อมูล</span> : fmt(r.cameraScore)}
                        {row.camera && <div className="text-[11px] text-muted">{row.camera.cameraOn}/{row.camera.meetings} meeting</div>}
                      </td>
                      <td className="px-3 py-3 text-right" style={{ color: r.deduction ? "#c8321b" : undefined }}>
                        {r.deduction ? `−${r.deduction}` : "—"}
                        {(row.verbal > 0 || row.written > 0) && (
                          <div className="text-[11px] text-muted">วาจา {row.verbal} · หนังสือ {row.written}</div>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right text-base font-semibold" style={{ color: scoreTone(r.total) }}>{fmt(r.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
