import { redirect } from "next/navigation";
export default async function AssignmentRedirect(props: {
  params: Promise<{ assignmentId: string }>;
}) {
  const { assignmentId } = await props.params;
  redirect(`/performance-360/${assignmentId}`);
}
