import app from "./app.js";
import { config, validateConfig } from "./config/env.js";
import { pool } from "./db.js";
import { getFirebaseMessaging } from "./config/firebase.js";
import { startReminderWorker } from "./services/push-reminder.service.js";

let stopReminders = async () => {};

try {
  validateConfig();
  await pool.query("SELECT 1");
  if (config.pushEnabled) {
    await pool.query("SELECT fid FROM users LIMIT 0");
    await pool.query("SELECT dose_id FROM dose_push_deliveries LIMIT 0");
    getFirebaseMessaging();
  }
  const server = app.listen(config.port, () => {
    console.log(`MediGuard API listening on ${config.port}`);
    if (config.pushEnabled) {
      stopReminders = startReminderWorker({ targetType: config.pushTargetType });
      console.log("Medication push worker enabled (60-second checks).");
    }
  });
  server.on("error", async (error) => {
    console.error(
      error.code === "EADDRINUSE"
        ? `Port ${config.port} is already in use.`
        : "Unable to start the API.",
    );
    await stopReminders();
    await pool.end();
    process.exitCode = 1;
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () =>
      server.close(async () => {
        await stopReminders();
        await pool.end();
      }),
    );
  }
} catch (error) {
  console.error(
    !config.databaseUrl || !config.jwtSecret
      ? error.message
      : "Startup failed. Check backend/.env, PostgreSQL, Firebase credentials, push migration, PORT and APP_TIMEZONE.",
  );
  await pool.end();
  process.exitCode = 1;
}
