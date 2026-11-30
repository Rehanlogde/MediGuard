import { pool } from "../db.js";
import { fail } from "../utils/errors.js";

export async function findAppointments(user, date) {
  const { rows } = await pool.query(
    `
    SELECT a.*,p.full_name AS patient_name,d.full_name AS doctor_name
    FROM appointments a JOIN users p ON p.id=a.patient_id LEFT JOIN users d ON d.id=a.doctor_id
    WHERE a.scheduled_at::date=COALESCE($1::date,CURRENT_DATE)
      AND ($2::uuid IS NULL OR a.doctor_id=$2)
    ORDER BY a.queue_number NULLS LAST,a.scheduled_at
  `,
    [date || null, user.role === "doctor" ? user.id : null],
  );
  return rows;
}
export async function createAppointment({
  patientId,
  doctorId,
  scheduledAt,
  reason,
}) {
  const { rows } = await pool.query(
    `
    INSERT INTO appointments(patient_id,doctor_id,scheduled_at,reason)
    SELECT p.id,d.id,$3::timestamptz,$4 FROM users p,users d
    WHERE p.id=$1 AND p.role='customer' AND p.active=true
      AND d.id=$2 AND d.role='doctor' AND d.active=true RETURNING *
  `,
    [patientId, doctorId, scheduledAt, reason || ""],
  );
  if (!rows[0]) fail(400, "Select an active patient and doctor");
  return rows[0];
}
export async function queueAppointment(id, doctorId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize numbering per doctor, including concurrent reception desks.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      doctorId,
    ]);
    const { rows } = await client.query(
      `
      UPDATE appointments SET doctor_id=$1,status='queued',queue_number=(
        SELECT COALESCE(MAX(queue_number),0)+1 FROM appointments
        WHERE doctor_id=$1 AND scheduled_at::date=CURRENT_DATE
      ) WHERE id=$2 AND status='booked' AND scheduled_at::date=CURRENT_DATE
        AND EXISTS(SELECT 1 FROM users WHERE id=$1 AND role='doctor' AND active=true)
      RETURNING *
    `,
      [doctorId, id],
    );
    if (!rows[0])
      fail(
        409,
        "Only a booked appointment for today can enter an active doctor queue",
      );
    await client.query("COMMIT");
    return rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
export async function updateAppointmentStatus(id, doctorId, status) {
  const previous = status === "in_progress" ? "queued" : "in_progress";
  const { rows } = await pool.query(
    `
    UPDATE appointments SET status=$1 WHERE id=$2 AND doctor_id=$3 AND status=$4 RETURNING *
  `,
    [status, id, doctorId, previous],
  );
  if (!rows[0])
    fail(409, "Appointment is unavailable or its status has changed");
  return rows[0];
}
