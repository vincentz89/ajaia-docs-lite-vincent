"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEditor, EditorContent, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import {
  ArrowLeft,
  Save,
  Share2,
  Loader2,
  Check,
  AlertCircle,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  List,
  ListOrdered,
  Eye,
  FileUp,
} from "lucide-react";
import type {
  Collaborator,
  DocumentDetail,
  SessionUser,
  TiptapDoc,
} from "@/lib/types";
import ShareModal from "./ShareModal";

interface EditorClientProps {
  documentId: string;
  user: SessionUser;
}

export default function EditorClient({ documentId, user }: EditorClientProps) {
  const router = useRouter();
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorStatus(null);
    setErrorMessage(null);

    fetch(`/api/documents/${documentId}`, { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login");
          router.refresh();
          return;
        }
        const data = (await res.json()) as {
          document?: DocumentDetail;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !data.document) {
          setErrorStatus(res.status);
          setErrorMessage(data.error ?? "Unable to load document.");
          return;
        }
        setDoc(data.document);
      })
      .catch(() => {
        if (active) {
          setErrorStatus(500);
          setErrorMessage("Network error while loading document.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [documentId, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
        Opening document...
      </div>
    );
  }

  if (!doc || errorMessage) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-red-500" />
          <h1 className="text-lg font-semibold text-slate-900">
            {errorStatus === 403 ? "Access denied" : "Document unavailable"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {errorMessage ?? "This document could not be opened."}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Signed in as {user.email}
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Workspace
          </Link>
        </div>
      </div>
    );
  }

  return <DocumentEditorSurface initialDoc={doc} user={user} />;
}

interface SurfaceProps {
  initialDoc: DocumentDetail;
  user: SessionUser;
}

