import React from "react";
export default function DataView({ resource, children }) {
  if (resource.loading)
    return (
      <p role="status" className="panel">
        Loading your records...
      </p>
    );
  if (resource.error)
    return (
      <div className="panel error" role="alert">
        {resource.error}{" "}
        <button className="outline" onClick={resource.reload}>
          Try again
        </button>
      </div>
    );
  return children(resource.data);
}
export function Empty({ children = "No records yet." }) {
  return <p className="panel muted">{children}</p>;
}
export function ActionError({ error }) {
  return error ? (
    <p className="error" role="alert">
      {error}
    </p>
  ) : null;
}
