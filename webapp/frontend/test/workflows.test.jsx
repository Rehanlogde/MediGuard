import React from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App.jsx";
import { today } from "../src/utils/format.js";

const token = () =>
  `header.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.signature`;
let role, calls, taken, rejectLogin;
const person = () => ({
  id: "user-1",
  name: "Real User",
  email: "real@example.com",
  phone: "123",
  role,
});
const treatments = () => [
  {
    id: "rx-1",
    start_date: today(),
    end_date: today(),
    doctor_name: "Real Doctor",
    instructions: "Review",
    medicines: [
      {
        medicine: "Real Medicine",
        strength: "5 mg",
        dosage: "1 tablet",
        instructions: "After food",
        times: ["08:00:00"],
      },
    ],
  },
];
const doses = () => [
  {
    id: "dose-1",
    medicine: "Real Medicine",
    dosage: "1 tablet",
    scheduled_at: new Date().toISOString(),
    status: taken ? "taken" : "pending",
    taken_at: taken ? new Date().toISOString() : null,
  },
];
const appointment = () => ({
  id: "appt-1",
  patient_name: "Real Patient",
  doctor_id: "doctor-1",
  doctor_name: "Real Doctor",
  scheduled_at: new Date().toISOString(),
  status: "booked",
});
const response = (body, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
beforeEach(() => {
  localStorage.clear();
  role = "customer";
  calls = [];
  taken = false;
  rejectLogin = false;
  vi.stubGlobal(
    "fetch",
    vi.fn((url, options = {}) => {
      const path = String(url).replace("/api", "");
      const body = options.body ? JSON.parse(options.body) : undefined;
      calls.push({ path, ...options, body });
      if (path === "/auth/login") {
        if (rejectLogin)
          return response({ error: "Invalid login details" }, 401);
        role = body.role;
        return response({ token: token(), user: person() });
      }
      if (path === "/auth/me") return response(person());
      if (path === "/auth/password") return response({ ok: true });
      if (path === "/prescriptions/mine") return response(treatments());
      if (path === "/prescriptions" && options.method === "POST")
        return response({ id: "rx-2" }, 201);
      if (path === "/doses/today" || path === "/doses/history")
        return response(doses());
      if (path === "/doses/dose-1/taken") {
        taken = true;
        return response({ id: "dose-1", status: "taken" });
      }
      if (path === "/doctor/statistics")
        return response({
          patients: 3,
          active: 2,
          waiting: 1,
          prescriptions: 4,
          follow_ups: 1,
        });
      if (path === "/doctor/patients")
        return response([
          {
            id: "patient-1",
            full_name: "Real Patient",
            email: "patient@example.com",
            phone: "123",
            treatments: 1,
            last_treated: new Date().toISOString(),
          },
        ]);
      if (path === "/doctor/patients/patient-1/prescriptions")
        return response(treatments());
      if (path === "/doctor/follow-ups")
        return response([
          { id: "rx-1", patient_name: "Real Patient", visit_date: today() },
        ]);
      if (path === "/patients" && options.method === "POST")
        return response({ id: "patient-2" }, 201);
      if (path.startsWith("/patients?"))
        return response([
          {
            id: "patient-1",
            full_name: "Real Patient",
            email: "patient@example.com",
          },
        ]);
      if (path === "/doctors")
        return response([{ id: "doctor-1", full_name: "Real Doctor" }]);
      if (path === "/appointments" && options.method === "POST")
        return response({ id: "appt-2" }, 201);
      if (path.startsWith("/appointments/appt-1/"))
        return response({ id: "appt-1" });
      if (path.startsWith("/appointments")) return response([appointment()]);
      if (path === "/notifications")
        return response([
          {
            id: "note-1",
            title: "Upcoming review",
            message: "Review with Real Doctor",
            date: today(),
          },
        ]);
      return response({ error: `Unhandled ${path}` }, 404);
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());
async function login(user, selectedRole = "customer") {
  await user.type(
    screen.getByLabelText("Email or username"),
    "real@example.com",
  );
  await user.type(screen.getByLabelText("Password"), "Password123!");
  await user.selectOptions(screen.getByLabelText("Your role"), selectedRole);
  await user.click(screen.getByRole("button", { name: /Sign in/ }));
  await screen.findByRole("heading", { name: "Welcome, Real User" });
}
function restore(selectedRole) {
  role = selectedRole;
  localStorage.setItem("mediguard.token", token());
  return render(<App />);
}

describe("connected frontend workflows", () => {
  it("logs in, stores JWT, restores the session and clears it on logout", async () => {
    const user = userEvent.setup();
    const view = render(<App />);
    await login(user);
    expect(localStorage.getItem("mediguard.token")).toBeTruthy();
    await screen.findByText("Today's medication");
    expect(
      calls.find((call) => call.path === "/doses/today").headers.Authorization,
    ).toMatch(/^Bearer /);
    view.unmount();
    render(<App />);
    await screen.findByRole("heading", { name: "Welcome, Real User" });
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByRole("heading", { name: "Welcome back" });
    expect(localStorage.getItem("mediguard.token")).toBeNull();
  });
  it("shows rejected credentials and rejects expired stored sessions", async () => {
    const user = userEvent.setup();
    rejectLogin = true;
    const view = render(<App />);
    await user.type(screen.getByLabelText("Email or username"), "bad");
    await user.type(screen.getByLabelText("Password"), "bad");
    await user.click(screen.getByRole("button", { name: /Sign in/ }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Invalid login details",
    );
    view.unmount();
    localStorage.setItem(
      "mediguard.token",
      `h.${btoa(JSON.stringify({ exp: 1 }))}.s`,
    );
    render(<App />);
    await screen.findByRole("heading", { name: "Welcome back" });
    expect(localStorage.getItem("mediguard.token")).toBeNull();
  });
  it("loads patient tabs, persists taken doses, and opens real settings and notifications", async () => {
    const user = userEvent.setup();
    restore("customer");
    await user.click(
      await screen.findByRole("button", { name: "Mark as taken" }),
    );
    await screen.findByRole("button", { name: "Taken" });
    expect(
      calls.some(
        (call) =>
          call.path === "/doses/dose-1/taken" && call.method === "PATCH",
      ),
    ).toBe(true);
    await user.click(screen.getByRole("button", { name: "Treatment list" }));
    await screen.findByText(/Open for details/);
    await user.click(
      screen.getByRole("button", { name: "Medication history" }),
    );
    await screen.findByRole("heading", { name: "Medication history" });
    await waitFor(() =>
      expect(calls.some((call) => call.path === "/doses/history")).toBe(true),
    );
    await user.click(screen.getByRole("button", { name: "Settings" }));
    await screen.findByRole("heading", { name: "Account settings" });
    await user.clear(screen.getByLabelText("Full name"));
    await user.type(screen.getByLabelText("Full name"), "Changed Name");
    await user.click(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() =>
      expect(
        calls.some(
          (call) =>
            call.path === "/auth/me" &&
            call.method === "PATCH" &&
            call.body.fullName === "Changed Name",
        ),
      ).toBe(true),
    );
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    await screen.findByText("Upcoming review");
  });
  it("loads every doctor tab and submits a real prescription payload", async () => {
    const user = userEvent.setup();
    restore("doctor");
    await screen.findByText("Today's appointments and queue");
    await user.click(screen.getByRole("button", { name: "Patients treated" }));
    await user.click(
      await screen.findByRole("button", { name: "View treatments" }),
    );
    await screen.findByText(/Open for details/);
    await user.click(screen.getByRole("button", { name: "Follow-up visits" }));
    await screen.findByRole("heading", { name: "Upcoming follow-up visits" });
    await user.click(screen.getByRole("button", { name: "Statistics" }));
    await screen.findByRole("heading", {
      name: "Your patient care statistics",
    });
    await user.click(screen.getByRole("button", { name: "New prescription" }));
    await user.selectOptions(
      await screen.findByLabelText(/Select patient/),
      "patient-1",
    );
    await user.type(screen.getByLabelText("Medicine"), "Example Medicine");
    await user.type(screen.getByLabelText("Dosage"), "1 tablet");
    await user.click(screen.getByRole("button", { name: "Save prescription" }));
    await screen.findByRole("heading", { name: "Patients treated" });
    expect(
      calls.find((call) => call.path === "/prescriptions").body.items[0].times,
    ).toEqual(["08:00"]);
  });
  it("loads reception tabs, registers a patient, books an appointment and queues it", async () => {
    const user = userEvent.setup();
    restore("receptionist");
    await user.click(
      await screen.findByRole("button", { name: "Add to queue" }),
    );
    await waitFor(() =>
      expect(
        calls.some((call) => call.path === "/appointments/appt-1/queue"),
      ).toBe(true),
    );
    await user.click(screen.getByRole("button", { name: "Patient queue" }));
    await screen.findByText("No appointments for this view.");
    await user.click(screen.getByRole("button", { name: "Register patient" }));
    await user.type(screen.getByLabelText("Full name"), "New Patient");
    await user.type(screen.getByLabelText("Email"), "new@example.com");
    await user.type(screen.getByLabelText("Phone"), "12345678");
    await user.type(screen.getByLabelText("Initial password"), "Password123!");
    await user.click(
      screen.getAllByRole("button", { name: "Register patient" }).at(-1),
    );
    await waitFor(() =>
      expect(
        calls.some(
          (call) => call.path === "/patients" && call.method === "POST",
        ),
      ).toBe(true),
    );
    await user.click(screen.getByRole("button", { name: "Appointments" }));
    await user.click(screen.getByRole("button", { name: "Book appointment" }));
    await user.selectOptions(
      await screen.findByLabelText(/Select patient/),
      "patient-1",
    );
    await user.selectOptions(screen.getByLabelText("Doctor"), "doctor-1");
    await user.type(screen.getByLabelText(/Date and time/), "2026-11-27T09:00");
    await user.click(
      screen.getAllByRole("button", { name: "Book appointment" }).at(-1),
    );
    await waitFor(() =>
      expect(
        calls.some(
          (call) => call.path === "/appointments" && call.method === "POST",
        ),
      ).toBe(true),
    );
  });
  it("surfaces API failure instead of replacing it with demo data", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url) =>
        String(url).endsWith("/auth/me")
          ? response(person())
          : response({ error: "Database unavailable" }, 503),
      ),
    );
    restore("customer");
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Database unavailable",
    );
    expect(screen.queryByText("Amlodipine")).toBeNull();
  });
});
