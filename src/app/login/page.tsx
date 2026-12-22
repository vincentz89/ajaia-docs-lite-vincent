import { redirect } from "next/navigation";
import LoginClient from "@/components/LoginClient";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getSession();
  if (session) {
    redirect("/");
  }

  const demoPassword = process.env.DEMO_USER_PASSWORD ?? "";
  return <LoginClient demoPassword={demoPassword} />;
}