"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Send,
  Stethoscope,
  XCircle,
} from "lucide-react";
import { formatFullDateTime, formatShortDate } from "@/lib/clinic";
import { LogoutButton } from "./LogoutButton";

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

const QUICK_PROMPTS = [
  "Book Dr. Nadia on Friday at 11",
  "Move my appointment to Friday, same time",
  "My appointments",
];

export function PatientClient({
  userName,
  clinicDateLabel,
}: {
  userName: string;
  clinicDateLabel: string;
}) {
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

    setChatError(null);
    setSending(true);
    setStatusText("Connecting to ShifaCare assistant...");
    if (!slot) setInput("");

    // Show user message optimistically; remove if AI fails before saving.
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: tempId, role: "user", content: trimmed },
    ]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(slot ? { message: trimmed, slot } : { message: trimmed }),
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
            setChatError(event.error || "Assistant error. Nothing was changed.");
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
      setChatError("Network error while contacting assistant. Nothing was changed.");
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

      const outcome = decision === "confirm" && res.ok ? "confirmed" : "cancelled";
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
                ShifaCare Family Clinic
              </h1>
              <p className="text-xs text-slate-600">
                Patient: <span className="font-semibold">{userName}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
              <Calendar className="h-3.5 w-3.5" />
              Clinic date: {clinicDateLabel}
            </span>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 lg:grid-cols-3">
        {/* My Appointments & Clinic Doctors (shown above chat on mobile for quick visibility, right column on desktop) */}
        <aside className="space-y-4 lg:order-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                My appointments
              </h2>
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
                {bookedAppointments.length} booked
              </span>
            </div>

            {loadingInitial ? (
              <p className="text-xs text-slate-500">Loading appointments...</p>
            ) : bookedAppointments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                You have no active appointments. Ask the assistant to book one!
              </p>
            ) : (
              <ul className="space-y-2.5">
                {bookedAppointments.map((appt) => (
                  <li
                    key={appt.id}
                    className="rounded-xl border border-teal-100 bg-teal-50/40 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {appt.doctor_name}
                        </p>
                        <p className="text-xs text-slate-600">
                          {appt.doctor_specialty}
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        BOOKED
                      </span>
                    </div>
                    <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-teal-900">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      {formatFullDateTime(appt.date, appt.time)}
                    </p>
                    {appt.reason && (
                      <p className="mt-1 text-xs text-slate-500">
                        Note: {appt.reason}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {cancelledAppointments.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-semibold text-slate-500">
                  Past / Cancelled
                </p>
                <ul className="space-y-1.5">
                  {cancelledAppointments.map((appt) => (
                    <li
                      key={appt.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-500"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-700">
                          {appt.doctor_name}
                        </span>
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          CANCELLED
                        </span>
                      </div>
                      <p className="mt-0.5">
                        {formatFullDateTime(appt.date, appt.time)}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-2.5 text-sm font-bold text-slate-900">
              Clinic Doctors
            </h2>
            <ul className="space-y-2 text-xs">
              {doctors.map((doc) => (
                <li
                  key={doc.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
                >
                  <p className="font-semibold text-slate-800">{doc.name}</p>
                  <p className="text-slate-600">
                    {doc.specialty} · {formatDays(doc.working_days)}{" "}
                    {doc.start_time}–{doc.end_time}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </aside>

        {/* Booking Assistant Chat */}
        <section className="flex h-[74vh] min-h-[480px] flex-col rounded-2xl border border-slate-200 bg-white shadow-sm lg:order-1 lg:col-span-2">
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-bold text-slate-900">
              AI Booking Assistant
            </h2>
            <p className="text-xs text-slate-500">
              Type in English or Roman Urdu to book, reschedule, or cancel. Changes save only after you confirm.
            </p>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {loadingInitial ? (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading chat...
              </div>
            ) : messages.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <p className="font-medium text-slate-900">
                  Assalam-o-Alaikum {userName.split(" ")[0]}!
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Tell me how I can help with your appointment. Try one of these:
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendChatMessage(q)}
                      disabled={sending}
                      className="rounded-full border border-teal-200 bg-white px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50 disabled:opacity-50"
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
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-line ${
                      isUser
                        ? "bg-teal-600 text-white"
                        : isEmergency
                          ? "border border-rose-300 bg-rose-50 text-rose-900"
                          : "border border-slate-200 bg-slate-50 text-slate-800"
                    }`}
                  >
                    {isEmergency && (
                      <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-rose-700">
                        <AlertTriangle className="h-4 w-4" />
                        Emergency Notice
                      </div>
                    )}

                    <p>{msg.content}</p>

                    {/* Confirm / Cancel Card */}
                    {meta?.kind === "confirm" && meta.pendingId && (
                      <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-xs">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="font-bold uppercase tracking-wide text-teal-700">
                            {meta.action === "reschedule"
                              ? "Confirm Reschedule"
                              : meta.action === "cancel"
                                ? "Confirm Cancellation"
                                : "Confirm Booking"}
                          </span>
                          {meta.resolved === "confirmed" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" />
                              Confirmed
                            </span>
                          )}
                          {meta.resolved === "cancelled" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                              <XCircle className="h-3 w-3" />
                              Cancelled
                            </span>
                          )}
                        </div>

                        <p className="font-semibold text-slate-900">
                          {meta.doctorName}{" "}
                          {meta.specialty ? `(${meta.specialty})` : ""}
                        </p>

                        {meta.oldLabel && meta.action === "reschedule" && (
                          <p className="mt-1 text-slate-500">
                            <span className="font-medium text-slate-700">
                              Old:
                            </span>{" "}
                            {meta.oldLabel}
                          </p>
                        )}

                        {meta.action === "cancel" ? (
                          <p className="mt-1 text-rose-700">
                            <span className="font-medium">Appointment:</span>{" "}
                            {meta.oldLabel || meta.newLabel}
                          </p>
                        ) : (
                          <p className="mt-1 text-teal-900">
                            <span className="font-medium">
                              {meta.action === "reschedule" ? "New:" : "When:"}
                            </span>{" "}
                            {meta.newLabel}
                          </p>
                        )}

                        {!meta.resolved && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={confirmingId === meta.pendingId}
                              onClick={() =>
                                handleConfirmDecision(meta.pendingId!, "confirm")
                              }
                              className="rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                            >
                              {confirmingId === meta.pendingId
                                ? "Processing..."
                                : "Confirm"}
                            </button>
                            <button
                              type="button"
                              disabled={confirmingId === meta.pendingId}
                              onClick={() =>
                                handleConfirmDecision(meta.pendingId!, "dismiss")
                              }
                              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Offered Free Slot Buttons */}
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
                              className="rounded-lg border border-teal-300 bg-white px-2.5 py-1.5 text-xs font-medium text-teal-800 shadow-xs transition hover:bg-teal-600 hover:text-white disabled:opacity-50"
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
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-medium text-teal-800">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {statusText}
                </div>
              </div>
            )}

            {chatError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
                {chatError}
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendChatMessage(input);
            }}
            className="flex items-center gap-2 border-t border-slate-200 p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Type your message (e.g. 'parson busy hoon, Friday kar do')..."
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
