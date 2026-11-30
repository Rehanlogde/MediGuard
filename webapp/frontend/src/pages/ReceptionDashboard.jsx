import React, { useState } from "react";
import { CalendarDays, Users, CheckCircle2 } from "lucide-react";
import { useResource } from "../hooks/useResource.js";
import DataView from "../components/DataView.jsx";
import StatCard from "../components/StatCard.jsx";
import AppointmentTable from "../components/AppointmentTable.jsx";
import AppointmentForm from "../components/AppointmentForm.jsx";
import { today } from "../utils/format.js";
export default function ReceptionDashboard({ page, notify }) {
  const [selectedDate, setSelectedDate] = useState(today);
  const [booking, setBooking] = useState(false);
  const resource = useResource([
    `/appointments?date=${page === "Appointments" ? selectedDate : today()}`,
    "/doctors",
  ]);
  return (
    <>
      <div className="section-title">
        <h2>
          {page === "Patient queue"
            ? "Today's patient queue"
            : page === "Appointments"
              ? "Appointments"
              : "Today's reception overview"}
        </h2>
        <button className="primary" onClick={() => setBooking(!booking)}>
          {booking ? "Close booking form" : "Book appointment"}
        </button>
      </div>
      {page === "Appointments" && (
        <label className="filter">
          Appointment date
          <input
            type="date"
            required
            value={selectedDate}
            onChange={(event) =>
              event.target.value && setSelectedDate(event.target.value)
            }
          />
        </label>
      )}
      <DataView resource={resource}>
        {([appointments, doctors]) => (
          <>
            {booking && (
              <AppointmentForm
                doctors={doctors}
                notify={notify}
                onSaved={() => {
                  setBooking(false);
                  resource.reload();
                }}
              />
            )}
            {page === "Dashboard" && (
              <div className="stats">
                <StatCard
                  icon={CalendarDays}
                  tone="green"
                  label="BOOKED TODAY"
                  value={appointments.length}
                />
                <StatCard
                  icon={Users}
                  tone="mint"
                  label="IN DOCTOR QUEUE"
                  value={
                    appointments.filter((a) => a.status === "queued").length
                  }
                />
                <StatCard
                  icon={CheckCircle2}
                  tone="pale"
                  label="COMPLETED TODAY"
                  value={
                    appointments.filter((a) => a.status === "completed").length
                  }
                />
              </div>
            )}
            <AppointmentTable
              appointments={
                page === "Patient queue"
                  ? appointments.filter((a) =>
                      ["queued", "in_progress"].includes(a.status),
                    )
                  : appointments
              }
              doctors={doctors}
              role="receptionist"
              onChange={resource.reload}
            />
          </>
        )}
      </DataView>
    </>
  );
}
