import { Router } from "express";
import { prisma, HttpError, wrap, parse, toId, z, noteAdmins, safeNotify } from "../lib/utils.js";
import { distanceKm, nearestByCategory, LANDMARK_CATEGORIES } from "../lib/landmarks.js";
import { authenticate, optionalAuth, requireRole } from "../middleware/auth.js";
import { imageUpload, docUpload, fileUrl } from "../middleware/upload.js";

const router = Router();

const FURNISHING = ["FURNISHED", "SEMI_FURNISHED", "UNFURNISHED"];
const TYPES = ["Apartment", "Studio", "Villa", "Penthouse", "Independent Floor", "Duplex", "Service Apartment"];

// Amenities can arrive as an array (JSON) or a comma-separated string (multipart form)
const amenities = z.preprocess(
  (v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : v ?? []),
  z.array(z.string().max(40)).max(30)
);
const apartmentSchema = z.object({
  title: z.string().trim().min(5, "Title must be at least 5 characters").max(120),
  description: z.string().trim().min(20, "Description must be at least 20 characters").max(3000),
  address: z.string().trim().min(5).max(200),
  locality: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  rent: z.coerce.number().int().min(500, "Rent must be at least 500").max(10000000),
  deposit: z.coerce.number().int().min(0).max(100000000),
  maintenance: z.coerce.number().int().min(0).max(1000000).default(0),
  type: z.enum(TYPES),
  bedrooms: z.coerce.number().int().min(0).max(10),
  furnishing: z.enum(FURNISHING),
  amenities,
});

const listInclude = { images: { take: 1, orderBy: { id: "asc" } }, owner: { select: { id: true, name: true } }, reviews: { select: { rating: true } } };

const ratingSummary = (reviews = []) => {
  const ratingCount = reviews.length;
  const ratingAvg = ratingCount ? Number((reviews.reduce((s, r) => s + r.rating, 0) / ratingCount).toFixed(1)) : null;
  return { ratingAvg, ratingCount };
};
const withRating = ({ reviews, ...rest }) => ({ ...rest, ...ratingSummary(reviews) });

// FR-02 + FR-17: public search (only APPROVED listings)
router.get("/", wrap(async (req, res) => {
  const q = parse(z.object({
    q: z.string().trim().max(100).optional(),
    locality: z.string().trim().max(80).optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    type: z.enum(TYPES).optional(),
    bedrooms: z.coerce.number().int().min(0).max(10).optional(),
    furnishing: z.enum(FURNISHING).optional(),
    available: z.enum(["true", "false"]).optional(),
    sort: z.enum(["rent_asc", "rent_desc", "newest", "rating_desc"]).default("newest"),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radius: z.coerce.number().positive().max(200).optional(),
    near: z.string().trim().max(80).optional(),
    nearMaxKm: z.coerce.number().positive().max(20).default(3),
  }), req.query);

  if (q.minPrice != null && q.maxPrice != null && q.minPrice > q.maxPrice) throw new HttpError(400, "Minimum price cannot exceed maximum price");
  if (q.radius != null && (q.lat == null || q.lng == null)) throw new HttpError(400, "Location search needs lat and lng");

  const where = { status: "APPROVED" };
  if (q.q) where.OR = ["title", "locality", "city", "address"].map((f) => ({ [f]: { contains: q.q, mode: "insensitive" } }));
  if (q.locality) where.locality = { contains: q.locality, mode: "insensitive" };
  if (q.minPrice != null || q.maxPrice != null) where.rent = { gte: q.minPrice, lte: q.maxPrice };
  if (q.type) where.type = q.type;
  if (q.bedrooms != null) where.bedrooms = q.bedrooms >= 4 ? { gte: 4 } : q.bedrooms; // 4 means "4+"
  if (q.furnishing) where.furnishing = q.furnishing;
  if (q.available) where.isAvailable = q.available === "true";

  const orderBy = q.sort === "rent_asc" ? { rent: "asc" } : q.sort === "rent_desc" ? { rent: "desc" } : { createdAt: "desc" };
  let apartments = (await prisma.apartment.findMany({ where, orderBy, include: listInclude }))
    .map(withRating)
    .map((a) => ({ ...a, proximity: nearestByCategory(a.latitude, a.longitude) }));
  if (q.sort === "rating_desc") apartments.sort((a, b) => (b.ratingAvg || 0) - (a.ratingAvg || 0) || b.ratingCount - a.ratingCount);

  if (q.near) {
    const reqCats = q.near.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const bad = reqCats.find((c) => !LANDMARK_CATEGORIES.includes(c));
    if (bad) throw new HttpError(400, `Invalid proximity category: ${bad}`);
    apartments = apartments.filter((a) => reqCats.every((c) => a.proximity[c] && a.proximity[c].distanceKm <= q.nearMaxKm));
  }

  if (q.lat != null && q.lng != null) {
    apartments = apartments.map((a) => ({ ...a, distanceKm: Number(distanceKm(q.lat, q.lng, a.latitude, a.longitude).toFixed(1)) }));
    if (q.radius) apartments = apartments.filter((a) => a.distanceKm <= q.radius);
    if (req.query.sort === undefined) apartments.sort((a, b) => a.distanceKm - b.distanceKm);
  }
  res.json({ count: apartments.length, apartments, message: apartments.length ? undefined : "No apartments found for these filters" });
}));

