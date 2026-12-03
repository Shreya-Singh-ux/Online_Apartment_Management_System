import { Router } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { prisma, HttpError, wrap, parse, z, safeNotify } from "../lib/utils.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

const phone = z.string().trim().regex(/^[0-9+\-\s]{10,15}$/, "Enter a valid phone number");
const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone,
  password: z.string().min(8, "Password must be at least 8 characters").regex(/[A-Za-z]/, "Password needs a letter").regex(/[0-9]/, "Password needs a number"),
  role: z.enum(["TENANT", "OWNER"], { errorMap: () => ({ message: "Role must be TENANT or OWNER" }) }),
});
const loginSchema = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email"), password: z.string().min(1, "Password is required") });

const sign = (u) => jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: "7d" });
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

// FR-01 Register
router.post("/register", wrap(async (req, res) => {
  const data = parse(registerSchema, req.body);
  if (await prisma.user.findUnique({ where: { email: data.email } })) throw new HttpError(409, "An account with this email already exists");
  const { password, ...rest } = data;
  const user = await prisma.user.create({ data: { ...rest, passwordHash: await bcrypt.hash(password, 10) } });
  await safeNotify(user.id, "WELCOME", `Welcome to SmartStay, ${user.name}! Your ${user.role.toLowerCase()} account is ready.`);
  res.status(201).json({ message: "Registration successful", token: sign(user), user: publicUser(user) });
}));

async function checkLogin(body) {
  const { email, password } = parse(loginSchema, body);
  const user = await prisma.user.findUnique({ where: { email } });
  // Same message for unknown email and wrong password
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, "Incorrect email or password");
  if (user.suspended) throw new HttpError(403, "Your account has been suspended. Contact support.");
  return user;
}

// FR-01 Login (tenants and owners). Admins must use /admin-login.
router.post("/login", wrap(async (req, res) => {
  const user = await checkLogin(req.body);
  if (user.role === "ADMIN") throw new HttpError(403, "Administrators must sign in from the admin login page");
  res.json({ message: "Login successful", token: sign(user), user: publicUser(user) });
}));

// FR-07 Admin login
router.post("/admin-login", wrap(async (req, res) => {
  const user = await checkLogin(req.body);
  if (user.role !== "ADMIN") throw new HttpError(403, "Unauthorised: this account is not an administrator");
  res.json({ message: "Admin login successful", token: sign(user), user: publicUser(user) });
}));

router.get("/me", authenticate, wrap(async (req, res) => {
  const u = await prisma.user.findUnique({ where: { id: req.user.id } });
  res.json({ user: publicUser(u) });
}));

router.put("/me", authenticate, wrap(async (req, res) => {
  const data = parse(z.object({ name: registerSchema.shape.name, phone }), req.body);
  const u = await prisma.user.update({ where: { id: req.user.id }, data });
  res.json({ message: "Profile updated", user: publicUser(u) });
}));

router.put("/me/password", authenticate, wrap(async (req, res) => {
  const data = parse(z.object({ currentPassword: z.string().min(1), newPassword: registerSchema.shape.password }), req.body);
  const u = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!(await bcrypt.compare(data.currentPassword, u.passwordHash))) throw new HttpError(400, "Current password is incorrect");
  await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(data.newPassword, 10) } });
  res.json({ message: "Password changed" });
}));

export default router;
