"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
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
  const session = await getSession();
  if (!session) throw new Error("Not authenticated");

  const assignment = await getAssignmentById(params.assignmentId);
  if (!assignment) throw new Error("Assignment not found");
  if (assignment.reviewer_id !== session.employeeId) throw new Error("Forbidden");

  await upsertAnswer(params);
}

export async function submitReview(assignmentId: string): Promise<void> {
  const session = await getSession();
  if (!session) throw new Error("Not authenticated");

  const assignment = await getAssignmentById(assignmentId);
  if (!assignment) throw new Error("Assignment not found");
  if (assignment.reviewer_id !== session.employeeId) throw new Error("Forbidden");

  await submitAssignment(assignmentId);
  revalidatePath("/performance-360");
  revalidatePath(`/performance-360/${assignmentId}`);
}

export async function savePeerPicks(
  cycleId: string,
  subjectId: number,
  peerIds: number[],
): Promise<void> {
  const session = await getSession();
  if (!session?.employeeId) throw new Error("Not authenticated");
  if (session.employeeId !== subjectId) throw new Error("Forbidden");

  await upsertPeerSelection({
    cycleId,
    subjectId,
    peerIds,
    source: "employee_pick",
    createdBy: session.employeeId,
  });

  revalidatePath("/performance-360");
}

export async function saveManagerPeerPicks(
  cycleId: string,
  subjectId: number,
  peerIds: number[],
): Promise<void> {
  const session = await getSession();
  if (!session?.employeeId) throw new Error("Not authenticated");

  await upsertPeerSelection({
    cycleId,
    subjectId,
    peerIds,
    source: "manager_pick",
    createdBy: session.employeeId,
  });

  revalidatePath("/performance-360/curate");
}
