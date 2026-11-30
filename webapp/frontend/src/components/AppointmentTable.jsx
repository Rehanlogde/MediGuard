import React, { useState } from "react";
import { api } from "../services/api.js";
import { useAction } from "../hooks/useAction.js";
import { dateTime } from "../utils/format.js";
import { Empty, ActionError } from "./DataView.jsx";

export default function AppointmentTable({
  appointments,
  doctors = [],
  role,
  onChange,
}) {
  const [assignments, setAssignments] = useState({});
  const action = useAction();
  if (!appointments.length)
    return <Empty>No appointments for this view.</Empty>;
  const update = (appointment, suffix, body) =>
    action.run(async () => {
      await api(`/appointments/${appointment.id}/${suffix}`, {
        method: "PATCH",
        body,
      });
      onChange();
    });
  return (
    <>
      <ActionError error={action.error} />
      <div className="data-table">
        <table>
          <thead>
            <tr>
              <th>Patient</th>
              <th>Time</th>
              <th>Doctor</th>
              <th>Queue</th>
              <th>Status / reason</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {appointments.map((a) => (
              <tr key={a.id}>
                <td>{a.patient_name}</td>
                <td>{dateTime(a.scheduled_at)}</td>
                <td>
                  {role === "receptionist" && a.status === "booked" ? (
                    <select
                      aria-label={`Doctor for ${a.patient_name}`}
                      value={assignments[a.id] ?? a.doctor_id ?? ""}
                      onChange={(event) =>
                        setAssignments({
                          ...assignments,
                          [a.id]: event.target.value,
                        })
                      }
                    >
                      <option value="">Choose doctor</option>
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.full_name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    a.doctor_name || "Unassigned"
                  )}
                </td>
                <td>{a.queue_number ?? "-"}</td>
                <td>
                  {a.status.replace("_", " ")}
                  <small>{a.reason}</small>
                </td>
                <td>
                  {role === "receptionist" && a.status === "booked" && (
                    <button
                      className="outline"
                      disabled={
                        action.busy || !(assignments[a.id] ?? a.doctor_id)
                      }
                      onClick={() =>
                        update(a, "queue", {
                          doctorId: assignments[a.id] ?? a.doctor_id,
                        })
                      }
                    >
                      Add to queue
                    </button>
                  )}
                  {role === "doctor" &&
                    ["queued", "in_progress"].includes(a.status) && (
                      <button
                        className="outline"
                        disabled={action.busy}
                        onClick={() =>
                          update(a, "status", {
                            status:
                              a.status === "queued"
                                ? "in_progress"
                                : "completed",
                          })
                        }
                      >
                        {a.status === "queued"
                          ? "Start visit"
                          : "Complete visit"}
                      </button>
                    )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
