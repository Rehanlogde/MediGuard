import { patientPrescriptions } from "../controllers/prescription.controller.js";
import { Router } from "express";
import { asyncHandler } from "../middleware/async-handler.js";
import { authenticate, permit } from "../middleware/auth.js";
import * as controller from "../controllers/doctor.controller.js";

const router = Router();
router.use(authenticate);

router.get(
  "/statistics",
  permit("doctor"),
  asyncHandler(controller.statistics),
);

router.get("/patients", permit("doctor"), asyncHandler(controller.patients));
router.get("/follow-ups", permit("doctor"), asyncHandler(controller.followUps));

router.get(
  "/patients/:id/prescriptions",
  permit("doctor"),
  asyncHandler(patientPrescriptions),
);
export default router;
