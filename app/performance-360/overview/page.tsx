import { redirect } from "next/navigation";
import { ReviewShell, EmptyCard } from "@/components/reviews/shell";
import { closedCycles } from "@/lib/review-results";
import { isLeadership, requireViewer } from "@/lib/review-360";

export const dynamic = "force-dynamic";

/** Opens the newest closed round. */
export default async function Page() {
  const viewer = await requireViewer();
  if (!isLeadership(viewer)) redirect("/performance-360");
  const [latest] = await closedCycles();
  if (latest) redirect(`/performance-360/overview/${latest.id}`);
  return (
    <ReviewShell title="ภาพรวมคะแนนทั้งบริษัท" subtitle="Performance 360">
      <EmptyCard message="ยังไม่มีรอบที่ปิดรับแบบประเมิน — หน้านี้จะใช้ได้หลังขั้น “ปิดรับ · Calibration”" />
    </ReviewShell>
  );
}
