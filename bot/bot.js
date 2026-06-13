import { Telegraf } from "telegraf";
import TelegramUser from "../models/TelegramUser.js";
import Movie from "../models/Movie.js";
import Review from "../models/Review.js";
import User from "../models/User.js";

// =============================================
// YORDAMCHI FUNKSIYALAR
// =============================================

const getAdminIds = () =>
  (process.env.ADMIN_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number);

// Admin tekshirish: .env ADMIN_IDS YOKI bazadagi isAdmin=true
const isAdmin = async (ctx) => {
  if (!ctx.from?.id) return false;
  if (getAdminIds().includes(ctx.from.id)) return true;
  const tgUser = await TelegramUser.findOne({ telegramId: ctx.from.id });
  return Boolean(tgUser?.isAdmin);
};

const saveUser = async (from) => {
  const existing = await TelegramUser.findOne({ telegramId: from.id });
  if (existing) return existing;
  return TelegramUser.create({
    telegramId: from.id,
    username: from.username || "",
    firstName: from.first_name || "",
    lastName: from.last_name || "",
    isAdmin: getAdminIds().includes(from.id)
  });
};

const parseOptional = (text) => (text.trim() === "-" ? undefined : text.trim());

const parseNumber = (text) => {
  if (text.trim() === "-") return undefined;
  const n = Number(text.trim());
  return Number.isFinite(n) ? n : null;
};

// =============================================
// KLAVIATURALAR
// =============================================

const mainKeyboard = {
  reply_markup: {
    keyboard: [
      ["🎬 So'nggi filmlar", "⭐ Top reytingli"],
      ["🔥 Mashhur filmlar", "ℹ️ Ma'lumot"]
    ],
    resize_keyboard: true
  }
};

const adminKeyboard = {
  reply_markup: {
    keyboard: [
      ["➕ Movie Add", "✏️ Movie Update", "🗑 Movie Delete"],
      ["📊 Statistika", "👥 Foydalanuvchilar"],
      ["📢 Xabar yuborish", "🔙 Asosiy menyu"]
    ],
    resize_keyboard: true
  }
};

const cancelKeyboard = {
  reply_markup: {
    keyboard: [["❌ Bekor qilish"]],
    resize_keyboard: true
  }
};

// =============================================
// WIZARD HOLATI
// =============================================

const wizardState = new Map();

// =============================================
// OMMAVIY FILMLAR
// =============================================

const showLatestMovies = async (ctx) => {
  const movies = await Movie.find().sort({ createdAt: -1 }).limit(5);
  if (!movies.length) return ctx.reply("Hozircha filmlar yo'q.");
  const text =
    "🎬 So'nggi filmlar:\n\n" +
    movies.map((m, i) => `${i + 1}. ${m.title} (${m.releaseYear || "—"})`).join("\n") +
    "\n\nBatafsil ko'rish:";
  const buttons = movies.map((m) => [{ text: m.title, callback_data: `movie_${m._id}` }]);
  return ctx.reply(text, { reply_markup: { inline_keyboard: buttons } });
};

const showTopMovies = async (ctx) => {
  const ratings = await Review.aggregate([
    { $group: { _id: "$movieId", avg: { $avg: "$rating" }, count: { $sum: 1 } } },
    { $sort: { avg: -1 } },
    { $limit: 5 }
  ]);
  if (!ratings.length) return ctx.reply("Hali reyting yo'q.");
  const movies = await Movie.find({ _id: { $in: ratings.map((r) => r._id) } });
  const byId = {};
  movies.forEach((m) => (byId[m._id.toString()] = m));
  const text =
    "⭐ Top reytingli filmlar:\n\n" +
    ratings
      .map((r, i) => {
        const m = byId[r._id.toString()];
        return m ? `${i + 1}. ${m.title} — ⭐ ${r.avg.toFixed(1)} (${r.count} ta)` : "";
      })
      .filter(Boolean)
      .join("\n");
  return ctx.reply(text);
};

