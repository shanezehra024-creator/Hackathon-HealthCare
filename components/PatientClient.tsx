"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  LayoutDashboard,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  XCircle,
} from "lucide-react";
import {
  formatFullDateTime,
  formatShortDate,
} from "@/lib/clinic";
import { AppShell, getInitials } from "./AppShell";

interface DoctorInfo {
  id: string;
  name: string;
  specialty: string;
  working_days: number[];
  start_time: string;
  end_time: string;
}

interface AppointmentItem {
  id: number;
  patient_id: string;
  doctor_id: string;
  doctor_name: string;
  doctor_specialty: string;
  date: string;
  time: string;
  status: "BOOKED" | "CANCELLED";
  reason: string;
}

interface SlotOption {
  date: string;
  time: string;
  doctorId: string;
  doctorName: string;
  label: string;
  shortLabel: string;
}

interface MessageMeta {
  kind?: "confirm" | "slots" | "emergency";
  pendingId?: number;
  action?: "book" | "reschedule" | "cancel";
  doctorId?: string;
  doctorName?: string;
  specialty?: string;
  date?: string;
  time?: string;
  newLabel?: string;
  oldDoctorName?: string;
  oldDate?: string;
  oldTime?: string;
  oldLabel?: string;
  resolved?: "confirmed" | "cancelled" | null;
  slots?: SlotOption[];
}

interface ChatMessage {
  id: number | string;
  role: "user" | "assistant";
  content: string;
  meta?: MessageMeta | null;
}

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatDays(days: number[]) {
  if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))) {
    return "Mon–Fri";
  }
  return days.map((d) => DAY_SHORT[d]).join(", ");
}

function doctorBadgeColor(id: string) {
  if (id === "kashif") return "bg-[#e8f1ff] text-[#2168b9]";
  if (id === "amna") return "bg-[#efebff] text-[#6d58b8]";
  return "bg-[#e0f5f3] text-[#087e83]";
}

const QUICK_PROMPTS = [
  "Book Dr. Nadia on Friday at 11",
  "Move my appointment to Friday, same time",
  "Show available doctors",
  "My appointments",
];

type TabView = "overview" | "appointments" | "doctors";