function DocumentEditorSurface({ initialDoc, user }: SurfaceProps) {
  const router = useRouter();
  const isOwner = initialDoc.accessRole === "owner";
  const canEdit = isOwner || initialDoc.accessRole === "editor";

  const [title, setTitle] = useState(initialDoc.title);
  const [savedTitle, setSavedTitle] = useState(initialDoc.title);
  const [shares, setShares] = useState<Collaborator[]>(initialDoc.shares);
  const [showShare, setShowShare] = useState(false);

  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string>(initialDoc.updatedAt);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
    ],
    content: initialDoc.contentJson as unknown as JSONContent,
    editable: canEdit,
    immediatelyRender: false,
    onUpdate: () => {
      if (canEdit) {
        setIsDirty(true);
        setSaveError(null);
      }
    },
  });

  const handleSave = useCallback(async () => {
    if (!editor || !canEdit) return;

    const trimmedTitle = title.trim();
    if (isOwner && !trimmedTitle) {
      setSaveError("Document title cannot be empty.");
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      const payload: { title?: string; contentJson: TiptapDoc } = {
        contentJson: editor.getJSON() as TiptapDoc,
      };
      if (isOwner && trimmedTitle !== savedTitle) {
        payload.title = trimmedTitle;
      }

      const res = await fetch(`/api/documents/${initialDoc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        router.push("/login");
        router.refresh();
        return;
      }

      const data = (await res.json()) as {
        title?: string;
        updatedAt?: string;
        error?: string;
      };
      if (!res.ok) {
        setSaveError(data.error ?? "Failed to save document.");
        return;
      }

      if (data.title) {
        setTitle(data.title);
        setSavedTitle(data.title);
      }
      if (data.updatedAt) {
        setLastSavedAt(data.updatedAt);
      }
      setIsDirty(false);
    } catch {
      setSaveError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }, [editor, canEdit, title, isOwner, savedTitle, initialDoc.id, router]);

  const saveRef = useRef(handleSave);
  useEffect(() => {
    saveRef.current = handleSave;
  }, [handleSave]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (canEdit) {
          void saveRef.current();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canEdit]);

  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  const activeBlockValue = editor?.isActive("heading", { level: 1 })
    ? "h1"
    : editor?.isActive("heading", { level: 2 })
      ? "h2"
      : editor?.isActive("heading", { level: 3 })
        ? "h3"
        : "p";

  function handleBlockChange(value: string) {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (value === "h1") chain.toggleHeading({ level: 1 }).run();
    else if (value === "h2") chain.toggleHeading({ level: 2 }).run();
    else if (value === "h3") chain.toggleHeading({ level: 3 }).run();
    else chain.setParagraph().run();
  }

  const toolbarBtn = (active: boolean) =>
    `rounded-md p-2 transition ${
      active
        ? "bg-blue-100 text-blue-700"
        : "text-slate-700 hover:bg-slate-100"
    }`;

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link
              href="/"
              title="Back to Documents"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="min-w-0 flex-1">
              {isOwner ? (
                <input
                  type="text"
                  value={title}
                  aria-label="Document title"
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setIsDirty(true);
                    setSaveError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleSave();
                    }
                  }}
                  className="w-full max-w-md rounded-md border border-transparent px-2 py-0.5 text-lg font-semibold text-slate-900 outline-none hover:border-slate-300 focus:border-blue-500 focus:bg-slate-50"
                />
              ) : (
                <h1 className="truncate px-1 text-lg font-semibold text-slate-900">
                  {title}
                </h1>
              )}

              <div className="mt-0.5 flex flex-wrap items-center gap-2 px-1 text-xs text-slate-500">
                <span
                  className={`rounded-full px-2 py-0.5 font-medium capitalize ${
                    isOwner
                      ? "bg-blue-50 text-blue-700"
                      : initialDoc.accessRole === "editor"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {initialDoc.accessRole}
                </span>
                {!isOwner && (
                  <span>Owner: {initialDoc.ownerName}</span>
                )}
                {initialDoc.sourceFilename && (
                  <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                    <FileUp className="h-3 w-3" />
                    {initialDoc.sourceFilename}
                  </span>
                )}
                <span className="hidden sm:inline">• {user.name}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canEdit && (
              <span className="hidden items-center gap-1 text-xs text-slate-500 md:inline-flex">
                {saving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                    Saving...
                  </>
                ) : saveError ? (
                  <span className="text-red-600">Save failed</span>
                ) : isDirty ? (
                  <span className="text-amber-600">Unsaved changes</span>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Saved{" "}
                    {new Date(lastSavedAt).toLocaleTimeString(undefined, {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </>
                )}
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowShare(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Share2 className="h-4 w-4" />
              {isOwner ? `Share (${shares.length})` : `Access (${shares.length + 1})`}
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                Save
              </button>
            )}
          </div>
        </div>

        {canEdit && editor && (
          <div className="border-t border-slate-200 bg-slate-50">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-1 px-4 py-1.5">
              <select
                aria-label="Text style"
                value={activeBlockValue}
                onChange={(e) => handleBlockChange(e.target.value)}
                className="mr-2 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm text-slate-800 outline-none focus:border-blue-500"
              >
                <option value="p">Normal text</option>
                <option value="h1">Heading 1</option>
                <option value="h2">Heading 2</option>
                <option value="h3">Heading 3</option>
              </select>

              <button
                type="button"
                title="Bold"
                aria-label="Bold"
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={toolbarBtn(editor.isActive("bold"))}
              >
                <Bold className="h-4 w-4" />
              </button>

              <button
                type="button"
                title="Italic"
                aria-label="Italic"
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={toolbarBtn(editor.isActive("italic"))}
              >
                <Italic className="h-4 w-4" />
              </button>

              <button
                type="button"
                title="Underline"
                aria-label="Underline"
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                className={toolbarBtn(editor.isActive("underline"))}
              >
                <UnderlineIcon className="h-4 w-4" />
              </button>

              <span className="mx-1.5 h-5 w-px bg-slate-300" />

              <button
                type="button"
                title="Bulleted list"
                aria-label="Bulleted list"
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                className={toolbarBtn(editor.isActive("bulletList"))}
              >
                <List className="h-4 w-4" />
              </button>

              <button
                type="button"
                title="Numbered list"
                aria-label="Numbered list"
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                className={toolbarBtn(editor.isActive("orderedList"))}
              >
                <ListOrdered className="h-4 w-4" />
              </button>

              <span className="ml-auto hidden text-xs text-slate-400 sm:inline">
                Shortcut: Ctrl/Cmd + S to save
              </span>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        {!canEdit && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600 shadow-sm">
            <Eye className="h-4 w-4 shrink-0 text-slate-500" />
            <span>
              <strong>View-only access.</strong> You can read this document, but only the
              owner or an editor can save changes.
            </span>
          </div>
        )}

        {saveError && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white px-8 py-10 shadow-sm sm:px-14 sm:py-12">
          <EditorContent editor={editor} />
        </div>
      </main>

      {showShare && (
        <ShareModal
          documentId={initialDoc.id}
          documentTitle={savedTitle}
          ownerName={initialDoc.ownerName}
          ownerEmail={initialDoc.ownerEmail}
          isOwner={isOwner}
          shares={shares}
          onClose={() => setShowShare(false)}
          onSharesChange={setShares}
        />
      )}
    </div>
  );
}