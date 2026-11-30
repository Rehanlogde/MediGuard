import { notifications } from "../services/notification.service.js";
export async function listNotifications(req, res) {
  res.json(await notifications(req.user));
}
