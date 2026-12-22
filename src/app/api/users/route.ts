import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

interface UserListRow {
  id: string;
  email: string;
  name: string;
}

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const result = await query<UserListRow>(
      `SELECT id, email, name
       FROM users
       WHERE id <> $1
       ORDER BY name ASC`,
      [session.userId]
    );
    return NextResponse.json({ users: result.rows });
  } catch (err) {
    console.error("List users error:", err);
    return NextResponse.json(
      { error: "Failed to load users." },
      { status: 500 }
    );
  }
}