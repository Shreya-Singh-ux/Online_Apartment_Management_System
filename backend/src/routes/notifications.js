import { Router } from "express";
import { prisma, HttpError, wrap, toId } from "../lib/utils.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();
router.use(authenticate);

router.get("/", wrap(async (req, res) => {
  const notifications = await prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: "desc" }, take: 100 });
  res.json({ notifications, unread: notifications.filter((n) => !n.isRead).length });
}));

router.patch("/read-all", wrap(async (req, res) => {
  await prisma.notification.updateMany({ where: { userId: req.user.id, isRead: false }, data: { isRead: true } });
  res.json({ message: "All notifications marked as read" });
}));

router.patch("/:id/read", wrap(async (req, res) => {
  const r = await prisma.notification.updateMany({ where: { id: toId(req.params.id), userId: req.user.id }, data: { isRead: true } });
  if (!r.count) throw new HttpError(404, "Notification not found");
  res.json({ message: "Marked as read" });
}));

export default router;
