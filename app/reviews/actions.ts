"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/demo";
import { canActFor, getCycleWithTest } from "@/lib/review-test";
import {
  upsertAnswer,
  submitAssignment,
  upsertPeerSelection,
  getAssignmentById,
} from "@/lib/review-db";

export async function saveAnswer(params: {
  assignmentId: string;
  questionId: string;
  rating: number | null;
  comment: string | null;
}): Promise<void> {
  const viewer = await getViewer();
  if (!viewer) throw new Error("Not authenticated");

  const assignment = await getAssignmentById(params.assignmentId);
  if (!assignment) throw new Error("Assignment not found");
  const cycle = await getCycleWithTest(assignment.cycle_id);
  if (!cycle || !canActFor(viewer, assignment.reviewer_id, cycle)) throw new Error("Forbidden");

  await upsertAnswer(params);
}

export async function submitReview(assignmentId: string): Promise<void> {
  const viewer = await getViewer();
  if (!viewer) throw new Error("Not authenticated");

  const assignment = await getAssignmentById(assignmentId);
  if (!assignment) throw new Error("Assignment not found");
  const cycle = await getCycleWithTest(assignment.cycle_id);
  if (!cycle || !canActFor(viewer, assignment.reviewer_id, cycle)) throw new Error("Forbidden");

  await submitAssignment(assignmentId);
  revalidatePath("/performance-360");
  revalidatePath(`/performance-360/${assignmentId}`);
}

export async function savePeerPicks(
  cycleId: string,
  subjectId: number,
  peerIds: number[],
): Promise<void> {
  const viewer = await getViewer();
  if (!viewer?.employeeId) throw new Error("Not authenticated");
  const cycle = await getCycleWithTest(cycleId);
  if (!cycle || !canActFor(viewer, subjectId, cycle)) throw new Error("Forbidden");

  await upsertPeerSelection({
    cycleId,
    subjectId,
    peerIds,
    source: "employee_pick",
    createdBy: viewer.employeeId,
  });

  revalidatePath("/performance-360");
}

export async function saveManagerPeerPicks(
  cycleId: string,
  subjectId: number,
  peerIds: number[],
): Promise<void> {
  const viewer = await getViewer();
  if (!viewer?.employeeId) throw new Error("Not authenticated");
  const cycle = await getCycleWithTest(cycleId);
  if (!cycle) throw new Error("Not found");
  if (viewer.demoOf && !cycle.is_test) throw new Error("Forbidden");

  await upsertPeerSelection({
    cycleId,
    subjectId,
    peerIds,
    source: "manager_pick",
    createdBy: viewer.employeeId,
  });

  revalidatePath("/performance-360/curate");
}
