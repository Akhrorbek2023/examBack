import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "path";

import { connectDb } from "../config/db.js";
import { logger } from "../middleware/logger.js";

import authRoutes from "../routes/authRoutes.js";
import movieRoutes from "../routes/movieRoutes.js";
import reviewRoutes from "../routes/reviewRoutes.js";
import adminRoutes from "../routes/adminRoutes.js";
import { createBot } from "../bot/bot.js";

const main = async () => {
  const port = Number(process.env.PORT || 5000);
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) throw new Error("Missing MONGO_URI");
  if (!process.env.JWT_SECRET) throw new Error("Missing JWT_SECRET");

  await connectDb(mongoUri);

  const app = express();

  app.use(
    helmet({
      // Frontend boshqa portda (5173) bo'lgani uchun rasmlarni yuklay olsin
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: false
    })
  );
  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      limit: 120,
      standardHeaders: "draft-7",
      legacyHeaders: false
    })
  );

  app.use(logger);

  const corsOrigin = process.env.CORS_ORIGIN || "*";
  const corsOptions =
    corsOrigin === "*"
      ? { origin: true, credentials: false }
      : { origin: corsOrigin.split(",").map((s) => s.trim()), credentials: true };
  app.use(cors(corsOptions));

  app.use(express.json({ limit: "1mb" }));

  const uploadsDir = path.resolve(process.cwd(), "uploads");
  app.use("/uploads", express.static(uploadsDir));

  app.get("/health", (_req, res) => res.json({ ok: true }));

  app.use("/api/auth", authRoutes);
  app.use("/api/movies", movieRoutes);
  app.use("/api", reviewRoutes);
  app.use("/api/admin", adminRoutes);

  // Telegram bot (faqat BOT_TOKEN bo'lsa ishga tushadi)
  if (process.env.BOT_TOKEN) {
    try {
      const bot = createBot();
      app.locals.bot = bot; // controllerlarda req.app.locals.bot orqali olinadi

      const isProduction = process.env.NODE_ENV === "production";
      const webhookUrl = process.env.WEBHOOK_URL;

      if (isProduction && webhookUrl) {
        // Production: webhook rejimi
        const webhookPath = `/bot${process.env.BOT_TOKEN}`;
        await bot.telegram.setWebhook(`${webhookUrl}${webhookPath}`);
        app.use(bot.webhookCallback(webhookPath));
        console.log("Bot webhook rejimida ishga tushdi");
      } else {
        // Development: polling rejimi
        bot.launch();
        console.log("Bot polling rejimida ishga tushdi");
      }

      process.once("SIGINT", () => bot.stop("SIGINT"));
      process.once("SIGTERM", () => bot.stop("SIGTERM"));
    } catch (err) {
      console.error("Bot ishga tushmadi:", err.message);
    }
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    // eslint-disable-next-line no-console
    console.error(err);
    res.status(500).json({ message: "Server error" });
  });

  app.listen(port, () => {
    // eslint-disable-next-line no-console
    console.log(`API running on :${port}`);
  });
};

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
