import { describe, expect, it } from "vitest";
import {
  deriveTitleFromFilename,
  parseTextOrMarkdownToDoc,
  validateUploadFile,
} from "@/lib/import-parser";
import { MAX_UPLOAD_BYTES, type TiptapNode } from "@/lib/types";

function collectNodeTypes(nodes: TiptapNode[]): string[] {
  const types: string[] = [];
  for (const node of nodes) {
    types.push(node.type);
    if (node.content) types.push(...collectNodeTypes(node.content));
  }
  return types;
}

describe("validateUploadFile", () => {
  it("accepts valid .txt and .md files within 1 MB", () => {
    expect(validateUploadFile("notes.txt", 120, "hello")).toEqual({
      ok: true,
      extension: ".txt",
    });
    expect(validateUploadFile("BRIEF.MD", 200, "# Title")).toEqual({
      ok: true,
      extension: ".md",
    });
  });

  it("rejects unsupported extensions, empty files, oversized files, and binary content", () => {
    expect(validateUploadFile("spec.docx", 500).ok).toBe(false);
    expect(validateUploadFile("scan.pdf", 500).ok).toBe(false);
    expect(validateUploadFile("empty.txt", 0).ok).toBe(false);
    expect(validateUploadFile("huge.md", MAX_UPLOAD_BYTES + 1).ok).toBe(false);
    expect(validateUploadFile("fake.txt", 20, "abc\u0000def").ok).toBe(false);
  });
});

describe("deriveTitleFromFilename", () => {
  it("strips extension and normalizes separators", () => {
    expect(deriveTitleFromFilename("q1_launch-notes.md")).toBe("q1 launch notes");
    expect(deriveTitleFromFilename("folder/nested/meeting.txt")).toBe("meeting");
  });
});

describe("parseTextOrMarkdownToDoc", () => {
  it("converts plain text into safe paragraphs", () => {
    const doc = parseTextOrMarkdownToDoc("notes.txt", "Line 1\nLine 2\n\nSecond block");
    expect(doc.type).toBe("doc");
    expect(doc.content).toHaveLength(2);
    expect(doc.content[0].type).toBe("paragraph");
    expect(doc.content[0].content?.some((n) => n.type === "hardBreak")).toBe(true);
    expect(doc.content[1].content?.[0].text).toBe("Second block");
  });

  it("converts markdown headings, inline formatting, and lists", () => {
    const md = [
      "# Project Plan",
      "",
      "Summary with **bold** and *italic* text.",
      "",
      "- First bullet",
      "- Second bullet",
      "",
      "1. Step one",
      "2. Step two",
    ].join("\n");

    const doc = parseTextOrMarkdownToDoc("plan.md", md);
    expect(doc.content[0]).toMatchObject({ type: "heading", attrs: { level: 1 } });
    expect(doc.content[1].content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "text", text: "bold", marks: [{ type: "bold" }] }),
        expect.objectContaining({ type: "text", text: "italic", marks: [{ type: "italic" }] }),
      ])
    );
    expect(doc.content[2].type).toBe("bulletList");
    expect(doc.content[3].type).toBe("orderedList");
  });

  it("treats raw HTML/script tags as inert plain text", () => {
    const malicious = "# Safe\n\n<script>alert(1)</script>";
    const doc = parseTextOrMarkdownToDoc("test.md", malicious);
    const types = collectNodeTypes(doc.content);

    expect(types).not.toContain("script");
    expect(types).not.toContain("html");
    expect(doc.content[1].content?.[0]).toEqual({
      type: "text",
      text: "<script>alert(1)</script>",
    });
  });
});