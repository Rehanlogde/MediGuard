import { Router } from "express";
import { asyncHandler } from "../middleware/async-handler.js";
import { authenticate, permit } from "../middleware/auth.js";
import * as controller from "../controllers/patient.controller.js";

const router = Router();
router.use(authenticate);

router.get(
  "/",
  permit("doctor", "receptionist"),
  asyncHandler(controller.listPatients),
);
router.post(
  "/",
  permit("receptionist"),
  asyncHandler(controller.createPatient),
);

export default router;
