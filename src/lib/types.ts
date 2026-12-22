export type ShareRole = "viewer" | "editor";
export type DocumentAccessRole = "owner" | ShareRole;

export interface TiptapMark {
  type: "bold" | "italic" | "underline";
}

export interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapMark[];
  text?: string;
}

export interface TiptapDoc {
  type: "doc";
  content: TiptapNode[];
}

export const EMPTY_DOC: TiptapDoc = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export const MAX_UPLOAD_BYTES = 1024 * 1024; // 1 MB
export const ALLOWED_UPLOAD_EXTENSIONS = [".txt", ".md"] as const;

export interface SessionUser {
  userId: string;
  email: string;
  name: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  sourceFilename: string | null;
  accessRole: DocumentAccessRole;
  shareCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Collaborator {
  userId: string;
  email: string;
  name: string;
  role: ShareRole;
  createdAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  contentJson: TiptapDoc;
  shares: Collaborator[];
}