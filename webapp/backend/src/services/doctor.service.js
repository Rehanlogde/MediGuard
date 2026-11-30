import { pool } from "../db.js";

export async function getDoctorStatistics(doctorId) {
  const { rows } = await pool.query(
    `
    SELECT (SELECT count(*) FROM prescriptions WHERE doctor_id=$1) prescriptions,
      (SELECT count(DISTINCT patient_id) FROM prescriptions WHERE doctor_id=$1) patients,
      (SELECT count(*) FROM appointments WHERE doctor_id=$1 AND status='queued' AND scheduled_at::date=CURRENT_DATE) waiting,
      (SELECT count(*) FROM prescriptions WHERE doctor_id=$1 AND CURRENT_DATE BETWEEN start_date AND end_date) active,
      (SELECT count(*) FROM prescriptions WHERE doctor_id=$1 AND end_date+visit_interval_days BETWEEN CURRENT_DATE AND CURRENT_DATE+7) follow_ups
  `,
    [doctorId],
  );
  return rows[0];
}
export async function treatedPatients(doctorId) {
  const { rows } = await pool.query(
    `
    SELECT u.id,u.full_name,u.email,u.phone,count(pr.id) AS treatments,max(pr.created_at) AS last_treated
    FROM prescriptions pr JOIN users u ON u.id=pr.patient_id WHERE pr.doctor_id=$1
    GROUP BY u.id ORDER BY max(pr.created_at) DESC
  `,
    [doctorId],
  );
  return rows;
}
export async function followUps(user) {
  const { rows } = await pool.query(
    `
    SELECT pr.id,pr.patient_id,p.full_name AS patient_name,d.full_name AS doctor_name,
      (pr.end_date+pr.visit_interval_days)::text AS visit_date,pr.instructions
    FROM prescriptions pr JOIN users p ON p.id=pr.patient_id JOIN users d ON d.id=pr.doctor_id
    WHERE pr.visit_interval_days IS NOT NULL
      AND (($2='doctor' AND pr.doctor_id=$1) OR ($2='customer' AND pr.patient_id=$1))
      AND pr.end_date+pr.visit_interval_days>=CURRENT_DATE
    ORDER BY pr.end_date+pr.visit_interval_days
  `,
    [user.id, user.role],
  );
  return rows;
}
