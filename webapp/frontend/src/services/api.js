import { getToken, clearSession } from "./session.js";
const base = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");

export async function api(path, { method = "GET", body, signal } = {}) {
  const token = getToken();
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      signal,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(
      "Cannot reach MediGuard. Check that the API is running and try again.",
    );
  }
  const data = await response.json().catch(() => null);
  if (response.status === 401 && path !== "/auth/login" && token === getToken())
    clearSession();
  if (!response.ok)
    throw new Error(data?.error || `Request failed (${response.status})`);
  if (data === null) throw new Error("The API returned an unexpected response");
  return data;
}
