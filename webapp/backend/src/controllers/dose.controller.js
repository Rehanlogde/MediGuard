import * as doses from "../services/dose.service.js";
import { requireValue, isUuid } from "../utils/errors.js";

export async function listTodayDoses(req, res) {
  res.json(await doses.findDoses(req.user.id));
}
export async function history(req, res) {
  res.json(await doses.findDoses(req.user.id, true));
}
export async function markDoseTaken(req, res) {
  requireValue(isUuid(req.params.id), "Invalid dose");
  const dose = await doses.markDoseTaken(req.params.id, req.user.id);
  if (!dose) return res.status(404).json({ error: "Dose not found for today" });
  res.json(dose);
}
