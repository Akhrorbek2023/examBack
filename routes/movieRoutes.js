import express from "express";
import { auth } from "../middleware/auth.js";
import { upload } from "../middleware/upload.js";
import { listMovies, getMovie, createMovie, updateMovie, deleteMovie } from "../controllers/movieController.js";

const router = express.Router();

router.get("/", listMovies);
router.get("/:id", getMovie);
router.post("/", auth, upload.fields([{ name: "poster", maxCount: 1 }, { name: "backdrop", maxCount: 1 }]), createMovie);
router.put("/:id", auth, upload.fields([{ name: "poster", maxCount: 1 }, { name: "backdrop", maxCount: 1 }]), updateMovie);
router.delete("/:id", auth, deleteMovie);

export default router;