const showPopularMovies = async (ctx) => {
  const counts = await Review.aggregate([
    { $group: { _id: "$movieId", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 5 }
  ]);
  if (!counts.length) return ctx.reply("Hali review yo'q.");
  const movies = await Movie.find({ _id: { $in: counts.map((r) => r._id) } });
  const byId = {};
  movies.forEach((m) => (byId[m._id.toString()] = m));
  const text =
    "🔥 Mashhur filmlar:\n\n" +
    counts
      .map((r, i) => {
        const m = byId[r._id.toString()];
        return m ? `${i + 1}. ${m.title} — 💬 ${r.count} ta sharh` : "";
      })
      .filter(Boolean)
      .join("\n");
  return ctx.reply(text);
};

// =============================================
// ADMIN — FILMLAR BOSHQARUVI (CRUD)
// =============================================

const showMoviesForUpdate = async (ctx, page = 1) => {
  const limit = 5;
  const total = await Movie.countDocuments();
  const movies = await Movie.find()
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);
  if (!movies.length) return ctx.reply("Hali filmlar yo'q.");
  const totalPages = Math.ceil(total / limit);
  const header = `✏️ Movie Update — qaysi filmni tahrirlaysiz? (${page}/${totalPages})\n\n`;
  const list = movies.map((m, i) => `${i + 1}. ${m.title} (${m.releaseYear || "—"})`).join("\n");
  const filmButtons = movies.map((m) => [
    { text: `✏️ ${m.title.slice(0, 30)}`, callback_data: `editMovie_${m._id}` }
  ]);
  const navButtons = [];
  if (page > 1) navButtons.push({ text: "◀ Prev", callback_data: `updateMovies_${page - 1}` });
  if (page < totalPages) navButtons.push({ text: "Next ▶", callback_data: `updateMovies_${page + 1}` });
  const inline_keyboard = [...filmButtons];
  if (navButtons.length) inline_keyboard.push(navButtons);
  return ctx.reply(header + list, { reply_markup: { inline_keyboard } });
};

const showMoviesForDelete = async (ctx, page = 1) => {
  const limit = 5;
  const total = await Movie.countDocuments();
  const movies = await Movie.find()
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);
  if (!movies.length) return ctx.reply("Hali filmlar yo'q.");
  const totalPages = Math.ceil(total / limit);
  const header = `🗑 Movie Delete — qaysi filmni o'chirasiz? (${page}/${totalPages})\n\n`;
  const list = movies.map((m, i) => `${i + 1}. ${m.title} (${m.releaseYear || "—"})`).join("\n");
  const filmButtons = movies.map((m) => [
    { text: `🗑 ${m.title.slice(0, 30)}`, callback_data: `deleteMovie_${m._id}` }
  ]);
  const navButtons = [];
  if (page > 1) navButtons.push({ text: "◀ Prev", callback_data: `deleteMovies_${page - 1}` });
  if (page < totalPages) navButtons.push({ text: "Next ▶", callback_data: `deleteMovies_${page + 1}` });
  const inline_keyboard = [...filmButtons];
  if (navButtons.length) inline_keyboard.push(navButtons);
  return ctx.reply(header + list, { reply_markup: { inline_keyboard } });
};

// ---- FILM QO'SHISH WIZARD ----

const startAddMovie = async (ctx) => {
  wizardState.set(ctx.from.id, { type: "addMovie", step: "title", data: {} });
  return ctx.reply("➕ Yangi film qo'shish — 1/5\n\nFilm nomini kiriting:", cancelKeyboard);
};

