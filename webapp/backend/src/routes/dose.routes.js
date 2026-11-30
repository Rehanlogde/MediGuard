import { Router } from "express";
import { asyncHandler } from "../middleware/async-handler.js";
import { authenticate, permit } from "../middleware/auth.js";
import * as controller from "../controllers/dose.controller.js";

const router = Router();
router.use(authenticate);

router.get(
  "/today",
  permit("customer"),
  asyncHandler(controller.listTodayDoses),
);
router.patch(
  "/:id/taken",
  permit("customer"),
  asyncHandler(controller.markDoseTaken),
);

router.get("/history", permit("customer"), asyncHandler(controller.history));

export default router;
