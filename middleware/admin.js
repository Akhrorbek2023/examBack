// Faqat admin foydalanuvchilarga ruxsat beruvchi middleware
export const adminOnly = (req, res, next) => {
  if (!req.user?.isAdmin) {
    return res.status(403).json({ message: "Admin huquqi kerak" });
  }
  next();
};
