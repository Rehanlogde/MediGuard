import { requireValue } from "../utils/errors.js";
import { registerPushDevice, unregisterPushDevice } from "../services/push-device.service.js";

export async function updateDevice(req, res) {
  const fid = req.body.fid;
  requireValue(typeof fid === "string" && fid.length >= 10 && fid.length <= 4096 && !/\s/.test(fid), "A valid Firebase device identifier is required");
  if (req.method === "DELETE") await unregisterPushDevice(req.user.id, fid);
  else await registerPushDevice(req.user.id, fid);
  res.json({ ok: true });
}
