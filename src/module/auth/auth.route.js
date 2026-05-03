import { Router } from "express";
import validate from "../../common/middleware/validate.middleware.js";
import * as authController from "./auth.controller.js";
import { authenticate } from "./auth.middleware.js";
import { RegisterDto, LoginDto } from "./dto/auth.dto.js";

const router = Router();

router.post("/register", validate(RegisterDto), authController.register);
router.post("/login", validate(LoginDto), authController.login);
router.post("/refresh-token", authController.refresh);
router.post("/logout", authenticate, authController.logout);
router.get("/me", authenticate, authController.getMe);

export default router;
