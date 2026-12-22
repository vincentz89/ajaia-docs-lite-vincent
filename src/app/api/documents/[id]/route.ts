import { NextRequest, NextResponse } from "next/server";
import {
  canEditContent,
  canRenameOrDelete,
  canViewDocument,
  getDocumentAccessRole,
} from "@/lib/authz";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";
import type {
  Collaborator,
  DocumentDetail,
  ShareRole,
  TiptapDoc,
} from "@/lib/types";
import { isValidUuid, updateDocumentSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface DocumentRow {
  id: string;
  title: string;
  owner_id: string;
  owner_name: string;
  owner_email: string;
  content_json: TiptapDoc;
  source_filename: string | null;
  share_role: ShareRole | null;
  created_at: Date | string;
  updated_at: Date | string;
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

async function fetchDocumentForUser(docId: string, userId: string) {
  const result = await query<DocumentRow>(
    `SELECT
       d.id,
       d.title,
       d.owner_id,
       u.name AS owner_name,
       u.email AS owner_email,
       d.content_json,
       d.source_filename,
       ds.role AS share_role,
       d.created_at,
       d.updated_at
     FROM documents d
     JOIN users u ON u.id = d.owner_id
     LEFT JOIN document_shares ds
       ON ds.document_id = d.id AND ds.shared_with_user_id = $2
     WHERE d.id = $1
     LIMIT 1`,
    [docId, userId]
  );
  return result.rows[0] ?? null;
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
    const row = await fetchDocumentForUser(id, session.userId);
    if (!row) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    const accessRole = getDocumentAccessRole(
      session.userId,
      { ownerId: row.owner_id },
      row.share_role
    );
    if (!canViewDocument(session.userId, { ownerId: row.owner_id }, row.share_role) || !accessRole) {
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

    const document: DocumentDetail = {
      id: row.id,
      title: row.title,
      ownerId: row.owner_id,
      ownerName: row.owner_name,
      ownerEmail: row.owner_email,
      sourceFilename: row.source_filename,
      accessRole,
      shareCount: shares.length,
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
      contentJson: row.content_json,
      shares,
    };

    return NextResponse.json({ document });
  } catch (err) {
    console.error("Get document error:", err);
    return NextResponse.json(
      { error: "Failed to load document." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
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

  const parsed = updateDocumentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
      { status: 400 }
    );
  }

  try {
    const row = await fetchDocumentForUser(id, session.userId);
    if (!row) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    const accessTarget = { ownerId: row.owner_id };
    if (!canViewDocument(session.userId, accessTarget, row.share_role)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    if (
      parsed.data.title !== undefined &&
      !canRenameOrDelete(session.userId, accessTarget)
    ) {
      return NextResponse.json(
        { error: "Only the document owner can rename this document." },
        { status: 403 }
      );
    }

    if (
      parsed.data.contentJson !== undefined &&
      !canEditContent(session.userId, accessTarget, row.share_role)
    ) {
      return NextResponse.json(
        { error: "You have view-only access to this document." },
        { status: 403 }
      );
    }

    const sets: string[] = [];
    const paramsArr: unknown[] = [];

    if (parsed.data.title !== undefined) {
      paramsArr.push(parsed.data.title);
      sets.push(`title = $${paramsArr.length}`);
    }

    if (parsed.data.contentJson !== undefined) {
      paramsArr.push(JSON.stringify(parsed.data.contentJson));
      sets.push(`content_json = $${paramsArr.length}::jsonb`);
    }

    sets.push("updated_at = NOW()");
    paramsArr.push(id);

    const updated = await query<{
      id: string;
      title: string;
      updated_at: Date | string;
    }>(
      `UPDATE documents
       SET ${sets.join(", ")}
       WHERE id = $${paramsArr.length}
       RETURNING id, title, updated_at`,
      paramsArr
    );

    const updatedRow = updated.rows[0];
    return NextResponse.json({
      id: updatedRow.id,
      title: updatedRow.title,
      updatedAt: toIso(updatedRow.updated_at),
    });
  } catch (err) {
    console.error("Update document error:", err);
    return NextResponse.json(
      { error: "Failed to save document." },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
  }

  try {
    const existing = await query<{ owner_id: string }>(
      `SELECT owner_id FROM documents WHERE id = $1 LIMIT 1`,
      [id]
    );
    const doc = existing.rows[0];
    if (!doc) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }

    if (!canRenameOrDelete(session.userId, { ownerId: doc.owner_id })) {
      return NextResponse.json(
        { error: "Only the document owner can delete this document." },
        { status: 403 }
      );
    }

    await query(`DELETE FROM documents WHERE id = $1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete document error:", err);
    return NextResponse.json(
      { error: "Failed to delete document." },
      { status: 500 }
    );
  }
}