import { redirect } from "next/navigation";
import DashboardClient from "@/components/DashboardClient";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  return <DashboardClient user={session} />;
}