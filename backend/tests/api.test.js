// Integration tests: need PostgreSQL running, migrations applied and `npm run seed` executed.
// Run: npm test   (uses DATABASE_URL from .env; use a separate test database if you can)
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import { prisma } from "../src/lib/utils.js";

let server, base;
const rnd = Math.random().toString(36).slice(2, 8);
const ctx = {};
const iso = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + "/api" + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const aptBody = (o = {}) => ({ title: "Test apartment " + rnd, description: "A test apartment with enough description text.", address: "1 Test Road", locality: "TestLocality" + rnd, city: "Kolkata", latitude: 22.57, longitude: 88.36, rent: 15000, deposit: 30000, maintenance: 1000, type: "Apartment", bedrooms: 2, furnishing: "FURNISHED", amenities: ["Lift", "Parking"], ...o });

before(async () => {
  await new Promise((r) => (server = app.listen(0, r)));
  base = `http://localhost:${server.address().port}`;
});
after(async () => { server.close(); await prisma.$disconnect(); });

test("registration: tenant, owner, duplicate, invalid input", async () => {
  const t = await call("POST", "/auth/register", { body: { name: "Test Tenant", email: `t${rnd}@test.com`, phone: "9876543210", password: "Passw0rd!", role: "TENANT" } });
  assert.equal(t.status, 201); ctx.tenant = t.data.token; ctx.tenantEmail = `t${rnd}@test.com`;
  const o = await call("POST", "/auth/register", { body: { name: "Test Owner", email: `o${rnd}@test.com`, phone: "9876543211", password: "Passw0rd!", role: "OWNER" } });
  assert.equal(o.status, 201); ctx.owner = o.data.token;
  const dup = await call("POST", "/auth/register", { body: { name: "Test Tenant", email: `t${rnd}@test.com`, phone: "9876543210", password: "Passw0rd!", role: "TENANT" } });
  assert.equal(dup.status, 409);
  const bad = await call("POST", "/auth/register", { body: { name: "", email: "nope", phone: "1", password: "short", role: "ADMIN" } });
  assert.equal(bad.status, 400);
});

test("login: valid, wrong password, admin separation", async () => {
  assert.equal((await call("POST", "/auth/login", { body: { email: ctx.tenantEmail, password: "Passw0rd!" } })).status, 200);
  assert.equal((await call("POST", "/auth/login", { body: { email: ctx.tenantEmail, password: "wrong-pass1" } })).status, 401);
  assert.equal((await call("POST", "/auth/login", { body: { email: "admin@smartstay.com", password: "Admin@123" } })).status, 403);
  const a = await call("POST", "/auth/admin-login", { body: { email: "admin@smartstay.com", password: "Admin@123" } });
  assert.equal(a.status, 200); ctx.admin = a.data.token;
  assert.equal((await call("POST", "/auth/admin-login", { body: { email: ctx.tenantEmail, password: "Passw0rd!" } })).status, 403);
});

test("admin access restrictions", async () => {
  assert.equal((await call("GET", "/admin/stats")).status, 401);
  assert.equal((await call("GET", "/admin/stats", { token: ctx.tenant })).status, 403);
  assert.equal((await call("GET", "/admin/users", { token: ctx.owner })).status, 403);
  assert.equal((await call("GET", "/admin/stats", { token: ctx.admin })).status, 200);
});

test("apartment creation, approval workflow and search visibility", async () => {
  assert.equal((await call("POST", "/apartments", { token: ctx.tenant, body: aptBody() })).status, 403);
  assert.equal((await call("POST", "/apartments", { token: ctx.owner, body: aptBody({ rent: 10 }) })).status, 400);
  const c = await call("POST", "/apartments", { token: ctx.owner, body: aptBody() });
  assert.equal(c.status, 201); ctx.apt = c.data.apartment.id;
  assert.equal(c.data.apartment.status, "PENDING");
  let s = await call("GET", `/apartments?locality=TestLocality${rnd}`);
  assert.equal(s.data.count, 0); // pending listings are not public
  assert.equal((await call("GET", `/apartments/${ctx.apt}`)).status, 404);
  assert.equal((await call("PATCH", `/apartments/${ctx.apt}/review`, { token: ctx.owner, body: { status: "APPROVED" } })).status, 404); // wrong path, not an owner action
  assert.equal((await call("PATCH", `/admin/apartments/${ctx.apt}/review`, { token: ctx.admin, body: { status: "REJECTED" } })).status, 400); // reason required
  assert.equal((await call("PATCH", `/admin/apartments/${ctx.apt}/review`, { token: ctx.admin, body: { status: "APPROVED" } })).status, 200);
  s = await call("GET", `/apartments?locality=TestLocality${rnd}`);
  assert.equal(s.data.count, 1);
});

