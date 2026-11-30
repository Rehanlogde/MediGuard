import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import bcrypt from "bcryptjs";
import { pool } from "../src/db.js";
import { roles, validateConfig } from "../src/config/env.js";
import { isText, isEmail, isPassword } from "../src/utils/errors.js";

let muted = false;
const output = new Writable({
  write(chunk, _encoding, callback) {
    if (!muted) process.stdout.write(chunk);
    callback();
  },
});
const prompt = createInterface({
  input: process.stdin,
  output,
  terminal: Boolean(process.stdin.isTTY),
});
try {
  validateConfig({ requireJwt: false });
  const fullName = (await prompt.question("Full name: ")).trim();
  const email = (await prompt.question("Email: ")).trim().toLowerCase();
  const role = (
    await prompt.question("Role (doctor/receptionist/customer): ")
  ).trim();
  process.stdout.write("Password (input hidden): ");
  muted = true;
  const password = await prompt.question("");
  muted = false;
  process.stdout.write("\n");
  if (
    !isText(fullName) ||
    !isEmail(email) ||
    !roles.includes(role) ||
    !isPassword(password)
  ) {
    throw new Error(
      "Use a name, valid email/role, and password of at least 8 characters (maximum 72 UTF-8 bytes).",
    );
  }
  await pool.query(
    "INSERT INTO users(full_name,email,password_hash,role) VALUES($1,$2,$3,$4)",
    [fullName, email, await bcrypt.hash(password, 12), role],
  );
  console.log("Account created. Sign in with the email and selected role.");
} catch (error) {
  muted = false;
  console.error(
    error.code === "23505"
      ? "An account with that email already exists."
      : error.message,
  );
  process.exitCode = 1;
} finally {
  prompt.close();
  await pool.end();
}
