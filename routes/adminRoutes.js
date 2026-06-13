import express from "express";
import { auth } from "../middleware/auth.js";
import { adminOnly } from "../middleware/admin.js";
import {
  getPublicStats,
  getStats,
  getUsers,
  getBotUsers,
  broadcast
} from "../controllers/adminController.js";

const router = express.Router();

// Ommaviy statistika — autentifikatsiyasiz
router.get("/public-stats", getPublicStats);

// Quyidagi barcha route-lar faqat adminlar uchun
router.use(auth);
router.use(adminOnly);

router.get("/stats", getStats);
router.get("/users", getUsers);
router.get("/bot-users", getBotUsers);
router.post("/broadcast", broadcast);

export default router;
