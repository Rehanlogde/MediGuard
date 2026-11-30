import * as patients from "../services/patient.service.js";
import { requireValue, isText, isEmail, isPassword } from "../utils/errors.js";

export async function listPatients(req, res) {
  requireValue(
    req.query.search === undefined || typeof req.query.search === "string",
    "Search must be text",
  );
  res.json(await patients.findPatients(req.query.search || ""));
}
export async function createPatient(req, res) {
  const { fullName, email, phone, password } = req.body;
  requireValue(
    isText(fullName) && isEmail(email) && isText(phone),
    "Name, valid email and phone are required",
  );
  requireValue(
    isPassword(password),
    "Password must be at least 8 characters (maximum 72 UTF-8 bytes)",
  );
  res
    .status(201)
    .json(await patients.createPatient({ fullName, email, phone, password }));
}
export async function listDoctors(_req, res) {
  res.json(await patients.findDoctors());
}
