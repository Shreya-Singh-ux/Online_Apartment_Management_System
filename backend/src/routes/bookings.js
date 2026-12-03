import { Router } from "express";
import { prisma, HttpError, wrap, parse, toId, z, safeNotify } from "../lib/utils.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();
const DAY = 24 * 60 * 60 * 1000;
const CANCEL_NOTICE_DAYS = 2; // approved bookings can be cancelled until 2 days before move-in

const endDateFrom = (moveIn, months) => {
  const d = new Date(moveIn);
  d.setMonth(d.getMonth() + months);
  return d;
};

// Mark approved bookings whose rental period is over as COMPLETED
export const completeFinishedBookings = () =>
  prisma.booking.updateMany({ where: { status: "APPROVED", endDate: { lt: new Date() } }, data: { status: "COMPLETED" } });

const TRANSITIONS = { PENDING: ["APPROVED", "REJECTED", "CANCELLED"], APPROVED: ["CANCELLED", "COMPLETED"] };

/**
 * Shared by owner approve/reject and admin overrides.
 * Locks the apartment row inside a transaction so two approvals can never overlap.
 */
export async function changeBookingStatus(id, status, actor, note) {
  const result = await prisma.$transaction(async (tx) => {
    const first = await tx.booking.findUnique({ where: { id }, include: { apartment: true } });
    if (!first) throw new HttpError(404, "Booking not found");
    if (actor.role === "OWNER") {
      if (first.apartment.ownerId !== actor.id) throw new HttpError(403, "This booking is not for your apartment");
      if (!["APPROVED", "REJECTED"].includes(status)) throw new HttpError(403, "Owners can only approve or reject requests");
    }
    await tx.$queryRaw`SELECT id FROM "Apartment" WHERE id = ${first.apartmentId} FOR UPDATE`;
    const b = await tx.booking.findUnique({ where: { id }, include: { apartment: true } });
    if (!TRANSITIONS[b.status]?.includes(status)) throw new HttpError(409, `A ${b.status.toLowerCase()} booking cannot be changed to ${status.toLowerCase()}`);

    if (status === "APPROVED") {
      const clash = await tx.booking.findFirst({
        where: { apartmentId: b.apartmentId, status: "APPROVED", id: { not: b.id }, moveInDate: { lt: b.endDate }, endDate: { gt: b.moveInDate } },
      });
      if (clash) throw new HttpError(409, "Conflicting dates: another approved booking already covers this period");
      const blocked = await tx.availability.findFirst({
        where: { apartmentId: b.apartmentId, isAvailable: false, startDate: { lt: b.endDate }, endDate: { gt: b.moveInDate } },
      });
      if (blocked) throw new HttpError(409, "The apartment is marked unavailable for part of this period");
    }
    const data = { status, ownerNote: note || null };
    if (status === "CANCELLED") data.cancelledAt = new Date();
    const updated = await tx.booking.update({ where: { id }, data, include: { apartment: { select: { title: true } } } });
    if (status === "CANCELLED") await tx.payment.updateMany({ where: { bookingId: id, status: "SUCCESS" }, data: { status: "REFUNDED" } }); // simulated refund
    return { updated, tenantId: b.tenantId };
  });

  const t = result.updated.apartment.title;
  const msgs = {
    APPROVED: ["BOOKING_APPROVED", `Good news! Your booking #${id} for "${t}" was approved. You can now pay to confirm it.`],
    REJECTED: ["BOOKING_REJECTED", `Your booking #${id} for "${t}" was rejected.${note ? " Reason: " + note : ""}`],
    CANCELLED: ["BOOKING_CANCELLED", `Booking #${id} for "${t}" was cancelled.`],
    COMPLETED: ["BOOKING_COMPLETED", `Booking #${id} for "${t}" is now completed.`],
  };
  if (msgs[status]) await safeNotify(result.tenantId, ...msgs[status]);
  return result.updated;
}

const bookingInclude = {
  apartment: { select: { id: true, title: true, locality: true, city: true, ownerId: true, images: { take: 1 } } },
  payments: { orderBy: { createdAt: "desc" } },
};

