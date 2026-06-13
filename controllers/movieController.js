import Movie from "../models/Movie.js";

const toInt = (value, fallback) => {
  const n = Number.parseInt(String(value), 10);
  return Number.isFinite(n) ? n : fallback;
};

const toOptionalNumber = (value) => {
  if (value === undefined || value === null || value === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
};

const normalizeGenres = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((g) => String(g).trim()).filter(Boolean);
  return String(value)
    .split(",")
    .map((g) => g.trim())
    .filter(Boolean);
};

export const listMovies = async (req, res) => {
  const page = Math.max(1, toInt(req.query.page, 1));
  const limit = Math.min(50, Math.max(1, toInt(req.query.limit, 10)));
  const q = (req.query.q || "").toString().trim();
  const filter = q ? { $text: { $search: q } } : {};

  const [items, total] = await Promise.all([
    Movie.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Movie.countDocuments(filter)
  ]);

  return res.json({ items, page, limit, total, totalPages: Math.ceil(total / limit) });
};

export const getMovie = async (req, res) => {
  const movie = await Movie.findById(req.params.id);
  if (!movie) return res.status(404).json({ message: "Movie not found" });
  return res.json(movie);
};

export const createMovie = async (req, res) => {
  const { title, description, releaseYear, durationMinutes, genres } = req.body || {};
  if (!title) return res.status(400).json({ message: "Title is required" });

  const poster = req.files?.poster?.[0];
  const backdrop = req.files?.backdrop?.[0];

  const movie = await Movie.create({
    title: String(title).trim(),
    description: description || "",
    releaseYear: toOptionalNumber(releaseYear),
    durationMinutes: toOptionalNumber(durationMinutes),
    genres: normalizeGenres(genres),
    posterPath: poster ? `/uploads/${poster.filename}` : "",
    backdropPath: backdrop ? `/uploads/${backdrop.filename}` : "",
    createdBy: req.user.id
  });
  return res.status(201).json(movie);
};

export const updateMovie = async (req, res) => {
  const { title, description, releaseYear, durationMinutes, genres } = req.body || {};
  const movie = await Movie.findById(req.params.id);
  if (!movie) return res.status(404).json({ message: "Movie not found" });
  if (!req.user.isAdmin && String(movie.createdBy) !== String(req.user.id)) return res.status(403).json({ message: "Forbidden" });

  const poster = req.files?.poster?.[0];
  const backdrop = req.files?.backdrop?.[0];

  if (title !== undefined) movie.title = String(title).trim();
  if (description !== undefined) movie.description = description;
  if (releaseYear !== undefined) movie.releaseYear = toOptionalNumber(releaseYear);
  if (durationMinutes !== undefined) movie.durationMinutes = toOptionalNumber(durationMinutes);
  if (genres !== undefined) movie.genres = normalizeGenres(genres);
  if (poster) movie.posterPath = `/uploads/${poster.filename}`;
  if (backdrop) movie.backdropPath = `/uploads/${backdrop.filename}`;

  await movie.save();
  return res.json(movie);
};

export const deleteMovie = async (req, res) => {
  const movie = await Movie.findById(req.params.id);
  if (!movie) return res.status(404).json({ message: "Movie not found" });
  if (!req.user.isAdmin && String(movie.createdBy) !== String(req.user.id)) return res.status(403).json({ message: "Forbidden" });

  await movie.deleteOne();
  return res.json({ message: "Deleted" });
};
