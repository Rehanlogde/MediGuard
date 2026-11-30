import { pool } from "../db.js";

export async function registerPushDevice(userId, fid) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // A shared phone must not continue receiving the previous patient's doses.
    await client.query("SELECT pg_advisory_xact_lock(713042, 2)");
    await client.query("UPDATE users SET fid=NULL WHERE fid=$1 AND id<>$2", [fid, userId]);
    await client.query("UPDATE users SET fid=$1 WHERE id=$2", [fid, userId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function unregisterPushDevice(userId, fid) {
  // An old device logging out must not erase a newer device's registration.
  await pool.query("UPDATE users SET fid=NULL WHERE id=$1 AND fid=$2", [userId, fid]);
}
