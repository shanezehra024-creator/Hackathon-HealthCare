"use client";

import { useEffect, useState } from "react";
import { Calendar, Clock, Eye, Stethoscope } from "lucide-react";
import { formatFullDate, getClinicToday } from "@/lib/clinic";
import { AppShell, getInitials } from "./AppShell";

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

  const booked = appointments.filter((a) => a.status === "BOOKED");
  const todayCount = booked.filter((a) => a.date === getClinicToday()).length;

  return (
    <AppShell
      portalLabel="Doctor Schedule"
      userName={doctor?.name || doctorName}
      roleLabel="Doctor (Read-only)"
      clinicDateLabel={clinicDateLabel}
      navItems={[
        {
          id: "schedule",
          label: "My Schedule",
          icon: <Stethoscope className="h-4 w-4" />,
          active: true,
        },
      ]}
    >
      <section className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#087e83]">
            Doctor Schedule
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#173448] sm:text-3xl">
            {doctor?.name || doctorName}
            <span className="text-[#087e83]">.</span>
          </h1>
          <p className="mt-1 text-sm text-[#657987]">
            {doctor
              ? `${doctor.specialty} · ${scheduleLabel}`
              : "Your read-only appointment schedule."}
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#dce6e9] bg-white px-3.5 py-2 text-xs font-semibold text-[#4f6978]">
          <Eye className="h-4 w-4 text-[#087e83]" />
          Read-only view
        </span>
      </section>

      {error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      <section className="mb-5 grid gap-3 sm:grid-cols-3">
        <article className="flex items-start gap-3 rounded-2xl border border-[#dce6e9] bg-white p-4 shadow-xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e0f5f3] text-[#087e83]">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#657987]">Booked visits</p>
            <strong className="mt-0.5 block text-2xl font-bold text-[#173448]">
              {booked.length}
            </strong>
            <small className="text-[11px] text-[#7a8f9b]">
              Upcoming patients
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
              {todayCount}
            </strong>
            <small className="text-[11px] text-[#7a8f9b]">
              {clinicDateLabel}
            </small>
          </div>
        </article>

        <article className="flex items-start gap-3 rounded-2xl border border-[#dce6e9] bg-white p-4 shadow-xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#efebff] text-[#6d58b8]">
            <Stethoscope className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#657987]">Working hours</p>
            <strong className="mt-0.5 block text-lg font-bold text-[#173448]">
              {doctor ? `${doctor.start_time}–${doctor.end_time}` : "—"}
            </strong>
            <small className="text-[11px] text-[#7a8f9b]">
              {doctor
                ? doctor.working_days.map((d) => DAY_SHORT[d]).join(", ")
                : ""}
            </small>
          </div>
        </article>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#dce6e9] bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-[#edf2f4] px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-[#173448]">
              Scheduled Appointments
            </h2>
            <p className="text-xs text-[#657987]">
              Only appointments assigned to {doctor?.name || doctorName}
            </p>
          </div>
          <span className="rounded-lg bg-[#edf6f5] px-2.5 py-1 text-xs font-bold text-[#087e83]">
            {booked.length} booked
          </span>
        </div>

        {loading ? (
          <p className="p-6 text-xs text-[#657987]">Loading schedule...</p>
        ) : appointments.length === 0 ? (
          <p className="p-6 text-xs text-[#657987]">
            No appointments currently scheduled.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead className="bg-[#f4f8f8] text-[10px] font-bold uppercase tracking-wider text-[#5b7482]">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Time</th>
                  <th className="px-5 py-3">Patient</th>
                  <th className="px-5 py-3">Reason</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2f4]">
                {appointments.map((appt) => (
                  <tr key={appt.id} className="hover:bg-[#f8fcfc]">
                    <td className="px-5 py-3.5 font-medium text-[#173448]">
                      {formatFullDate(appt.date)}
                    </td>
                    <td className="px-5 py-3.5 font-bold text-[#173448]">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-[#087e83]" />
                        {appt.time}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e0f5f3] text-[11px] font-bold text-[#087e83]">
                          {getInitials(appt.patient_name)}
                        </span>
                        <span className="font-bold text-[#173448]">
                          {appt.patient_name}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-[#5b7482]">
                      {appt.reason || "—"}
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
