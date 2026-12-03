import { redirect } from "next/navigation";

// 360 reviews now come from the HR system — see /performance-360.
export default function ReviewRedirect() {
  redirect("/performance-360");
}
