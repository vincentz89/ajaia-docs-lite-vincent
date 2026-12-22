import { describe, expect, it } from "vitest";
import {
  canEditContent,
  canManageShares,
  canRenameOrDelete,
  canViewDocument,
  getDocumentAccessRole,
} from "@/lib/authz";

describe("document authorization helpers", () => {
  const doc = { ownerId: "user-owner" };

  it("grants full permissions to the owner", () => {
    expect(getDocumentAccessRole("user-owner", doc, null)).toBe("owner");
    expect(canViewDocument("user-owner", doc, null)).toBe(true);
    expect(canEditContent("user-owner", doc, null)).toBe(true);
    expect(canRenameOrDelete("user-owner", doc)).toBe(true);
    expect(canManageShares("user-owner", doc)).toBe(true);
  });

  it("allows shared editors to view and edit content but not rename, delete, or share", () => {
    expect(getDocumentAccessRole("user-editor", doc, "editor")).toBe("editor");
    expect(canViewDocument("user-editor", doc, "editor")).toBe(true);
    expect(canEditContent("user-editor", doc, "editor")).toBe(true);
    expect(canRenameOrDelete("user-editor", doc)).toBe(false);
    expect(canManageShares("user-editor", doc)).toBe(false);
  });

  it("restricts shared viewers to read-only access", () => {
    expect(getDocumentAccessRole("user-viewer", doc, "viewer")).toBe("viewer");
    expect(canViewDocument("user-viewer", doc, "viewer")).toBe(true);
    expect(canEditContent("user-viewer", doc, "viewer")).toBe(false);
    expect(canRenameOrDelete("user-viewer", doc)).toBe(false);
    expect(canManageShares("user-viewer", doc)).toBe(false);
  });

  it("denies all access to unshared and unauthenticated users", () => {
    expect(getDocumentAccessRole("user-stranger", doc, null)).toBeNull();
    expect(canViewDocument("user-stranger", doc, null)).toBe(false);
    expect(canEditContent("user-stranger", doc, null)).toBe(false);
    expect(canRenameOrDelete("user-stranger", doc)).toBe(false);
    expect(canManageShares("user-stranger", doc)).toBe(false);

    expect(getDocumentAccessRole(null, doc, "editor")).toBeNull();
    expect(canViewDocument(undefined, doc, "editor")).toBe(false);
    expect(canEditContent(null, doc, "owner" as never)).toBe(false);
  });
});