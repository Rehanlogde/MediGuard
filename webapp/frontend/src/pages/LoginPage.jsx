import React, { useState } from "react";
import { useAction } from "../hooks/useAction.js";
import { ActionError } from "../components/DataView.jsx";
import { ShieldCheck } from "lucide-react";
import Brand from "../components/Brand.jsx";

export default function LoginPage({ onSignIn }) {
  const [role, setRole] = useState("customer");
  const action = useAction();
  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    action.run(() => onSignIn({ ...fields, role }));
  }
  return (
    <main className="login">
      <form className="loginbox" onSubmit={submit}>
        <Brand />
        <div className="eyebrow">YOUR HEALTH, IN SAFE HANDS</div>
        <h1>Welcome back</h1>
        <p className="muted">
          Sign in to manage your care and stay on schedule.
        </p>
        <label>
          Email or username
          <input
            name="login"
            required
            autoComplete="username"
            placeholder="you@example.com"
          />
        </label>
        <label>
          Password
          <input
            name="password"
            required
            autoComplete="current-password"
            type="password"
            placeholder="Enter your password"
          />
        </label>
        <label>
          Your role
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="customer">Customer / Patient</option>
            <option value="doctor">Doctor</option>
            <option value="receptionist">Receptionist</option>
          </select>
        </label>
        <ActionError error={action.error} />
        <button className="primary full" disabled={action.busy}>
          {action.busy ? "Signing in..." : "Sign in"} <span>→</span>
        </button>
        <div className="secure">
          <ShieldCheck size={15} /> Secure, private access to your care
        </div>
      </form>
      <div className="login-art">
        <div className="art-glow" />
        <div className="art-card">
          <div className="art-icon">
            <ShieldCheck size={35} />
          </div>
          <div className="art-title">
            Care that keeps you
            <br />
            one step ahead.
          </div>
          <p>
            Prescriptions, reminders, and your care team — all in one place.
          </p>
          <div className="art-pills">
            <span>● Verified care</span>
            <span>● On-time reminders</span>
          </div>
        </div>
        <small>MEDIGUARD · CARE, MADE CLEAR</small>
      </div>
    </main>
  );
}
