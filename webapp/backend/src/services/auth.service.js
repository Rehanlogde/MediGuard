import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { pool } from "../db.js";
import { config } from "../config/env.js";

export async function loginUser(login, password, role) {
  const { rows } = await pool.query(
    `
    SELECT id, full_name, email, username, password_hash, role
    FROM users
    WHERE (lower(email)=lower($1) OR username=$1) AND role=$2 AND active=true
  `,
    [login.trim(), role],
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash)))
    return null;

  const token = jwt.sign(
    { id: user.id, role: user.role, name: user.full_name },
    config.jwtSecret,
    { expiresIn: "12h" },
  );
  return {
    token,
    user: {
      id: user.id,
      name: user.full_name,
      email: user.email,
      role: user.role,
    },
  };
}