test("search filters, sorting, invalid criteria, details", async () => {
  assert.equal((await call("GET", "/apartments?minPrice=50000&maxPrice=1000")).status, 400);
  assert.equal((await call("GET", "/apartments?type=Castle")).status, 400);
  const none = await call("GET", `/apartments?locality=TestLocality${rnd}&bedrooms=5`);
  assert.equal(none.data.count, 0); assert.ok(none.data.message);
  const f = await call("GET", `/apartments?locality=TestLocality${rnd}&furnishing=FURNISHED&minPrice=10000&maxPrice=20000&available=true`);
  assert.equal(f.data.count, 1);
  const sorted = await call("GET", "/apartments?sort=rent_asc");
  const rents = sorted.data.apartments.map((a) => a.rent);
  assert.deepEqual(rents, [...rents].sort((a, b) => a - b));
  const d = await call("GET", `/apartments/${ctx.apt}`);
  assert.equal(d.status, 200); assert.equal(d.data.apartment.owner.phone, undefined); // contact hidden from anonymous
  assert.equal((await call("GET", "/apartments/99999999")).status, 404);
});

test("wishlist and comparison", async () => {
  assert.equal((await call("POST", `/wishlist/${ctx.apt}`, { token: ctx.tenant })).status, 201);
  assert.equal((await call("POST", `/wishlist/${ctx.apt}`, { token: ctx.tenant })).status, 409);
  assert.equal((await call("GET", "/wishlist", { token: ctx.tenant })).data.items.length, 1);
  assert.equal((await call("DELETE", `/wishlist/${ctx.apt}`, { token: ctx.tenant })).status, 200);
  const all = (await call("GET", "/apartments")).data.apartments.map((a) => a.id);
  assert.equal((await call("GET", `/apartments/compare?ids=${all.slice(0, 3).join(",")}`)).status, 200);
  assert.equal((await call("GET", `/apartments/compare?ids=${all.slice(0, 4).join(",")}`)).status, 400);
  assert.equal((await call("GET", `/apartments/compare?ids=${all[0]}`)).status, 400);
});

test("booking request, validation, overlap prevention, approve/reject, cancel", async () => {
  const body = { apartmentId: ctx.apt, moveInDate: iso(10), durationMonths: 3 };
  assert.equal((await call("POST", "/bookings", { token: ctx.owner, body })).status, 403);
  assert.equal((await call("POST", "/bookings", { token: ctx.tenant, body: { ...body, moveInDate: iso(-3) } })).status, 400);
  assert.equal((await call("POST", "/bookings", { token: ctx.tenant, body: { ...body, durationMonths: 0 } })).status, 400);
  const b = await call("POST", "/bookings", { token: ctx.tenant, body });
  assert.equal(b.status, 201); assert.ok(b.data.bookingId); ctx.booking = b.data.bookingId;
  assert.equal(b.data.booking.totalAmount, 15000 + 30000 + 1000);
  assert.equal((await call("POST", "/bookings", { token: ctx.tenant, body })).status, 409); // duplicate pending

  // second tenant requests the same dates
  const t2 = await call("POST", "/auth/register", { body: { name: "Tenant Two", email: `t2${rnd}@test.com`, phone: "9876543212", password: "Passw0rd!", role: "TENANT" } });
  ctx.tenant2 = t2.data.token;
  const b2 = await call("POST", "/bookings", { token: ctx.tenant2, body: { ...body, moveInDate: iso(20) } });
  assert.equal(b2.status, 201);

  assert.equal((await call("PATCH", `/bookings/${ctx.booking}/status`, { token: ctx.tenant, body: { status: "APPROVED" } })).status, 403);
  assert.equal((await call("PATCH", `/bookings/${ctx.booking}/status`, { token: ctx.owner, body: { status: "APPROVED" } })).status, 200);
  // overlapping approval must fail
  assert.equal((await call("PATCH", `/bookings/${b2.data.bookingId}/status`, { token: ctx.owner, body: { status: "APPROVED" } })).status, 409);
  // new overlapping request must fail too
  assert.equal((await call("POST", "/bookings", { token: ctx.tenant2, body: { ...body, moveInDate: iso(30) } })).status, 409);
  assert.equal((await call("PATCH", `/bookings/${b2.data.bookingId}/status`, { token: ctx.owner, body: { status: "REJECTED", note: "Dates clash" } })).status, 200);
  const mine = await call("GET", "/bookings/mine", { token: ctx.tenant2 });
  assert.equal(mine.data.bookings[0].status, "REJECTED");
  ctx.b2 = b2.data.bookingId;
});

