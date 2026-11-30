import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { PGlite } from "@electric-sql/pglite";

process.env.JWT_SECRET = "isolated-test-secret-not-for-production";
const { default: app } = await import("../src/app.js");
const { pool } = await import("../src/db.js");

test("real SQL and HTTP role workflows", async (t) => {
  const db = new PGlite();
  await db.exec("SET TIME ZONE 'Asia/Kolkata'");
  const schema = await readFile(
    new URL("../../database.sql", import.meta.url),
    "utf8",
  );
  await db.exec(schema);
  const query = async (sql, params) => {
    const result = await db.query(sql, params);
    return { ...result, rowCount: result.affectedRows ?? result.rows.length };
  };
  t.mock.method(pool, "query", query);
  t.mock.method(pool, "connect", async () => ({ query, release() {} }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.close();
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const password = "TestPassword123!";
  const hash = await bcrypt.hash(password, 4);
  const users = {};
  for (const [name, role] of [
    ["doctor", "doctor"],
    ["doctor2", "doctor"],
    ["reception", "receptionist"],
    ["patient", "customer"],
    ["patient2", "customer"],
  ]) {
    const result = await query(
      "INSERT INTO users(full_name,email,username,password_hash,role) VALUES($1,$2,$1,$3,$4) RETURNING id",
      [name, name + "@example.com", hash, role],
    );
    users[name] = { id: result.rows[0].id, role };
  }
  const request = async (path, user, method = "GET", body, tokenOverride) => {
    const token = tokenOverride ?? users[user]?.token;
    const response = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  };
  const day = (await query("SELECT CURRENT_DATE::text AS today")).rows[0].today;
  let prescriptionId, doseId, appointmentId;

  await t.test(
    "login, signed tokens, session restore and authorization",
    async () => {
      assert.equal(
        (await request("/auth/login", null, "POST", {})).status,
        400,
      );
      assert.equal(
        (
          await request("/auth/login", null, "POST", {
            login: "doctor",
            password: "wrong",
            role: "doctor",
          })
        ).status,
        401,
      );
      assert.equal(
        (
          await request("/auth/login", null, "POST", {
            login: "doctor",
            password,
            role: "customer",
          })
        ).status,
        401,
      );
      for (const [name, user] of Object.entries(users)) {
        const result = await request("/auth/login", null, "POST", {
          login: name,
          password,
          role: user.role,
        });
        assert.equal(result.status, 200);
        user.token = result.body.token;
        assert.equal(
          jwt.verify(user.token, process.env.JWT_SECRET).id,
          user.id,
        );
        assert.equal((await request("/auth/me", name)).body.id, user.id);
      }
      assert.equal((await request("/patients")).status, 401);
      assert.equal((await request("/patients", "patient")).status, 403);
      assert.equal(
        (await request("/doctor/statistics", "reception")).status,
        403,
      );
      const expired = jwt.sign(
        { id: users.patient.id },
        process.env.JWT_SECRET,
        { expiresIn: -1 },
      );
      assert.equal(
        (await request("/auth/me", null, "GET", undefined, expired)).status,
        401,
      );
      assert.equal((await request("/health")).body.database, "connected");
    },
  );

  await t.test(
    "malformed requests and token identities return controlled JSON errors",
    async () => {
      assert.deepEqual(await request("/missing"), {
        status: 404,
        body: { error: "Endpoint not found" },
      });
      assert.equal((await request("/auth/login", null, "POST")).status, 400);
      assert.equal(
        (await request("/auth/login", null, "POST", [])).status,
        400,
      );
      assert.equal(
        (await request("/auth/login", null, "POST", null)).status,
        400,
      );
      const malformed = await fetch(base + "/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{",
      });
      assert.equal(malformed.status, 400);
      assert.equal(
        (await malformed.json()).error,
        "Request body contains invalid JSON",
      );
      const invalid = jwt.sign({ id: "not-a-uuid" }, process.env.JWT_SECRET);
      assert.equal(
        (await request("/auth/me", null, "GET", undefined, invalid)).status,
        401,
      );
      assert.equal(
        (await request("/appointments?date=2026-02-31", "doctor")).status,
        400,
      );
      assert.equal(
        (await request("/patients?search[]=bad", "doctor")).status,
        400,
      );
      assert.equal(
        (
          await request("/appointments", "reception", "POST", {
            patientId: users.patient.id,
            doctorId: users.doctor.id,
            scheduledAt: "2026-02-31T09:00:00Z",
          })
        ).status,
        400,
      );
    },
  );

  await t.test(
    "reception registers usable patient credentials and prevents duplicates",
    async () => {
      assert.equal(
        (
          await request("/patients", "reception", "POST", {
            fullName: "New Patient",
          })
        ).status,
        400,
      );
      const fields = {
        fullName: "New Patient",
        email: "NEW@example.com",
        phone: "1234567890",
        password,
      };
      const result = await request("/patients", "reception", "POST", fields);
      assert.equal(result.status, 201);
      assert.equal(result.body.email, "new@example.com");
      assert.equal(result.body.password_hash, undefined);
      assert.equal(
        (await request("/patients", "reception", "POST", fields)).status,
        409,
      );
      assert.equal(
        (
          await request("/auth/login", null, "POST", {
            login: fields.email,
            password,
            role: "customer",
          })
        ).status,
        200,
      );
      const search = await request("/patients?search=New", "doctor");
      assert.equal(search.body.length, 1);
      assert.equal((await request("/doctors", "reception")).body.length, 2);
    },
  );

  await t.test(
    "booking, doctor scoping, queue numbering and visit lifecycle persist",
    async () => {
      const body = {
        patientId: users.patient.id,
        doctorId: users.doctor.id,
        scheduledAt: day + "T09:00:00+05:30",
        reason: "Review",
      };
      const booked = await request("/appointments", "reception", "POST", body);
      assert.equal(booked.status, 201);
      appointmentId = booked.body.id;
      assert.equal((await request("/appointments", "doctor2")).body.length, 0);
      assert.equal((await request("/appointments", "doctor")).body.length, 1);
      const queue = await request(
        `/appointments/${appointmentId}/queue`,
        "reception",
        "PATCH",
        { doctorId: users.doctor.id },
      );
      assert.equal(queue.status, 200, JSON.stringify(queue.body));
      assert.equal(queue.body.queue_number, 1);
      assert.equal(
        (
          await request(
            `/appointments/${appointmentId}/queue`,
            "reception",
            "PATCH",
            { doctorId: users.doctor.id },
          )
        ).status,
        409,
      );
      const second = await request("/appointments", "reception", "POST", body);
      const secondQueue = await request(
        `/appointments/${second.body.id}/queue`,
        "reception",
        "PATCH",
        { doctorId: users.doctor.id },
      );
      assert.equal(secondQueue.body.queue_number, 2);
      assert.equal(
        (
          await request(
            `/appointments/${appointmentId}/status`,
            "doctor2",
            "PATCH",
            { status: "in_progress" },
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await request(
            `/appointments/${appointmentId}/status`,
            "doctor",
            "PATCH",
            { status: "completed" },
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await request(
            `/appointments/${appointmentId}/status`,
            "doctor",
            "PATCH",
            { status: "in_progress" },
          )
        ).body.status,
        "in_progress",
      );
      assert.equal(
        (
          await request(
            `/appointments/${appointmentId}/status`,
            "doctor",
            "PATCH",
            { status: "completed" },
          )
        ).body.status,
        "completed",
      );
    },
  );

  await t.test(
    "prescriptions create SQL dose schedules and patient-scoped histories",
    async () => {
      const body = {
        patientId: users.patient.id,
        startDate: day,
        endDate: day,
        visitIntervalDays: 1,
        instructions: "Review after treatment",
        items: [
          {
            medicine: "Test Medicine",
            strength: "5 mg",
            dosage: "1 tablet",
            instructions: "After food",
            times: ["00:01", "20:00"],
          },
        ],
      };
      assert.equal(
        (
          await request("/prescriptions", "doctor", "POST", {
            ...body,
            endDate: "2020-01-01",
          })
        ).status,
        400,
      );
      assert.equal(
        (await request("/prescriptions", "patient", "POST", body)).status,
        403,
      );
      assert.equal(
        (
          await request("/prescriptions", "doctor", "POST", {
            ...body,
            items: [{ ...body.items[0], times: ["25:00"] }],
          })
        ).status,
        400,
      );
      const created = await request("/prescriptions", "doctor", "POST", body);
      assert.equal(created.status, 201, JSON.stringify(created.body));
      prescriptionId = created.body.id;
      const treatments = await request("/prescriptions/mine", "patient");
      assert.equal(treatments.body.length, 1);
      assert.equal(treatments.body[0].medicines[0].medicine, "Test Medicine");
      assert.equal(
        (await request("/prescriptions/mine", "patient2")).body.length,
        0,
      );
      const doses = await request("/doses/today", "patient");
      assert.equal(doses.body.length, 2);
      doseId = doses.body[0].id;
      assert.equal(
        (await request("/doses/today", "patient")).body.length,
        2,
        "backfill is idempotent",
      );
      assert.equal(
        (await request(`/doses/${doseId}/taken`, "patient2", "PATCH")).status,
        404,
      );
      const taken = await request(`/doses/${doseId}/taken`, "patient", "PATCH");
      assert.equal(taken.body.status, "taken");
      assert.equal(
        (await request(`/doses/${doseId}/taken`, "patient", "PATCH")).body
          .taken_at,
        taken.body.taken_at,
      );
      const laterDose = doses.body[1].id;
    await request(`/doses/${laterDose}/taken`, "patient", "PATCH");
    const history = await request("/doses/history", "patient");
    assert.ok(history.body.some(dose => dose.id === laterDose && dose.status === "taken"));
      assert.ok(
        history.body.some(
          (dose) => dose.id === doseId && dose.status === "taken",
        ),
      );
      assert.equal(
        (await request("/doses/history", "patient2")).body.length,
        0,
      );
    },
  );

  await t.test(
    "doctor tabs and follow-up notifications use only authorized records",
    async () => {
      const treated = await request("/doctor/patients", "doctor");
      assert.equal(treated.body[0].id, users.patient.id);
      assert.equal(
        (await request("/doctor/patients", "doctor2")).body.length,
        0,
      );
      assert.equal(
        (
          await request(
            `/doctor/patients/${users.patient.id}/prescriptions`,
            "doctor",
          )
        ).body[0].id,
        prescriptionId,
      );
      assert.equal(
        (
          await request(
            `/doctor/patients/${users.patient.id}/prescriptions`,
            "doctor2",
          )
        ).body.length,
        0,
      );
      const stats = await request("/doctor/statistics", "doctor");
      assert.equal(Number(stats.body.prescriptions), 1);
      assert.equal(Number(stats.body.patients), 1);
      assert.equal(
        (await request("/doctor/follow-ups", "doctor")).body.length,
        1,
      );
      assert.equal((await request("/notifications", "patient")).body.length, 1);
      assert.equal(
        (await request("/notifications", "patient2")).body.length,
        0,
      );
      assert.equal((await request("/notifications", "reception")).status, 200);
    },
  );

  await t.test(
    "settings persist and password changes affect login",
    async () => {
      const profile = await request("/auth/me", "patient", "PATCH", {
        fullName: "Updated Patient",
        phone: "9876543210",
      });
      assert.equal(profile.body.name, "Updated Patient");
      assert.equal(
        (await request("/auth/me", "patient")).body.phone,
        "9876543210",
      );
      assert.equal(
        (
          await request("/auth/password", "patient", "PATCH", {
            currentPassword: "wrong",
            newPassword: "NewPassword123!",
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await request("/auth/password", "patient", "PATCH", {
            currentPassword: password,
            newPassword: "NewPassword123!",
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await request("/auth/login", null, "POST", {
            login: "patient",
            password,
            role: "customer",
          })
        ).status,
        401,
      );
      assert.equal(
        (
          await request("/auth/login", null, "POST", {
            login: "patient",
            password: "NewPassword123!",
            role: "customer",
          })
        ).status,
        200,
      );
      await query("UPDATE users SET active=false WHERE id=$1", [
        users.patient2.id,
      ]);
      assert.equal((await request("/auth/me", "patient2")).status, 401);
    },
  );

  await t.test("push registration is authenticated, account scoped and safe on shared devices", async () => {
    await query("UPDATE users SET active=true WHERE id=$1", [users.patient2.id]);
    assert.equal((await request("/auth/push-device", null, "PUT", { fid: "test-device-identifier" })).status, 401);
    assert.equal((await request("/auth/push-device", "patient", "PUT", { fid: " " })).status, 400);
    assert.equal((await request("/auth/push-device", "patient", "PUT", { fid: "test-device-identifier" })).status, 200);
    assert.equal((await query("SELECT fid FROM users WHERE id=$1", [users.patient.id])).rows[0].fid, "test-device-identifier");
    assert.equal((await request("/auth/push-device", "patient2", "PUT", { fid: "test-device-identifier" })).status, 200);
    assert.equal((await query("SELECT fid FROM users WHERE id=$1", [users.patient.id])).rows[0].fid, null);
    await request("/auth/push-device", "patient2", "DELETE", { fid: "older-device-identifier" });
    assert.equal((await query("SELECT fid FROM users WHERE id=$1", [users.patient2.id])).rows[0].fid, "test-device-identifier");
    await request("/auth/push-device", "patient2", "DELETE", { fid: "test-device-identifier" });
    assert.equal((await query("SELECT fid FROM users WHERE id=$1", [users.patient2.id])).rows[0].fid, null);
  });

  await t.test(
    "failed prescription writes roll back all inserted records",
    async () => {
      const before = await query(
        "SELECT count(*)::int AS count FROM prescriptions",
      );
      const originalQuery = query;
      t.mock.method(pool, "connect", async () => ({
        query: async (sql, params) => {
          if (sql.includes("INSERT INTO prescription_items"))
            throw new Error("forced write failure");
          return originalQuery(sql, params);
        },
        release() {},
      }));
      t.mock.method(console, "error", () => {});
      const result = await request("/prescriptions", "doctor", "POST", {
        patientId: users.patient.id,
        startDate: day,
        endDate: day,
        items: [
          {
            medicine: "Rollback Medicine",
            dosage: "1 tablet",
            times: ["08:00"],
          },
        ],
      });
      assert.equal(result.status, 500);
      assert.equal(
        (await query("SELECT count(*)::int AS count FROM prescriptions"))
          .rows[0].count,
        before.rows[0].count,
      );
      assert.equal(
        (await query("SELECT id FROM medicines WHERE name='Rollback Medicine'"))
          .rows.length,
        0,
      );
    },
  );
});
