import jwt from "jsonwebtoken";
import { config } from "../config/env.js";
import { pool } from "../db.js";
import { isUuid } from "../utils/errors.js";

export async function authenticate(req, res, next) {
  let payload;
  try {
    const match = /^Bearer (.+)$/.exec(req.headers.authorization || "");
    if (!match) throw new Error("Missing token");
    payload = jwt.verify(match[1], config.jwtSecret, { algorithms: ["HS256"] });
    if (!isUuid(payload.id)) throw new Error("Invalid token identity");
  } catch {
    return res.status(401).json({ error: "Please sign in again" });
  }
  try {
    const { rows } = await pool.query(
      "SELECT id, full_name AS name, email, phone, username, role FROM users WHERE id=$1 AND active=true",
      [payload.id],
    );
    if (!rows[0])
      return res.status(401).json({ error: "Please sign in again" });
    req.user = rows[0];
    next();
  } catch (error) {
    next(error);
  }
}

export const permit =
  (...allowed) =>
  (req, res, next) => {
    if (!allowed.includes(req.user.role))
      return res.status(403).json({ error: "Access denied" });
    next();
  };
