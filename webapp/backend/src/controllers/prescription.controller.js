import * as prescriptions from "../services/prescription.service.js";
import {
  requireValue,
  isUuid,
  isDate,
  isText,
  isTime,
} from "../utils/errors.js";

export async function listMyPrescriptions(req, res) {
  res.json(await prescriptions.findPatientPrescriptions(req.user.id));
}
export async function patientPrescriptions(req, res) {
  requireValue(isUuid(req.params.id), "Invalid patient");
  res.json(
    await prescriptions.findPatientPrescriptions(req.params.id, req.user.id),
  );
}
export async function createPrescription(req, res) {
  const {
    patientId,
    startDate,
    endDate,
    items,
    visitIntervalDays,
    instructions,
  } = req.body;
  requireValue(
    isUuid(patientId) && isDate(startDate) && isDate(endDate),
    "Patient and valid start/end dates are required",
  );
  const days = (Date.parse(endDate) - Date.parse(startDate)) / 86400000;
  requireValue(
    days >= 0 && days < 366,
    "Prescription duration must be between 1 and 366 days",
  );
  requireValue(
    visitIntervalDays == null ||
      (Number.isInteger(visitIntervalDays) &&
        visitIntervalDays > 0 &&
        visitIntervalDays <= 365),
    "Follow-up interval must be 1 to 365 days",
  );
  requireValue(
    instructions === undefined || typeof instructions === "string",
    "Instructions must be text",
  );
  requireValue(
    Array.isArray(items) && items.length > 0 && items.length <= 30,
    "Include between 1 and 30 medicines",
  );
  for (const item of items) {
    requireValue(
      item && isText(item.medicine) && isText(item.dosage),
      "Each medicine needs a name and dosage",
    );
    requireValue(
      Array.isArray(item.times) &&
        item.times.length > 0 &&
        item.times.length <= 24 &&
        item.times.every(isTime),
      "Each medicine needs valid daily times (HH:MM)",
    );
    requireValue(
      new Set(item.times).size === item.times.length,
      "Remove duplicate dose times",
    );
    requireValue(
      (item.strength === undefined || typeof item.strength === "string") &&
        (item.instructions === undefined ||
          typeof item.instructions === "string"),
      "Strength and instructions must be text",
    );
  }
  res
    .status(201)
    .json(await prescriptions.createPrescription(req.user.id, req.body));
}
