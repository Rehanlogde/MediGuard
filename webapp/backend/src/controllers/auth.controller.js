import { roles } from "../config/env.js";
import { loginUser } from "../services/auth.service.js";

export async function login(req, res) {
  const { login, password, role } = req.body;
  if (
    typeof login !== "string" ||
    !login.trim() ||
    typeof password !== "string" ||
    !password ||
    !roles.includes(role)
  ) {
    return res
      .status(400)
      .json({ error: "Login, password and role are required" });
  }
  const result = await loginUser(login, password, role);
  if (!result) return res.status(401).json({ error: "Invalid login details" });
  res.json(result);
}
