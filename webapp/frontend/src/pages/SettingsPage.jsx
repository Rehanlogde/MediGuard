import React from "react";
import { useAction } from "../hooks/useAction.js";
import { api } from "../services/api.js";
import { ActionError } from "../components/DataView.jsx";
export default function SettingsPage({ user, onUpdated, notify }) {
  const profile = useAction();
  const password = useAction();
  function saveProfile(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    profile.run(async () => {
      const updated = await api("/auth/me", { method: "PATCH", body });
      onUpdated(updated);
      notify("Profile updated");
    });
  }
  function savePassword(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    password.run(async () => {
      if (body.newPassword !== body.confirmPassword)
        throw new Error("New passwords do not match");
      await api("/auth/password", { method: "PATCH", body });
      form.reset();
      notify("Password updated");
    });
  }
  return (
    <>
      <h2>Account settings</h2>
      <form className="panel record-form" onSubmit={saveProfile}>
        <p className="muted">
          {user.email} - {user.role}
        </p>
        <label>
          Full name
          <input name="fullName" required defaultValue={user.name} />
        </label>
        <label>
          Phone
          <input name="phone" type="tel" defaultValue={user.phone || ""} />
        </label>
        <ActionError error={profile.error} />
        <button className="primary" disabled={profile.busy}>
          Save profile
        </button>
      </form>
      <form className="panel record-form" onSubmit={savePassword}>
        <h3>Change password</h3>
        <label>
          Current password
          <input
            name="currentPassword"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        <label>
          New password
          <input
            name="newPassword"
            type="password"
            required
            minLength="8"
            maxLength="72"
            autoComplete="new-password"
          />
        </label>
        <label>
          Confirm new password
          <input
            name="confirmPassword"
            type="password"
            required
            minLength="8"
            maxLength="72"
            autoComplete="new-password"
          />
        </label>
        <ActionError error={password.error} />
        <button className="primary" disabled={password.busy}>
          Change password
        </button>
      </form>
    </>
  );
}