const handleAddMovieWizard = async (ctx, state, text) => {
  const { step, data } = state;
  if (step === "title") {
    if (!text.trim()) return ctx.reply("Film nomi bo'sh bo'lmasin:");
    data.title = text.trim();
    wizardState.set(ctx.from.id, { type: "addMovie", step: "description", data });
    return ctx.reply("2/5 — Tavsifi (o'tkazib yuborish uchun — yozing):", cancelKeyboard);
  }
  if (step === "description") {
    data.description = parseOptional(text) || "";
    wizardState.set(ctx.from.id, { type: "addMovie", step: "year", data });
    return ctx.reply("3/5 — Chiqish yili (masalan 2023, yoki —):", cancelKeyboard);
  }
  if (step === "year") {
    const year = parseNumber(text);
    if (year === null) return ctx.reply("Iltimos, son kiriting (masalan 2023) yoki — yozing:");
    data.releaseYear = year;
    wizardState.set(ctx.from.id, { type: "addMovie", step: "duration", data });
    return ctx.reply("4/5 — Davomiyligi minutlarda (masalan 120, yoki —):", cancelKeyboard);
  }
  if (step === "duration") {
    const dur = parseNumber(text);
    if (dur === null) return ctx.reply("Iltimos, son kiriting yoki — yozing:");
    data.durationMinutes = dur;
    wizardState.set(ctx.from.id, { type: "addMovie", step: "genres", data });
    return ctx.reply("5/5 — Janrlar (vergul bilan: Action, Drama, yoki —):", cancelKeyboard);
  }
  if (step === "genres") {
    data.genres = parseOptional(text)
      ? parseOptional(text).split(",").map((g) => g.trim()).filter(Boolean)
      : [];
    wizardState.set(ctx.from.id, { type: "addMovie", step: "confirm", data });
    const summary =
      `📋 Tekshiring:\n\n` +
      `🎬 Nomi: ${data.title}\n` +
      `📄 Tavsif: ${data.description || "—"}\n` +
      `📅 Yil: ${data.releaseYear || "—"}\n` +
      `⏱ Davomiylik: ${data.durationMinutes ? data.durationMinutes + " min" : "—"}\n` +
      `🎭 Janrlar: ${data.genres.length ? data.genres.join(", ") : "—"}`;
    return ctx.reply(summary, {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "✅ Saqlash", callback_data: "addMovie_save" },
            { text: "❌ Bekor qilish", callback_data: "addMovie_cancel" }
          ]
        ]
      }
    });
  }
};

// ---- FILM TAHRIRLASH ----

const showEditFields = async (ctx, movieId) => {
  const movie = await Movie.findById(movieId);
  if (!movie) return ctx.reply("Film topilmadi.");
  wizardState.set(ctx.from.id, { type: "editMovie", step: "selectField", data: { movieId } });
  return ctx.reply(`✏️ Tahrirlash: ${movie.title}\n\nQaysi maydonni o'zgartirmoqchisiz?`, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: "📝 Nomi", callback_data: `editField_${movieId}_title` },
          { text: "📄 Tavsifi", callback_data: `editField_${movieId}_description` }
        ],
        [
          { text: "📅 Yili", callback_data: `editField_${movieId}_releaseYear` },
          { text: "⏱ Davomiyligi", callback_data: `editField_${movieId}_durationMinutes` }
        ],
        [{ text: "🎭 Janrlar", callback_data: `editField_${movieId}_genres` }],
        [{ text: "❌ Bekor qilish", callback_data: "editMovie_cancel" }]
      ]
    }
  });
};

const askEditValue = async (ctx, movieId, field) => {
  const labels = {
    title: "yangi nomini",
    description: "yangi tavsifini (yoki —)",
    releaseYear: "yangi yilini (masalan 2023, yoki —)",
    durationMinutes: "yangi davomiyligini minutlarda (yoki —)",
    genres: "yangi janrlarini (vergul bilan, yoki —)"
  };
  wizardState.set(ctx.from.id, { type: "editMovie", step: "inputValue", data: { movieId, field } });
  return ctx.reply(`✏️ Film ${labels[field] || field} kiriting:`, cancelKeyboard);
};