// Owner: own listings (all statuses)
router.get("/mine", authenticate, requireRole("OWNER"), wrap(async (req, res) => {
  const apartments = await prisma.apartment.findMany({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: "desc" },
    include: { images: true, documents: true, _count: { select: { bookings: true } } },
  });
  res.json({ apartments });
}));

// FR-12: compare up to 3 approved apartments
router.get("/compare", wrap(async (req, res) => {
  const ids = String(req.query.ids || "").split(",").filter(Boolean).map(toId);
  if (ids.length < 2 || ids.length > 3) throw new HttpError(400, "Select 2 or 3 apartments to compare");
  const apartments = (await prisma.apartment.findMany({ where: { id: { in: ids }, status: "APPROVED" }, include: listInclude })).map(withRating);
  if (apartments.length !== ids.length) throw new HttpError(404, "One or more apartments are not available for comparison");
  res.json({ apartments });
}));

// FR-03: details
router.get("/:id", optionalAuth, wrap(async (req, res) => {
  const id = toId(req.params.id);
  const a = await prisma.apartment.findUnique({
    where: { id },
    include: {
      images: { orderBy: { id: "asc" } },
      owner: { select: { id: true, name: true, phone: true, email: true } },
      availability: { where: { endDate: { gte: new Date() } }, orderBy: { startDate: "asc" } },
      reviews: { orderBy: { updatedAt: "desc" }, include: { tenant: { select: { id: true, name: true } } } },
    },
  });
  if (!a) throw new HttpError(404, "Apartment not found");
  const canSeeUnapproved = req.user && (req.user.role === "ADMIN" || req.user.id === a.ownerId);
  if (a.status !== "APPROVED" && !canSeeUnapproved) throw new HttpError(404, "Apartment not found");
  if (!req.user) a.owner = { id: a.owner.id, name: a.owner.name }; // hide contact details from anonymous visitors
  const canReview = req.user?.role === "TENANT"
    ? (await prisma.booking.count({ where: { apartmentId: id, tenantId: req.user.id, status: { in: ["APPROVED", "COMPLETED"] } } })) > 0
    : false;
  res.json({ apartment: { ...a, ...ratingSummary(a.reviews), proximity: nearestByCategory(a.latitude, a.longitude), canReview } });
}));

// Verified tenant reviews (requires an APPROVED or COMPLETED booking)
router.post("/:id/reviews", authenticate, requireRole("TENANT"), wrap(async (req, res) => {
  const apartmentId = toId(req.params.id);
  const d = parse(z.object({
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().min(5, "Review must be at least 5 characters").max(1000),
  }), req.body);

  const a = await prisma.apartment.findUnique({ where: { id: apartmentId } });
  if (!a || a.status !== "APPROVED") throw new HttpError(404, "Apartment not found");

  const eligible = await prisma.booking.findFirst({
    where: { apartmentId, tenantId: req.user.id, status: { in: ["APPROVED", "COMPLETED"] } },
  });
  if (!eligible) throw new HttpError(403, "Only tenants with an approved or completed booking can review this apartment");

  const review = await prisma.review.upsert({
    where: { tenantId_apartmentId: { tenantId: req.user.id, apartmentId } },
    create: { tenantId: req.user.id, apartmentId, rating: d.rating, comment: d.comment },
    update: { rating: d.rating, comment: d.comment },
    include: { tenant: { select: { id: true, name: true } } },
  });
  await safeNotify(a.ownerId, "NEW_REVIEW", `${req.user.name} left a ${d.rating}-star review on "${a.title}".`);
  res.status(201).json({ message: "Review saved", review });
}));

router.delete("/:id/reviews", authenticate, requireRole("TENANT"), wrap(async (req, res) => {
  const apartmentId = toId(req.params.id);
  const r = await prisma.review.deleteMany({ where: { tenantId: req.user.id, apartmentId } });
  if (!r.count) throw new HttpError(404, "Review not found");
  res.json({ message: "Review removed" });
}));

// FR-10 / FR-13: owner creates a listing (goes to PENDING for admin approval)
router.post("/", authenticate, requireRole("OWNER"), imageUpload.array("images", 6), wrap(async (req, res) => {
  const data = parse(apartmentSchema, req.body);
  const apartment = await prisma.apartment.create({
    data: { ...data, ownerId: req.user.id, status: "PENDING", images: { create: (req.files || []).map((f) => ({ url: fileUrl(f) })) } },
    include: { images: true },
  });
  await noteAdmins("LISTING_SUBMITTED", `New listing awaiting approval: "${apartment.title}" by ${req.user.name}.`);
  res.status(201).json({ message: "Listing submitted for admin approval", apartment });
}));

