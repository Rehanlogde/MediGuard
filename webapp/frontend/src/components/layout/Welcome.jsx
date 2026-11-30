import React from "react";
import { Plus } from "lucide-react";
import { timezone } from "../../utils/format.js";
export default function Welcome({ role, profile, onNewPrescription }) {
  return (
    <div className="welcome">
      <div>
        <div className="eyebrow">
          {new Date()
            .toLocaleDateString("en-IN", {
              weekday: "long",
              month: "long",
              day: "numeric",
              timeZone: timezone,
            })
            .toUpperCase()}
        </div>
        <h1>{profile.greeting}</h1>
        <p className="muted">{profile.description}</p>
      </div>
      {role === "doctor" && (
        <button className="primary" onClick={onNewPrescription}>
          <Plus size={18} /> New prescription
        </button>
      )}
    </div>
  );
}
