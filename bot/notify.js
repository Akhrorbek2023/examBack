// Admin ID larni .env dan olish
const getAdminIds = () =>
  (process.env.ADMIN_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number);

// Bot orqali barcha adminlarga xabar yuborish
export const notifyAdmins = async (bot, message) => {
  const adminIds = getAdminIds();
  for (const id of adminIds) {
    try {
      await bot.telegram.sendMessage(id, message);
    } catch {
      // Admin botni bloklab qo'ygan bo'lishi mumkin — xatoni e'tiborsiz qoldiramiz
    }
  }
};
