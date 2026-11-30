import bcrypt from "bcryptjs";
import { pool } from "../db.js";
import { fail } from "../utils/errors.js";

export async function updateProfile(id, { fullName, phone }) {
  const { rows } = await pool.query(
    "UPDATE users SET full_name=$1, phone=$2 WHERE id=$3 RETURNING id,full_name AS name,email,phone,username,role",
    [fullName.trim(), phone.trim(), id],
  );
  return rows[0];
}
export async function changePassword(id, currentPassword, newPassword) {
  const { rows } = await pool.query(
    "SELECT password_hash FROM users WHERE id=$1",
    [id],
  );
  if (!(await bcrypt.compare(currentPassword, rows[0].password_hash)))
    fail(400, "Current password is incorrect");
  await pool.query("UPDATE users SET password_hash=$1 WHERE id=$2", [
    await bcrypt.hash(newPassword, 12),
    id,
  ]);
}