// FR-04: request a booking
router.post("/", authenticate, requireRole("TENANT"), wrap(async (req, res) => {
  const d = parse(z.object({
    apartmentId: z.coerce.number().int().positive(),
    moveInDate: z.coerce.date(),
    durationMonths: z.coerce.number().int().min(1, "Minimum stay is 1 month").max(24, "Maximum stay is 24 months"),
  }), req.body);

  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (d.moveInDate < today) throw new HttpError(400, "Move-in date cannot be in the past");

  const a = await prisma.apartment.findUnique({ where: { id: d.apartmentId } });
  if (!a || a.status !== "APPROVED") throw new HttpError(404, "Apartment not found");
  if (!a.isAvailable) throw new HttpError(409, "Apartment unavailable");

  const endDate = endDateFrom(d.moveInDate, d.durationMonths);
  const overlap = { moveInDate: { lt: endDate }, endDate: { gt: d.moveInDate } };
  if (await prisma.booking.findFirst({ where: { apartmentId: a.id, status: "APPROVED", ...overlap } })) throw new HttpError(409, "Conflicting dates: the apartment is already booked for this period");
  if (await prisma.availability.findFirst({ where: { apartmentId: a.id, isAvailable: false, startDate: { lt: endDate }, endDate: { gt: d.moveInDate } } })) throw new HttpError(409, "The apartment is unavailable for part of this period");
  if (await prisma.booking.findFirst({ where: { apartmentId: a.id, tenantId: req.user.id, status: "PENDING", ...overlap } })) throw new HttpError(409, "You already have a pending request for these dates");

  const booking = await prisma.booking.create({
    data: {
      tenantId: req.user.id, apartmentId: a.id, moveInDate: d.moveInDate, durationMonths: d.durationMonths, endDate,
      rent: a.rent, deposit: a.deposit, maintenance: a.maintenance, totalAmount: a.rent + a.deposit + a.maintenance,
    },
    include: bookingInclude,
  });
  await safeNotify(req.user.id, "BOOKING_CONFIRMATION", `Your booking request #${booking.id} for "${a.title}" was sent. The owner will respond soon.`);
  await safeNotify(a.ownerId, "BOOKING_REQUEST", `New booking request #${booking.id} for "${a.title}" from ${req.user.name}.`);
  res.status(201).json({ message: "Booking request submitted", bookingId: booking.id, booking });
}));

// FR-06: tenant history
router.get("/mine", authenticate, requireRole("TENANT"), wrap(async (req, res) => {
  await completeFinishedBookings();
  res.json({ bookings: await prisma.booking.findMany({ where: { tenantId: req.user.id }, orderBy: { bookingDate: "desc" }, include: bookingInclude }) });
}));

// Owner: requests for own apartments
router.get("/owner", authenticate, requireRole("OWNER"), wrap(async (req, res) => {
  await completeFinishedBookings();
  const bookings = await prisma.booking.findMany({
    where: { apartment: { ownerId: req.user.id } },
    orderBy: { bookingDate: "desc" },
    include: { ...bookingInclude, tenant: { select: { id: true, name: true, email: true, phone: true } } },
  });
  res.json({ bookings });
}));

router.get("/:id", authenticate, wrap(async (req, res) => {
  const b = await prisma.booking.findUnique({ where: { id: toId(req.params.id) }, include: { ...bookingInclude, tenant: { select: { id: true, name: true } } } });
  if (!b) throw new HttpError(404, "Booking not found");
  const allowed = req.user.role === "ADMIN" || b.tenantId === req.user.id || b.apartment.ownerId === req.user.id;
  if (!allowed) throw new HttpError(403, "You cannot view this booking");
  res.json({ booking: b });
}));

// FR-04: owner approves or rejects
router.patch("/:id/status", authenticate, requireRole("OWNER"), wrap(async (req, res) => {
  const { status, note } = parse(z.object({ status: z.enum(["APPROVED", "REJECTED"]), note: z.string().max(300).optional() }), req.body);
  const booking = await changeBookingStatus(toId(req.params.id), status, req.user, note);
  res.json({ message: `Booking ${status.toLowerCase()}`, booking });
}));

// FR-06: tenant cancels
router.patch("/:id/cancel", authenticate, requireRole("TENANT"), wrap(async (req, res) => {
  const { reason } = parse(z.object({ reason: z.string().trim().max(300).optional() }), req.body);
  const id = toId(req.params.id);
  const b = await prisma.booking.findUnique({ where: { id } });
  if (!b || b.tenantId !== req.user.id) throw new HttpError(404, "Booking not found");
  if (!["PENDING", "APPROVED"].includes(b.status)) throw new HttpError(400, `A ${b.status.toLowerCase()} booking cannot be cancelled`);
  if (b.status === "APPROVED" && b.moveInDate.getTime() - Date.now() < CANCEL_NOTICE_DAYS * DAY) {
    throw new HttpError(400, `Cancellation period expired: approved bookings can only be cancelled ${CANCEL_NOTICE_DAYS} days before move-in`);
  }
  const updated = await changeBookingStatus(id, "CANCELLED", { role: "ADMIN" }, null);
  await prisma.booking.update({ where: { id }, data: { cancelReason: reason || null } });
  const apt = await prisma.apartment.findUnique({ where: { id: b.apartmentId } });
  await safeNotify(apt.ownerId, "BOOKING_CANCELLED", `${req.user.name} cancelled booking #${id} for "${apt.title}".`);
  res.json({ message: "Booking cancelled", booking: { ...updated, cancelReason: reason || null } });
}));

export default router;
