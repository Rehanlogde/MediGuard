import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

// Resolve against this module so launching from the repository root also works.
dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

export const config = {
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  timezone: process.env.APP_TIMEZONE || "Asia/Kolkata",
  pushEnabled: process.env.PUSH_NOTIFICATIONS_ENABLED === "true",
  pushTargetType: process.env.PUSH_TARGET_TYPE || "token",
};
export const roles = ["customer", "doctor", "receptionist"];

export function validateConfig({ requireJwt = true } = {}) {
  if (!["token", "fid"].includes(config.pushTargetType)) throw new Error("PUSH_TARGET_TYPE must be token or fid.");
  if (!config.databaseUrl) throw new Error("Set DATABASE_URL in backend/.env.");
  if (requireJwt && !config.jwtSecret)
    throw new Error("Set JWT_SECRET in backend/.env.");
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535)
    throw new Error("PORT must be between 1 and 65535.");
  if (!/^[A-Za-z0-9_+\-/]+$/.test(config.timezone))
    throw new Error(
      "APP_TIMEZONE must be a valid timezone, such as Asia/Kolkata.",
    );
  try {
    new Intl.DateTimeFormat("en", { timeZone: config.timezone });
  } catch {
    throw new Error("APP_TIMEZONE is not a supported timezone.");
  }
}
