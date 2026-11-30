import React from "react";
import { CheckCircle2 } from "lucide-react";
import { api } from "../services/api.js";
import { useAction } from "../hooks/useAction.js";
import { dateTime, time } from "../utils/format.js";
import { Empty, ActionError } from "./DataView.jsx";
export default function DoseList({ doses, history = false, onChange }) {
  const action = useAction();
  if (!doses.length)
    return (
      <Empty>
        {history
          ? "No medication history yet."
          : "No medication scheduled today."}
      </Empty>
    );
  return (
    <>
      <ActionError error={action.error} />
      <div className="dose-list">
        {doses.map((dose) => (
          <div className="dose" key={dose.id}>
            <div className="med-icon">+</div>
            <div className="dose-info">
              <b>
                {dose.medicine} {dose.strength}
              </b>
              <span>
                {dose.dosage} - {dose.instructions}
              </span>
              {dose.taken_at && <span>Taken: {dateTime(dose.taken_at)}</span>}
            </div>
            <div className="dose-time">
              {history ? dateTime(dose.scheduled_at) : time(dose.scheduled_at)}
            </div>
            {history ? (
              <span className="badge">{dose.status}</span>
            ) : (
              <button
                className={dose.status === "taken" ? "taken" : "mark"}
                disabled={action.busy || dose.status === "taken"}
                onClick={() =>
                  action.run(async () => {
                    await api(`/doses/${dose.id}/taken`, { method: "PATCH" });
                    onChange();
                  })
                }
              >
                {dose.status === "taken" ? (
                  <>
                    <CheckCircle2 size={16} /> Taken
                  </>
                ) : (
                  "Mark as taken"
                )}
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
