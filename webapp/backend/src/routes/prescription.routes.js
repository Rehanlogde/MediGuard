import { Router } from "express";
import { asyncHandler } from "../middleware/async-handler.js";
import { authenticate, permit } from "../middleware/auth.js";
import * as controller from "../controllers/prescription.controller.js";

const router = Router();
router.use(authenticate);

router.get(
  "/mine",
  permit("customer"),
  asyncHandler(controller.listMyPrescriptions),
);
router.post("/", permit("doctor"), asyncHandler(controller.createPrescription));

export default router;
