"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Stethoscope, ShieldCheck } from "lucide-react";

const DEMO_ACCOUNTS = [
  { label: "Bilal Hassan", role: "Patient", email: "bilal@shifacare.example" },
  { label: "Usama Tariq", role: "Patient", email: "usama@shifacare.example" },
  { label: "Rabia Anwar", role: "Patient", email: "rabia@shifacare.example" },
  { label: "Hira Siddiqui", role: "Patient", email: "hira@shifacare.example" },
  { label: "Reception", role: "Reception", email: "reception@shifacare.example" },
  { label: "Dr. Nadia Rehman", role: "Doctor", email: "nadia@shifacare.example" },
  { label: "Dr. Kashif Mir", role: "Doctor", email: "kashif@shifacare.example" },
  { label: "Dr. Amna Farooq", role: "Doctor", email: "amna@shifacare.example" },
];

export function LoginClient({ clinicDateLabel }: { clinicDateLabel: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submitLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }
      router.push(data.redirectTo || "/patient");
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }

  function fillAccount(accountEmail: string) {
    setEmail(accountEmail);
    setPassword("Demo123!");
    setError(null);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-teal-50/70 to-slate-50 px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-sm">
            <Stethoscope className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            ShifaCare Family Clinic
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Islamabad · AI Appointment Assistant
          </p>
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
            <Calendar className="h-3.5 w-3.5" />
            Clinic date: {clinicDateLabel}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <form onSubmit={submitLogin} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-slate-700"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="bilal@shifacare.example"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="mb-2.5 flex items-center justify-between text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-medium">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
                Demo Accounts
              </span>
              <span>Password: Demo123!</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillAccount(acc.email)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-left text-xs transition hover:border-teal-300 hover:bg-teal-50/60"
                >
                  <div className="font-semibold text-slate-800">{acc.label}</div>
                  <div className="text-[11px] text-slate-500">{acc.role}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