test("payment: amount breakdown, validation, failure, success, receipt, history", async () => {
  const amount = 15000 + 30000 + 1000;
  assert.equal((await call("POST", "/payments", { token: ctx.tenant2, body: { bookingId: ctx.b2, amount, method: "UPI", upiId: "a@bank" } })).status, 400); // rejected booking
  assert.equal((await call("POST", "/payments", { token: ctx.tenant, body: { bookingId: ctx.booking, amount: 1, method: "UPI", upiId: "a@bank" } })).status, 400); // wrong amount
  assert.equal((await call("POST", "/payments", { token: ctx.tenant, body: { bookingId: ctx.booking, amount, method: "CARD", cardNumber: "1234", expiry: "12/40", cvv: "123" } })).status, 400);
  const fail = await call("POST", "/payments", { token: ctx.tenant, body: { bookingId: ctx.booking, amount, method: "CARD", cardNumber: "4000000000000002", expiry: "12/40", cvv: "123" } });
  assert.equal(fail.status, 402);
  const ok = await call("POST", "/payments", { token: ctx.tenant, body: { bookingId: ctx.booking, amount, method: "UPI", upiId: "tenant@okbank" } });
  assert.equal(ok.status, 201);
  const p = ok.data.payment;
  assert.equal(p.rentAmount + p.depositAmount + p.maintenanceAmount, p.amount);
  assert.match(p.transactionId, /^TXN/); ctx.payment = p.id;
  assert.equal((await call("POST", "/payments", { token: ctx.tenant, body: { bookingId: ctx.booking, amount, method: "UPI", upiId: "tenant@okbank" } })).status, 409); // already paid
  const r = await call("GET", `/payments/${ctx.payment}/receipt`, { token: ctx.tenant });
  assert.equal(r.status, 200); assert.match(r.data.receipt.receiptNo, /^RCPT-/);
  assert.equal((await call("GET", `/payments/${ctx.payment}/receipt`, { token: ctx.tenant2 })).status, 403);
  assert.equal((await call("GET", "/payments/mine", { token: ctx.tenant })).data.payments.length, 2); // failed + success
});

test("notifications are delivered and can be marked read", async () => {
  const n = await call("GET", "/notifications", { token: ctx.tenant });
  const types = n.data.notifications.map((x) => x.type);
  for (const t of ["WELCOME", "BOOKING_CONFIRMATION", "BOOKING_APPROVED", "PAYMENT_CONFIRMATION"]) assert.ok(types.includes(t), t);
  assert.equal((await call("PATCH", "/notifications/read-all", { token: ctx.tenant })).status, 200);
  assert.equal((await call("GET", "/notifications", { token: ctx.tenant })).data.unread, 0);
  const me = await call("GET", "/auth/me", { token: ctx.tenant });
  assert.equal((await call("POST", "/admin/notifications", { token: ctx.admin, body: { userId: me.data.user.id, type: "GENERAL", message: "Hello from admin" } })).status, 201);
  assert.equal((await call("POST", "/admin/notifications", { token: ctx.admin, body: { userId: 99999999, message: "Hi" } })).status, 404);
});

