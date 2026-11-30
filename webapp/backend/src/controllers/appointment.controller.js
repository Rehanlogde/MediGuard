import * as appointments from "../services/appointment.service.js";
import { requireValue, isUuid, isDate } from "../utils/errors.js";

export async function listAppointments(req, res) {
  requireValue(
    req.query.date === undefined || isDate(req.query.date),
    "Use a valid appointment date",
  );
  res.json(await appointments.findAppointments(req.user, req.query.date));
}
export async function createAppointment(req, res) {
  const { patientId, doctorId, scheduledAt, reason } = req.body;
  requireValue(
    isUuid(patientId) && isUuid(doctorId),
    "Select a patient and doctor",
  );
  requireValue(
    typeof scheduledAt === "string" &&
      isDate(scheduledAt.slice(0, 10)) &&
      /T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(scheduledAt) &&
      !Number.isNaN(Date.parse(scheduledAt)),
    "A valid appointment time is required",
  );
  requireValue(
    reason === undefined || typeof reason === "string",
    "Reason must be text",
  );
  res.status(201).json(await appointments.createAppointment(req.body));
}
export async function queueAppointment(req, res) {
  requireValue(
    isUuid(req.params.id) && isUuid(req.body.doctorId),
    "Select a valid appointment and doctor",
  );
  res.json(
    await appointments.queueAppointment(req.params.id, req.body.doctorId),
  );
}
export async function updateStatus(req, res) {
  requireValue(
    isUuid(req.params.id) &&
      ["in_progress", "completed"].includes(req.body.status),
    "Invalid appointment status",
  );
  res.json(
    await appointments.updateAppointmentStatus(
      req.params.id,
      req.user.id,
      req.body.status,
    ),
  );
}
