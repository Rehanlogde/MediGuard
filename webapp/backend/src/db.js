import pg from "pg";
import { config } from "./config/env.js";

// Calendar dates must remain dates instead of shifting with the host timezone.
pg.types.setTypeParser(1082, (value) => value);
export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  options: `-c timezone=${config.timezone}`,
});

// An idle connection failure must not terminate the API process.
pool.on("error", (error) =>
  console.error("PostgreSQL pool connection error:", error.code || "unknown"),
);
