import { NextRequest, NextResponse } from "next/server";
import { getDocumentAccessRole } from "@/lib/authz";
import { query } from "@/lib/db";
import { getSession } from "@/lib/session";
import {
  EMPTY_DOC,
  type DocumentSummary,
  type ShareRole,
} from "@/lib/types";
import { createDocumentSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface DocumentListRow {
  id: string;
  title: string;
  owner_id: string;
  owner_name: string;
  owner_email: string;
  source_filename: string | null;
  share_role: ShareRole | null;
  share_count: number;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const result = await query<DocumentListRow>(
      `SELECT
         d.id,
         d.title,
         d.owner_id,
         u.name AS owner_name,
         u.email AS owner_email,
         d.source_filename,
         ds.role AS share_role,
         (SELECT COUNT(*)::int FROM document_shares s2 WHERE s2.document_id = d.id) AS share_count,
         d.created_at,
         d.updated_at
       FROM documents d
       JOIN users u ON u.id = d.owner_id
       LEFT JOIN document_shares ds
         ON ds.document_id = d.id AND ds.shared_with_user_id = $1
       WHERE d.owner_id = $1 OR ds.shared_with_user_id = $1
       ORDER BY d.updated_at DESC`,
      [session.userId]
    );

    const documents: DocumentSummary[] = result.rows
      .map((row) => {
        const accessRole = getDocumentAccessRole(
          session.userId,
          { ownerId: row.owner_id },
          row.share_role
        );
        if (!accessRole) return null;
        return {
          id: row.id,
          title: row.title,
          ownerId: row.owner_id,
          ownerName: row.owner_name,
          ownerEmail: row.owner_email,
          sourceFilename: row.source_filename,
          accessRole,
          shareCount: Number(row.share_count ?? 0),
          createdAt: toIso(row.created_at),
          updatedAt: toIso(row.updated_at),
        };
      })
      .filter((doc): doc is DocumentSummary => doc !== null);

    return NextResponse.json({ documents });
  } catch (err) {
    console.error("List documents error:", err);
    return NextResponse.json(
      { error: "Failed to load documents." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: unknown = {};
  try {
    const raw = await req.text();
    if (raw.trim()) body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createDocumentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid document payload." },
      { status: 400 }
    );
  }

  const title = parsed.data.title ?? "Untitled Document";

  try {
    const result = await query<{
      id: string;
      title: string;
      owner_id: string;
      source_filename: string | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>(
      `INSERT INTO documents (owner_id, title, content_json)
       VALUES ($1, $2, $3::jsonb)
       RETURNING id, title, owner_id, source_filename, created_at, updated_at`,
      [session.userId, title, JSON.stringify(EMPTY_DOC)]
    );

    const row = result.rows[0];
    const document: DocumentSummary = {
      id: row.id,
      title: row.title,
      ownerId: row.owner_id,
      ownerName: session.name,
      ownerEmail: session.email,
      sourceFilename: row.source_filename,
      accessRole: "owner",
      shareCount: 0,
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    };

    return NextResponse.json({ document }, { status: 201 });
  } catch (err) {
    console.error("Create document error:", err);
    return NextResponse.json(
      { error: "Failed to create document." },
      { status: 500 }
    );
  }
}