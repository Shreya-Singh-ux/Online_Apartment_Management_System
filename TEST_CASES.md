# SmartStay test cases

"Automated" = in `backend/tests/api.test.js` (written, **not yet executed**; run `npm test`). "Manual" = check in the browser.

| # | Area | Case | Expected | Type |
|---|---|---|---|---|
| 1 | Registration | Valid tenant and owner | 201, token returned | Automated |
| 2 | Registration | Duplicate email | 409 | Automated |
| 3 | Registration | Empty name, bad email/phone, weak password, role ADMIN | 400 | Automated |
| 4 | Login | Correct credentials | 200 | Automated |
| 5 | Login | Wrong password | 401 | Automated |
| 6 | Login | Admin on normal login / non-admin on admin login | 403 | Automated |
| 7 | Admin access | No token / tenant / owner calling admin routes | 401 / 403 / 403 | Automated |
| 8 | Apartment creation | Tenant creates (403), rent too low (400), owner creates (201, PENDING) | as listed | Automated |
| 9 | Listing approval | Pending hidden from search and details; reject needs reason; approve makes it public | as listed | Automated |
| 10 | Search | Locality, furnishing, price range, availability filters | 1 match | Automated |
| 11 | Search | min > max price, invalid type | 400 | Automated |
| 12 | Search | No match (5 bedrooms in test locality) | Empty list + message | Automated |
| 13 | Search | Sort by rent ascending | Ordered | Automated |
| 14 | Details | Public details hide owner phone; unknown id | 200 / 404 | Automated |
| 15 | Wishlist | Add, duplicate (409), list, remove | as listed | Automated |
| 16 | Comparison | 3 ids OK; 4 ids and 1 id rejected | 200 / 400 / 400 | Automated |
| 17 | Booking | Owner books (403), past date (400), 0 months (400), valid (201) with total = rent+deposit+maintenance | as listed | Automated |
| 18 | Booking | Duplicate pending request | 409 | Automated |
| 19 | Approve/reject | Tenant cannot approve (403); owner approves; owner rejects | 200 | Automated |
| 20 | Conflicts | Approving an overlapping request; new overlapping request | 409 | Automated |
| 21 | Cancellation | Pending cancelled; second cancel 400; other tenant's booking 404; approved booking < 2 days before move-in rejected | as listed | Automated |
| 22 | Payment | Rejected booking, wrong amount, bad card number | 400 | Automated |
| 23 | Payment | Declined card (…0002) recorded as FAILED; valid UPI succeeds; second payment 409 | 402 / 201 / 409 | Automated |
| 24 | Payment calc | rent + deposit + maintenance = amount; transaction ID starts TXN | true | Automated |
| 25 | Receipt | Payer sees receipt (RCPT- number); another tenant gets 403 | 200 / 403 | Automated |
| 26 | Notifications | WELCOME, BOOKING_CONFIRMATION, BOOKING_APPROVED, PAYMENT_CONFIRMATION stored; read-all; admin send; unknown user 404 | as listed | Automated |
| 27 | Complaints | Valid (201); not-booked tenant (400); bad category (400); tenant responding (403); owner responds | as listed | Automated |
| 28 | Documents | Non-admin review 403; reject without note 400; review history has 2 entries; .txt upload 400 | as listed | Automated |
| 29 | Ownership | Other owner cannot delete/toggle (403); delete with bookings (409) | as listed | Automated |
| 30 | Suspension | Suspended user's token and login refused | 403 | Automated |
| 31 | Map | Marker popup shows title/rent and opens details; owner click sets coordinates | Works | Manual |
| 32 | Photo upload | Upload 7 photos / a 6 MB file / a .gif | Rejected with a message | Manual |
| 33 | Receipt print | "Print or save as PDF" shows only the receipt | Works | Manual |
| 34 | Role routing | Tenant opening /owner or /admin | Redirected to own dashboard | Manual |
| 35 | Concurrency | Two owners' browser tabs approve overlapping requests at the same moment | One succeeds, one gets 409 | Manual |
