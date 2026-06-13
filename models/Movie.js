import mongoose from "mongoose";

const movieSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
    description: { type: String, default: "", trim: true, maxlength: 2000 },
    releaseYear: { type: Number, min: 1888, max: 2100 },
    durationMinutes: { type: Number, min: 1, max: 1000 },
    genres: [{ type: String, trim: true, maxlength: 50 }],
    posterPath: { type: String, default: "" },
    backdropPath: { type: String, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
  },
  { timestamps: true }
);

movieSchema.index({ title: "text", description: "text" });

const Movie = mongoose.model("Movie", movieSchema);
export default Movie;
