import { Router } from "express";
import { prisma, HttpError, wrap, parse, toId, z, safeNotify, noteAdmins } from "../lib/utils.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { imageUpload, fileUrl } from "../middleware/upload.js";

const router = Router();
export const CATEGORIES = ["Maintenance", "Cleanliness", "Safety", "Noise", "Billing", "Other"];
const include = {
  apartment: { select: { id: true, title: true, ownerId: true } },
  tenant: { select: { id: true, name: true, phone: true } },
};

// FR-15: tenant submits (must be tied to one of their approved/completed bookings)
router.post("/", authenticate, requireRole("TENANT"), imageUpload.single("image"), wrap(async (req, res) => {
  const d = parse(z.object({
    bookingId: z.coerce.number().int().positive(),
    category: z.enum(CATEGORIES),
    description: z.string().trim().min(10, "Describe the problem in at least 10 characters").max(1500),
  }), req.body);
  const b = await prisma.booking.findUnique({ where: { id: d.bookingId }, include: { apartment: true } });
  if (!b || b.tenantId !== req.user.id) throw new HttpError(404, "Booking not found");
  if (!["APPROVED", "COMPLETED"].includes(b.status)) throw new HttpError(400, "You can only complain about apartments you have booked");
  const c = await prisma.complaint.create({
    data: { tenantId: req.user.id, apartmentId: b.apartmentId, bookingId: b.id, category: d.category, description: d.description, imageUrl: req.file ? fileUrl(req.file) : null },
    include,
  });
  await safeNotify(b.apartment.ownerId, "COMPLAINT_UPDATE", `New ${d.category} complaint #${c.id} for "${b.apartment.title}".`);
  await safeNotify(req.user.id, "COMPLAINT_UPDATE", `Your complaint #${c.id} was submitted.`);
  await noteAdmins("COMPLAINT_UPDATE", `Complaint #${c.id} (${d.category}) filed for "${b.apartment.title}".`);
  res.status(201).json({ message: "Complaint submitted", complaint: c });
}));

router.get("/mine", authenticate, requireRole("TENANT"), wrap(async (req, res) => {
  res.json({ complaints: await prisma.complaint.findMany({ where: { tenantId: req.user.id }, orderBy: { createdAt: "desc" }, include }) });
}));

router.get("/owner", authenticate, requireRole("OWNER"), wrap(async (req, res) => {
  res.json({ complaints: await prisma.complaint.findMany({ where: { apartment: { ownerId: req.user.id } }, orderBy: { createdAt: "desc" }, include }) });
}));

router.patch("/:id/respond", authenticate, requireRole("OWNER"), wrap(async (req, res) => {
  const d = parse(z.object({ response: z.string().trim().min(3, "Write a response").max(1000), status: z.enum(["IN_PROGRESS", "RESOLVED"]) }), req.body);
  const c = await prisma.complaint.findUnique({ where: { id: toId(req.params.id) }, include });
  if (!c) throw new HttpError(404, "Complaint not found");
  if (c.apartment.ownerId !== req.user.id) throw new HttpError(403, "This complaint is not about your apartment");
  const updated = await prisma.complaint.update({ where: { id: c.id }, data: { ownerResponse: d.response, status: d.status }, include });
  await safeNotify(c.tenantId, "COMPLAINT_UPDATE", `Complaint #${c.id} is now ${d.status.replace("_", " ").toLowerCase()}: ${d.response}`);
  res.json({ message: "Response sent", complaint: updated });
}));

export { include as complaintInclude };
export default router;
