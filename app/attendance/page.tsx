import { redirect } from "next/navigation";

// Attendance is now scored out of 10 from HR data — see /team-attendance.
export default function AttendanceRedirect() {
  redirect("/team-attendance");
}
