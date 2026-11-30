import React from "react";

export default function StatCard({ icon: Icon, tone, label, value }) {
  return (
    <div className="stat">
      <div className={`stat-icon ${tone}`}>
        <Icon />
      </div>
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  );
}
