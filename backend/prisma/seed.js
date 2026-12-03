// Demo data. Run with: npm run seed  (it clears existing data first)
// Coordinates are approximate real locations in Kolkata, India. Photos are sample images from picsum.photos (needs internet).
import "dotenv/config";
import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const hash = (p) => bcrypt.hash(p, 10);
const day = (n) => new Date(Date.now() + n * 86400000);
const pics = (seed) => [1, 2, 3].map((i) => ({ url: `https://picsum.photos/seed/smartstay-${seed}-${i}/900/600` }));

async function main() {
  for (const m of ["notification", "complaint", "payment", "wishlist", "availability", "booking", "apartmentDocument", "apartmentImage", "apartment", "user"]) {
    await prisma[m].deleteMany();
  }
  const admin = await prisma.user.create({ data: { name: "SmartStay Admin", email: "admin@smartstay.com", phone: "9000000000", role: "ADMIN", passwordHash: await hash("Admin@123") } });
  const owner1 = await prisma.user.create({ data: { name: "Rajesh Sharma", email: "owner1@smartstay.com", phone: "9811111111", role: "OWNER", passwordHash: await hash("Owner@123") } });
  const owner2 = await prisma.user.create({ data: { name: "Priya Das", email: "owner2@smartstay.com", phone: "9822222222", role: "OWNER", passwordHash: await hash("Owner@123") } });
  const t1 = await prisma.user.create({ data: { name: "Ankit Roy", email: "tenant1@smartstay.com", phone: "9833333333", role: "TENANT", passwordHash: await hash("Tenant@123") } });
  const t2 = await prisma.user.create({ data: { name: "Sneha Ghosh", email: "tenant2@smartstay.com", phone: "9844444444", role: "TENANT", passwordHash: await hash("Tenant@123") } });

  const base = (o, extra) => ({ city: "Kolkata", isAvailable: true, status: "APPROVED", ...extra, ownerId: o.id });
  const list = [
    base(owner1, { title: "Sunlit 2BHK near Sector V IT Hub", description: "Bright, airy 2BHK with balcony, 10 minutes from Sector V offices. Quiet society with 24x7 security and power backup.", address: "Block DD, Salt Lake", locality: "Salt Lake", latitude: 22.5726, longitude: 88.4325, rent: 24000, deposit: 72000, maintenance: 2000, type: "Apartment", bedrooms: 2, furnishing: "SEMI_FURNISHED", amenities: ["Parking", "Lift", "Power backup", "Security", "Wi-Fi"] }),
    base(owner1, { title: "Modern Studio in Park Street", description: "Compact fully furnished studio in the heart of the city. Walking distance to cafes, metro and offices.", address: "Park Street area", locality: "Park Street", latitude: 22.5535, longitude: 88.352, rent: 18000, deposit: 36000, maintenance: 1500, type: "Studio", bedrooms: 1, furnishing: "FURNISHED", amenities: ["Wi-Fi", "Air conditioning", "Lift", "Security"] }),
    base(owner1, { title: "Spacious 3BHK at New Town", description: "Large family flat in a gated complex with clubhouse, garden and play area. Close to Eco Park.", address: "Action Area I, New Town", locality: "New Town", latitude: 22.5958, longitude: 88.478, rent: 32000, deposit: 96000, maintenance: 3500, type: "Apartment", bedrooms: 3, furnishing: "SEMI_FURNISHED", amenities: ["Parking", "Gym", "Swimming pool", "Lift", "Security", "Garden"] }),
    base(owner2, { title: "Budget 1BHK in Behala", description: "Neat 1BHK for working professionals, near Behala Chowrasta market and bus routes.", address: "Behala Chowrasta", locality: "Behala", latitude: 22.498, longitude: 88.319, rent: 9500, deposit: 19000, maintenance: 500, type: "Apartment", bedrooms: 1, furnishing: "UNFURNISHED", amenities: ["Water supply", "Security"] }),
    base(owner2, { title: "Elegant 2BHK in Ballygunge", description: "Well-kept 2BHK in a prime residential neighbourhood with schools and hospitals nearby.", address: "Ballygunge Place", locality: "Ballygunge", latitude: 22.527, longitude: 88.365, rent: 28000, deposit: 84000, maintenance: 2500, type: "Apartment", bedrooms: 2, furnishing: "FURNISHED", amenities: ["Parking", "Lift", "Air conditioning", "Power backup", "Wi-Fi"] }),
    base(owner2, { title: "Family 3BHK in Garia", description: "Airy 3BHK near Garia metro. Ideal for families, with a park in the compound.", address: "Garia Station Road", locality: "Garia", latitude: 22.465, longitude: 88.386, rent: 16000, deposit: 48000, maintenance: 1200, type: "Apartment", bedrooms: 3, furnishing: "UNFURNISHED", amenities: ["Parking", "Lift", "Security", "Garden"] }),
    base(owner2, { title: "Cosy 2BHK in Dum Dum (awaiting approval)", description: "Newly listed 2BHK near Dum Dum metro station with good connectivity to the airport.", address: "Dum Dum Park", locality: "Dum Dum", latitude: 22.6228, longitude: 88.4244, rent: 14000, deposit: 28000, maintenance: 800, type: "Apartment", bedrooms: 2, furnishing: "SEMI_FURNISHED", amenities: ["Lift", "Security"], status: "PENDING" }),
    base(owner1, { title: "Riverside 1BHK in Howrah (rejected sample)", description: "Basic 1BHK near Howrah station. Photos and documents were incomplete in the first submission.", address: "Howrah Maidan", locality: "Howrah", latitude: 22.5958, longitude: 88.2636, rent: 8000, deposit: 16000, maintenance: 300, type: "Apartment", bedrooms: 1, furnishing: "UNFURNISHED", amenities: ["Water supply"], status: "REJECTED", adminNote: "Please add clear photos and ownership proof." }),
  ];
  const apts = [];
  for (const [i, a] of list.entries()) apts.push(await prisma.apartment.create({ data: { ...a, images: { create: pics(i + 1) } } }));

  await prisma.apartmentDocument.createMany({ data: [
    { apartmentId: apts[0].id, docType: "Ownership proof", url: "/uploads/sample-ownership.pdf", status: "VERIFIED", reviewedAt: new Date(), reviewNote: "Verified", reviewHistory: [{ status: "VERIFIED", note: "Verified", by: admin.name, at: new Date().toISOString() }] },
    { apartmentId: apts[2].id, docType: "Electricity bill", url: "/uploads/sample-bill.pdf", status: "PENDING" },
  ] });

  const mk = (tenant, apt, moveIn, months, status, extra = {}) => prisma.booking.create({ data: {
    tenantId: tenant.id, apartmentId: apt.id, moveInDate: day(moveIn), durationMonths: months, endDate: day(moveIn + months * 30),
    rent: apt.rent, deposit: apt.deposit, maintenance: apt.maintenance, totalAmount: apt.rent + apt.deposit + apt.maintenance, status, ...extra } });
  const b1 = await mk(t1, apts[0], 20, 6, "APPROVED");
  await mk(t2, apts[1], 15, 3, "PENDING");
  await mk(t1, apts[4], 30, 12, "REJECTED", { ownerNote: "Already committed to another tenant." });
  await prisma.payment.create({ data: { bookingId: b1.id, rentAmount: b1.rent, depositAmount: b1.deposit, maintenanceAmount: b1.maintenance, amount: b1.totalAmount, method: "UPI", status: "SUCCESS", transactionId: "TXNSEED0001", receiptNo: "RCPT-SEED-0001" } });
  await prisma.complaint.create({ data: { tenantId: t1.id, apartmentId: apts[0].id, bookingId: b1.id, category: "Maintenance", description: "The kitchen tap is leaking and needs a plumber.", status: "OPEN" } });
  await prisma.wishlist.createMany({ data: [{ tenantId: t1.id, apartmentId: apts[2].id }, { tenantId: t1.id, apartmentId: apts[4].id }] });
  await prisma.availability.create({ data: { apartmentId: apts[2].id, startDate: day(5), endDate: day(25), isAvailable: false, note: "Owner family visit" } });
  await prisma.notification.createMany({ data: [
    { userId: t1.id, type: "BOOKING_APPROVED", message: `Your booking #${b1.id} was approved.` },
    { userId: owner1.id, type: "BOOKING_REQUEST", message: "New booking request for Modern Studio in Park Street." },
    { userId: admin.id, type: "LISTING_SUBMITTED", message: "New listing awaiting approval: Cosy 2BHK in Dum Dum." },
  ] });
  console.log("Seed complete.\nAdmin  admin@smartstay.com / Admin@123\nOwner  owner1@smartstay.com / Owner@123\nTenant tenant1@smartstay.com / Tenant@123");
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
