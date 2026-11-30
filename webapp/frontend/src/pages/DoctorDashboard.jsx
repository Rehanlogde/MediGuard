import React, { useState } from "react";
import { Users, CalendarDays, ClipboardList } from "lucide-react";
import { useResource } from "../hooks/useResource.js";
import DataView, { Empty } from "../components/DataView.jsx";
import StatCard from "../components/StatCard.jsx";
import TreatmentList from "../components/TreatmentList.jsx";
import AppointmentTable from "../components/AppointmentTable.jsx";
import { date, dateTime } from "../utils/format.js";

function PatientTreatments({ id }) {
  const resource = useResource([`/doctor/patients/${id}/prescriptions`]);
  return (
    <DataView resource={resource}>
      {([treatments]) => <TreatmentList treatments={treatments} />}
    </DataView>
  );
}
function FollowUps({ visits }) {
  if (!visits.length) return <Empty>No upcoming follow-up visits.</Empty>;
  return (
    <div className="dose-list">
      {visits.map((visit) => (
        <div className="dose" key={visit.id}>
          <div className="dose-info">
            <b>{visit.patient_name}</b>
            <span>{visit.instructions || "Treatment review"}</span>
          </div>
          <span className="dose-time">{date(visit.visit_date)}</span>
        </div>
      ))}
    </div>
  );
}
function Statistics({ stats }) {
  return (
    <div className="stats">
      <StatCard
        icon={Users}
        tone="green"
        label="PATIENTS TREATED"
        value={stats.patients}
      />
      <StatCard
        icon={CalendarDays}
        tone="mint"
        label="FOLLOW-UPS IN NEXT 7 DAYS"
        value={stats.follow_ups}
      />
      <StatCard
        icon={ClipboardList}
        tone="pale"
        label="ACTIVE PRESCRIPTIONS"
        value={stats.active}
      />
      <StatCard
        icon={ClipboardList}
        tone="green"
        label="TOTAL PRESCRIPTIONS"
        value={stats.prescriptions}
      />
      <StatCard
        icon={Users}
        tone="mint"
        label="WAITING TODAY"
        value={stats.waiting}
      />
    </div>
  );
}
export default function DoctorDashboard({ page }) {
  const [selected, setSelected] = useState(null);
  const paths =
    page === "Patients treated"
      ? ["/doctor/patients"]
      : page === "Follow-up visits"
        ? ["/doctor/follow-ups"]
        : page === "Statistics"
          ? ["/doctor/statistics"]
          : ["/doctor/statistics", "/appointments", "/doctor/follow-ups"];
  const resource = useResource(paths);
  return (
    <DataView resource={resource}>
      {(data) => {
        if (page === "Patients treated")
          return (
            <>
              <h2>Patients treated</h2>
              {data[0].length ? (
                <div className="record-list">
                  {data[0].map((patient) => (
                    <div className="panel" key={patient.id}>
                      <strong>{patient.full_name}</strong>
                      <p className="muted">
                        {patient.email} - {patient.phone}
                      </p>
                      <p>
                        {patient.treatments} treatments - Last treated{" "}
                        {dateTime(patient.last_treated)}
                      </p>
                      <button
                        className="outline"
                        onClick={() =>
                          setSelected(
                            selected === patient.id ? null : patient.id,
                          )
                        }
                      >
                        {selected === patient.id
                          ? "Hide treatments"
                          : "View treatments"}
                      </button>
                      {selected === patient.id && (
                        <PatientTreatments id={patient.id} />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <Empty>
                  No patients treated yet. Save a prescription to add a
                  treatment.
                </Empty>
              )}
            </>
          );
        if (page === "Follow-up visits")
          return (
            <>
              <h2>Upcoming follow-up visits</h2>
              <FollowUps visits={data[0]} />
            </>
          );
        if (page === "Statistics")
          return (
            <>
              <h2>Your patient care statistics</h2>
              <Statistics stats={data[0]} />
            </>
          );
        return (
          <>
            <Statistics stats={data[0]} />
            <h2>Today's appointments and queue</h2>
            <AppointmentTable
              appointments={data[1]}
              role="doctor"
              onChange={resource.reload}
            />
            <h2>Upcoming follow-up visits</h2>
            <FollowUps visits={data[2]} />
          </>
        );
      }}
    </DataView>
  );
}
