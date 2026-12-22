import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  deriveTitleFromFilename,
  parseTextOrMarkdownToDoc,
  validateUploadFile,
} from "@/lib/import-parser";
import { getSession } from "@/lib/session";
import type { DocumentSummary } from "@/lib/types";

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data upload." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Please attach a file." }, { status: 400 });
  }

  const preCheck = validateUploadFile(file.name, file.size);
  if (!preCheck.ok) {
    return NextResponse.json({ error: preCheck.error }, { status: 400 });
  }

  let rawContent: string;
  try {
    rawContent = await file.text();
  } catch {
    return NextResponse.json(
      { error: "Could not read file contents." },
      { status: 400 }
    );
  }

  const fullCheck = validateUploadFile(file.name, file.size, rawContent);
  if (!fullCheck.ok) {
    return NextResponse.json({ error: fullCheck.error }, { status: 400 });
  }

  const title = deriveTitleFromFilename(file.name);
  const contentJson = parseTextOrMarkdownToDoc(file.name, rawContent);
  const safeFilename = file.name.split(/[/\\]/).pop()?.slice(0, 255) ?? "imported.txt";

  try {
    const result = await query<{
      id: string;
      title: string;
      owner_id: string;
      source_filename: string | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>(
      `INSERT INTO documents (owner_id, title, content_json, source_filename)
       VALUES ($1, $2, $3::jsonb, $4)
       RETURNING id, title, owner_id, source_filename, created_at, updated_at`,
      [session.userId, title, JSON.stringify(contentJson), safeFilename]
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
    console.error("Import document error:", err);
    return NextResponse.json(
      { error: "Failed to import document." },
      { status: 500 }
    );
  }
}