export function PatientClient({
  userName,
  clinicDateLabel,
}: {
  userName: string;
  clinicDateLabel: string;
}) {
  const [tab, setTab] = useState<TabView>("overview");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [doctors, setDoctors] = useState<DoctorInfo[]>([]);
  const [input, setInput] = useState("");
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [sending, setSending] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  async function refreshAppointments() {
    const res = await fetch("/api/appointments", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setAppointments(data.appointments ?? []);
    if (data.doctors) setDoctors(data.doctors);
  }

  async function loadInitial() {
    setLoadingInitial(true);
    try {
      const [chatRes, apptRes] = await Promise.all([
        fetch("/api/chat", { cache: "no-store" }),
        fetch("/api/appointments", { cache: "no-store" }),
      ]);
      if (chatRes.ok) {
        const chatData = await chatRes.json();
        setMessages(chatData.messages ?? []);
      }
      if (apptRes.ok) {
        const apptData = await apptRes.json();
        setAppointments(apptData.appointments ?? []);
        setDoctors(apptData.doctors ?? []);
      }
    } finally {
      setLoadingInitial(false);
    }
  }

  useEffect(() => {
    loadInitial();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, statusText]);

  async function sendChatMessage(
    text: string,
    slot?: { doctorId: string; date: string; time: string }
  ) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setTab("overview");
    setChatError(null);
    setSending(true);
    setStatusText("Understanding your request...");
    if (!slot) setInput("");

    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: tempId, role: "user", content: trimmed },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          slot ? { message: trimmed, slot } : { message: trimmed }
        ),
      });

      if (!res.ok || !res.body) {
        let errMsg = "Could not send message.";
        try {
          const j = await res.json();
          if (j?.error) errMsg = j.error;
        } catch {
          // ignore
        }
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setChatError(errMsg);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let streamCompleted = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const clean = line.trim();
          if (!clean) continue;
          const event = JSON.parse(clean) as {
            type: "status" | "done" | "error";
            text?: string;
            error?: string;
            message?: ChatMessage;
            refreshAppointments?: boolean;
          };

          if (event.type === "status" && event.text) {
            setStatusText(event.text);
          } else if (event.type === "error") {
            setMessages((prev) => prev.filter((m) => m.id !== tempId));
            setChatError(
              event.error || "Assistant error. Nothing was changed."
            );
            streamCompleted = true;
          } else if (event.type === "done" && event.message) {
            streamCompleted = true;
            setMessages((prev) => [...prev, event.message!]);
            if (event.refreshAppointments) {
              await refreshAppointments();
            }
          }
        }
      }

      if (!streamCompleted) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setChatError("Connection ended unexpectedly. Nothing was changed.");
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setChatError(
        "Network error while contacting assistant. Nothing was changed."
      );
    } finally {
      setSending(false);
      setStatusText(null);
    }
  }

  async function handleConfirmDecision(
    pendingId: number,
    decision: "confirm" | "dismiss"
  ) {
    if (confirmingId !== null) return;
    setConfirmingId(pendingId);
    setChatError(null);

    try {
      const res = await fetch("/api/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pendingId, decision }),
      });
      const data = await res.json();

      const outcome =
        decision === "confirm" && res.ok ? "confirmed" : "cancelled";
      setMessages((prev) =>
        prev.map((m) =>
          m.meta?.pendingId === pendingId
            ? { ...m, meta: { ...m.meta, resolved: outcome } }
            : m
        )
      );

      if (!res.ok) {
        const errText = data.error || "Could not process confirmation.";
        if (data.alternatives && data.alternatives.length > 0) {
          setMessages((prev) => [
            ...prev,
            {
              id: `alt-${Date.now()}`,
              role: "assistant",
              content: `${errText} Here are other available slots:`,
              meta: { kind: "slots", slots: data.alternatives },
            },
          ]);
        } else {
          setChatError(errText);
        }
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `confirm-${Date.now()}`,
          role: "assistant",
          content: data.message,
        },
      ]);

      if (!data.dismissed) {
        await refreshAppointments();
      }
    } catch {
      setChatError("Network error while confirming request.");
    } finally {
      setConfirmingId(null);
    }
  }

  const bookedAppointments = appointments.filter((a) => a.status === "BOOKED");
  const cancelledAppointments = appointments.filter(
    (a) => a.status === "CANCELLED"
  );
  const nextVisit = bookedAppointments[0] ?? null;
  const firstName = userName.split(" ")[0];

  return (
    <AppShell
      portalLabel="Patient Portal"
      userName={userName}
      roleLabel="Patient"
      clinicDateLabel={clinicDateLabel}
      navItems={[
        {
          id: "overview",
          label: "Assistant & Overview",
          icon: <LayoutDashboard className="h-4 w-4" />,
          active: tab === "overview",
          onClick: () => setTab("overview"),
        },
        {
          id: "appointments",
          label: "My Appointments",
          icon: <CalendarDays className="h-4 w-4" />,
          active: tab === "appointments",
          onClick: () => setTab("appointments"),
        },
        {
          id: "doctors",
          label: "Clinic Doctors",
          icon: <Stethoscope className="h-4 w-4" />,
          active: tab === "doctors",
          onClick: () => setTab("doctors"),
        },
      ]}
    >
      {/* Page Heading */}
      <section className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#087e83]">
            Patient Portal
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#173448] sm:text-3xl">
            Good morning, {firstName}
            <span className="text-[#087e83]">.</span>
          </h1>
          <p className="mt-1 text-sm text-[#657987]">
            Book, reschedule, or cancel appointments in plain English or Roman Urdu.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setTab("overview");
            sendChatMessage("Book an appointment");
          }}
          disabled={sending}
          className="inline-flex items-center gap-2 rounded-xl bg-[#087e83] px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#087e83]/20 hover:bg-[#06696d] disabled:opacity-50"
        >
          <MessageCircle className="h-4 w-4" />
          Book appointment
        </button>
      </section>

      {/* Summary Stat Cards */}
      <section className="mb-6 grid gap-3 sm:grid-cols-3">
        <article className="flex items-start gap-3.5 rounded-2xl border border-[#dce6e9] bg-white p-4 shadow-xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e0f5f3] text-[#087e83]">
            <Calendar className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#657987]">Upcoming visits</p>
            <strong className="mt-0.5 block text-2xl font-bold text-[#173448]">
              {bookedAppointments.length}
            </strong>
            <small className="text-[11px] text-[#7a8f9b]">
              Confirmed appointments
            </small>
          </div>
        </article>

        <article className="flex items-start gap-3.5 rounded-2xl border border-[#dce6e9] bg-white p-4 shadow-xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e8f1ff] text-[#2168b9]">
            <Clock className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#657987]">Next visit</p>
            <strong className="mt-0.5 block truncate text-lg font-bold text-[#173448]">
              {nextVisit
                ? `${formatShortDate(nextVisit.date).replace(" 2026", "")} · ${nextVisit.time}`
                : "No visit"}
            </strong>
            <small className="block truncate text-[11px] text-[#7a8f9b]">
              {nextVisit ? nextVisit.doctor_name : "Ask the assistant to book"}
            </small>
          </div>
        </article>

        <article className="flex items-start gap-3.5 rounded-2xl border border-[#dce6e9] bg-white p-4 shadow-xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#efebff] text-[#6d58b8]">
            <Stethoscope className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#657987]">Clinic doctors</p>
            <strong className="mt-0.5 block text-2xl font-bold text-[#173448]">
              {doctors.length || 3}
            </strong>
            <small className="text-[11px] text-[#7a8f9b]">
              30-min slots · Mon–Fri
            </small>
          </div>
        </article>
      </section>

      {tab === "appointments" && (
        <section className="rounded-2xl border border-[#dce6e9] bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between border-b border-[#edf2f4] pb-3.5">
            <div>
              <h2 className="text-base font-bold text-[#173448]">
                All my appointments
              </h2>
              <p className="text-xs text-[#657987]">
                Upcoming and cancelled clinic visits
              </p>
            </div>
            <span className="rounded-lg bg-[#edf6f5] px-2.5 py-1 text-xs font-bold text-[#087e83]">
              {appointments.length} total
            </span>
          </div>

          {appointments.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#657987]">
              No appointments yet. Switch to Assistant &amp; Overview to book a visit.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {appointments.map((appt) => (
                <article
                  key={appt.id}
                  className="rounded-xl border border-[#dce6e9] bg-white p-4"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${doctorBadgeColor(appt.doctor_id)}`}
                    >
                      {getInitials(appt.doctor_name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-[#173448]">
                        {appt.doctor_name}
                      </div>
                      <div className="text-xs text-[#657987]">
                        {appt.doctor_specialty}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        appt.status === "BOOKED"
                          ? "bg-[#e6f6ed] text-[#27814f]"
                          : "bg-[#fce9ec] text-[#b44756]"
                      }`}
                    >
                      {appt.status}
                    </span>
                  </div>
                  <div className="mt-3 rounded-lg bg-[#f4f8f8] px-3 py-2 text-xs font-semibold text-[#173448]">
                    {formatFullDateTime(appt.date, appt.time)}
                  </div>
                  {appt.reason && (
                    <p className="mt-2 text-xs text-[#657987]">
                      Note: {appt.reason}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "doctors" && (
        <section className="rounded-2xl border border-[#dce6e9] bg-white p-5 shadow-xs">
          <div className="mb-4 border-b border-[#edf2f4] pb-3.5">
            <h2 className="text-base font-bold text-[#173448]">
              Clinic Doctors
            </h2>
            <p className="text-xs text-[#657987]">
              All appointments are 30 minutes. Closed Saturday &amp; Sunday.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {doctors.map((doc) => (
              <article
                key={doc.id}
                className="flex flex-col justify-between rounded-xl border border-[#dce6e9] p-4"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${doctorBadgeColor(doc.id)}`}
                  >
                    {getInitials(doc.name)}
                  </span>
                  <div>
                    <div className="text-sm font-bold text-[#173448]">
                      {doc.name}
                    </div>
                    <div className="text-xs text-[#657987]">{doc.specialty}</div>
                  </div>
                </div>
                <div className="mt-4 rounded-lg bg-[#f4f8f8] px-3 py-2 text-xs font-medium text-[#355568]">
                  {formatDays(doc.working_days)} · {doc.start_time}–{doc.end_time}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    sendChatMessage(`Check ${doc.name} availability`)
                  }
                  className="mt-3 rounded-lg border border-[#d5e4e4] bg-white px-3 py-2 text-xs font-semibold text-[#087e83] hover:bg-[#edf7f6]"
                >
                  Check availability
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {tab === "overview" && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* AI Booking Assistant Chat */}
          <section className="flex h-[640px] flex-col overflow-hidden rounded-2xl border border-[#dce6e9] bg-white shadow-xs lg:col-span-7 xl:col-span-8">
            <header className="flex items-center gap-3 border-b border-[#dce6e9] px-5 py-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0a9398] to-[#06696d] text-white shadow-xs">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold text-[#173448]">
                  ShifaCare AI Assistant
                </h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#657987]">
                  <span className="h-2 w-2 rounded-full bg-[#2eb88b]" />
                  Online · English &amp; Roman Urdu
                </p>
              </div>
            </header>

            <div className="flex-1 space-y-3.5 overflow-y-auto bg-gradient-to-b from-[#fbfefe] to-white p-4 sm:p-5">
              <div className="flex items-center gap-3 text-[11px] font-medium text-[#8195a1]">
                <span className="h-px flex-1 bg-[#e6eff1]" />
                <span>{clinicDateLabel}</span>
                <span className="h-px flex-1 bg-[#e6eff1]" />
              </div>

              {loadingInitial ? (
                <p className="text-xs text-[#657987]">Loading conversation...</p>
              ) : messages.length === 0 ? (
                <div className="rounded-2xl border border-[#dce6e9] bg-[#f4f8f8] p-4">
                  <p className="text-sm font-bold text-[#173448]">
                    Assalam-o-Alaikum {firstName}!
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#58707d]">
                    Tell me what you need — for example, booking a doctor,
                    moving an appointment to Friday, or checking free slots.
                    Nothing changes until you press <strong>Confirm</strong>.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {QUICK_PROMPTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => sendChatMessage(q)}
                        disabled={sending}
                        className="rounded-lg border border-[#cfe3e2] bg-white px-3 py-1.5 text-xs font-semibold text-[#087e83] hover:bg-[#eaf7f4] disabled:opacity-50"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {messages.map((msg) => {
                const isUser = msg.role === "user";
                const meta = msg.meta;
                const isEmergency = meta?.kind === "emergency";

                return (
                  <div
                    key={msg.id}
                    className={`flex items-start gap-2.5 ${
                      isUser ? "justify-end" : "justify-start"
                    }`}
                  >
                    {!isUser && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e0f5f3] text-[#087e83]">
                        <Sparkles className="h-4 w-4" />
                      </div>
                    )}

                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed whitespace-pre-line ${
                        isUser
                          ? "rounded-tr-sm bg-[#087e83] text-white"
                          : isEmergency
                            ? "rounded-tl-sm border border-rose-300 bg-rose-50 text-rose-950"
                            : "rounded-tl-sm border border-[#e0ebed] bg-[#f3f8f8] text-[#1f3b4d]"
                      }`}
                    >
                      {isEmergency && (
                        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-rose-700">
                          <AlertTriangle className="h-4 w-4" />
                          Emergency Notice
                        </div>
                      )}

                      <p>{msg.content}</p>

                      {/* Confirm / Cancel Card */}
                      {meta?.kind === "confirm" && meta.pendingId && (
                        <div className="mt-3 rounded-xl border border-[#c6e2df] bg-white p-3.5 text-xs text-[#2c4a5d] shadow-xs">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#087e83]">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              {meta.action === "reschedule"
                                ? "Confirm Reschedule"
                                : meta.action === "cancel"
                                  ? "Confirm Cancellation"
                                  : "Confirm Booking"}
                            </span>
                            {meta.resolved === "confirmed" && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#e6f6ed] px-2 py-0.5 text-[10px] font-bold text-[#27814f]">
                                <CheckCircle2 className="h-3 w-3" />
                                Confirmed
                              </span>
                            )}
                            {meta.resolved === "cancelled" && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                <XCircle className="h-3 w-3" />
                                Cancelled
                              </span>
                            )}
                          </div>

                          <div className="text-sm font-bold text-[#173448]">
                            {meta.doctorName}
                            {meta.specialty ? ` · ${meta.specialty}` : ""}
                          </div>

                          {meta.oldLabel && meta.action === "reschedule" && (
                            <div className="mt-2 border-t border-[#ebf2f3] pt-2">
                              <span className="block text-[10px] font-semibold uppercase text-[#7b909c]">
                                Current
                              </span>
                              <span className="font-semibold text-[#546e7d]">
                                {meta.oldLabel}
                              </span>
                            </div>
                          )}

                          {meta.action === "cancel" ? (
                            <div className="mt-2 border-t border-[#ebf2f3] pt-2">
                              <span className="block text-[10px] font-semibold uppercase text-rose-600">
                                Appointment to cancel
                              </span>
                              <span className="font-bold text-rose-700">
                                {meta.oldLabel || meta.newLabel}
                              </span>
                            </div>
                          ) : (
                            <div className="mt-2 border-t border-[#ebf2f3] pt-2">
                              <span className="block text-[10px] font-semibold uppercase text-[#7b909c]">
                                {meta.action === "reschedule"
                                  ? "Proposed new time"
                                  : "Appointment time"}
                              </span>
                              <span className="font-bold text-[#087e83]">
                                {meta.newLabel}
                              </span>
                            </div>
                          )}

                          {!meta.resolved && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={confirmingId === meta.pendingId}
                                onClick={() =>
                                  handleConfirmDecision(
                                    meta.pendingId!,
                                    "confirm"
                                  )
                                }
                                className="rounded-lg bg-[#087e83] px-4 py-2 text-xs font-bold text-white hover:bg-[#06696d] disabled:opacity-50"
                              >
                                {confirmingId === meta.pendingId
                                  ? "Saving..."
                                  : "Confirm"}
                              </button>
                              <button
                                type="button"
                                disabled={confirmingId === meta.pendingId}
                                onClick={() =>
                                  handleConfirmDecision(
                                    meta.pendingId!,
                                    "dismiss"
                                  )
                                }
                                className="rounded-lg border border-[#d5e4e4] bg-white px-4 py-2 text-xs font-bold text-[#355568] hover:bg-[#f4f8f8] disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Offered Slot Buttons */}
                      {meta?.kind === "slots" &&
                        Array.isArray(meta.slots) &&
                        meta.slots.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {meta.slots.map((slot) => (
                              <button
                                key={`${slot.doctorId}-${slot.date}-${slot.time}`}
                                type="button"
                                disabled={sending}
                                onClick={() =>
                                  sendChatMessage(slot.label, {
                                    doctorId: slot.doctorId,
                                    date: slot.date,
                                    time: slot.time,
                                  })
                                }
                                className="rounded-lg border border-[#bfe0dd] bg-white px-3 py-1.5 text-xs font-semibold text-[#087e83] transition hover:bg-[#087e83] hover:text-white disabled:opacity-50"
                              >
                                {formatShortDate(slot.date)} · {slot.time}
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  </div>
                );
              })}

              {statusText && (
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#e0f5f3] text-[#087e83]">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div className="inline-flex items-center gap-2.5 rounded-2xl rounded-tl-sm border border-[#d5ebe8] bg-[#eef8f7] px-3.5 py-2.5 text-xs font-semibold text-[#087e83]">
                    <span className="flex gap-1">
                      <i className="typing-dot-1 h-1.5 w-1.5 rounded-full bg-[#087e83]" />
                      <i className="typing-dot-2 h-1.5 w-1.5 rounded-full bg-[#087e83]" />
                      <i className="typing-dot-3 h-1.5 w-1.5 rounded-full bg-[#087e83]" />
                    </span>
                    {statusText}
                  </div>
                </div>
              )}

              {chatError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {chatError}
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            <footer className="border-t border-[#dce6e9] bg-white px-4 py-3">
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.slice(0, 3).map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => sendChatMessage(q)}
                    className="rounded-md border border-[#dce6e9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#4a6a78] hover:bg-[#eef8f7] hover:text-[#087e83] disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendChatMessage(input);
                }}
                className="flex items-center gap-2 rounded-xl border border-[#cbdce0] bg-white p-1.5 focus-within:border-[#087e83] focus-within:ring-2 focus-within:ring-[#087e83]/15"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={sending}
                  placeholder="Ask in English or Roman Urdu (e.g. 'parson busy hoon, Friday kar do')..."
                  className="flex-1 bg-transparent px-2.5 py-1.5 text-sm text-[#173448] outline-none placeholder:text-[#8ba0ac]"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  aria-label="Send message"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#087e83] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#06696d] disabled:opacity-45"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>

              <p className="mt-2 flex items-center justify-center gap-1 text-[10px] text-[#7c929e]">
                <ShieldCheck className="h-3 w-3 text-[#087e83]" />
                Scheduling only · Not for medical diagnosis or emergencies
              </p>
            </footer>
          </section>

          {/* Right Column: My appointments + Our doctors */}
          <aside className="space-y-5 lg:col-span-5 xl:col-span-4">
            <section className="rounded-2xl border border-[#dce6e9] bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between border-b border-[#edf2f4] pb-3">
                <div>
                  <h2 className="text-sm font-bold text-[#173448]">
                    My appointments
                  </h2>
                  <p className="text-[11px] text-[#657987]">
                    Updates right after you confirm
                  </p>
                </div>
                <span className="rounded-lg bg-[#edf6f5] px-2.5 py-1 text-xs font-bold text-[#087e83]">
                  {bookedAppointments.length} booked
                </span>
              </div>

              {loadingInitial ? (
                <p className="text-xs text-[#657987]">Loading appointments...</p>
              ) : bookedAppointments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#d2e2e5] bg-[#f7fbfb] px-4 py-6 text-center">
                  <Calendar className="mx-auto h-7 w-7 text-[#7aa8aa]" />
                  <p className="mt-2 text-xs font-semibold text-[#173448]">
                    No upcoming appointments
                  </p>
                  <p className="mt-1 text-[11px] text-[#657987]">
                    Start a conversation to find a slot that suits you.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {bookedAppointments.map((appt) => (
                    <li
                      key={appt.id}
                      className="rounded-xl border border-[#dce6e9] bg-white p-3.5"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${doctorBadgeColor(appt.doctor_id)}`}
                        >
                          {getInitials(appt.doctor_name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[#173448]">
                            {appt.doctor_name}
                          </p>
                          <p className="text-[11px] text-[#657987]">
                            {appt.doctor_specialty}
                          </p>
                        </div>
                        <span className="rounded-full bg-[#e6f6ed] px-2.5 py-0.5 text-[10px] font-bold text-[#27814f]">
                          Booked
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-[#f4f8f8] px-2.5 py-2 text-xs font-semibold text-[#173448]">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-[#087e83]" />
                        {formatFullDateTime(appt.date, appt.time)}
                      </div>
                      {appt.reason && (
                        <p className="mt-1.5 text-[11px] text-[#657987]">
                          Note: {appt.reason}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {cancelledAppointments.length > 0 && (
                <div className="mt-4 border-t border-[#edf2f4] pt-3">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-[#7c929e]">
                    Cancelled
                  </p>
                  <ul className="space-y-2">
                    {cancelledAppointments.map((appt) => (
                      <li
                        key={appt.id}
                        className="rounded-lg border border-[#e6edf0] bg-[#f8fbfb] px-3 py-2 text-xs text-[#657987]"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#355568]">
                            {appt.doctor_name}
                          </span>
                          <span className="rounded-full bg-[#fce9ec] px-2 py-0.5 text-[10px] font-bold text-[#b44756]">
                            Cancelled
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px]">
                          {formatFullDateTime(appt.date, appt.time)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-[#dce6e9] bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between border-b border-[#edf2f4] pb-3">
                <div>
                  <h2 className="text-sm font-bold text-[#173448]">
                    Our doctors
                  </h2>
                  <p className="text-[11px] text-[#657987]">
                    Meet your care team
                  </p>
                </div>
                <Stethoscope className="h-4 w-4 text-[#087e83]" />
              </div>
              <ul className="divide-y divide-[#edf2f4]">
                {doctors.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${doctorBadgeColor(doc.id)}`}
                    >
                      {getInitials(doc.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[#173448]">
                        {doc.name}
                      </p>
                      <p className="text-[11px] text-[#657987]">
                        {doc.specialty}
                      </p>
                      <p className="text-[10px] text-[#7c929e]">
                        {formatDays(doc.working_days)} · {doc.start_time}–
                        {doc.end_time}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      )}
    </AppShell>
  );
}
