import React from "react";
import { Bell, Menu } from "lucide-react";

export default function Header({ profile, page, onNotifications }) {
  return (
    <header>
      <div className="mobile-brand">
        <Menu />
        <b>MediGuard</b>
      </div>
      <div className="crumb">
        Workspace <span>/</span> {page}
      </div>
      <div className="headright">
        <button
          className="iconbtn"
          onClick={onNotifications}
          aria-label="Notifications"
        >
          <Bell size={19} />
        </button>
        <div className="avatar small">{profile.initials}</div>
      </div>
    </header>
  );
}
