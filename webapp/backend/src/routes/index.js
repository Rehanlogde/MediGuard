import { authenticate, permit } from "../middleware/auth.js";
import { listDoctors } from "../controllers/patient.controller.js";
import { listNotifications } from "../controllers/notification.controller.js";
import { Router } from "express";
import { health } from "../controllers/health.controller.js";
import { asyncHandler } from "../middleware/async-handler.js";
import authRoutes from "./auth.routes.js";
import patientRoutes from "./patient.routes.js";
import appointmentRoutes from "./appointment.routes.js";
import prescriptionRoutes from "./prescription.routes.js";
import doseRoutes from "./dose.routes.js";
import doctorRoutes from "./doctor.routes.js";

const router = Router();
router.get("/health", asyncHandler(health));
router.use("/auth", authRoutes);
router.use("/patients", patientRoutes);
router.use("/appointments", appointmentRoutes);
router.use("/prescriptions", prescriptionRoutes);
router.use("/doses", doseRoutes);
router.use("/doctor", doctorRoutes);

router.get(
  "/doctors",
  authenticate,
  permit("receptionist", "doctor"),
  asyncHandler(listDoctors),
);
router.get("/notifications", authenticate, asyncHandler(listNotifications));
export default router;
