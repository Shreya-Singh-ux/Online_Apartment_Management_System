import { z } from "zod";
import { PrismaClient } from "@prisma/client";
import nodemailer from "nodemailer";

export const prisma = new PrismaClient();

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Wrap async route handlers so errors reach the error middleware
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Validate data with a zod schema; throw a 400 with readable text on failure
export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new HttpError(400, r.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "));
  }
  return r.data;
}

export const toId = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, "Invalid id");
  return n;
};

// ---- Notifications (FR-09): always stored in DB, emailed only if SMTP is configured
let transporter = null;
if (process.env.SMTP_HOST) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

export async function notify(userId, type, message) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(404, "User does not exist");
  const n = await prisma.notification.create({ data: { userId, type, message } });
  if (transporter) {
    transporter
      .sendMail({ from: process.env.SMTP_FROM, to: user.email, subject: `SmartStay: ${type.replace(/_/g, " ")}`, text: message })
      .catch((e) => console.error("Email failed:", e.message));
  }
  return n;
}

// Never let a failed notification break the main action
export const safeNotify = (...args) => notify(...args).catch((e) => console.error("Notify failed:", e.message));

export const noteAdmins = async (type, message) => {
  const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
  await Promise.all(admins.map((a) => safeNotify(a.id, type, message)));
};

export { z };
