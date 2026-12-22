"use client";

import { useEffect, useState } from "react";
import { X, UserPlus, Trash2, Loader2, AlertCircle, Lock } from "lucide-react";
import type { Collaborator, ShareRole } from "@/lib/types";

interface DirectoryUser {
  id: string;
  email: string;
  name: string;
}

interface ShareModalProps {
  documentId: string;
  documentTitle: string;
  ownerName: string;
  ownerEmail: string;
  isOwner: boolean;
  shares: Collaborator[];
  onClose: () => void;
  onSharesChange: (shares: Collaborator[]) => void;
}

export default function ShareModal({
  documentId,
  documentTitle,
  ownerName,
  ownerEmail,
  isOwner,
  shares,
  onClose,
  onSharesChange,
}: ShareModalProps) {
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("editor");
  const [submitting, setSubmitting] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    fetch("/api/users")
      .then((res) => res.json())
      .then((data: { users?: DirectoryUser[] }) => {
        if (active && Array.isArray(data.users)) {
          setDirectoryUsers(data.users);
          if (data.users[0]) {
            setEmail(data.users[0].email);
          }
        }
      })
      .catch(() => {
        // Fallback: user can still type email manually
      });
    return () => {
      active = false;
    };
  }, [isOwner]);

  async function handleShare(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const res = await fetch(`/api/documents/${documentId}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), role }),
      });
      const data = (await res.json()) as {
        share?: Collaborator;
        error?: string;
      };
      if (!res.ok || !data.share) {
        setError(data.error ?? "Failed to share document.");
        return;
      }

      const nextShare = data.share;
      const exists = shares.some((s) => s.userId === nextShare.userId);
      const updated = exists
        ? shares.map((s) => (s.userId === nextShare.userId ? nextShare : s))
        : [...shares, nextShare].sort((a, b) => a.name.localeCompare(b.name));

      onSharesChange(updated);
      setNotice(
        exists
          ? `Updated ${nextShare.name} to ${nextShare.role}.`
          : `Shared with ${nextShare.name} as ${nextShare.role}.`
      );
    } catch {
      setError("Network error while updating access.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke(userId: string, name: string) {
    setError(null);
    setNotice(null);
    setRevokingId(userId);
    try {
      const res = await fetch(`/api/documents/${documentId}/shares/${userId}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to revoke access.");
        return;
      }

      onSharesChange(shares.filter((s) => s.userId !== userId));
      setNotice(`Removed access for ${name}.`);
    } catch {
      setError("Network error while revoking access.");
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-slate-900">
              Share &ldquo;{documentTitle}&rdquo;
            </h2>
            <p className="text-xs text-slate-500">
              Server-side access control is enforced on every document API route.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isOwner ? (
          <form onSubmit={handleShare} className="mb-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor="share-email" className="mb-1 block text-xs font-medium text-slate-700">
                  Collaborator email
                </label>
                {directoryUsers.length > 0 ? (
                  <select
                    id="share-email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                  >
                    {directoryUsers.map((u) => (
                      <option key={u.id} value={u.email}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="share-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="bob@ajaia-demo.test"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                  />
                )}
              </div>

              <div>
                <label htmlFor="share-role" className="mb-1 block text-xs font-medium text-slate-700">
                  Access role
                </label>
                <select
                  id="share-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as ShareRole)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                >
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !email.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              Grant / Update Access
            </button>
          </form>
        ) : (
          <div className="mb-5 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
            <Lock className="h-4 w-4 shrink-0 text-slate-500" />
            <span>Only the document owner can invite or remove collaborators.</span>
          </div>
        )}

        {error && (
          <div className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {notice}
          </div>
        )}

        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            People with access
          </h3>
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{ownerName}</p>
                <p className="truncate text-xs text-slate-500">{ownerEmail}</p>
              </div>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                Owner
              </span>
            </div>

            {shares.length === 0 ? (
              <div className="px-4 py-3 text-sm text-slate-500">
                Not shared with anyone yet.
              </div>
            ) : (
              shares.map((s) => (
                <div key={s.userId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{s.name}</p>
                    <p className="truncate text-xs text-slate-500">{s.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                        s.role === "editor"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {s.role}
                    </span>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => void handleRevoke(s.userId, s.name)}
                        disabled={revokingId === s.userId}
                        title={`Remove ${s.name}`}
                        aria-label={`Remove ${s.name}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        {revokingId === s.userId ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}