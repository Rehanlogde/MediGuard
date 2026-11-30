import React, { useState } from "react";
import PatientSelect from "./PatientSelect.jsx";
import { ActionError } from "./DataView.jsx";
import { useAction } from "../hooks/useAction.js";
import { api } from "../services/api.js";
export default function AppointmentForm({ doctors, onSaved, notify }) {
  const [patientId, setPatientId] = useState("");
  const action = useAction();
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    await action.run(async () => {
      await api("/appointments", {
        method: "POST",
        body: {
          ...fields,
          patientId,
          scheduledAt: new Date(fields.scheduledAt).toISOString(),
        },
      });
      notify("Appointment booked");
      onSaved();
    });
  }
  return (
    <form className="panel record-form" onSubmit={submit}>
      <h3>Book appointment</h3>
      <PatientSelect value={patientId} onChange={setPatientId} />
      <div className="inline-fields">
        <label>
          Doctor
          <select name="doctorId" required>
            <option value="">Choose doctor</option>
            {doctors.map((doctor) => (
              <option key={doctor.id} value={doctor.id}>
                {doctor.full_name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date and time (your device's local time)
          <input type="datetime-local" name="scheduledAt" required />
        </label>
      </div>
      <label>
        Reason
        <input name="reason" />
      </label>
      <ActionError error={action.error} />
      <button className="primary" disabled={action.busy || !patientId}>
        {action.busy ? "Booking..." : "Book appointment"}
      </button>
    </form>
  );
}
