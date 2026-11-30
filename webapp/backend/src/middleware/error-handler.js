export function errorHandler(err, _req, res, _next) {
  if (err.type === "entity.parse.failed")
    return res
      .status(400)
      .json({ error: "Request body contains invalid JSON" });
  if (err.type === "entity.too.large")
    return res.status(413).json({ error: "Request body is too large" });
  if (err.code === "23505")
    return res
      .status(409)
      .json({ error: "That email, username or record already exists" });
  if (["22P02", "22007", "22008", "23503", "23514"].includes(err.code)) {
    return res
      .status(400)
      .json({ error: "Invalid record, date or field value" });
  }
  if (
    [
      "ECONNREFUSED",
      "ECONNRESET",
      "ETIMEDOUT",
      "28P01",
      "3D000",
      "57P01",
      "42P01",
    ].includes(err.code)
  ) {
    return res
      .status(503)
      .json({
        error:
          "Database unavailable. Check the backend database configuration and schema.",
      });
  }
  const status = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  res
    .status(status)
    .json({
      error: status === 500 ? "Server error. Please try again." : err.message,
    });
}
