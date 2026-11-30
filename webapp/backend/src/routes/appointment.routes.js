import { Router } from "express";
import { asyncHandler } from "../middleware/async-handler.js";
import { authenticate, permit } from "../middleware/auth.js";
import * as controller from "../controllers/appointment.controller.js";

const router = Router();
router.use(authenticate);

router.get(
  "/",
  permit("receptionist", "doctor"),
  asyncHandler(controller.listAppointments),
);
router.patch(
  "/:id/queue",
  permit("receptionist"),
  asyncHandler(controller.queueAppointment),
);

router.post(
  "/",
  permit("receptionist"),
  asyncHandler(controller.createAppointment),
);
router.patch(
  "/:id/status",
  permit("doctor"),
  asyncHandler(controller.updateStatus),
);

export default router;
