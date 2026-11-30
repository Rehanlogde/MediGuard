import React from "react";
import { useResource } from "../hooks/useResource.js";
import DataView, { Empty } from "../components/DataView.jsx";
import { date } from "../utils/format.js";
export default function NotificationsPage() {
  const resource = useResource(["/notifications"]);
  return (
    <>
      <h2>Notifications</h2>
      <DataView resource={resource}>
        {([items]) =>
          items.length ? (
            <div className="record-list">
              {items.map((item) => (
                <article key={item.id} className="panel">
                  <strong>{item.title}</strong>
                  <p>{item.message}</p>
                  <span className="muted">{date(item.date)}</span>
                </article>
              ))}
            </div>
          ) : (
            <Empty>No current notifications.</Empty>
          )
        }
      </DataView>
    </>
  );
}
