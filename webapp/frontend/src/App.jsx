import React, { useState } from "react";
import LoginPage from "./pages/LoginPage.jsx";
import CustomerDashboard from "./pages/CustomerDashboard.jsx";
import DoctorDashboard from "./pages/DoctorDashboard.jsx";
import ReceptionDashboard from "./pages/ReceptionDashboard.jsx";
import RegisterPatientPage from "./pages/RegisterPatientPage.jsx";
import PrescriptionPage from "./pages/PrescriptionPage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import NotificationsPage from "./pages/NotificationsPage.jsx";
import Sidebar from "./components/layout/Sidebar.jsx";
import Header from "./components/layout/Header.jsx";
import Welcome from "./components/layout/Welcome.jsx";
import Toast from "./components/Toast.jsx";
import { roleConfig } from "./config/roles.js";
import { useToast } from "./hooks/useToast.js";
import { useAuth } from "./hooks/useAuth.js";
import { initials } from "./utils/format.js";

function Workspace({ auth }) {
  const [page, setPage] = useState("Dashboard");
  const { toast, notify } = useToast();
  const { user } = auth;
  const profile = {
    ...roleConfig[user.role],
    name: user.name,
    initials: initials(user.name),
    greeting: `Welcome, ${user.name}`,
  };
  let content;
  if (page === "Settings")
    content = (
      <SettingsPage user={user} onUpdated={auth.setUser} notify={notify} />
    );
  else if (page === "Notifications") content = <NotificationsPage />;
  else if (user.role === "customer")
    content = <CustomerDashboard page={page} />;
  else if (user.role === "doctor")
    content =
      page === "New prescription" ? (
        <PrescriptionPage
          notify={notify}
          onSaved={() => setPage("Patients treated")}
        />
      ) : (
        <DoctorDashboard page={page} />
      );
  else
    content =
      page === "Register patient" ? (
        <RegisterPatientPage notify={notify} />
      ) : (
        <ReceptionDashboard page={page} notify={notify} />
      );
  return (
    <div className="shell">
      <Sidebar
        nav={profile.navigation}
        profile={profile}
        page={page}
        setPage={setPage}
        onSignOut={auth.signOut}
      />
      <main className="main">
        <Header
          profile={profile}
          page={page}
          onNotifications={() => setPage("Notifications")}
        />
        <section className="content">
          <Welcome
            role={user.role}
            profile={profile}
            onNewPrescription={() => setPage("New prescription")}
          />
          <div key={page}>{content}</div>
        </section>
      </main>
      {toast && <Toast message={toast} />}
    </div>
  );
}
export default function App() {
  const auth = useAuth();
  if (auth.loading)
    return (
      <main className="session-screen">
        <p role="status">Restoring your session...</p>
      </main>
    );
  if (auth.token && auth.error)
    return (
      <main className="session-screen">
        <p role="alert">{auth.error}</p>
        <button className="primary" onClick={auth.retry}>
          Try again
        </button>
        <button className="outline" onClick={auth.signOut}>
          Back to sign in
        </button>
      </main>
    );
  if (!auth.user) return <LoginPage onSignIn={auth.signIn} />;
  return <Workspace key={auth.user.id} auth={auth} />;
}
