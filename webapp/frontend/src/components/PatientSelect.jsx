import React, { useState } from "react";
import { useResource } from "../hooks/useResource.js";
import DataView from "./DataView.jsx";
export default function PatientSelect({ value, onChange }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const resource = useResource([
    `/patients?search=${encodeURIComponent(query)}`,
  ]);
  return (
    <fieldset>
      <legend>Patient</legend>
      <div className="inline-fields">
        <label>
          Search name, email or phone
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="outline"
          onClick={() => {
            onChange("");
            setQuery(search);
          }}
        >
          Search
        </button>
      </div>
      <DataView resource={resource}>
        {([patients]) => (
          <label>
            Select patient (up to 100 matches)
            <select
              required
              value={value}
              onChange={(event) => onChange(event.target.value)}
            >
              <option value="">Choose patient</option>
              {patients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.full_name} - {patient.email}
                </option>
              ))}
            </select>
          </label>
        )}
      </DataView>
    </fieldset>
  );
}
