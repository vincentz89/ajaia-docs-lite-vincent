"use client";

import { useState } from "react";
import { X, FileUp, Loader2, AlertCircle } from "lucide-react";
import { MAX_UPLOAD_BYTES, type DocumentSummary } from "@/lib/types";

interface UploadModalProps {
  onClose: () => void;
  onImported: (doc: DocumentSummary) => void;
}

export default function UploadModal({ onClose, onImported }: UploadModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".txt") && !lower.endsWith(".md")) {
      setSelectedFile(null);
      setError("Unsupported file type. Please choose a .txt or .md file.");
      return;
    }
    if (file.size === 0) {
      setSelectedFile(null);
      setError("The selected file is empty.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setSelectedFile(null);
      setError("File exceeds the 1 MB maximum size limit.");
      return;
    }

    setSelectedFile(file);
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setError("Select a .txt or .md file first.");
      return;
    }

    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const res = await fetch("/api/documents/import", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        document?: DocumentSummary;
        error?: string;
      };
      if (!res.ok || !data.document) {
        setError(data.error ?? "Import failed.");
        return;
      }

      onImported(data.document);
    } catch {
      setError("Network error while importing file.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Import File to New Document</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-sm text-slate-600">
          Supported formats: <strong>.txt</strong> and <strong>.md</strong> only (max{" "}
          <strong>1 MB</strong>, plain UTF-8 text). Markdown headings, bold/italic, and lists
          are converted into editable rich text; raw HTML is kept inert as plain text.
        </p>

        <form onSubmit={handleUpload} className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center transition hover:border-blue-400 hover:bg-blue-50/50">
            <FileUp className="mb-2 h-8 w-8 text-slate-400" />
            <span className="text-sm font-medium text-slate-700">
              {selectedFile ? selectedFile.name : "Click to select a .txt or .md file"}
            </span>
            <span className="mt-1 text-xs text-slate-500">
              {selectedFile
                ? `${Math.max(1, Math.round(selectedFile.size / 1024))} KB`
                : "Max size: 1 MB"}
            </span>
            <input
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={uploading}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
              Import & Open
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}