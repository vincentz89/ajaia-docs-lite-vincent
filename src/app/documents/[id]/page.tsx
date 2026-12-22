import { redirect } from "next/navigation";
import EditorClient from "@/components/EditorClient";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function DocumentPage({ params }: PageProps) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const { id } = await params;
  return <EditorClient documentId={id} user={session} />;
}