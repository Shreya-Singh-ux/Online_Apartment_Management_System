# SmartStay – Online Apartment Booking and Management System

Academic mini-project. React (Vite) frontend, Node/Express REST API, PostgreSQL with Prisma ORM.
Roles: **Tenant**, **Property Owner**, **Administrator**, each with its own dashboard.

## Verification status (please read)
| Item | Status |
|---|---|
| Frontend `npm run build` (Vite) | Compiled successfully in the build environment |
| Backend JavaScript syntax (`node --check` on every file) | Passed |
| Backend against a real PostgreSQL database | **Not run.** The build environment could not download Prisma's engine or run PostgreSQL |
| Prisma schema validation / migration generation | **Not run** for the same reason, so no `migrations/` folder is included. Step 3 below creates it |
| Automated tests (`backend/tests/api.test.js`) | **Written but not executed.** Run them locally (step 6) and fix any failures you find |
| Browser walk-through of the UI | **Not done** |

Treat the first local run as the real test. Expect to fix a few small bugs.

## Requirements
Node.js 18+ (20 or 22 recommended), PostgreSQL 14+, npm.

## Setup
1. **Create the database**: `createdb smartstay` (or use pgAdmin).
2. **Backend config**
   ```bash
   cd backend
   cp .env.example .env      # edit DATABASE_URL and JWT_SECRET
   npm install
   ```
3. **Create tables (generates the migration)**
   ```bash
   npx prisma migrate dev --name init
   ```
4. **Load demo data**: `npm run seed`
5. **Start the API**: `npm run dev` → http://localhost:5000/api/health
6. **Run tests** (second terminal, API not required): `npm test`
   Tests create their own users and need the seed admin account. Use a separate test database if possible.
7. **Frontend**
   ```bash
   cd frontend
   cp .env.example .env
   npm install
   npm run dev               # http://localhost:5173
   ```

## Demo accounts (from the seed)
| Role | Email | Password |
|---|---|---|
| Admin (use /admin/login) | admin@smartstay.com | Admin@123 |
| Owner | owner1@smartstay.com / owner2@smartstay.com | Owner@123 |
| Tenant | tenant1@smartstay.com / tenant2@smartstay.com | Tenant@123 |

Seed photos come from picsum.photos (internet needed). Seed coordinates are approximate points in Kolkata. Owners choose real coordinates by clicking the map; nothing is geocoded or invented.

## Business rules
- **Listings**: new or edited listings are `PENDING`; only `APPROVED` ones appear in public search.
- **Booking**: end date = move-in + duration (months). Payable amount = first month's rent + security deposit + maintenance, shown separately.
- **No overlaps**: requests are rejected if they overlap an approved booking or an owner-blocked date range. Approval runs in a transaction that locks the apartment row (`SELECT ... FOR UPDATE`) so two approvals cannot overlap.
- **Cancellation**: pending bookings can always be cancelled; approved ones until 2 days before move-in. Paid bookings are marked `REFUNDED` (simulated).
- **Completed**: approved bookings whose end date has passed become `COMPLETED` when bookings are loaded.
- **Payments (simulated)**: card (Luhn-checked; `4111111111111111` succeeds, a card ending `0002` is declined), UPI id or net banking. Only the last 4 card digits are stored. No real gateway is connected.
- **Notifications**: always saved in the database. Email is sent only if `SMTP_*` variables are set. No SMS support.
- **No apartments found**: the API returns 200 with an empty list and a message (the UI shows an empty state).
- **Uploads**: JPG/PNG/WebP for photos, plus PDF for documents, 5 MB each, checked by MIME type and extension, saved with random names in `backend/uploads`.

## Requirement coverage
FR-01…FR-17 each have an API route and a UI screen. Where to look:
| FR | Backend | Frontend |
|---|---|---|
| 01 | `routes/auth.js` | `AuthPages.jsx` |
| 02, 17 | `GET /api/apartments` (filters, sort, lat/lng/radius) | `Apartments.jsx`, `Maps.jsx` |
| 03 | `GET /api/apartments/:id` | `ApartmentDetails.jsx` |
| 04, 06 | `routes/bookings.js` | `ApartmentDetails.jsx`, `TenantPages.jsx`, `OwnerPages.jsx` |
| 05 | `routes/payments.js` | `TenantPages.jsx`, `Shared.jsx` (receipt) |
| 07, 08 | `/auth/admin-login`, `routes/admin.js` | `AdminPages.jsx` |
| 09 | `lib/utils.js` (`notify`), `POST /admin/notifications` | `Shared.jsx`, `AdminPages.jsx` |
| 10, 13, 14, 16 | `routes/apartments.js` | `ApartmentForm.jsx`, `OwnerPages.jsx`, admin Listings/Verification |
| 11 | `routes/wishlist.js` | `TenantPages.jsx` |
| 12 | `GET /api/apartments/compare` | `Compare.jsx` |
| 15 | `routes/complaints.js` | `TenantPages.jsx`, `OwnerPages.jsx`, admin Complaints |

Ten database tables are defined in `backend/prisma/schema.prisma` (Users, Apartments, ApartmentImages, ApartmentDocuments, Bookings, Payments, Notifications, Wishlists, Complaints, Availability). Document review history is stored as JSON on the document row.

## Security
bcrypt password hashing, JWT (7 days), role checks middleware, ownership checks on apartments/bookings/complaints/receipts, zod input validation, helmet, CORS limited to `CLIENT_URL`, secrets only in `.env`. Not included: rate limiting, refresh tokens, virus scanning of uploads. Add these before any real deployment.

## Project structure
```
backend/   prisma/ (schema, seed)  src/ (app, routes, middleware, lib)  tests/  uploads/
frontend/  src/ (components, context, pages/{tenant,owner,admin})
```
See `TEST_CASES.md` for the test list.