test("complaints: only for booked apartments; owner responds", async () => {
  const c = await call("POST", "/complaints", { token: ctx.tenant, body: { bookingId: ctx.booking, category: "Maintenance", description: "The ceiling fan in the bedroom is broken." } });
  assert.equal(c.status, 201);
  assert.equal((await call("POST", "/complaints", { token: ctx.tenant2, body: { bookingId: ctx.b2, category: "Noise", description: "Not allowed because rejected." } })).status, 400);
  assert.equal((await call("POST", "/complaints", { token: ctx.tenant, body: { bookingId: ctx.booking, category: "Nope", description: "Invalid category here." } })).status, 400);
  assert.equal((await call("PATCH", `/complaints/${c.data.complaint.id}/respond`, { token: ctx.tenant, body: { response: "x y z", status: "RESOLVED" } })).status, 403);
  const r = await call("PATCH", `/complaints/${c.data.complaint.id}/respond`, { token: ctx.owner, body: { response: "Technician visiting tomorrow", status: "IN_PROGRESS" } });
  assert.equal(r.data.complaint.status, "IN_PROGRESS");
});

test("cancellation: allowed, then not possible twice; expired window rejected", async () => {
  const soon = await call("POST", "/bookings", { token: ctx.tenant2, body: { apartmentId: ctx.apt, moveInDate: iso(200), durationMonths: 1 } });
  assert.equal(soon.status, 201);
  const cancel = await call("PATCH", `/bookings/${soon.data.bookingId}/cancel`, { token: ctx.tenant2, body: { reason: "Plans changed" } });
  assert.equal(cancel.status, 200);
  assert.equal((await call("PATCH", `/bookings/${soon.data.bookingId}/cancel`, { token: ctx.tenant2, body: {} })).status, 400);
  assert.equal((await call("PATCH", `/bookings/${ctx.booking}/cancel`, { token: ctx.tenant2, body: {} })).status, 404); // not their booking
  // Move the approved booking to tomorrow in the DB to simulate an expired cancellation window
  await prisma.booking.update({ where: { id: ctx.booking }, data: { moveInDate: new Date(Date.now() + 86400000) } });
  const late = await call("PATCH", `/bookings/${ctx.booking}/cancel`, { token: ctx.tenant, body: {} });
  assert.equal(late.status, 400); assert.match(late.data.message, /Cancellation period expired/);
});

test("document upload validation and admin verification history", async () => {
  const doc = await prisma.apartmentDocument.create({ data: { apartmentId: ctx.apt, docType: "Ownership proof", url: "/uploads/x.pdf" } });
  assert.equal((await call("PATCH", `/admin/documents/${doc.id}/review`, { token: ctx.owner, body: { status: "VERIFIED" } })).status, 403);
  assert.equal((await call("PATCH", `/admin/documents/${doc.id}/review`, { token: ctx.admin, body: { status: "REJECTED" } })).status, 400);
  await call("PATCH", `/admin/documents/${doc.id}/review`, { token: ctx.admin, body: { status: "REJECTED", note: "Blurry scan" } });
  const v = await call("PATCH", `/admin/documents/${doc.id}/review`, { token: ctx.admin, body: { status: "VERIFIED" } });
  assert.equal(v.data.document.reviewHistory.length, 2);
  // multipart upload with a disallowed file type
  const fd = new FormData(); fd.append("docType", "Bill"); fd.append("documents", new Blob(["hi"], { type: "text/plain" }), "x.txt");
  const bad = await fetch(`${base}/api/apartments/${ctx.apt}/documents`, { method: "POST", headers: { Authorization: `Bearer ${ctx.owner}` }, body: fd });
  assert.equal(bad.status, 400);
});

test("owner cannot modify another owner's apartment; suspended users are blocked", async () => {
  const o2 = await call("POST", "/auth/register", { body: { name: "Other Owner", email: `o2${rnd}@test.com`, phone: "9876543213", password: "Passw0rd!", role: "OWNER" } });
  assert.equal((await call("DELETE", `/apartments/${ctx.apt}`, { token: o2.data.token })).status, 403);
  assert.equal((await call("PATCH", `/apartments/${ctx.apt}/availability`, { token: o2.data.token, body: { isAvailable: false } })).status, 403);
  assert.equal((await call("DELETE", `/apartments/${ctx.apt}`, { token: ctx.owner })).status, 409); // has bookings
  await call("PATCH", `/admin/users/${o2.data.user.id}/suspend`, { token: ctx.admin, body: { suspended: true } });
  assert.equal((await call("GET", "/auth/me", { token: o2.data.token })).status, 403);
  assert.equal((await call("POST", "/auth/login", { body: { email: `o2${rnd}@test.com`, password: "Passw0rd!" } })).status, 403);
});
