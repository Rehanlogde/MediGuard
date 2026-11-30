import express from "express";
import cors from "cors";
import { config } from "./config/env.js";
import routes from "./routes/index.js";
import { requestBody } from "./middleware/request-body.js";
import { errorHandler } from "./middleware/error-handler.js";

const app = express();
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json());
app.use(requestBody);
app.use("/api", routes);
app.use((_req, res) => res.status(404).json({ error: "Endpoint not found" }));
app.use(errorHandler);

export default app;