const handleEditMovieWizard = async (ctx, state, text) => {
  const { movieId, field } = state.data;
  const movie = await Movie.findById(movieId);
  if (!movie) {
    wizardState.delete(ctx.from.id);
    return ctx.reply("Film topilmadi.", adminKeyboard);
  }
  if (field === "title") {
    if (!text.trim()) return ctx.reply("Nom bo'sh bo'lmasin:");
    movie.title = text.trim();
  } else if (field === "description") {
    movie.description = parseOptional(text) || "";
  } else if (field === "releaseYear") {
    const n = parseNumber(text);
    if (n === null) return ctx.reply("Iltimos, son kiriting yoki — yozing:");
    movie.releaseYear = n;
  } else if (field === "durationMinutes") {
    const n = parseNumber(text);
    if (n === null) return ctx.reply("Iltimos, son kiriting yoki — yozing:");
    movie.durationMinutes = n;
  } else if (field === "genres") {
    movie.genres = parseOptional(text)
      ? parseOptional(text).split(",").map((g) => g.trim()).filter(Boolean)
      : [];
  }
  await movie.save();
  wizardState.delete(ctx.from.id);
  return ctx.reply(`✅ "${movie.title}" yangilandi!`, adminKeyboard);
};

// =============================================
// ADMIN — FOYDALANUVCHILAR BOSHQARUVI
// =============================================

// Foydalanuvchilar tanlash menyusi
const showUsersMenu = async (ctx) => {
  return ctx.reply("👥 Qaysi foydalanuvchilarni ko'rmoqchisiz?", {
    reply_markup: {
      inline_keyboard: [
        [
          { text: "🤖 Telegram users", callback_data: "tgUsers_1" },
          { text: "🌐 Sayt users", callback_data: "siteUsers_1" }
        ]
      ]
    }
  });
};

// Telegram foydalanuvchilar ro'yxati (admin toggle bilan)
const showTgUsers = async (ctx, page = 1) => {
  const limit = 5;
  const total = await TelegramUser.countDocuments();
  const users = await TelegramUser.find()
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  if (!users.length) return ctx.reply("Telegram foydalanuvchilar yo'q.");

  const totalPages = Math.ceil(total / limit);
  const header = `🤖 Telegram foydalanuvchilar (${page}/${totalPages})\n\n`;
  const list = users
    .map((u) => {
      const role = u.isAdmin ? "👑 Admin" : "👤 User";
      return `${role} — ${u.firstName} ${u.lastName || ""} (@${u.username || "—"})`;
    })
    .join("\n");

  // Har bir user uchun admin toggle tugmasi
  const userButtons = users.map((u) => [
    {
      text: u.isAdmin
        ? `🔽 Adminlikdan olish: ${u.firstName}`
        : `👑 Admin qilish: ${u.firstName}`,
      callback_data: `toggleTgAdmin_${u.telegramId}`
    }
  ]);

  const navButtons = [];
  if (page > 1) navButtons.push({ text: "◀ Prev", callback_data: `tgUsers_${page - 1}` });
  if (page < totalPages) navButtons.push({ text: "Next ▶", callback_data: `tgUsers_${page + 1}` });

  const inline_keyboard = [...userButtons];
  if (navButtons.length) inline_keyboard.push(navButtons);

  return ctx.reply(header + list, { reply_markup: { inline_keyboard } });
};

