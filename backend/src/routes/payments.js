import { Router } from "express";
import crypto from "crypto";
import { prisma, HttpError, wrap, parse, toId, z, safeNotify } from "../lib/utils.js";
import { authenticate, requireRole } from "../middleware/auth.js";

const router = Router();

const luhn = (n) => {
  let sum = 0;
  [...n].reverse().forEach((c, i) => {
    let d = Number(c);
    if (i % 2) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  });
  return sum % 10 === 0;
};

// Simulated gateway: validates details; a card ending in 0002 is declined to demonstrate failures.
function simulateGateway(p) {
  if (p.method === "CARD") {
    const num = (p.cardNumber || "").replace(/\s/g, "");
    if (!/^\d{16}$/.test(num) || !luhn(num)) throw new HttpError(400, "Invalid card number");
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(p.expiry || "")) throw new HttpError(400, "Invalid expiry (use MM/YY)");
    const [m, y] = p.expiry.split("/").map(Number);
    if (new Date(2000 + y, m, 0, 23, 59) < new Date()) throw new HttpError(400, "Card has expired");
    if (!/^\d{3}$/.test(p.cvv || "")) throw new HttpError(400, "Invalid CVV");
    return { ok: !num.endsWith("0002"), last4: num.slice(-4), reason: "Card declined by bank (simulated)" };
  }
  if (p.method === "UPI") {
    if (!/^[\w.\-]{2,}@[\w]{2,}$/.test(p.upiId || "")) throw new HttpError(400, "Invalid UPI ID (example: name@bank)");
    return { ok: true };
  }
  if (!p.bank || p.bank.length < 2) throw new HttpError(400, "Choose a bank for net banking");
  return { ok: true };
}

const payInclude = {
  booking: { select: { id: true, moveInDate: true, durationMonths: true, tenant: { select: { id: true, name: true } }, apartment: { select: { id: true, title: true, locality: true, ownerId: true } } } },
};

// FR-05: pay (simulated)
router.post("/", authenticate, requireRole("TENANT"), wrap(async (req, res) => {
  const p = parse(z.object({
    bookingId: z.coerce.number().int().positive(),
    amount: z.coerce.number().int().positive(),
    method: z.enum(["CARD", "UPI", "NETBANKING"]),
    cardNumber: z.string().optional(), expiry: z.string().optional(), cvv: z.string().optional(),
    upiId: z.string().optional(), bank: z.string().optional(),
  }), req.body);

  const b = await prisma.booking.findUnique({ where: { id: p.bookingId }, include: { apartment: true } });
  if (!b || b.tenantId !== req.user.id) throw new HttpError(404, "Booking not found");
  if (b.status !== "APPROVED") throw new HttpError(400, "Payment is only possible for approved bookings");
  if (await prisma.payment.findFirst({ where: { bookingId: b.id, status: "SUCCESS" } })) throw new HttpError(409, "This booking is already paid");
  const expected = b.rent + b.deposit + b.maintenance;
  if (p.amount !== expected) throw new HttpError(400, `Amount mismatch: payable amount is ${expected}`);

  const gw = simulateGateway(p);
  const base = {
    bookingId: b.id, rentAmount: b.rent, depositAmount: b.deposit, maintenanceAmount: b.maintenance, amount: expected, method: p.method,
    cardLast4: gw.last4 || null, transactionId: "TXN" + Date.now() + crypto.randomBytes(3).toString("hex").toUpperCase(),
  };
  if (!gw.ok) {
    const failed = await prisma.payment.create({ data: { ...base, status: "FAILED", failureReason: gw.reason } });
    await safeNotify(req.user.id, "PAYMENT_FAILED", `Payment for booking #${b.id} failed: ${gw.reason}`);
    return res.status(402).json({ message: `Payment failed: ${gw.reason}`, payment: failed });
  }
  const payment = await prisma.payment.create({
    data: { ...base, status: "SUCCESS", receiptNo: "RCPT-" + new Date().getFullYear() + "-" + crypto.randomBytes(4).toString("hex").toUpperCase() },
  });
  await safeNotify(req.user.id, "PAYMENT_CONFIRMATION", `Payment of ₹${expected} received for booking #${b.id}. Receipt: ${payment.receiptNo}.`);
  await safeNotify(b.apartment.ownerId, "PAYMENT_CONFIRMATION", `Tenant ${req.user.name} paid ₹${expected} for booking #${b.id}.`);
  res.status(201).json({ message: "Payment successful", payment });
}));

router.get("/mine", authenticate, requireRole("TENANT"), wrap(async (req, res) => {
  res.json({ payments: await prisma.payment.findMany({ where: { booking: { tenantId: req.user.id } }, orderBy: { createdAt: "desc" }, include: payInclude }) });
}));

router.get("/owner", authenticate, requireRole("OWNER"), wrap(async (req, res) => {
  res.json({ payments: await prisma.payment.findMany({ where: { booking: { apartment: { ownerId: req.user.id } } }, orderBy: { createdAt: "desc" }, include: payInclude }) });
}));

// Receipt (tenant who paid, owner of the apartment, or admin)
router.get("/:id/receipt", authenticate, wrap(async (req, res) => {
  const p = await prisma.payment.findUnique({ where: { id: toId(req.params.id) }, include: payInclude });
  if (!p) throw new HttpError(404, "Payment not found");
  const b = p.booking;
  const allowed = req.user.role === "ADMIN" || b.tenant.id === req.user.id || b.apartment.ownerId === req.user.id;
  if (!allowed) throw new HttpError(403, "You cannot view this receipt");
  if (p.status === "FAILED") throw new HttpError(400, "No receipt for a failed payment");
  res.json({ receipt: p });
}));

export default router;
