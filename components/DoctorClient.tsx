"use client";

import { useEffect, useState } from "react";
import { Calendar, Clock, Eye, Stethoscope } from "lucide-react";
import { formatFullDate } from "@/lib/clinic";
import { LogoutButton } from "./LogoutButton";

interface DoctorInfo {
  id: string;
  name: string;
  specialty: string;
  working_days: number[];
  start_time: string;
  end_time: string;
}

interface DoctorAppointment {
  id: number;
  date: string;
  time: string;
  status: "BOOKED" | "CANCELLED";
  reason: string;
  patient_name: string;
}

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function DoctorClient({
  doctorName,
  clinicDateLabel,
}: {
  doctorName: string;
  clinicDateLabel: string;
}) {
  const [doctor, setDoctor] = useState<DoctorInfo | null>(null);
  const [appointments, setAppointments] = useState<DoctorAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch("/api/appointments", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Failed to load schedule.");
          return;
        }
        setDoctor(data.doctor ?? null);
        setAppointments(data.appointments ?? []);
      } catch {
        setError("Network error while loading schedule.");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const scheduleLabel = doctor
    ? `${doctor.working_days.map((d) => DAY_SHORT[d]).join(", ")} · ${doctor.start_time}–${doctor.end_time}`
    : "";

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 sm:text-lg">
                {doctor?.name || doctorName}
              </h1>
              <p className="text-xs text-slate-600">
                {doctor ? `${doctor.specialty} · ${scheduleLabel}` : "Doctor Schedule"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
              <Eye className="h-3.5 w-3.5" />
              Read-only
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
              <Calendar className="h-3.5 w-3.5" />
              Clinic date: {clinicDateLabel}
            </span>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-5">
        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-bold text-slate-900">
              My Schedule ({appointments.filter((a) => a.status === "BOOKED").length} booked)
            </h2>
          </div>

          {loading ? (
            <p className="p-5 text-xs text-slate-500">Loading schedule...</p>
          ) : appointments.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              No appointments currently scheduled.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {appointments.map((appt) => (
                    <tr key={appt.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-slate-800">
                        {formatFullDate(appt.date)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-teal-600" />
                          {appt.time}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {appt.patient_name}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {appt.reason || "—"}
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
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
