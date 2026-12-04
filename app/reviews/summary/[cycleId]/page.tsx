import { redirect } from "next/navigation";
export default async function SummaryRedirect(props: {
  params: Promise<{ cycleId: string }>;
}) {
  const { cycleId } = await props.params;
  redirect(`/performance-360/summary/${cycleId}`);
}
