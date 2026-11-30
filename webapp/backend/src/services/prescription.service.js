import { pool } from "../db.js";
import { ensurePatientDoses } from "./dose.service.js";
import { fail } from "../utils/errors.js";

export async function findPatientPrescriptions(patientId, doctorId = null) {
  const { rows } = await pool.query(
    `
    SELECT pr.id,pr.created_at,pr.start_date,pr.end_date,pr.instructions,pr.visit_interval_days,
      (pr.end_date + pr.visit_interval_days)::text AS follow_up_date,
      d.full_name AS doctor_name,
      COALESCE(json_agg(json_build_object(
        'medicine',m.name,'strength',pi.strength,'dosage',pi.dosage,
        'instructions',pi.instructions,'times',pi.times
      ) ORDER BY m.name) FILTER(WHERE pi.id IS NOT NULL),'[]') medicines
    FROM prescriptions pr JOIN users d ON d.id=pr.doctor_id
    LEFT JOIN prescription_items pi ON pi.prescription_id=pr.id
    LEFT JOIN medicines m ON m.id=pi.medicine_id
    WHERE pr.patient_id=$1 AND ($2::uuid IS NULL OR pr.doctor_id=$2) GROUP BY pr.id,d.full_name ORDER BY pr.created_at DESC
  `,
    [patientId, doctorId],
  );
  return rows;
}

export async function createPrescription(
  doctorId,
  { patientId, startDate, endDate, items, visitIntervalDays, instructions },
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const patient = await client.query(
      "SELECT id FROM users WHERE id=$1 AND role='customer' AND active=true",
      [patientId],
    );
    if (!patient.rows[0]) fail(400, "Select an active patient");
    const { rows } = await client.query(
      `
      INSERT INTO prescriptions(patient_id,doctor_id,start_date,end_date,visit_interval_days,instructions)
      VALUES($1,$2,$3,$4,$5,$6) RETURNING id
    `,
      [
        patientId,
        doctorId,
        startDate,
        endDate,
        visitIntervalDays || null,
        instructions || "",
      ],
    );
    const prescriptionId = rows[0].id;
    for (const item of items) {
      const medicine = await client.query(
        `
        INSERT INTO medicines(name) VALUES($1)
        ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id
      `,
        [item.medicine.trim()],
      );
      await client.query(
        `
        INSERT INTO prescription_items(prescription_id,medicine_id,strength,dosage,instructions,times)
        VALUES($1,$2,$3,$4,$5,$6)
      `,
        [
          prescriptionId,
          medicine.rows[0].id,
          item.strength || "",
          item.dosage.trim(),
          item.instructions || "",
          item.times || [],
        ],
      );
    }
    await ensurePatientDoses(patientId, client);
    await client.query("COMMIT");
    return { id: prescriptionId };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
