import React from "react";
import { Settings, LogOut } from "lucide-react";
import Brand from "../Brand.jsx";

export default function Sidebar({ nav, profile, page, setPage, onSignOut }) {
  return (
    <aside className="sidebar">
      <Brand />
      <div className="workspace">WORKSPACE</div>
      <nav>
        {nav.map(({ label: n, icon: Icon }) => (
          <button
            className={page === n ? "nav active" : "nav"}
            onClick={() => setPage(n)}
            key={n}
            title={n}
            aria-label={n}
          >
            <Icon />
            {n}
          </button>
        ))}
      </nav>
      <div className="side-bottom">
        <button
          className={page === "Settings" ? "nav active" : "nav"}
          onClick={() => setPage("Settings")}
        >
          <Settings />
          Settings
        </button>
        <div className="profile">
          <div className="avatar">{profile.initials}</div>
          <div>
            <b>{profile.name}</b>
            <small>{profile.label}</small>
          </div>
          <button aria-label="Sign out" className="logout" onClick={onSignOut}>
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </aside>
  );
}
