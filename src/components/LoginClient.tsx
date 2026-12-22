"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2, AlertCircle } from "lucide-react";

interface LoginClientProps {
  demoPassword: string;
}

const DEMO_ACCOUNTS = [
  { email: "alice@ajaia-demo.test", name: "Alice Reyes", note: "Owns Q1 Brief & Private Checklist" },
  { email: "bob@ajaia-demo.test", name: "Bob Santos", note: "Editor on Alice's Q1 Brief, owns Runbook" },
  { email: "carol@ajaia-demo.test", name: "Carol Lim", note: "Viewer (read-only) on Q1 Brief" },
];

export default function LoginClient({ demoPassword }: LoginClientProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submitCredentials(nextEmail: string, nextPassword: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: nextEmail, password: nextPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Sign-in failed.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitCredentials(email, password);
  }

  function handleDemoClick(demoEmail: string) {
    setEmail(demoEmail);
    if (demoPassword) {
      setPassword(demoPassword);
      void submitCredentials(demoEmail, demoPassword);
    } else {
      setError("Enter the demo password configured for this environment.");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Ajaia Docs Lite</h1>
            <p className="text-xs text-slate-500">
              Lightweight collaborative document editor
            </p>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alice@ajaia-demo.test"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign in
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Seeded Demo Accounts
          </p>
          <div className="space-y-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                disabled={loading}
                onClick={() => handleDemoClick(account.email)}
                className="flex w-full flex-col items-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-blue-300 hover:bg-blue-50 disabled:opacity-60"
              >
                <span className="text-sm font-medium text-slate-900">
                  {account.name}{" "}
                  <span className="font-normal text-slate-500">({account.email})</span>
                </span>
                <span className="text-xs text-slate-600">{account.note}</span>
              </button>
            ))}
          </div>
          {demoPassword && (
            <p className="mt-3 text-center text-xs text-slate-500">
              Clicking a demo account signs you in immediately with the seeded session cookie.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}