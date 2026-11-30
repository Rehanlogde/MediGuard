import { Router } from "express";
import { asyncHandler } from "../middleware/async-handler.js";
import { authenticate } from "../middleware/auth.js";
import { login } from "../controllers/auth.controller.js";
import * as account from "../controllers/account.controller.js";
import { updateDevice } from "../controllers/push-device.controller.js";

const router = Router();
router.post("/login", asyncHandler(login));
router.get("/me", authenticate, account.me);
router.patch("/me", authenticate, asyncHandler(account.updateProfile));
router.patch("/password", authenticate, asyncHandler(account.changePassword));
router.put("/push-device", authenticate, asyncHandler(updateDevice));
router.delete("/push-device", authenticate, asyncHandler(updateDevice));
export default router;
