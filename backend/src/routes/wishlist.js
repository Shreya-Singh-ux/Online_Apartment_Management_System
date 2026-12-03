import { Router } from "express";
import { prisma, HttpError, wrap, toId } from "../lib/utils.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();
router.use(authenticate, requireRole("TENANT"));

router.get("/", wrap(async (req, res) => {
  const items = await prisma.wishlist.findMany({
    where: { tenantId: req.user.id }, orderBy: { createdAt: "desc" },
    include: { apartment: { include: { images: { take: 1 }, owner: { select: { id: true, name: true } } } } },
  });
  res.json({ items });
}));

router.post("/:apartmentId", wrap(async (req, res) => {
  const apartmentId = toId(req.params.apartmentId);
  const a = await prisma.apartment.findUnique({ where: { id: apartmentId } });
  if (!a || a.status !== "APPROVED") throw new HttpError(404, "Apartment not found");
  const existing = await prisma.wishlist.findUnique({ where: { tenantId_apartmentId: { tenantId: req.user.id, apartmentId } } });
  if (existing) throw new HttpError(409, "Already in your wishlist");
  await prisma.wishlist.create({ data: { tenantId: req.user.id, apartmentId } });
  res.status(201).json({ message: "Saved to wishlist" });
}));

router.delete("/:apartmentId", wrap(async (req, res) => {
  const r = await prisma.wishlist.deleteMany({ where: { tenantId: req.user.id, apartmentId: toId(req.params.apartmentId) } });
  if (!r.count) throw new HttpError(404, "Not in your wishlist");
  res.json({ message: "Removed from wishlist" });
}));

export default router;
