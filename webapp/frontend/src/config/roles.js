import {
  LayoutDashboard,
  Users,
  CalendarDays,
  ClipboardList,
  ChartNoAxesCombined,
  Plus,
} from "lucide-react";

export const roleConfig = {
  customer: {
    label: "Patient",
    description: "Here’s your care plan and today’s medication schedule.",
    navigation: [
      { label: "Dashboard", icon: LayoutDashboard },
      { label: "Treatment list", icon: Users },
      { label: "Medication history", icon: ClipboardList },
    ],
  },
  doctor: {
    label: "Doctor",
    description: "Here’s your patient care overview for today.",
    navigation: [
      { label: "Dashboard", icon: LayoutDashboard },
      { label: "Patients treated", icon: Users },
      { label: "Follow-up visits", icon: Users },
      { label: "Statistics", icon: ChartNoAxesCombined },
    ],
  },
  receptionist: {
    label: "Receptionist",
    description: "Manage today’s appointments and patient queue.",
    navigation: [
      { label: "Dashboard", icon: LayoutDashboard },
      { label: "Appointments", icon: CalendarDays },
      { label: "Patient queue", icon: Users },
      { label: "Register patient", icon: Plus },
    ],
  },
};
