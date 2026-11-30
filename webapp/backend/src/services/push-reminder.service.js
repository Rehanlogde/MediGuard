import { pool } from "../db.js";
import { getFirebaseMessaging } from "../config/firebase.js";

const invalidTargets = new Set([
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/installation-id-not-registered",
]);

export function reminderMessage(dose, now = new Date(), targetType = "token") {
  const expires = new Date(dose.scheduled_at).getTime() + 15 * 60_000;
  return {
    [targetType]: dose.fid,
    notification: {
      title: "Medication reminder",
      body: `${dose.medicine.slice(0, 100)} — ${dose.dosage.slice(0, 100)}. Open MediGuard to review your scheduled dose.`,
    },
    data: {
      type: "medication_reminder",
      doseId: dose.id,
      scheduledAt: new Date(dose.scheduled_at).toISOString(),
      screen: "today_doses",
    },
    android: {
      priority: "high",
      ttl: Math.max(0, expires - now.getTime()),
      notification: { channelId: "medication_reminders", sound: "default", tag: dose.id },
    },
    apns: {
      headers: { "apns-expiration": String(Math.floor(expires / 1000)), "apns-collapse-id": dose.id },
      payload: { aps: { sound: "default" } },
    },
  };
}

// One DB session owns the cycle lock, including network sends. Other server
// instances skip this cycle, and PostgreSQL releases the lock on a crash.
export async function runReminderCycle({ db = pool, send = (message) => getFirebaseMessaging().send(message), targetType = "token" } = {}) {
  const client = await db.connect();
  let locked = false;
  let releaseError;
  const result = { sent: 0, failed: 0, skipped: false };
  try {
    locked = (await client.query("SELECT pg_try_advisory_lock(713042, 1) AS locked")).rows[0].locked;
    if (!locked) return { ...result, skipped: true };

    // Backfill only today's schedule for legacy prescriptions; no patient app
    // visit is required to generate reminders. TIMESTAMPTZ uses APP_TIMEZONE.
    await client.query(`
      INSERT INTO dose_records(prescription_item_id,patient_id,scheduled_at)
      SELECT pi.id,pr.patient_id,(CURRENT_DATE + dose_time)::timestamptz
      FROM prescriptions pr JOIN prescription_items pi ON pi.prescription_id=pr.id
      JOIN users u ON u.id=pr.patient_id
      CROSS JOIN LATERAL unnest(pi.times) dose_time
      WHERE CURRENT_DATE BETWEEN pr.start_date AND pr.end_date
        AND u.active=true AND u.role='customer' AND NULLIF(btrim(u.fid),'') IS NOT NULL
      ON CONFLICT(prescription_item_id,scheduled_at) DO NOTHING
    `);
    const { rows } = await client.query(`
      SELECT dr.id FROM dose_records dr
      JOIN users u ON u.id=dr.patient_id
      LEFT JOIN dose_push_deliveries delivery ON delivery.dose_id=dr.id
      WHERE dr.status='pending' AND dr.taken_at IS NULL
        AND dr.scheduled_at<=NOW() AND dr.scheduled_at>NOW()-INTERVAL '15 minutes'
        AND u.active=true AND u.role='customer' AND NULLIF(btrim(u.fid),'') IS NOT NULL
        AND delivery.sent_at IS NULL AND COALESCE(delivery.attempts,0)<5
        AND (delivery.last_attempt_at IS NULL OR delivery.last_attempt_at<=NOW()-INTERVAL '1 minute')
      ORDER BY dr.scheduled_at LIMIT 500
    `);
    for (const candidate of rows) {
      // Recheck immediately before sending: doses can be marked taken and
      // device registrations can change while earlier candidates are sent.
      const current = await client.query(`
        SELECT dr.id,dr.patient_id,dr.scheduled_at,u.fid,m.name AS medicine,pi.dosage,NOW() AS checked_at
        FROM dose_records dr JOIN users u ON u.id=dr.patient_id
        JOIN prescription_items pi ON pi.id=dr.prescription_item_id JOIN medicines m ON m.id=pi.medicine_id
        WHERE dr.id=$1 AND dr.status='pending' AND dr.taken_at IS NULL
          AND dr.scheduled_at<=NOW() AND dr.scheduled_at>NOW()-INTERVAL '15 minutes'
          AND u.active=true AND u.role='customer' AND NULLIF(btrim(u.fid),'') IS NOT NULL
      `, [candidate.id]);
      const dose = current.rows[0];
      if (!dose) continue;
      await client.query(`
        INSERT INTO dose_push_deliveries(dose_id,attempts,last_attempt_at) VALUES($1,1,NOW())
        ON CONFLICT(dose_id) DO UPDATE SET attempts=dose_push_deliveries.attempts+1,last_attempt_at=NOW()
      `, [dose.id]);
      let messageId;
      try {
        messageId = await send(reminderMessage(dose, new Date(dose.checked_at), targetType));
      } catch (error) {
        // Only record a code, never SDK request bodies or device credentials.
        const code = /^messaging\/[a-z-]+$/.test(error.code || "") ? error.code : "send-failed";
        await client.query("UPDATE dose_push_deliveries SET error_code=$2 WHERE dose_id=$1", [dose.id, code]);
        if (invalidTargets.has(code)) {
          await client.query("UPDATE users SET fid=NULL WHERE id=$1 AND fid=$2", [dose.patient_id, dose.fid]);
        }
        result.failed++;
        continue;
      }
      // A successful FCM response means accepted by FCM, not seen by a patient.
      await client.query("UPDATE dose_push_deliveries SET sent_at=NOW(),message_id=$2,error_code=NULL WHERE dose_id=$1", [dose.id, messageId]);
      result.sent++;
    }
    return result;
  } finally {
    if (locked) {
      try { await client.query("SELECT pg_advisory_unlock(713042, 1)"); }
      catch (error) { releaseError = error; }
    }
    client.release(releaseError);
  }
}

export function startReminderWorker({ intervalMs = 60_000, targetType = "token", run = runReminderCycle, logger = console } = {}) {
  let stopped = false;
  let timer;
  let running = Promise.resolve();
  const tick = () => {
    running = (async () => {
      try {
        const result = await run({ targetType });
        if (result.sent || result.failed) logger.log(`Medication push: ${result.sent} accepted, ${result.failed} failed.`);
      } catch {
        logger.error("Medication push cycle failed. Check database migration and Firebase configuration.");
      } finally {
        if (!stopped) timer = setTimeout(tick, intervalMs);
      }
    })();
  };
  tick();
  return async () => { stopped = true; clearTimeout(timer); await running; };
}