async function ownedApartment(req) {
  const a = await prisma.apartment.findUnique({ where: { id: toId(req.params.id) } });
  if (!a) throw new HttpError(404, "Apartment not found");
  if (a.ownerId !== req.user.id) throw new HttpError(403, "You can only manage your own apartments");
  return a;
}

router.put("/:id", authenticate, requireRole("OWNER"), imageUpload.array("images", 6), wrap(async (req, res) => {
  const a = await ownedApartment(req);
  const data = parse(apartmentSchema, req.body);
  const updated = await prisma.apartment.update({
    where: { id: a.id },
    // Any edit sends the listing back for review so admins always see the latest content
    data: { ...data, status: "PENDING", adminNote: null, images: { create: (req.files || []).map((f) => ({ url: fileUrl(f) })) } },
    include: { images: true },
  });
  await noteAdmins("LISTING_SUBMITTED", `Listing updated and awaiting re-approval: "${updated.title}".`);
  res.json({ message: "Listing updated and resubmitted for approval", apartment: updated });
}));

router.delete("/:id/images/:imageId", authenticate, requireRole("OWNER"), wrap(async (req, res) => {
  const a = await ownedApartment(req);
  const r = await prisma.apartmentImage.deleteMany({ where: { id: toId(req.params.imageId), apartmentId: a.id } });
  if (!r.count) throw new HttpError(404, "Image not found");
  res.json({ message: "Image removed" });
}));

router.delete("/:id", authenticate, requireRole("OWNER"), wrap(async (req, res) => {
  const a = await ownedApartment(req);
  if (await prisma.booking.count({ where: { apartmentId: a.id } })) {
    throw new HttpError(409, "This apartment has booking history and cannot be deleted. Mark it unavailable instead.");
  }
  await prisma.apartment.delete({ where: { id: a.id } });
  res.json({ message: "Listing deleted" });
}));

// FR-10/14: quick availability toggle
router.patch("/:id/availability", authenticate, requireRole("OWNER"), wrap(async (req, res) => {
  const a = await ownedApartment(req);
  const { isAvailable } = parse(z.object({ isAvailable: z.boolean() }), req.body);
  const updated = await prisma.apartment.update({ where: { id: a.id }, data: { isAvailable } });
  res.json({ message: `Marked as ${isAvailable ? "available" : "unavailable"}`, apartment: updated });
}));

// FR-14: date ranges
router.get("/:id/availability", wrap(async (req, res) => {
  const ranges = await prisma.availability.findMany({ where: { apartmentId: toId(req.params.id) }, orderBy: { startDate: "asc" } });
  res.json({ ranges });
}));

router.post("/:id/availability", authenticate, requireRole("OWNER"), wrap(async (req, res) => {
  const a = await ownedApartment(req);
  const d = parse(z.object({ startDate: z.coerce.date(), endDate: z.coerce.date(), isAvailable: z.boolean(), note: z.string().max(200).optional() }), req.body);
  if (d.endDate <= d.startDate) throw new HttpError(400, "End date must be after start date");
  if (!d.isAvailable) {
    const clash = await prisma.booking.findFirst({ where: { apartmentId: a.id, status: "APPROVED", moveInDate: { lt: d.endDate }, endDate: { gt: d.startDate } } });
    if (clash) throw new HttpError(409, "These dates conflict with an approved booking");
  }
  const range = await prisma.availability.create({ data: { ...d, apartmentId: a.id } });
  res.status(201).json({ message: "Availability saved", range });
}));

router.delete("/:id/availability/:rangeId", authenticate, requireRole("OWNER"), wrap(async (req, res) => {
  const a = await ownedApartment(req);
  const r = await prisma.availability.deleteMany({ where: { id: toId(req.params.rangeId), apartmentId: a.id } });
  if (!r.count) throw new HttpError(404, "Range not found");
  res.json({ message: "Range removed" });
}));

// FR-16: documents
router.post("/:id/documents", authenticate, requireRole("OWNER"), docUpload.array("documents", 5), wrap(async (req, res) => {
  const a = await ownedApartment(req);
  const { docType } = parse(z.object({ docType: z.string().trim().min(2).max(60) }), req.body);
  if (!req.files?.length) throw new HttpError(400, "Choose at least one file (PDF, JPG or PNG, max 5 MB)");
  await prisma.apartmentDocument.createMany({ data: req.files.map((f) => ({ apartmentId: a.id, docType, url: fileUrl(f) })) });
  await noteAdmins("DOCUMENT_SUBMITTED", `Verification documents uploaded for "${a.title}".`);
  res.status(201).json({ message: "Documents uploaded for verification" });
}));

router.get("/:id/documents", authenticate, requireRole("OWNER", "ADMIN"), wrap(async (req, res) => {
  const a = await prisma.apartment.findUnique({ where: { id: toId(req.params.id) } });
  if (!a) throw new HttpError(404, "Apartment not found");
  if (req.user.role === "OWNER" && a.ownerId !== req.user.id) throw new HttpError(403, "Not your apartment");
  res.json({ documents: await prisma.apartmentDocument.findMany({ where: { apartmentId: a.id }, orderBy: { uploadedAt: "desc" } }) });
}));

export default router;
