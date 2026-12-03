import { redirect } from "next/navigation";

// The CLVL dashboard was removed — everyone starts at My Performance.
export default function HomePage() {
  redirect("/my-performance");
}
