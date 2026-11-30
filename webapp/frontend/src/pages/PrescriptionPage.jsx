import React, { useState } from "react";
import PatientSelect from "../components/PatientSelect.jsx";
import { ActionError } from "../components/DataView.jsx";
import { useAction } from "../hooks/useAction.js";
import { api } from "../services/api.js";
import { today, timezone } from "../utils/format.js";
const newMedicine = () => ({
  medicine: "",
  strength: "",
  dosage: "",
  instructions: "",
  times: "08:00",
});

export default function PrescriptionPage({ notify, onSaved }) {
  const [patientId, setPatientId] = useState("");
  const [items, setItems] = useState([newMedicine()]);
  const action = useAction();
  const update = (index, field, value) =>
    setItems(
      items.map((item, i) =>
        i === index ? { ...item, [field]: value } : item,
      ),
    );
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    await action.run(async () => {
      await api("/prescriptions", {
        method: "POST",
        body: {
          patientId,
          startDate: fields.startDate,
          endDate: fields.endDate,
          instructions: fields.instructions,
          visitIntervalDays: fields.visitIntervalDays
            ? Number(fields.visitIntervalDays)
            : null,
          items: items.map((item) => ({
            ...item,
            times: item.times
              .split(",")
              .map((time) => time.trim())
              .filter(Boolean),
          })),
        },
      });
      notify("Prescription saved and doses scheduled");
      onSaved();
    });
  }
  return (
    <>
      <h2>New prescription</h2>
      <form className="panel record-form" onSubmit={submit}>
        <PatientSelect value={patientId} onChange={setPatientId} />
        <div className="inline-fields">
          <label>
            Start date
            <input
              name="startDate"
              type="date"
              required
              defaultValue={today()}
            />
          </label>
          <label>
            End date
            <input name="endDate" type="date" required defaultValue={today()} />
          </label>
          <label>
            Follow-up days after treatment ends (optional)
            <input name="visitIntervalDays" type="number" min="1" max="365" />
          </label>
        </div>
        <label>
          Treatment instructions
          <textarea name="instructions" />
        </label>
        <p className="muted">
          Daily dose times use {timezone}. Enter times separated by commas, for
          example 08:00, 20:00.
        </p>
        {items.map((item, index) => (
          <fieldset key={index}>
            <legend>Medicine {index + 1}</legend>
            <div className="inline-fields">
              <label>
                Medicine
                <input
                  required
                  value={item.medicine}
                  onChange={(event) =>
                    update(index, "medicine", event.target.value)
                  }
                />
              </label>
              <label>
                Strength
                <input
                  value={item.strength}
                  placeholder="e.g. 5 mg"
                  onChange={(event) =>
                    update(index, "strength", event.target.value)
                  }
                />
              </label>
              <label>
                Dosage
                <input
                  required
                  value={item.dosage}
                  placeholder="e.g. 1 tablet"
                  onChange={(event) =>
                    update(index, "dosage", event.target.value)
                  }
                />
              </label>
              <label>
                Daily times (24-hour)
                <input
                  required
                  value={item.times}
                  onChange={(event) =>
                    update(index, "times", event.target.value)
                  }
                />
              </label>
              <label>
                Instructions
                <input
                  value={item.instructions}
                  onChange={(event) =>
                    update(index, "instructions", event.target.value)
                  }
                />
              </label>
            </div>
            {items.length > 1 && (
              <button
                className="textbtn"
                type="button"
                onClick={() => setItems(items.filter((_, i) => i !== index))}
              >
                Remove medicine
              </button>
            )}
          </fieldset>
        ))}
        <button
          className="outline"
          type="button"
          disabled={items.length >= 30}
          onClick={() => setItems([...items, newMedicine()])}
        >
          Add medicine
        </button>
        <ActionError error={action.error} />
        <button className="primary" disabled={action.busy || !patientId}>
          {action.busy ? "Saving..." : "Save prescription"}
        </button>
      </form>
    </>
  );
}
