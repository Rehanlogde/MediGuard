import { readFile } from "node:fs/promises";
import { pool } from "../src/db.js";
import { validateConfig } from "../src/config/env.js";

let client;
try {
  validateConfig({ requireJwt: false });
  client = await pool.connect();
  await client.query("BEGIN");
  const existing = await client.query(
    "SELECT to_regclass('public.users') AS users",
  );
  if (existing.rows[0].users)
    throw new Error("MediGuard tables already exist. No data was changed.");
  const schema = await readFile(
    new URL("../../database.sql", import.meta.url),
    "utf8",
  );
  await client.query(schema);
  await client.query("COMMIT");
  console.log(
    "MediGuard schema created. Run npm run create-user for your first accounts.",
  );
} catch (error) {
  if (client) await client.query("ROLLBACK");
  console.error(error.message);
  process.exitCode = 1;
} finally {
  client?.release();
  await pool.end();
}
