import { pool } from "../db.js";

export async function notifications(user) {
  if (user.role === "receptionist") {
    const { rows } = await pool.query(`
      SELECT a.id,'Appointment: '||p.full_name AS title,a.scheduled_at AS date,
        'Awaiting queue assignment' AS message
      FROM appointments a JOIN users p ON p.id=a.patient_id
      WHERE a.status='booked' AND a.scheduled_at::date=CURRENT_DATE
      ORDER BY a.scheduled_at
    `);
    return rows;
  }
  const { rows } = await pool.query(
    `
    SELECT pr.id,'Follow-up: '||p.full_name AS title,
      (pr.end_date+pr.visit_interval_days)::text AS date,
      'Review with '||d.full_name AS message
    FROM prescriptions pr JOIN users p ON p.id=pr.patient_id JOIN users d ON d.id=pr.doctor_id
    WHERE (($2='customer' AND pr.patient_id=$1) OR ($2='doctor' AND pr.doctor_id=$1))
      AND pr.end_date+pr.visit_interval_days BETWEEN CURRENT_DATE AND CURRENT_DATE+3
    ORDER BY pr.end_date+pr.visit_interval_days
  `,
    [user.id, user.role],
  );
  return rows;
}
