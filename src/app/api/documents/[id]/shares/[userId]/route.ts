import { NextRequest, NextResponse } from "next/server";
import { canManageShares } from "@/lib/authz";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";
import { isValidUuid } from "@/lib/validation";

interface RouteContext {
  params: Promise<{ id: string; userId: string }>;
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id, userId } = await context.params;
  if (!isValidUuid(id) || !isValidUuid(userId)) {
    return NextResponse.json({ error: "Invalid identifier." }, { status: 400 });
  }

  try {
    const docRes = await query<{ owner_id: string }>(
      `SELECT owner_id FROM documents WHERE id = $1 LIMIT 1`,
      [id]
    );
    const doc = docRes.rows[0];
    if (!doc) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    if (!canManageShares(session.userId, { ownerId: doc.owner_id })) {
      return NextResponse.json(
        { error: "Only the document owner can revoke access." },
        { status: 403 }
      );
    }

    const delRes = await query(
      `DELETE FROM document_shares
       WHERE document_id = $1 AND shared_with_user_id = $2
       RETURNING id`,
      [id, userId]
    );

    if (delRes.rowCount === 0) {
      return NextResponse.json(
        { error: "Collaborator access record not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Revoke share error:", err);
    return NextResponse.json(
      { error: "Failed to revoke access." },
      { status: 500 }
    );
  }
}