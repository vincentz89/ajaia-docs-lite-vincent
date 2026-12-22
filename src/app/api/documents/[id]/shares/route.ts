import { NextRequest, NextResponse } from "next/server";
import { canManageShares, canViewDocument } from "@/lib/authz";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";
import type { Collaborator, ShareRole } from "@/lib/types";
import { isValidUuid, shareDocumentSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface ShareRow {
  user_id: string;
  email: string;
  name: string;
  role: ShareRole;
  created_at: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
  }

  try {
    const docRes = await query<{ owner_id: string; share_role: ShareRole | null }>(
      `SELECT d.owner_id, ds.role AS share_role
       FROM documents d
       LEFT JOIN document_shares ds
         ON ds.document_id = d.id AND ds.shared_with_user_id = $2
       WHERE d.id = $1
       LIMIT 1`,
      [id, session.userId]
    );
    const doc = docRes.rows[0];
    if (!doc) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    if (!canViewDocument(session.userId, { ownerId: doc.owner_id }, doc.share_role)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const sharesRes = await query<ShareRow>(
      `SELECT u.id AS user_id, u.email, u.name, ds.role, ds.created_at
       FROM document_shares ds
       JOIN users u ON u.id = ds.shared_with_user_id
       WHERE ds.document_id = $1
       ORDER BY u.name ASC`,
      [id]
    );

    const shares: Collaborator[] = sharesRes.rows.map((s) => ({
      userId: s.user_id,
      email: s.email,
      name: s.name,
      role: s.role,
      createdAt: toIso(s.created_at),
    }));

    return NextResponse.json({ shares });
  } catch (err) {
    console.error("List shares error:", err);
    return NextResponse.json(
      { error: "Failed to load collaborators." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = shareDocumentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid share request." },
      { status: 400 }
    );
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
        { error: "Only the document owner can manage sharing." },
        { status: 403 }
      );
    }

    const userRes = await query<{ id: string; email: string; name: string }>(
      `SELECT id, email, name
       FROM users
       WHERE LOWER(email) = LOWER($1)
       LIMIT 1`,
      [parsed.data.email]
    );
    const targetUser = userRes.rows[0];
    if (!targetUser) {
      return NextResponse.json(
        { error: "No user found with that email address." },
        { status: 404 }
      );
    }

    if (targetUser.id === doc.owner_id) {
      return NextResponse.json(
        { error: "You already own this document." },
        { status: 400 }
      );
    }

    const upsertRes = await query<{ created_at: Date | string }>(
      `INSERT INTO document_shares (document_id, shared_with_user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (document_id, shared_with_user_id) DO UPDATE
         SET role = EXCLUDED.role
       RETURNING created_at`,
      [id, targetUser.id, parsed.data.role]
    );

    const share: Collaborator = {
      userId: targetUser.id,
      email: targetUser.email,
      name: targetUser.name,
      role: parsed.data.role,
      createdAt: toIso(upsertRes.rows[0].created_at),
    };

    return NextResponse.json({ share }, { status: 201 });
  } catch (err) {
    console.error("Share document error:", err);
    return NextResponse.json(
      { error: "Failed to update sharing permissions." },
      { status: 500 }
    );
  }
}