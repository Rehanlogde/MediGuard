import { pool } from "../db.js";

// Also backfill prescriptions created before dose generation was implemented.
export async function ensurePatientDoses(patientId, db = pool) {
  await db.query(
    `
    INSERT INTO dose_records(prescription_item_id,patient_id,scheduled_at)
    SELECT pi.id,pr.patient_id,(day::date + dose_time)::timestamptz
    FROM prescriptions pr JOIN prescription_items pi ON pi.prescription_id=pr.id
    CROSS JOIN LATERAL generate_series(pr.start_date::timestamp,pr.end_date::timestamp,INTERVAL '1 day') day
    CROSS JOIN LATERAL unnest(pi.times) dose_time
    WHERE pr.patient_id=$1 ON CONFLICT(prescription_item_id,scheduled_at) DO NOTHING
  `,
    [patientId],
  );
}
export async function findDoses(patientId, history = false) {
  await ensurePatientDoses(patientId);
  const { rows } = await pool.query(
    `
    SELECT dr.id,dr.scheduled_at,dr.taken_at,
      CASE WHEN dr.status='pending' AND dr.scheduled_at::date<CURRENT_DATE THEN 'missed' ELSE dr.status::text END AS status,
      m.name AS medicine,pi.strength,pi.dosage,pi.instructions
    FROM dose_records dr JOIN prescription_items pi ON pi.id=dr.prescription_item_id
    JOIN medicines m ON m.id=pi.medicine_id
    WHERE dr.patient_id=$1 AND
      (($2::boolean AND (dr.scheduled_at<=NOW() OR dr.taken_at IS NOT NULL)) OR (NOT $2::boolean AND dr.scheduled_at::date=CURRENT_DATE))
    ORDER BY CASE WHEN $2::boolean THEN dr.scheduled_at END DESC,dr.scheduled_at
  `,
    [patientId, history],
  );
  return rows;
}
export async function markDoseTaken(id, patientId) {
  const { rows } = await pool.query(
    `
    UPDATE dose_records SET status='taken',taken_at=COALESCE(taken_at,NOW())
    WHERE id=$1 AND patient_id=$2 AND scheduled_at::date=CURRENT_DATE
    RETURNING id,status,taken_at
  `,
    [id, patientId],
  );
  return rows[0];
}
