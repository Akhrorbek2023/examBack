import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { notifyAdmins } from "../bot/notify.js";

const signToken = (user) =>
  jwt.sign(
    { email: user.email, isAdmin: Boolean(user.isAdmin) },
    process.env.JWT_SECRET,
    { subject: String(user._id), expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );

export const register = async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ message: "Missing fields" });
  if (String(password).length < 6) return res.status(400).json({ message: "Password too short" });

  const existing = await User.findOne({ email: String(email).toLowerCase() });
  if (existing) return res.status(409).json({ message: "Email already in use" });

  const passwordHash = await bcrypt.hash(String(password), 10);
  const user = await User.create({ name, email, passwordHash });
  const token = signToken(user);

  // Adminlarga yangi foydalanuvchi haqida xabar yuborish
  const bot = req.app?.locals?.bot;
  if (bot) {
    notifyAdmins(
      bot,
      `👤 Yangi foydalanuvchi ro'yxatdan o'tdi!\n\nIsm: ${user.name}\nEmail: ${user.email}`
    ).catch(() => {});
  }

  return res.status(201).json({
    token,
    user: { id: user._id, name: user.name, email: user.email, isAdmin: Boolean(user.isAdmin) }
  });
};

export const login = async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ message: "Missing fields" });

  const user = await User.findOne({ email: String(email).toLowerCase() });
  if (!user) return res.status(401).json({ message: "Invalid credentials" });

  const ok = await bcrypt.compare(String(password), user.passwordHash);
  if (!ok) return res.status(401).json({ message: "Invalid credentials" });

  const token = signToken(user);
  return res.json({
    token,
    user: { id: user._id, name: user.name, email: user.email, isAdmin: Boolean(user.isAdmin) }
  });
};
