import {
  ALLOWED_UPLOAD_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  type TiptapDoc,
  type TiptapNode,
} from "./types";

export interface UploadValidationResult {
  ok: boolean;
  error?: string;
  extension?: ".txt" | ".md";
}

export function getFileExtension(filename: string): string {
  const clean = filename.trim();
  const dotIndex = clean.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === clean.length - 1) return "";
  return clean.slice(dotIndex).toLowerCase();
}

export function validateUploadFile(
  filename: string,
  sizeBytes: number,
  rawContent?: string
): UploadValidationResult {
  if (!filename || !filename.trim()) {
    return { ok: false, error: "File name is missing." };
  }

  const ext = getFileExtension(filename);
  if (!ALLOWED_UPLOAD_EXTENSIONS.includes(ext as ".txt" | ".md")) {
    return {
      ok: false,
      error: "Unsupported file type. Only .txt and .md files are allowed.",
    };
  }

  if (sizeBytes <= 0) {
    return { ok: false, error: "The selected file is empty." };
  }

  if (sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: "File exceeds the 1 MB maximum size limit.",
    };
  }

  if (rawContent !== undefined && rawContent.includes("\u0000")) {
    return {
      ok: false,
      error: "Binary content is not supported. Upload plain UTF-8 .txt or .md files.",
    };
  }

  return { ok: true, extension: ext as ".txt" | ".md" };
}

export function deriveTitleFromFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? filename;
  const withoutExt = base.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Imported Document";
  return cleaned.slice(0, 120);
}

function parseInlineMarkdown(line: string): TiptapNode[] {
  const nodes: TiptapNode[] = [];
  const pattern = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: "text", text: line.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      nodes.push({
        type: "text",
        text: token.slice(2, -2),
        marks: [{ type: "bold" }],
      });
    } else if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      nodes.push({
        type: "text",
        text: token.slice(1, -1),
        marks: [{ type: "italic" }],
      });
    } else {
      nodes.push({ type: "text", text: token });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < line.length) {
    nodes.push({ type: "text", text: line.slice(lastIndex) });
  }

  return nodes;
}

function buildParagraphNode(lines: string[], parseMarkdown: boolean): TiptapNode {
  const content: TiptapNode[] = [];
  lines.forEach((line, idx) => {
    if (idx > 0) {
      content.push({ type: "hardBreak" });
    }
    if (parseMarkdown) {
      content.push(...parseInlineMarkdown(line));
    } else {
      content.push({ type: "text", text: line });
    }
  });
  return content.length > 0 ? { type: "paragraph", content } : { type: "paragraph" };
}

export function parseTextOrMarkdownToDoc(filename: string, rawContent: string): TiptapDoc {
  const normalized = rawContent.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const isMarkdown = getFileExtension(filename) === ".md";

  if (!normalized.trim()) {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }

  if (!isMarkdown) {
    const blocks = normalized.split(/\n\s*\n/);
    const content = blocks
      .map((block) => block.split("\n"))
      .filter((lines) => lines.some((l) => l.length > 0))
      .map((lines) => buildParagraphNode(lines, false));

    return {
      type: "doc",
      content: content.length > 0 ? content : [{ type: "paragraph" }],
    };
  }

  const lines = normalized.split("\n");
  const content: TiptapNode[] = [];
  let paragraphLines: string[] = [];
  let activeListType: "bulletList" | "orderedList" | null = null;
  let activeListItems: TiptapNode[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      content.push(buildParagraphNode(paragraphLines, true));
      paragraphLines = [];
    }
  };

  const flushList = () => {
    if (activeListType && activeListItems.length > 0) {
      content.push({ type: activeListType, content: activeListItems });
    }
    activeListType = null;
    activeListItems = [];
  };

  for (const line of lines) {
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(line);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = headingMatch[1].length;
      const inlineNodes = parseInlineMarkdown(headingMatch[2]);
      content.push({
        type: "heading",
        attrs: { level },
        content: inlineNodes.length > 0 ? inlineNodes : [{ type: "text", text: "" }],
      });
      continue;
    }

    const bulletMatch = /^[-*]\s+(.*)$/.exec(line);
    if (bulletMatch) {
      flushParagraph();
      if (activeListType && activeListType !== "bulletList") flushList();
      activeListType = "bulletList";
      activeListItems.push({
        type: "listItem",
        content: [buildParagraphNode([bulletMatch[1]], true)],
      });
      continue;
    }

    const orderedMatch = /^\d+\.\s+(.*)$/.exec(line);
    if (orderedMatch) {
      flushParagraph();
      if (activeListType && activeListType !== "orderedList") flushList();
      activeListType = "orderedList";
      activeListItems.push({
        type: "listItem",
        content: [buildParagraphNode([orderedMatch[1]], true)],
      });
      continue;
    }

    flushList();
    paragraphLines.push(line);
  }

  flushParagraph();
  flushList();

  return {
    type: "doc",
    content: content.length > 0 ? content : [{ type: "paragraph" }],
  };
}