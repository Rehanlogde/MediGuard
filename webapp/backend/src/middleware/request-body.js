export function requestBody(req, res, next) {
  // Missing bodies should hit field validation, never a destructuring TypeError.
  if (req.body === undefined) req.body = {};
  if (
    req.body === null ||
    Array.isArray(req.body) ||
    typeof req.body !== "object"
  ) {
    return res
      .status(400)
      .json({ error: "Request body must be a JSON object" });
  }
  next();
}
