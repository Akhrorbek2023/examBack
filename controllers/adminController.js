import User from "../models/User.js";
import Movie from "../models/Movie.js";
import Review from "../models/Review.js";
import TelegramUser from "../models/TelegramUser.js";

// GET /api/admin/public-stats — autentifikatsiyasiz (hamma ko'rishi mumkin)
export const getPublicStats = async (req, res) => {
  const [movieCount, reviewCount] = await Promise.all([
    Movie.countDocuments(),
    Review.countDocuments()
  ]);
  return res.json({ movieCount, reviewCount });
};

// GET /api/admin/stats — faqat adminlar
export const getStats = async (req, res) => {
  const [userCount, movieCount, reviewCount, tgUserCount] = await Promise.all([
    User.countDocuments(),
    Movie.countDocuments(),
    Review.countDocuments(),
    TelegramUser.countDocuments()
  ]);
  return res.json({ userCount, movieCount, reviewCount, tgUserCount });
};

// GET /api/admin/users — sayt foydalanuvchilari ro'yxati
export const getUsers = async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

  const [items, total] = await Promise.all([
    User.find({}, { passwordHash: 0 })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments()
  ]);

  return res.json({ items, page, limit, total, totalPages: Math.ceil(total / limit) });
};

// GET /api/admin/bot-users — telegram foydalanuvchilari ro'yxati
export const getBotUsers = async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

  const [items, total] = await Promise.all([
    TelegramUser.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    TelegramUser.countDocuments()
  ]);

  return res.json({ items, page, limit, total, totalPages: Math.ceil(total / limit) });
};

// POST /api/admin/broadcast — bot orqali barcha telegram userlarga xabar
export const broadcast = async (req, res) => {
  const { message } = req.body || {};
  if (!message?.trim()) return res.status(400).json({ message: "Xabar matni majburiy" });

  const bot = req.app.locals.bot;
  if (!bot) return res.status(503).json({ message: "Telegram bot mavjud emas" });

  const users = await TelegramUser.find({}, { telegramId: 1 });
  let sent = 0;
  let failed = 0;

  for (const user of users) {
    try {
      await bot.telegram.sendMessage(user.telegramId, message.trim());
      sent++;
    } catch {
      failed++;
    }
  }

  return res.json({ sent, failed, total: users.length });
};