// Sayt foydalanuvchilar ro'yxati (admin toggle bilan)
const showSiteUsers = async (ctx, page = 1) => {
  const limit = 5;
  const total = await User.countDocuments();
  const users = await User.find({ }, { passwordHash: 0 })
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit);

  if (!users.length) return ctx.reply("Sayt foydalanuvchilari yo'q.");

  const totalPages = Math.ceil(total / limit);
  const header = `🌐 Sayt foydalanuvchilari (${page}/${totalPages})\n\n`;
  const list = users
    .map((u) => {
      const role = u.isAdmin ? "👑 Admin" : "👤 User";
      return `${role} — ${u.name} (${u.email})`;
    })
    .join("\n");

  const userButtons = users.map((u) => [
    {
      text: u.isAdmin
        ? `🔽 Adminlikdan olish: ${u.name}`
        : `👑 Admin qilish: ${u.name}`,
      callback_data: `toggleSiteAdmin_${u._id}`
    }
  ]);

  const navButtons = [];
  if (page > 1) navButtons.push({ text: "◀ Prev", callback_data: `siteUsers_${page - 1}` });
  if (page < totalPages) navButtons.push({ text: "Next ▶", callback_data: `siteUsers_${page + 1}` });

  const inline_keyboard = [...userButtons];
  if (navButtons.length) inline_keyboard.push(navButtons);

  return ctx.reply(header + list, { reply_markup: { inline_keyboard } });
};

// =============================================
// STATISTIKA
// =============================================

const showStats = async (ctx) => {
  const [movieCount, reviewCount, userCount, tgUserCount] = await Promise.all([
    Movie.countDocuments(),
    Review.countDocuments(),
    User.countDocuments(),
    TelegramUser.countDocuments()
  ]);
  return ctx.reply(
    `📊 Statistika\n\n` +
      `👥 Sayt foydalanuvchilari: ${userCount}\n` +
      `🤖 Telegram foydalanuvchilari: ${tgUserCount}\n` +
      `🎬 Filmlar: ${movieCount}\n` +
      `⭐ Reviewlar: ${reviewCount}`
  );
};

// =============================================
// BROADCAST WIZARD
// =============================================

const startBroadcast = async (ctx) => {
  wizardState.set(ctx.from.id, { type: "broadcast", step: "inputMessage", data: {} });
  return ctx.reply("📢 Broadcast — 1-qadam\n\nXabarni kiriting:", cancelKeyboard);
};

const handleBroadcastWizard = async (ctx, state, text) => {
  if (state.step === "inputMessage") {
    wizardState.set(ctx.from.id, { type: "broadcast", step: "confirm", data: { message: text } });
    return ctx.reply(`📢 Broadcast — 2-qadam\n\nXabar:\n"${text}"\n\nTasdiqlaysizmi?`, {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "✅ Ha, yuborish", callback_data: "broadcast_yes" },
            { text: "❌ Yo'q", callback_data: "broadcast_no" }
          ]
        ]
      }
    });
  }
};

// =============================================
// BOT YARATISH
// =============================================

