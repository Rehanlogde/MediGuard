import * as doctor from "../services/doctor.service.js";

export async function statistics(req, res) {
  res.json(await doctor.getDoctorStatistics(req.user.id));
}
export async function patients(req, res) {
  res.json(await doctor.treatedPatients(req.user.id));
}
export async function followUps(req, res) {
  res.json(await doctor.followUps(req.user));
}
