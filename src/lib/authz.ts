import type { DocumentAccessRole, ShareRole } from "./types";

export interface AccessTarget {
  ownerId: string;
}

export function getDocumentAccessRole(
  userId: string | null | undefined,
  doc: AccessTarget,
  shareRole: ShareRole | null | undefined
): DocumentAccessRole | null {
  if (!userId) return null;
  if (doc.ownerId === userId) return "owner";
  if (shareRole === "editor" || shareRole === "viewer") return shareRole;
  return null;
}

export function canViewDocument(
  userId: string | null | undefined,
  doc: AccessTarget,
  shareRole: ShareRole | null | undefined
): boolean {
  return getDocumentAccessRole(userId, doc, shareRole) !== null;
}

export function canEditContent(
  userId: string | null | undefined,
  doc: AccessTarget,
  shareRole: ShareRole | null | undefined
): boolean {
  const role = getDocumentAccessRole(userId, doc, shareRole);
  return role === "owner" || role === "editor";
}

export function canRenameOrDelete(
  userId: string | null | undefined,
  doc: AccessTarget
): boolean {
  if (!userId) return false;
  return doc.ownerId === userId;
}

export function canManageShares(
  userId: string | null | undefined,
  doc: AccessTarget
): boolean {
  if (!userId) return false;
  return doc.ownerId === userId;
}