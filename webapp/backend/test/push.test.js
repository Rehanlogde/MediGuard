import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { runReminderCycle, reminderMessage } from "../src/services/push-reminder.service.js";

test("push selection, deduplication, retry, expiry, invalid devices and backfill use real SQL", async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL("../../database.sql", import.meta.url), "utf8"));
    await db.exec("SET TIME ZONE 'Asia/Kolkata'");
    // The migration must also be safe on a freshly initialized schema.
    await db.exec(await readFile(new URL("../migrations/001-push-reminders.sql", import.meta.url), "utf8"));
    const query = (sql, params) => db.query(sql, params);
    const adapter = { connect: async () => ({ query, release() {} }) };
    const insertUser = async (name, role, fid) => (await query(
      "INSERT INTO users(full_name,email,password_hash,role,fid) VALUES($1,$1||'@example.test','hash',$2,$3) RETURNING id", [name, role, fid],
    )).rows[0].id;
    const doctor = await insertUser("doctor", "doctor", null);
    const patient = await insertUser("patient", "customer", "test-device-token");
    const prescription = (await query("INSERT INTO prescriptions(patient_id,doctor_id,start_date,end_date) VALUES($1,$2,CURRENT_DATE,CURRENT_DATE) RETURNING id", [patient, doctor])).rows[0].id;
    const medicine = (await query("INSERT INTO medicines(name) VALUES('Test medicine') RETURNING id")).rows[0].id;
    const item = (await query("INSERT INTO prescription_items(prescription_id,medicine_id,dosage,times) VALUES($1,$2,'1 tablet','{}') RETURNING id", [prescription, medicine])).rows[0].id;
    const dose = async (offset, status = "pending", owner = patient) => (await query(
      "INSERT INTO dose_records(prescription_item_id,patient_id,scheduled_at,status) VALUES($1,$2,NOW()+$3::interval,$4) RETURNING id", [item, owner, offset, status],
    )).rows[0].id;
    const due = await dose("-2 minutes");
    await dose("2 minutes");
    await dose("-16 minutes");
    await dose("-3 minutes", "taken");
    await dose("-4 minutes", "skipped");
    const noDevice = await insertUser("no-device", "customer", null);
    await dose("-5 minutes", "pending", noDevice);
    const inactive = await insertUser("inactive", "customer", "inactive-token");
    await query("UPDATE users SET active=false WHERE id=$1", [inactive]);
    await dose("-6 minutes", "pending", inactive);
    const calls = [];
    const send = async (message) => { calls.push(message); return "projects/test/messages/1"; };
    assert.equal((await runReminderCycle({ db: adapter, send })).sent, 1);
    assert.equal(calls[0].data.doseId, due);
    assert.equal(calls[0].token, "test-device-token");
    assert.equal(calls[0].android.notification.tag, due);
    assert.equal((await runReminderCycle({ db: adapter, send })).sent, 0);

    const retry = await dose("-1 minute");
    assert.equal((await runReminderCycle({ db: adapter, send: async () => { throw { code: "messaging/server-unavailable" }; } })).failed, 1);
    assert.equal((await runReminderCycle({ db: adapter, send })).sent, 0);
    await query("UPDATE dose_push_deliveries SET last_attempt_at=NOW()-INTERVAL '2 minutes' WHERE dose_id=$1", [retry]);
    assert.equal((await runReminderCycle({ db: adapter, send })).sent, 1);
    const invalid = await dose("-30 seconds");
    await runReminderCycle({ db: adapter, send: async () => { throw { code: "messaging/registration-token-not-registered" }; } });
    assert.equal((await query("SELECT fid FROM users WHERE id=$1", [patient])).rows[0].fid, null);
    assert.equal((await query("SELECT sent_at FROM dose_push_deliveries WHERE dose_id=$1", [invalid])).rows[0].sent_at, null);
    await query("UPDATE users SET fid='replacement-token' WHERE id=$1", [patient]);
    await query("UPDATE dose_push_deliveries SET attempts=5 WHERE dose_id=$1", [invalid]);
    assert.equal((await runReminderCycle({ db: adapter, send })).sent, 0);

    // Backfill a prescription with no generated doses at today's current minute.
    await query("UPDATE prescription_items SET times=ARRAY[date_trunc('minute',NOW() AT TIME ZONE 'Asia/Kolkata')::time] WHERE id=$1", [item]);
    assert.equal((await runReminderCycle({ db: adapter, send })).sent, 1);
    assert.equal((await runReminderCycle({ db: adapter, send })).sent, 0);
  } finally { await db.close(); }
});

test("another worker owning the lock prevents sends", async () => {
  let released = false;
  const db = { connect: async () => ({ query: async () => ({ rows: [{ locked: false }] }), release() { released = true; } }) };
  const result = await runReminderCycle({ db, send: () => assert.fail("must not send") });
  assert.equal(result.skipped, true);
  assert.equal(released, true);
});

test("FID targeting and expiry payload", () => {
  const message = reminderMessage({ id: "dose", fid: "installation-id", scheduled_at: "2026-11-29T02:30:00Z", medicine: "Medicine", dosage: "1 tablet" }, new Date("2026-11-29T02:31:00Z"), "fid");
  assert.equal(message.fid, "installation-id");
  assert.equal(message.token, undefined);
  assert.equal(message.android.ttl, 14 * 60_000);
});
