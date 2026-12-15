"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { getInitials } from "./AppShell";

const DEMO_ACCOUNTS = [
  { label: "Bilal Hassan", role: "Patient", email: "bilal@shifacare.example", badge: "bg-[#e0f5f3] text-[#087e83]" },
  { label: "Usama Tariq", role: "Patient", email: "usama@shifacare.example", badge: "bg-[#e8f1ff] text-[#2168b9]" },
  { label: "Rabia Anwar", role: "Patient", email: "rabia@shifacare.example", badge: "bg-[#efebff] text-[#6d58b8]" },
  { label: "Hira Siddiqui", role: "Patient", email: "hira@shifacare.example", badge: "bg-[#e3f5e9] text-[#27814d]" },
  { label: "Reception Desk", role: "Reception", email: "reception@shifacare.example", badge: "bg-[#fff4e5] text-[#b4690e]" },
  { label: "Dr. Nadia Rehman", role: "Doctor", email: "nadia@shifacare.example", badge: "bg-[#e0f5f3] text-[#087e83]" },
  { label: "Dr. Kashif Mir", role: "Doctor", email: "kashif@shifacare.example", badge: "bg-[#e8f1ff] text-[#2168b9]" },
  { label: "Dr. Amna Farooq", role: "Doctor", email: "amna@shifacare.example", badge: "bg-[#efebff] text-[#6d58b8]" },
];

export function LoginClient({ clinicDateLabel }: { clinicDateLabel: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="grid min-h-screen bg-white text-[#173448] lg:grid-cols-2">
      {/* Left Clinical Hero Panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#12303d] via-[#164453] to-[#087e83] p-12 text-white lg:flex">
        <div className="pointer-events-none absolute -right-48 top-12 h-[560px] w-[560px] rounded-full border border-white/15" />
        <div className="pointer-events-none absolute -right-64 -top-12 h-[720px] w-[720px] rounded-full border border-white/10" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
            <Stethoscope className="h-6 w-6 text-white" />
          </div>
          <div>
            <div className="text-2xl font-bold tracking-tight">ShifaCare</div>
            <div className="text-[10px] font-bold tracking-[0.22em] text-[#a7e3dc]">
              FAMILY CLINIC · ISLAMABAD
            </div>
          </div>
        </div>

        <div className="relative z-10 my-10 max-w-lg">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-[#b8ece6]">
            <Calendar className="h-3.5 w-3.5" />
            Clinic date: {clinicDateLabel}
          </span>

          <h1 className="mt-5 text-5xl font-bold leading-[1.08] tracking-tight">
            Modern care,{" "}
            <span className="text-[#92dfd5]">scheduled simply.</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#d2e6e9]">
            Book, reschedule, or cancel 30-minute clinic visits in plain English
            or Roman Urdu — with real-time slot verification and clear
            confirmation before anything changes.
          </p>

          <div className="mt-8 space-y-3">
            <div className="flex max-w-sm items-center gap-3.5 rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Sparkles className="h-5 w-5 text-[#92dfd5]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">AI Booking Assistant</div>
                <div className="text-xs text-[#cde4e7]">
                  English &amp; Roman Urdu scheduling
                </div>
              </div>
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#92dfd5]" />
            </div>

            <div className="ml-6 flex max-w-sm items-center gap-3.5 rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <ShieldCheck className="h-5 w-5 text-[#92dfd5]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">Zero Double-Booking</div>
                <div className="text-xs text-[#cde4e7]">
                  Doctor hours &amp; slot rules enforced
                </div>
              </div>
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#92dfd5]" />
            </div>
          </div>
        </div>

        <footer className="relative z-10 text-xs text-[#b8d4d9]">
          Dr. Nadia Rehman · Dr. Kashif Mir · Dr. Amna Farooq · Closed Saturday &amp; Sunday
        </footer>
      </section>

      {/* Right Sign-in Area */}
      <section className="flex flex-col items-center justify-center bg-[#f4f8f8] px-5 py-10 sm:px-10 lg:bg-white">
        <div className="w-full max-w-md">
          {/* Mobile Brand */}
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#087e83] text-white">
                <Stethoscope className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xl font-bold tracking-tight text-[#173448]">
                  Shifa<span className="text-[#087e83]">Care</span>
                </div>
                <div className="text-[9px] font-bold tracking-[0.18em] text-[#657987]">
                  FAMILY CLINIC
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg border border-[#d6e9e6] bg-[#f0f8f7] px-2.5 py-1 text-[11px] font-semibold text-[#236368]">
              <Calendar className="h-3 w-3 text-[#087e83]" />
              {clinicDateLabel}
            </span>
          </div>

          <div className="rounded-2xl border border-[#dce6e9] bg-white p-6 shadow-sm sm:p-8">
            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#087e83]">
              Clinic Portal
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#173448] sm:text-3xl">
              Sign in to ShifaCare
            </h2>
            <p className="mt-1 text-sm text-[#657987]">
              Enter your clinic email or select a demo account below.
            </p>

            <form onSubmit={submitLogin} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="block text-xs font-semibold text-[#173448]"
                >
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="bilal@shifacare.example"
                  className="mt-1.5 w-full rounded-xl border border-[#dce6e9] bg-white px-3.5 py-2.5 text-sm text-[#173448] outline-none transition focus:border-[#087e83] focus:ring-2 focus:ring-[#087e83]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-[#173448]"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Demo123!"
                    className="w-full rounded-xl border border-[#dce6e9] bg-white px-3.5 py-2.5 pr-10 text-sm text-[#173448] outline-none transition focus:border-[#087e83] focus:ring-2 focus:ring-[#087e83]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#657987] hover:bg-[#edf7f6] hover:text-[#087e83]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#087e83] px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-[#087e83]/20 transition hover:bg-[#06696d] disabled:opacity-60"
              >
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </form>

            <div className="mt-6 flex items-center gap-3">
              <span className="h-px flex-1 bg-[#e3ecef]" />
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7a8f9b]">
                Demo Accounts (Demo123!)
              </span>
              <span className="h-px flex-1 bg-[#e3ecef]" />
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const selected = email.toLowerCase() === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => fillAccount(acc.email)}
                    className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition ${
                      selected
                        ? "border-[#087e83] bg-[#eaf7f4]"
                        : "border-[#e1eaec] bg-white hover:border-[#b5d9d6] hover:bg-[#f4fbfa]"
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${acc.badge}`}
                    >
                      {getInitials(acc.label)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[#173448]">
                        {acc.label}
                      </div>
                      <div className="text-[10px] text-[#657987]">
                        {acc.role}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
