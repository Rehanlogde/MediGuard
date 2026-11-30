import * as account from "../services/account.service.js";
import { requireValue, isText, isPassword } from "../utils/errors.js";

export function me(req, res) {
  res.json(req.user);
}
export async function updateProfile(req, res) {
  requireValue(
    isText(req.body.fullName) && typeof req.body.phone === "string",
    "Name and phone are required",
  );
  res.json(await account.updateProfile(req.user.id, req.body));
}
export async function changePassword(req, res) {
  requireValue(
    isText(req.body.currentPassword) && isPassword(req.body.newPassword),
    "Use a new password of at least 8 characters (maximum 72 UTF-8 bytes)",
  );
  await account.changePassword(
    req.user.id,
    req.body.currentPassword,
    req.body.newPassword,
  );
  res.json({ ok: true });
}
