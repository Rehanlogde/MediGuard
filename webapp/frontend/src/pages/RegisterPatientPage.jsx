import React from "react";
import { useAction } from "../hooks/useAction.js";
import { api } from "../services/api.js";
import { ActionError } from "../components/DataView.jsx";
export default function RegisterPatientPage({ notify }) {
  const action = useAction();
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    await action.run(async () => {
      await api("/patients", { method: "POST", body });
      form.reset();
      notify(
        "Patient registered. They can sign in using their email and password.",
      );
    });
  }
  return (
    <>
      <h2>Register patient</h2>
      <form className="panel record-form" onSubmit={submit}>
        <label>
          Full name
          <input name="fullName" required autoComplete="name" />
        </label>
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Phone
          <input name="phone" type="tel" required autoComplete="tel" />
        </label>
        <label>
          Initial password
          <input
            name="password"
            type="password"
            minLength="8"
            maxLength="72"
            required
            autoComplete="new-password"
          />
        </label>
        <p className="muted">
          Give the patient their initial password privately. They can change it
          in Settings.
        </p>
        <ActionError error={action.error} />
        <button className="primary" disabled={action.busy}>
          {action.busy ? "Registering..." : "Register patient"}
        </button>
      </form>
    </>
  );
}
