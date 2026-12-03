import jwt from "jsonwebtoken";
import { prisma, HttpError, wrap } from "../lib/utils.js";

async function userFromRequest(req) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) throw new HttpError(401, "Authentication required");
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new HttpError(401, "Invalid or expired token");
  }
  const user = await prisma.user.findUnique({ where: { id: payload.id } });
  if (!user) throw new HttpError(401, "Account no longer exists");
  if (user.suspended) throw new HttpError(403, "Your account has been suspended");
  return { id: user.id, role: user.role, name: user.name, email: user.email };
}

export const authenticate = wrap(async (req, res, next) => {
  req.user = await userFromRequest(req);
  next();
});

// Sets req.user when a valid token is present, otherwise continues anonymously
export const optionalAuth = async (req, res, next) => {
  try {
    req.user = await userFromRequest(req);
  } catch {
    req.user = null;
  }
  next();
};

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : next(new HttpError(403, "You do not have permission to do this"));
