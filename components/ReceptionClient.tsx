"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  History,
  RefreshCw,
  RotateCcw,
  Stethoscope,
} from "lucide-react";
import { formatFullDate } from "@/lib/clinic";
import { LogoutButton } from "./LogoutButton";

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

export function ReceptionClient({
  clinicDateLabel,
}: {
  clinicDateLabel: string;
}) {
  const [doctors, setDoctors] = useState<DoctorInfo[]>([]);
  const [appointments, setAppointments] = useState<ReceptionAppointment[]>([]);
  const [changeLog, setChangeLog] = useState<ChangeLogItem[]>([]);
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

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 sm:text-lg">
                Reception Desk
              </h1>
              <p className="text-xs text-slate-600">
                ShifaCare Family Clinic, Islamabad
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
              <Calendar className="h-3.5 w-3.5" />
              Clinic date: {clinicDateLabel}
            </span>
            <button
              type="button"
              onClick={handleResetDemo}
              disabled={resetting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              {resetting ? "Resetting..." : "Reset demo data"}
            </button>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-5">
        {banner && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
            {banner}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* Filters */}
        <section className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="doctor-filter"
                className="block text-xs font-semibold text-slate-600"
              >
                Filter by doctor
              </label>
              <select
                id="doctor-filter"
                value={doctorFilter}
                onChange={(e) => setDoctorFilter(e.target.value)}
                className="mt-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal-600"
              >
                <option value="">All doctors</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.specialty})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="date-filter"
                className="block text-xs font-semibold text-slate-600"
              >
                Filter by date
              </label>
              <input
                id="date-filter"
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="mt-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal-600"
              />
            </div>

            {(doctorFilter || dateFilter) && (
              <button
                type="button"
                onClick={() => {
                  setDoctorFilter("");
                  setDateFilter("");
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Clear filters
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </section>

        {/* Appointments Table */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-bold text-slate-900">
              All Appointments ({appointments.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Doctor</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-xs text-slate-500"
                    >
                      Loading appointments...
                    </td>
                  </tr>
                ) : appointments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-xs text-slate-500"
                    >
                      No appointments match the current filter.
                    </td>
                  </tr>
                ) : (
                  appointments.map((appt) => (
                    <tr key={appt.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {appt.patient_name}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div>{appt.doctor_name}</div>
                        <div className="text-xs text-slate-500">
                          {appt.doctor_specialty}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {formatFullDate(appt.date)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {appt.time}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            appt.status === "BOOKED"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {appt.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {appt.reason || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Change History */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <History className="h-4 w-4 text-teal-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Change History
            </h2>
          </div>

          {changeLog.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
              No changes recorded yet since the last seed or reset.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {changeLog.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {item.patient_name} · {item.doctor_name}
                    </p>
                    <p className="text-xs text-slate-600">{item.summary}</p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold uppercase text-slate-700">
                    {item.action}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