export function createBot() {
  const token = process.env.BOT_TOKEN;
  if (!token) throw new Error("BOT_TOKEN majburiy");

  const bot = new Telegraf(token);

  bot.catch((err) => {
    console.error("Bot xatosi:", err.message);
  });

  // ------------------------------------------
  // FOYDALANUVCHI BUYRUQLARI
  // ------------------------------------------

  bot.start(async (ctx) => {
    await saveUser(ctx.from);
    const name = ctx.from.first_name || "Do'stim";
    return ctx.reply(`👋 Salom, ${name}!\n\nMovies Bot'ga xush kelibsiz!`, mainKeyboard);
  });

  bot.command("help", (ctx) =>
    ctx.reply(
      `📖 Yordam\n\n` +
        `/start — Botni boshlash\n` +
        `/help — Yordam\n` +
        `/info — Bot haqida\n` +
        `/products — Filmlar\n\n` +
        `Admin:\n` +
        `/admin — Admin panel\n` +
        `/addmovie — Film qo'shish\n` +
        `/updatemovie — Film tahrirlash\n` +
        `/deletemovie — Film o'chirish\n` +
        `/users — Foydalanuvchilar\n` +
        `/stats — Statistika\n` +
        `/broadcast — Xabar yuborish`
    )
  );

  bot.command("info", async (ctx) => {
    const movieCount = await Movie.countDocuments();
    const reviewCount = await Review.countDocuments();
    return ctx.reply(
      `ℹ️ Movies Bot\n\n🎬 Filmlar: ${movieCount}\n⭐ Reviewlar: ${reviewCount}\nSayt: ${process.env.FRONTEND_URL || "—"}`
    );
  });

  bot.command("products", (ctx) => showLatestMovies(ctx));

  // ------------------------------------------
  // ADMIN BUYRUQLARI
  // ------------------------------------------

  bot.command("admin", async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.reply("Sizda admin huquqlari yo'q.");
    return ctx.reply("Admin panel:", adminKeyboard);
  });

  bot.command("addmovie", async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.reply("Ruxsat yo'q.");
    return startAddMovie(ctx);
  });

  bot.command("updatemovie", async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.reply("Ruxsat yo'q.");
    return showMoviesForUpdate(ctx, 1);
  });

  bot.command("deletemovie", async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.reply("Ruxsat yo'q.");
    return showMoviesForDelete(ctx, 1);
  });

  bot.command("users", async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.reply("Ruxsat yo'q.");
    return showUsersMenu(ctx);
  });

  bot.command("stats", async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.reply("Ruxsat yo'q.");
    return showStats(ctx);
  });

  bot.command("broadcast", async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.reply("Ruxsat yo'q.");
    return startBroadcast(ctx);
  });

  // ------------------------------------------
  // INLINE CALLBACKLAR
  // ------------------------------------------

  // Film tafsilotlari
  bot.action(/^movie_([a-f0-9]{24})$/, async (ctx) => {
    const movie = await Movie.findById(ctx.match[1]);
    if (!movie) return ctx.answerCbQuery("Film topilmadi");
    const reviews = await Review.find({ movieId: ctx.match[1] });
    const avg =
      reviews.length
        ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
        : "—";
    await ctx.answerCbQuery();
    return ctx.reply(
      `🎬 ${movie.title}\n\n` +
        `📅 Yil: ${movie.releaseYear || "—"}\n` +
        `⏱ Davomiylik: ${movie.durationMinutes ? movie.durationMinutes + " min" : "—"}\n` +
        `🎭 Janr: ${(movie.genres || []).join(", ") || "—"}\n` +
        `⭐ Reyting: ${avg}\n` +
        `💬 Sharhlar: ${reviews.length}\n\n` +
        `${movie.description ? movie.description.slice(0, 300) : "Tavsif yo'q"}`
    );
  });

  // Movie Update sahifalash
  bot.action(/^updateMovies_(\d+)$/, async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.answerCbQuery("Ruxsat yo'q");
    await ctx.answerCbQuery();
    return showMoviesForUpdate(ctx, Number(ctx.match[1]));
  });

  // Movie Delete sahifalash
  bot.action(/^deleteMovies_(\d+)$/, async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.answerCbQuery("Ruxsat yo'q");
    await ctx.answerCbQuery();
    return showMoviesForDelete(ctx, Number(ctx.match[1]));
  });

  // Film tahrirlash — maydon tanlash
  bot.action(/^editMovie_([a-f0-9]{24})$/, async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.answerCbQuery("Ruxsat yo'q");
    await ctx.answerCbQuery();
    return showEditFields(ctx, ctx.match[1]);
  });

  bot.action("editMovie_cancel", async (ctx) => {
    wizardState.delete(ctx.from.id);
    await ctx.answerCbQuery("Bekor qilindi");
    return ctx.reply("Bekor qilindi.", adminKeyboard);
  });

  // Maydon tanlandi
  bot.action(/^editField_([a-f0-9]{24})_(\w+)$/, async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.answerCbQuery("Ruxsat yo'q");
    await ctx.answerCbQuery();
    return askEditValue(ctx, ctx.match[1], ctx.match[2]);
  });

  // Film o'chirish — tasdiqlash
  bot.action(/^deleteMovie_([a-f0-9]{24})$/, async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.answerCbQuery("Ruxsat yo'q");
    const movie = await Movie.findById(ctx.match[1]);
    if (!movie) return ctx.answerCbQuery("Film topilmadi");
    await ctx.answerCbQuery();
    return ctx.reply(`🗑 Rostdan ham o'chirilsinmi?\n\n"${movie.title}"`, {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "✅ Ha, o'chirish", callback_data: `confirmDelete_${ctx.match[1]}` },
            { text: "❌ Yo'q", callback_data: "cancelDelete" }
          ]
        ]
      }
    });
  });

  bot.action(/^confirmDelete_([a-f0-9]{24})$/, async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.answerCbQuery("Ruxsat yo'q");
    const movie = await Movie.findById(ctx.match[1]);
    if (!movie) {
      await ctx.answerCbQuery("Film topilmadi");
      return ctx.editMessageText("Film topilmadi.");
    }
    const title = movie.title;
    await movie.deleteOne();
    await ctx.answerCbQuery("O'chirildi!");
    await ctx.editMessageText(`✅ "${title}" o'chirildi.`);
    return ctx.reply("Admin panel:", adminKeyboard);
  });

  bot.action("cancelDelete", async (ctx) => {
    await ctx.answerCbQuery("Bekor qilindi");
    await ctx.editMessageText("Bekor qilindi.");
    return ctx.reply("Admin panel:", adminKeyboard);
  });

  // Film qo'shish callbacklari
  bot.action("addMovie_save", async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.answerCbQuery("Ruxsat yo'q");
    const state = wizardState.get(ctx.from.id);
    if (!state?.data?.title) return ctx.answerCbQuery("Ma'lumot topilmadi.");
    const { data } = state;
    wizardState.delete(ctx.from.id);
    const adminUser = await User.findOne({ isAdmin: true });
    if (!adminUser) {
      await ctx.answerCbQuery("Xato");
      return ctx.reply("Sayt admin useri topilmadi.", adminKeyboard);
    }
    const movie = await Movie.create({
      title: data.title,
      description: data.description || "",
      releaseYear: data.releaseYear,
      durationMinutes: data.durationMinutes,
      genres: data.genres || [],
      posterPath: "",
      backdropPath: "",
      createdBy: adminUser._id
    });
    await ctx.answerCbQuery("Saqlandi!");
    await ctx.editMessageText(`✅ "${movie.title}" qo'shildi!`);
    return ctx.reply("Admin panel:", adminKeyboard);
  });

  bot.action("addMovie_cancel", async (ctx) => {
    wizardState.delete(ctx.from.id);
    await ctx.answerCbQuery("Bekor qilindi");
    await ctx.editMessageText("Bekor qilindi.");
    return ctx.reply("Admin panel:", adminKeyboard);
  });

  // ------------------------------------------
  // FOYDALANUVCHILAR — SAHIFALASH VA TOGGLE
  // ------------------------------------------

  // Telegram users sahifalash
  bot.action(/^tgUsers_(\d+)$/, async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.answerCbQuery("Ruxsat yo'q");
    await ctx.answerCbQuery();
    return showTgUsers(ctx, Number(ctx.match[1]));
  });

  // Sayt users sahifalash
  bot.action(/^siteUsers_(\d+)$/, async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.answerCbQuery("Ruxsat yo'q");
    await ctx.answerCbQuery();
    return showSiteUsers(ctx, Number(ctx.match[1]));
  });

  // Telegram user admin toggle
  bot.action(/^toggleTgAdmin_(\d+)$/, async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.answerCbQuery("Ruxsat yo'q");
    const telegramId = Number(ctx.match[1]);
    const user = await TelegramUser.findOne({ telegramId });
    if (!user) return ctx.answerCbQuery("Foydalanuvchi topilmadi");

    user.isAdmin = !user.isAdmin;
    await user.save();

    const msg = user.isAdmin
      ? `✅ ${user.firstName} admin qilindi!`
      : `🔽 ${user.firstName} adminlikdan olindi.`;

    await ctx.answerCbQuery(msg);
    // Ro'yxatni yangilash
    return showTgUsers(ctx, 1);
  });

  // Sayt user admin toggle
  bot.action(/^toggleSiteAdmin_([a-f0-9]{24})$/, async (ctx) => {
    if (!await isAdmin(ctx)) return ctx.answerCbQuery("Ruxsat yo'q");
    const user = await User.findById(ctx.match[1]);
    if (!user) return ctx.answerCbQuery("Foydalanuvchi topilmadi");

    user.isAdmin = !user.isAdmin;
    await user.save();

    const msg = user.isAdmin
      ? `✅ ${user.name} admin qilindi!`
      : `🔽 ${user.name} adminlikdan olindi.`;

    await ctx.answerCbQuery(msg);
    return showSiteUsers(ctx, 1);
  });

  // Broadcast callbacklari
  bot.action("broadcast_yes", async (ctx) => {
    const state = wizardState.get(ctx.from.id);
    if (!state?.data?.message) return ctx.answerCbQuery("Jarayon topilmadi.");
    wizardState.delete(ctx.from.id);
    await ctx.answerCbQuery("Yuborilmoqda...");
    await ctx.editMessageText("Yuborilmoqda...");
    const users = await TelegramUser.find({}, { telegramId: 1 });
    let sent = 0;
    let failed = 0;
    for (const user of users) {
      try {
        await bot.telegram.sendMessage(user.telegramId, state.data.message);
        sent++;
      } catch {
        failed++;
      }
    }
    return ctx.reply(`📢 Natija\n\n✅ Yuborildi: ${sent}\n❌ Xato: ${failed}`, adminKeyboard);
  });

  bot.action("broadcast_no", async (ctx) => {
    wizardState.delete(ctx.from.id);
    await ctx.answerCbQuery("Bekor qilindi");
    await ctx.editMessageText("Broadcast bekor qilindi.");
    return ctx.reply("Admin panel:", adminKeyboard);
  });

  // ------------------------------------------
  // MATN XABARLARI
  // ------------------------------------------

  bot.on("text", async (ctx) => {
    const text = ctx.message.text;
    const admin = await isAdmin(ctx);

    // Faol wizard
    const state = wizardState.get(ctx.from.id);
    if (state) {
      if (text === "❌ Bekor qilish") {
        wizardState.delete(ctx.from.id);
        return ctx.reply("Bekor qilindi.", admin ? adminKeyboard : mainKeyboard);
      }
      if (state.type === "addMovie") return handleAddMovieWizard(ctx, state, text);
      if (state.type === "editMovie" && state.step === "inputValue") {
        return handleEditMovieWizard(ctx, state, text);
      }
      if (state.type === "broadcast") return handleBroadcastWizard(ctx, state, text);
    }

    // Asosiy menyu
    if (text === "🎬 So'nggi filmlar") return showLatestMovies(ctx);
    if (text === "⭐ Top reytingli") return showTopMovies(ctx);
    if (text === "🔥 Mashhur filmlar") return showPopularMovies(ctx);
    if (text === "ℹ️ Ma'lumot") {
      return ctx.reply(
        `ℹ️ Movies Bot\n\nSayt: ${process.env.FRONTEND_URL || "—"}\n\nFilmlar ilovasiga ulangan bot.`
      );
    }

    // Admin menyu
    if (admin) {
      if (text === "➕ Movie Add") return startAddMovie(ctx);
      if (text === "✏️ Movie Update") return showMoviesForUpdate(ctx, 1);
      if (text === "🗑 Movie Delete") return showMoviesForDelete(ctx, 1);
      if (text === "📊 Statistika") return showStats(ctx);
      if (text === "👥 Foydalanuvchilar") return showUsersMenu(ctx);
      if (text === "📢 Xabar yuborish") return startBroadcast(ctx);
      if (text === "🔙 Asosiy menyu") return ctx.reply("Asosiy menyu:", mainKeyboard);
    }
  });

  return bot;
}
