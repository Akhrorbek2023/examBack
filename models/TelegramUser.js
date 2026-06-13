import mongoose from "mongoose";

const telegramUserSchema = new mongoose.Schema(
  {
    telegramId: { type: Number, required: true, unique: true },
    username: { type: String, default: "" },
    firstName: { type: String, default: "" },
    lastName: { type: String, default: "" },
    isAdmin: { type: Boolean, default: false }
  },
  { timestamps: true }
);

const TelegramUser = mongoose.model("TelegramUser", telegramUserSchema);
export default TelegramUser;
