import React from "react";
import { ClipboardList, Clock3, CheckCircle2 } from "lucide-react";
import { useResource } from "../hooks/useResource.js";
import DataView from "../components/DataView.jsx";
import StatCard from "../components/StatCard.jsx";
import TreatmentList from "../components/TreatmentList.jsx";
import DoseList from "../components/DoseList.jsx";
import { today } from "../utils/format.js";

export default function CustomerDashboard({ page }) {
  const paths =
    page === "Medication history"
      ? ["/doses/history"]
      : page === "Treatment list"
        ? ["/prescriptions/mine"]
        : ["/prescriptions/mine", "/doses/today"];
  const resource = useResource(paths);
  return (
    <DataView resource={resource}>
      {(data) => {
        if (page === "Medication history")
          return (
            <>
              <h2>Medication history</h2>
              <DoseList doses={data[0]} history />
            </>
          );
        if (page === "Treatment list")
          return (
            <>
              <h2>Your treatments</h2>
              <TreatmentList treatments={data[0]} />
            </>
          );
        const [treatments, doses] = data;
        return (
          <>
            <div className="stats">
              <StatCard
                icon={ClipboardList}
                tone="green"
                label="ACTIVE TREATMENTS"
                value={
                  treatments.filter(
                    (t) => t.start_date <= today() && t.end_date >= today(),
                  ).length
                }
              />
              <StatCard
                icon={Clock3}
                tone="mint"
                label="DOSES FOR TODAY"
                value={doses.length}
              />
              <StatCard
                icon={CheckCircle2}
                tone="pale"
                label="TAKEN TODAY"
                value={doses.filter((d) => d.status === "taken").length}
              />
            </div>
            <h2>Today's medication</h2>
            <DoseList doses={doses} onChange={resource.reload} />
            <h2>Your treatments</h2>
            <TreatmentList treatments={treatments} />
          </>
        );
      }}
    </DataView>
  );
}
