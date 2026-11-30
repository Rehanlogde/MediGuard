import { readFile } from "node:fs/promises";
import { pool } from "../src/db.js";

const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query(await readFile(new URL("../migrations/001-push-reminders.sql", import.meta.url), "utf8"));
  await client.query("COMMIT");
  console.log("Push reminder migration applied; existing records preserved.");
} catch {
  await client.query("ROLLBACK");
  console.error("Push migration failed; changes rolled back.");
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
