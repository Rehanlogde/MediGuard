import React from "react";
import { date, today } from "../utils/format.js";
import { Empty } from "./DataView.jsx";
export default function TreatmentList({ treatments }) {
  if (!treatments.length) return <Empty>No prescriptions found.</Empty>;
  return (
    <div className="record-list">
      {treatments.map((treatment) => (
        <details className="panel" key={treatment.id}>
          <summary>
            <strong>
              {date(treatment.start_date)} - {date(treatment.end_date)}
            </strong>{" "}
            <span className="badge">
              {today() < treatment.start_date
                ? "Upcoming"
                : today() > treatment.end_date
                  ? "Completed"
                  : "Active"}
            </span>
            <p className="muted">
              Prescribed by {treatment.doctor_name} -{" "}
              {treatment.medicines.length} medicines. Open for details.
            </p>
          </summary>
          {treatment.instructions && <p>{treatment.instructions}</p>}
          {treatment.follow_up_date && (
            <p>Follow-up: {date(treatment.follow_up_date)}</p>
          )}
          {treatment.medicines.map((medicine, index) => (
            <div className="dose" key={index}>
              <div className="dose-info">
                <b>
                  {medicine.medicine} {medicine.strength}
                </b>
                <span>
                  {medicine.dosage} - {medicine.instructions}
                </span>
              </div>
              <span className="dose-time">
                Daily:{" "}
                {medicine.times.map((value) => value.slice(0, 5)).join(", ")}
              </span>
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}
