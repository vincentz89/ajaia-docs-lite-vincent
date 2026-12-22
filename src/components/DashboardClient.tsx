"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileText,
  Plus,
  Upload,
  LogOut,
  Users,
  Trash2,
  Loader2,
  AlertCircle,
  Clock,
  FileUp,
} from "lucide-react";
import type { DocumentSummary, SessionUser } from "@/lib/types";
import UploadModal from "./UploadModal";

interface DashboardClientProps {
  user: SessionUser;
}

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function DashboardClient({ user }: DashboardClientProps) {
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDocuments = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/documents", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        router.refresh();
        return;
      }
      const data = (await res.json()) as {
        documents?: DocumentSummary[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Failed to load documents.");
        return;
      }
      setDocuments(data.documents ?? []);
    } catch {
      setError("Network error while loading documents.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  async function handleCreate() {
    setError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Untitled Document" }),
      });
      const data = (await res.json()) as {
        document?: DocumentSummary;
        error?: string;
      };
      if (!res.ok || !data.document) {
        setError(data.error ?? "Failed to create document.");
        return;
      }
      router.push(`/documents/${data.document.id}`);
    } catch {
      setError("Network error while creating document.");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(doc: DocumentSummary) {
    const confirmed = window.confirm(`Delete "${doc.title}" permanently?`);
    if (!confirmed) return;

    setError(null);
    setDeletingId(doc.id);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to delete document.");
        return;
      }
      setDocuments((prev) => prev.filter((item) => item.id !== doc.id));
    } catch {
      setError("Network error while deleting document.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const ownedDocs = documents.filter((d) => d.accessRole === "owner");
  const sharedDocs = documents.filter((d) => d.accessRole !== "owner");

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900">Ajaia Docs Lite</h1>
              <p className="text-xs text-slate-500">Workspace</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-slate-900">{user.name}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">Documents</h2>
            <p className="mt-1 text-sm text-slate-600">
              Create rich-text documents, import .txt / .md files, and share with Editor or
              Viewer access.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowUpload(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <Upload className="h-4 w-4" />
              Import .txt / .md
            </button>
            <button
              type="button"
              onClick={() => void handleCreate()}
              disabled={creating}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              New Document
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
            Loading documents...
          </div>
        ) : (
          <div className="space-y-10">
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
                  My Documents ({ownedDocs.length})
                </h3>
              </div>

              {ownedDocs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    You don&apos;t own any documents yet.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Click &ldquo;New Document&rdquo; or import a .txt / .md file to get started.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {ownedDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300"
                    >
                      <div>
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <Link
                            href={`/documents/${doc.id}`}
                            className="line-clamp-2 text-base font-semibold text-slate-900 hover:text-blue-600"
                          >
                            {doc.title}
                          </Link>
                          <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                            Owner
                          </span>
                        </div>

                        {doc.sourceFilename && (
                          <p className="mb-2 inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                            <FileUp className="h-3 w-3" />
                            Imported: {doc.sourceFilename}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {formatUpdatedAt(doc.updatedAt)}
                          </span>
                          {doc.shareCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <Users className="h-3.5 w-3.5" />
                              {doc.shareCount}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleDelete(doc)}
                          disabled={deletingId === doc.id}
                          title={`Delete ${doc.title}`}
                          aria-label={`Delete ${doc.title}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        >
                          {deletingId === doc.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
                  Shared with Me ({sharedDocs.length})
                </h3>
              </div>

              {sharedDocs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    No documents have been shared with you yet.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Sign in as another seeded account to share a document with {user.email}.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {sharedDocs.map((doc) => (
                    <Link
                      key={doc.id}
                      href={`/documents/${doc.id}`}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300"
                    >
                      <div>
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <span className="line-clamp-2 text-base font-semibold text-slate-900">
                            {doc.title}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
                              doc.accessRole === "editor"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {doc.accessRole}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600">
                          Owner: <span className="font-medium">{doc.ownerName}</span>
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatUpdatedAt(doc.updatedAt)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Users className="h-3.5 w-3.5" />
                          Shared
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {showUpload && (
        <UploadModal
          onClose={() => setShowUpload(false)}
          onImported={(doc) => {
            setShowUpload(false);
            router.push(`/documents/${doc.id}`);
          }}
        />
      )}
    </div>
  );
}