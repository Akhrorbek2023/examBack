import express from "express";
import { auth } from "../middleware/auth.js";
import { listReviewsByMovie, createReviewForMovie, deleteReview } from "../controllers/reviewController.js";

const router = express.Router();

router.get("/movies/:movieId/reviews", listReviewsByMovie);
router.post("/movies/:movieId/reviews", auth, createReviewForMovie);
router.delete("/reviews/:id", auth, deleteReview);

export default router;
