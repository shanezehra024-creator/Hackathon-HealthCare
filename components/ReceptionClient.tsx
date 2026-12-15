"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CalendarCheck,
  Clock,
  History,
  LayoutDashboard,
  RefreshCw,
  RotateCcw,
  Search,
  Stethoscope,
  XCircle,
} from "lucide-react";
import { formatFullDate, getClinicToday } from "@/lib/clinic";
import { AppShell, getInitials } from "./AppShell";

interface DoctorInfo {
  id: string;
  name: string;
  specialty: string;
}

interface ReceptionAppointment {
  id: number;
  patient_id: string;
  patient_name: string;
  patient_email: string;
  doctor_id: string;
  doctor_name: string;
  doctor_specialty: string;
  date: string;
  time: string;
  status: "BOOKED" | "CANCELLED";
  reason: string;
}

interface ChangeLogItem {
  id: number;
  appointment_id: number | null;
  action: "book" | "reschedule" | "cancel";
  summary: string;
  actor_role: string;
  patient_name: string;
  doctor_name: string;
  created_at: string;
}

type ReceptionView = "overview" | "appointments" | "history";

export function ReceptionClient({
  clinicDateLabel,
}: {
  clinicDateLabel: string;
}) {
  const [view, setView] = useState<ReceptionView>("overview");
  const [doctors, setDoctors] = useState<DoctorInfo[]>([]);
  const [appointments, setAppointments] = useState<ReceptionAppointment[]>([]);
  const [changeLog, setChangeLog] = useState<ChangeLogItem[]>([]);
  const [search, setSearch] = useState("");
  const [doctorFilter, setDoctorFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (doctorFilter) params.set("doctor", doctorFilter);
      if (dateFilter) params.set("date", dateFilter);
      const qs = params.toString();
      const res = await fetch(`/api/appointments${qs ? `?${qs}` : ""}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load appointments.");
        return;
      }
      setDoctors(data.doctors ?? []);
      setAppointments(data.appointments ?? []);
      setChangeLog(data.changeLog ?? []);
    } catch {
      setError("Network error while loading appointments.");
    } finally {
      setLoading(false);
    }
  }, [doctorFilter, dateFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleResetDemo() {
    if (resetting) return;
    setResetting(true);
    setBanner(null);
    setError(null);
    try {
      const res = await fetch("/api/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Reset failed.");
        return;
      }
      setSearch("");
      setDoctorFilter("");
      setDateFilter("");
      setBanner("Demo data reset to the 3 initial booked appointments.");
      await loadData();
    } catch {
      setError("Network error while resetting demo data.");
    } finally {
      setResetting(false);
    }
  }

  const todayYmd = getClinicToday();
  const visibleAppointments = appointments.filter((a) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      a.patient_name.toLowerCase().includes(q) ||
      a.patient_email.toLowerCase().includes(q) ||
      a.doctor_name.toLowerCase().includes(q)
    );
  });

  const booked = appointments.filter((a) => a.status === "BOOKED");
  const cancelled = appointments.filter((a) => a.status === "CANCELLED");
  const todayBooked = booked.filter((a) => a.date === todayYmd);

  return (
    <AppShell
      portalLabel="Reception Portal"
      userName="Reception"
      roleLabel="Reception"
      clinicDateLabel={clinicDateLabel}
      navItems={[
        {
          id: "overview",
          label: "Clinic Overview",
          icon: <LayoutDashboard className="h-4 w-4" />,
          active: view === "overview",
          onClick: () => setView("overview"),
        },
        {
          id: "appointments",
          label: "All Appointments",
          icon: <Calendar className="h-4 w-4" />,
          active: view === "appointments",
          onClick: () => setView("appointments"),
        },
        {
          id: "history",
          label: "Change History",
          icon: <History className="h-4 w-4" />,
          active: view === "history",
          onClick: () => setView("history"),
        },
      ]}
    >
      {/* Page Heading */}
      <section className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#087e83]">
            Reception Portal
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#173448] sm:text-3xl">
            Clinic overview<span className="text-[#087e83]">.</span>
          </h1>
          <p className="mt-1 text-sm text-[#657987]">
            Monitor every patient booking, filter by doctor or date, and inspect change history.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetDemo}
          disabled={resetting}
          className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 shadow-xs hover:bg-amber-100 disabled:opacity-50"
        >
          <RotateCcw className="h-4 w-4" />
          {resetting ? "Resetting..." : "Reset demo data"}
        </button>
      </section>

      {banner && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {banner}
        </div>
      )}
      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Stat Cards */}
      {view === "overview" && (
        <>
          <section className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <article className="flex items-start gap-3 rounded-2xl border border-[#dce6e9] bg-white p-4 shadow-xs">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e0f5f3] text-[#087e83]">
                <Calendar className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#657987]">
                  Total records
                </p>
                <strong className="mt-0.5 block text-2xl font-bold text-[#173448]">
                  {appointments.length}
                </strong>
                <small className="text-[11px] text-[#7a8f9b]">
                  Filtered results
                </small>
              </div>
            </article>

            <article className="flex items-start gap-3 rounded-2xl border border-[#dce6e9] bg-white p-4 shadow-xs">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e6f6ed] text-[#27814f]">
                <CalendarCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#657987]">Booked</p>
                <strong className="mt-0.5 block text-2xl font-bold text-[#173448]">
                  {booked.length}
                </strong>
                <small className="text-[11px] text-[#7a8f9b]">
                  Active visits
                </small>
              </div>
            </article>

            <article className="flex items-start gap-3 rounded-2xl border border-[#dce6e9] bg-white p-4 shadow-xs">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f1ff] text-[#2168b9]">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#657987]">
                  Today&apos;s visits
                </p>
                <strong className="mt-0.5 block text-2xl font-bold text-[#173448]">
                  {todayBooked.length}
                </strong>
                <small className="text-[11px] text-[#7a8f9b]">
                  {clinicDateLabel}
                </small>
              </div>
            </article>

            <article className="flex items-start gap-3 rounded-2xl border border-[#dce6e9] bg-white p-4 shadow-xs">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fce9ec] text-[#b44756]">
                <XCircle className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#657987]">Cancelled</p>
                <strong className="mt-0.5 block text-2xl font-bold text-[#173448]">
                  {cancelled.length}
                </strong>
                <small className="text-[11px] text-[#7a8f9b]">
                  Freed slots
                </small>
              </div>
            </article>
          </section>

          {/* Booked visits by doctor */}
          <section className="mb-5 rounded-2xl border border-[#dce6e9] bg-white p-5 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#173448]">
                  Booked visits by doctor
                </h2>
                <p className="text-xs text-[#657987]">
                  Current confirmed clinic load
                </p>
              </div>
              <Stethoscope className="h-4 w-4 text-[#087e83]" />
            </div>
            <div className="space-y-3">
              {doctors.map((d) => {
                const count = booked.filter((a) => a.doctor_id === d.id).length;
                const pct = booked.length ? (count / booked.length) * 100 : 0;
                return (
                  <div
                    key={d.id}
                    className="grid grid-cols-[150px_1fr_32px] items-center gap-3 text-xs sm:grid-cols-[200px_1fr_32px]"
                  >
                    <span className="truncate font-semibold text-[#173448]">
                      {d.name}
                    </span>
                    <div className="h-2.5 overflow-hidden rounded-full bg-[#e6eff0]">
                      <div
                        className="h-full rounded-full bg-[#087e83] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <strong className="text-right text-[#173448]">
                      {count}
                    </strong>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* Appointments Table */}
      {(view === "overview" || view === "appointments") && (
        <section className="mb-5 overflow-hidden rounded-2xl border border-[#dce6e9] bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf2f4] px-5 py-4">
            <div>
              <h2 className="text-base font-bold text-[#173448]">
                Appointments
              </h2>
              <p className="text-xs text-[#657987]">
                All patient bookings across the clinic
              </p>
            </div>
            <span className="rounded-lg bg-[#edf6f5] px-2.5 py-1 text-xs font-bold text-[#087e83]">
              {visibleAppointments.length} records
            </span>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2.5 border-b border-[#edf2f4] bg-[#fbfdfd] px-5 py-3.5">
            <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-[#dce6e9] bg-white px-3 py-2">
              <Search className="h-4 w-4 text-[#7c929e]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patient or doctor..."
                className="w-full bg-transparent text-xs text-[#173448] outline-none placeholder:text-[#8ba0ac]"
              />
            </div>

            <select
              aria-label="Filter by doctor"
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
              className="rounded-xl border border-[#dce6e9] bg-white px-3 py-2 text-xs font-medium text-[#173448] outline-none focus:border-[#087e83]"
            >
              <option value="">All doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <input
              aria-label="Filter by date"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-xl border border-[#dce6e9] bg-white px-3 py-2 text-xs font-medium text-[#173448] outline-none focus:border-[#087e83]"
            />

            {(search || doctorFilter || dateFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setDoctorFilter("");
                  setDateFilter("");
                }}
                className="text-xs font-semibold text-[#087e83] hover:underline"
              >
                Clear filters
              </button>
            )}

            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#dce6e9] bg-white px-3 py-2 text-xs font-semibold text-[#355568] hover:bg-[#f0f7f6] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-left text-xs">
              <thead className="bg-[#f4f8f8] text-[10px] font-bold uppercase tracking-wider text-[#5b7482]">
                <tr>
                  <th className="px-5 py-3">Patient</th>
                  <th className="px-5 py-3">Doctor</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Time</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2f4]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-8 text-center text-xs text-[#657987]"
                    >
                      Loading appointments...
                    </td>
                  </tr>
                ) : visibleAppointments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-8 text-center text-xs text-[#657987]"
                    >
                      No appointments match the current filter.
                    </td>
                  </tr>
                ) : (
                  visibleAppointments.map((appt) => (
                    <tr key={appt.id} className="hover:bg-[#f8fcfc]">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e0f5f3] text-[11px] font-bold text-[#087e83]">
                            {getInitials(appt.patient_name)}
                          </span>
                          <div>
                            <div className="font-bold text-[#173448]">
                              {appt.patient_name}
                            </div>
                            <div className="text-[11px] text-[#7c929e]">
                              {appt.patient_email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-[#173448]">
                          {appt.doctor_name}
                        </div>
                        <div className="text-[11px] text-[#7c929e]">
                          {appt.doctor_specialty}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-[#2c4a5d]">
                        {formatFullDate(appt.date)}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-[#173448]">
                        {appt.time}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                            appt.status === "BOOKED"
                              ? "bg-[#e6f6ed] text-[#27814f]"
                              : "bg-[#fce9ec] text-[#b44756]"
                          }`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {appt.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-[#5b7482]">
                        {appt.reason || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Change History */}
      {(view === "overview" || view === "history") && (
        <section className="rounded-2xl border border-[#dce6e9] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between border-b border-[#edf2f4] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#173448]">
                Change History
              </h2>
              <p className="text-xs text-[#657987]">
                Audit trail of bookings, reschedules, and cancellations
              </p>
            </div>
            <History className="h-4 w-4 text-[#087e83]" />
          </div>

          {changeLog.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d2e2e5] bg-[#f7fbfb] px-4 py-6 text-center text-xs text-[#657987]">
              No changes recorded yet since the last seed or reset.
            </div>
          ) : (
            <ul className="divide-y divide-[#edf2f4]">
              {changeLog.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="text-sm font-bold text-[#173448]">
                      {item.patient_name} · {item.doctor_name}
                    </p>
                    <p className="mt-0.5 text-xs text-[#4f6978]">
                      {item.summary}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#edf6f5] px-2.5 py-1 text-[10px] font-bold uppercase text-[#087e83]">
                    {item.action}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </AppShell>
  );
}
