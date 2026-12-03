import { Router } from "express";
import { prisma, HttpError, wrap, parse, toId, z, notify, safeNotify } from "../lib/utils.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { changeBookingStatus, completeFinishedBookings } from "./bookings.js";
import { complaintInclude } from "./complaints.js";

const router = Router();
router.use(authenticate, requireRole("ADMIN"));

const countBy = (rows, key) => Object.entries(rows.reduce((m, r) => ((m[r[key]] = (m[r[key]] || 0) + 1), m), {})).map(([name, value]) => ({ name, value }));

// Platform statistics + chart data
router.get("/stats", wrap(async (req, res) => {
  await completeFinishedBookings();
  const [users, apartments, bookings, payments, complaints, pendingDocs] = await Promise.all([
    prisma.user.findMany({ select: { role: true } }),
    prisma.apartment.findMany({ select: { status: true, locality: true } }),
    prisma.booking.findMany({ select: { status: true, bookingDate: true } }),
    prisma.payment.findMany({ select: { status: true, amount: true, createdAt: true } }),
    prisma.complaint.findMany({ select: { status: true } }),
    prisma.apartmentDocument.count({ where: { status: "PENDING" } }),
  ]);
  const ok = payments.filter((p) => p.status === "SUCCESS");
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, month: d.toLocaleString("en", { month: "short" }), bookings: 0, revenue: 0 });
  }
  const slot = (dt) => months.find((m) => m.key === `${dt.getFullYear()}-${dt.getMonth()}`);
  bookings.forEach((b) => { const s = slot(b.bookingDate); if (s) s.bookings++; });
  ok.forEach((p) => { const s = slot(p.createdAt); if (s) s.revenue += p.amount; });
  const localities = countBy(apartments.filter((a) => a.status === "APPROVED"), "locality").sort((a, b) => b.value - a.value).slice(0, 6);
  res.json({
    totals: {
      users: users.length,
      tenants: users.filter((u) => u.role === "TENANT").length,
      owners: users.filter((u) => u.role === "OWNER").length,
      apartments: apartments.length,
      approved: apartments.filter((a) => a.status === "APPROVED").length,
      pending: apartments.filter((a) => a.status === "PENDING").length,
      rejected: apartments.filter((a) => a.status === "REJECTED").length,
      bookings: bookings.length,
      payments: ok.length,
      revenue: ok.reduce((s, p) => s + p.amount, 0),
      complaints: complaints.length,
      openComplaints: complaints.filter((c) => c.status !== "RESOLVED").length,
      pendingDocs,
    },
    bookingsByStatus: countBy(bookings, "status"),
    listingsByStatus: countBy(apartments, "status"),
    complaintsByStatus: countBy(complaints, "status"),
    monthly: months.map(({ key, ...m }) => m),
    topLocalities: localities,
  });
}));

// ---- Users (FR-08)
router.get("/users", wrap(async (req, res) => {
  const role = ["TENANT", "OWNER"].includes(req.query.role) ? req.query.role : undefined;
  const users = await prisma.user.findMany({
    where: { role: role || { in: ["TENANT", "OWNER"] } }, orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, phone: true, role: true, suspended: true, createdAt: true },
  });
  res.json({ users });
}));

async function targetUser(id) {
  const u = await prisma.user.findUnique({ where: { id: toId(id) } });
  if (!u) throw new HttpError(404, "User not found");
  if (u.role === "ADMIN") throw new HttpError(403, "Administrator accounts cannot be modified here");
  return u;
}

router.put("/users/:id", wrap(async (req, res) => {
  const u = await targetUser(req.params.id);
  const d = parse(z.object({ name: z.string().trim().min(2).max(80), phone: z.string().trim().regex(/^[0-9+\-\s]{10,15}$/, "Enter a valid phone number") }), req.body);
  res.json({ message: "User updated", user: await prisma.user.update({ where: { id: u.id }, data: d, select: { id: true, name: true, phone: true, email: true } }) });
}));

router.patch("/users/:id/suspend", wrap(async (req, res) => {
  const u = await targetUser(req.params.id);
  const { suspended } = parse(z.object({ suspended: z.boolean() }), req.body);
  await prisma.user.update({ where: { id: u.id }, data: { suspended } });
  res.json({ message: suspended ? "Account suspended" : "Account reactivated" });
}));

// ---- Listings (FR-08, FR-13)
router.get("/apartments", wrap(async (req, res) => {
  const status = ["PENDING", "APPROVED", "REJECTED"].includes(req.query.status) ? req.query.status : undefined;
  res.json({ apartments: await prisma.apartment.findMany({ where: { status }, orderBy: { createdAt: "desc" }, include: { owner: { select: { id: true, name: true, email: true } }, images: { take: 1 }, documents: { select: { status: true } } } }) });
}));

