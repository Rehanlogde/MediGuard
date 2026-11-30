import bcrypt from "bcryptjs";
import { pool } from "../db.js";

export async function findPatients(search) {
  const { rows } = await pool.query(
    `
    SELECT id,full_name,email,phone FROM users
    WHERE role='customer' AND active=true
      AND ($1='' OR full_name ILIKE '%'||$1||'%' OR phone ILIKE '%'||$1||'%' OR email ILIKE '%'||$1||'%')
    ORDER BY full_name LIMIT 100
  `,
    [search],
  );
  return rows;
}
export async function createPatient({ fullName, email, phone, password }) {
  const passwordHash = await bcrypt.hash(password, 12);
  const { rows } = await pool.query(
    `
    INSERT INTO users(full_name,email,phone,password_hash,role)
    VALUES($1,$2,$3,$4,'customer') RETURNING id,full_name,email,phone
  `,
    [fullName.trim(), email.trim().toLowerCase(), phone.trim(), passwordHash],
  );
  return rows[0];
}
export async function findDoctors() {
  const { rows } = await pool.query(
    "SELECT id,full_name FROM users WHERE role='doctor' AND active=true ORDER BY full_name",
  );
  return rows;
}
