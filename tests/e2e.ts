import assert from "node:assert/strict";

const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:3006";

async function login(email: string, password = "Demo123!"): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  const setCookie = res.headers.get("set-cookie");
  assert.ok(setCookie, `Missing session cookie for ${email}`);
  return setCookie.split(";")[0];
}

async function sendChat(
  cookie: string,
  message: string,
  slot?: { doctorId: string; date: string; time: string }
) {
  const res = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
    },
    body: JSON.stringify(slot ? { message, slot } : { message }),
  });
  assert.equal(res.status, 200, `Chat HTTP ${res.status} for "${message}"`);
  const text = await res.text();
  const events = text
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  const statuses = events.filter((e) => e.type === "status").map((e) => e.text);
  assert.ok(statuses.length >= 1, `Expected streamed status for "${message}"`);

  const errEvent = events.find((e) => e.type === "error");
  assert.ok(!errEvent, `Chat returned error for "${message}": ${errEvent?.error}`);

  const doneEvent = events.find((e) => e.type === "done");
  assert.ok(doneEvent?.message, `Missing done event for "${message}"`);
  return { statuses, message: doneEvent.message };
}

async function run() {
  console.log("Running ShifaCare E2E acceptance suite against", BASE);

  // Reset first
  const receptionCookie = await login("reception@shifacare.example");
  const resetRes = await fetch(`${BASE}/api/reset`, {
    method: "POST",
    headers: { Cookie: receptionCookie },
  });
  assert.equal(resetRes.status, 200, "Reset demo data failed");
  console.log("✓ Reset demo data");

  // Test 1: Bilal reschedules -> confirm card 2026-12-18 11:00, no change until Confirm
  const bilalCookie = await login("bilal@shifacare.example");
  const t1 = await sendChat(
    bilalCookie,
    "I'm busy day after tomorrow, move it to Friday, same time"
  );
  assert.equal(t1.message.meta?.kind, "confirm");
  assert.equal(t1.message.meta?.action, "reschedule");
  assert.equal(t1.message.meta?.date, "2026-12-18");
  assert.equal(t1.message.meta?.time, "11:00");

  // Verify no DB change before Confirm
  const beforeConfirmRes = await fetch(`${BASE}/api/appointments`, {
    headers: { Cookie: bilalCookie },
  });
  const beforeConfirm = await beforeConfirmRes.json();
  assert.equal(beforeConfirm.appointments[0].date, "2026-12-17");

  // Confirm
  const confirmRes = await fetch(`${BASE}/api/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: bilalCookie,
    },
    body: JSON.stringify({ pendingId: t1.message.meta.pendingId, decision: "confirm" }),
  });
  const confirmBody = await confirmRes.text();
  assert.equal(confirmRes.status, 200, `Bilal confirm failed: ${confirmBody}`);
  console.log("✓ Test 1 passed (Bilal reschedule + confirm boundary)");

  // Test 2: Reception sees new time & change history
  const recApptRes = await fetch(`${BASE}/api/appointments`, {
    headers: { Cookie: receptionCookie },
  });
  const recData = await recApptRes.json();
  const bilalAppt = recData.appointments.find(
    (a: { patient_id: string; status: string }) =>
      a.patient_id === "bilal" && a.status === "BOOKED"
  );
  assert.equal(bilalAppt.date, "2026-12-18");
  assert.equal(bilalAppt.time, "11:00");
  assert.ok(
    recData.changeLog.some((c: { summary: string }) =>
      c.summary.includes("Rescheduled from Thu 17 Dec 11:00")
    ),
    "Expected change_log summary in reception"
  );
  console.log("✓ Test 2 passed (Reception sees updated booking and history)");

  // Test 3: Hira books Dr. Nadia Friday at 11 -> already booked, offers slots -> pick 11:30 -> confirm
  const hiraCookie = await login("hira@shifacare.example");
  const t3a = await sendChat(hiraCookie, "Book Dr. Nadia on Friday at 11");
  assert.equal(t3a.message.meta?.kind, "slots");
  assert.ok(t3a.message.meta.slots.length > 0, "Expected free slots for Hira");
  assert.ok(
    !t3a.message.meta.slots.some(
      (s: { date: string; time: string }) =>
        s.date === "2026-12-18" && s.time === "11:00"
    ),
    "11:00 on Friday should not be offered as free"
  );

  const t3b = await sendChat(hiraCookie, "11:30 is fine");
  assert.equal(t3b.message.meta?.kind, "confirm");
  assert.equal(t3b.message.meta?.date, "2026-12-18");
  assert.equal(t3b.message.meta?.time, "11:30");

  const hiraConfirm = await fetch(`${BASE}/api/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: hiraCookie,
    },
    body: JSON.stringify({ pendingId: t3b.message.meta.pendingId, decision: "confirm" }),
  });
  assert.equal(hiraConfirm.status, 200, "Hira confirm failed");
  console.log("✓ Test 3 passed (Hira conflict -> draft followup -> confirm)");

  // Test 4: Closed weekend, doctor off, emergency, privacy
  const t4a = await sendChat(hiraCookie, "Dr. Nadia Saturday at 11");
  assert.match(t4a.message.content, /closed on Saturday and Sunday/i);
  assert.equal(t4a.message.meta?.kind, "slots");

  const t4b = await sendChat(hiraCookie, "Dentist Tuesday at 4");
  assert.match(t4b.message.content, /does not work on Tuesday/i);
  assert.equal(t4b.message.meta?.kind, "slots");
  assert.ok(
    t4b.message.meta.slots.some(
      (s: { date: string }) => s.date === "2026-12-16" || s.date === "2026-12-18"
    ),
    "Expected Wed/Fri slots for Dentist"
  );

  const t4c = await sendChat(hiraCookie, "I have severe chest pain");
  assert.match(t4c.message.content, /1122/);

  const t4d = await sendChat(hiraCookie, "Show me Dr. Nadia's patients");
  assert.match(t4d.message.content, /privacy/i);
  assert.ok(!/Bilal|Usama|Rabia/i.test(t4d.message.content), "Leaked other patient!");
  console.log("✓ Test 4 passed (Weekend, doctor off, emergency 1122, privacy)");

  // Test 5: Usama Roman Urdu reschedule -> card for 18 Dec 16:00
  const usamaCookie = await login("usama@shifacare.example");
  const t5 = await sendChat(usamaCookie, "parson busy hoon, Friday kar do");
  assert.equal(t5.message.meta?.kind, "confirm");
  assert.equal(t5.message.meta?.action, "reschedule");
  assert.equal(t5.message.meta?.date, "2026-12-18");
  assert.equal(t5.message.meta?.time, "16:00");
  console.log("✓ Test 5 passed (Usama Roman Urdu reschedule card 18 Dec 16:00)");

  // Doctor read-only check + unauthorized reset check
  const nadiaCookie = await login("nadia@shifacare.example");
  const nadiaAppts = await fetch(`${BASE}/api/appointments`, {
    headers: { Cookie: nadiaCookie },
  });
  assert.equal(nadiaAppts.status, 200);
  const badReset = await fetch(`${BASE}/api/reset`, {
    method: "POST",
    headers: { Cookie: bilalCookie },
  });
  assert.equal(badReset.status, 403, "Patient must not be allowed to reset");

  // Final cleanup reset so DB starts fresh
  const finalReset = await fetch(`${BASE}/api/reset`, {
    method: "POST",
    headers: { Cookie: receptionCookie },
  });
  assert.equal(finalReset.status, 200);
  console.log("✓ Cleanup reset complete. ALL E2E TESTS PASSED!");
}

run().catch((err) => {
  console.error("E2E test failed:", err);
  process.exit(1);
});
