import Review from "../models/Review.js";
import Movie from "../models/Movie.js";
import User from "../models/User.js";
import { notifyAdmins } from "../bot/notify.js";

export const listReviewsByMovie = async (req, res) => {
  const { movieId } = req.params;
  const items = await Review.find({ movieId }).sort({ createdAt: -1 });
  return res.json({ items });
};

export const createReviewForMovie = async (req, res) => {
  const { movieId } = req.params;
  const { rating, comment } = req.body || {};
  if (!rating) return res.status(400).json({ message: "Rating is required" });

  try {
    const review = await Review.create({
      movieId,
      userId: req.user.id,
      rating,
      comment: comment || ""
    });

    // Adminlarga yangi sharh haqida xabar yuborish
    const bot = req.app?.locals?.bot;
    if (bot) {
      Promise.all([
        Movie.findById(movieId, { title: 1 }),
        User.findById(req.user.id, { name: 1 })
      ])
        .then(([movie, user]) => {
          if (movie && user) {
            notifyAdmins(
              bot,
              `⭐ Yangi review!\n\nFilm: ${movie.title}\nFoydalanuvchi: ${user.name}\nReyting: ${review.rating}/10${review.comment ? `\nIzoh: ${review.comment}` : ""}`
            ).catch(() => {});
          }
        })
        .catch(() => {});
    }

    return res.status(201).json(review);
  } catch (err) {
    // Duplicate unique index — bir user bir filmga faqat 1 ta sharh
    return res.status(409).json({ message: "You already reviewed this movie" });
  }
};

export const deleteReview = async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) return res.status(404).json({ message: "Review not found" });
  if (String(review.userId) !== String(req.user.id))
    return res.status(403).json({ message: "Forbidden" });
  await review.deleteOne();
  return res.json({ message: "Deleted" });
};