router.patch("/apartments/:id/review", wrap(async (req, res) => {
  const d = parse(z.object({ status: z.enum(["APPROVED", "REJECTED"]), note: z.string().trim().max(300).optional() }), req.body);
  if (d.status === "REJECTED" && !d.note) throw new HttpError(400, "Add a reason when rejecting a listing");
  const a = await prisma.apartment.findUnique({ where: { id: toId(req.params.id) } });
  if (!a) throw new HttpError(404, "Listing not found");
  const updated = await prisma.apartment.update({ where: { id: a.id }, data: { status: d.status, adminNote: d.note || null } });
  await safeNotify(a.ownerId, d.status === "APPROVED" ? "LISTING_APPROVED" : "LISTING_REJECTED",
    d.status === "APPROVED" ? `Your listing "${a.title}" was approved and is now public.` : `Your listing "${a.title}" was rejected. Reason: ${d.note}`);
  res.json({ message: `Listing ${d.status.toLowerCase()}`, apartment: updated });
}));

router.delete("/apartments/:id", wrap(async (req, res) => {
  const id = toId(req.params.id);
  if (await prisma.booking.count({ where: { apartmentId: id } })) throw new HttpError(409, "Listing has bookings; reject it instead of deleting");
  const r = await prisma.apartment.deleteMany({ where: { id } });
  if (!r.count) throw new HttpError(404, "Listing not found");
  res.json({ message: "Listing deleted" });
}));

// ---- Bookings & payments (FR-08)
router.get("/bookings", wrap(async (req, res) => {
  await completeFinishedBookings();
  res.json({ bookings: await prisma.booking.findMany({ orderBy: { bookingDate: "desc" }, include: { tenant: { select: { id: true, name: true } }, apartment: { select: { id: true, title: true, owner: { select: { name: true } } } }, payments: { select: { status: true } } } }) });
}));

router.patch("/bookings/:id/status", wrap(async (req, res) => {
  const { status, note } = parse(z.object({ status: z.enum(["APPROVED", "REJECTED", "CANCELLED", "COMPLETED"]), note: z.string().max(300).optional() }), req.body);
  res.json({ message: `Booking set to ${status.toLowerCase()}`, booking: await changeBookingStatus(toId(req.params.id), status, req.user, note) });
}));

router.get("/payments", wrap(async (req, res) => {
  res.json({ payments: await prisma.payment.findMany({ orderBy: { createdAt: "desc" }, include: { booking: { select: { id: true, tenant: { select: { name: true } }, apartment: { select: { title: true } } } } } }) });
}));

// ---- Complaints (FR-15 monitoring)
router.get("/complaints", wrap(async (req, res) => {
  res.json({ complaints: await prisma.complaint.findMany({ orderBy: { createdAt: "desc" }, include: complaintInclude }) });
}));

router.patch("/complaints/:id", wrap(async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]) }), req.body);
  const c = await prisma.complaint.findUnique({ where: { id: toId(req.params.id) } });
  if (!c) throw new HttpError(404, "Complaint not found");
  await prisma.complaint.update({ where: { id: c.id }, data: { status } });
  await safeNotify(c.tenantId, "COMPLAINT_UPDATE", `Admin updated complaint #${c.id} to ${status.replace("_", " ").toLowerCase()}.`);
  res.json({ message: "Complaint updated" });
}));

// ---- Document verification (FR-16)
router.get("/documents", wrap(async (req, res) => {
  const status = ["PENDING", "VERIFIED", "REJECTED"].includes(req.query.status) ? req.query.status : undefined;
  res.json({ documents: await prisma.apartmentDocument.findMany({ where: { status }, orderBy: { uploadedAt: "desc" }, include: { apartment: { select: { id: true, title: true, owner: { select: { id: true, name: true } } } } } }) });
}));

router.patch("/documents/:id/review", wrap(async (req, res) => {
  const d = parse(z.object({ status: z.enum(["VERIFIED", "REJECTED"]), note: z.string().trim().max(300).optional() }), req.body);
  if (d.status === "REJECTED" && !d.note) throw new HttpError(400, "Add a reason when rejecting a document");
  const doc = await prisma.apartmentDocument.findUnique({ where: { id: toId(req.params.id) }, include: { apartment: true } });
  if (!doc) throw new HttpError(404, "Document not found");
  const history = [...(Array.isArray(doc.reviewHistory) ? doc.reviewHistory : []), { status: d.status, note: d.note || null, by: req.user.name, at: new Date().toISOString() }];
  const updated = await prisma.apartmentDocument.update({ where: { id: doc.id }, data: { status: d.status, reviewNote: d.note || null, reviewedAt: new Date(), reviewHistory: history } });
  await safeNotify(doc.apartment.ownerId, "DOCUMENT_REVIEW", `Your ${doc.docType} for "${doc.apartment.title}" was ${d.status.toLowerCase()}.${d.note ? " " + d.note : ""}`);
  res.json({ message: `Document ${d.status.toLowerCase()}`, document: updated });
}));

// ---- Send a notification manually (FR-09 input: user ID, type, message)
router.post("/notifications", wrap(async (req, res) => {
  const d = parse(z.object({ userId: z.coerce.number().int().positive(), type: z.string().trim().min(2).max(40).default("GENERAL"), message: z.string().trim().min(3).max(500) }), req.body);
  const n = await notify(d.userId, d.type.toUpperCase().replace(/\s+/g, "_"), d.message); // throws 404 if the user does not exist
  res.status(201).json({ message: "Notification sent", notification: n });
}));

export default router;
