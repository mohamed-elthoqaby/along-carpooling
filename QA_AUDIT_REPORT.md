# Along Carpooling — Live End-to-End QA Audit Report

- **Target Deployment:** `https://along-carpooling.vercel.app/`
- **Audit Date:** December 4, 2026 (`2026-12-04T20:36+02:00` – `21:18+02:00`)
- **Execution Method:** Real Chromium browser automation (Desktop `1280×800` & Mobile `390×844`), live same-origin HTTP/API verification against production Vercel + Supabase PostgreSQL, local `npx vitest run` execution, and read-only source inspection for root-cause analysis.
- **Live QA Test Accounts & Entities Created:**
  - **Driver:** `qa.driver.202612042036@example.com` (`ID: 02aea1ae-5e8f-467f-8b88-cd50aa2bc93f`, password `TestPass123!`)
  - **Passenger 1:** `qa.passenger.202612042036@example.com` (`ID: 8eb0a3a7-52b6-4c14-9550-33a67fd53be7`, password `TestPass123!`)
  - **Passenger 2:** `qa.passenger2.202612042036@example.com` (`ID: a67510ed-37da-4765-bbc9-2868b79c9e64`, password `TestPass123!`)
  - **Admin Verification:** Seeded `admin@along.com` (tested moderation strictly against QA dummy accounts/rides; all seeded data left intact)
  - **QA Vehicle & Rides:** Vehicle `cmx9c1atd0001ic08qr97cf3h` (`QA 2026`); Ride A `cmx9c33ed0003ic08wsefxck9` (completed & reviewed); Ride B `cmx9c59h80005ic08nrvpp3eb` (manual approval & 0-seat `409` verified); Ride C `cmx9c6bps0007ic088pkytokz` (reject & admin delete verified)

---

## 1. Executive Summary

### Overall Readiness Score: **11 / 16 Core Flows Strictly Passing** (`5 PARTIAL`, `0 Hard Backend FAILs`)

For a **university project defense/submission in 2 days**, the backend architecture, database transactions (`SELECT ... FOR UPDATE` row locking), Uber H3 spatial indexing, MapLibre vector tile rendering, authentication/RBAC, standby promotion queue, and admin console are **genuinely working in production** with zero `500 Internal Server Error` responses across the entire live audit.

However, **5 frontend/state integration bugs** will noticeably trip up a live demo if not addressed:
1. **Publish Wizard Instant-Booking Override:** Unchecking *"Enable Instant Booking"* on Step 3 shows *"Instant Booking: No"* on Step 7 Review, yet silently publishes the ride with `instantBooking: true` because Step 6 Amenities still defaults to `["AC", "Instant booking"]`.
2. **Smart Luggage Fit Check `400` & Stale UI State:** Editing the *Seats Needed* input sends `seatsRequested: 0` (`HTTP 400 {"error":"Invalid luggage size"}`), rapid clicks show out-of-order results from uncancelled `fetch` calls, and `EXCEEDS_TRUNK` is never enforced when booking.
3. **Chat (`/chat`) Stuck Loading / Blank Thread Pane:** Navigating directly to `/chat` after login frequently hangs on `"Loading messages..."` (missing `try/finally` on `setLoading(false)`) or renders a blank right-hand thread pane when `?roomId=` does not match the current user's room list.
4. **Post-Login Auth Hydration Flash & Driver Default Tab:** `AppShell` briefly flashes `"Sign In / Join"` during route transitions, and `/rides` always opens on the `"Booked"` tab even for `DRIVER` accounts who just published a ride.
5. **Ride Details (`/rides/[id]`) Map Loading Overlap & Post-Review Refresh:** `"Driver Reviews"` briefly overlaps the Driver card while `"Loading Along Map..."` is mounted, and submitting a review leaves the `"Rate This Trip"` form visible while `loadRide()` refetches asynchronously without `await`.

Fixing the **Top 4 Critical Blockers** + applying the **Safe Cut List** below is estimated at **30–45 minutes total** and will bring the live demo to **16 / 16 rock-solid**.

---

## 2. Core Features Status Table

| Module | Flow Tested | Status | Exact Observed Error / HTTP Code |
| :--- | :--- | :---: | :--- |
| **1. Public & Map (`/`)** | Home page load & console/500 check | `PASS` | `GET /` → `200 OK`; `GET /api/saved-searches` → `200 OK`. Unauthenticated `GET /api/auth/me` returns expected `401 {"user":null}` (logs browser network 401 warning, `0` uncaught JS/500 errors). |
| **1. Public & Map (`/`)** | MapLibre GL vector tiles rendering | `PASS` | `<canvas>` (`828×800`) rendered `https://tiles.openfreemap.org/styles/bright`, `/planet`, sprites, and Noto Sans glyphs (`200 OK`). Map worker served via Service Worker (`status: 0`). No blank screen or API key errors. |
| **1. Public & Map (`/`)** | Nearby H3 spatial search (`GET /api/rides/nearby`) | `PASS` | Auto load `GET /api/rides/nearby?minHour=0&maxHour=23&includeFull=true&sort=earliest` → `200 OK` (4 seeded rides). Spatial query `GET /api/rides/nearby?lat=30.5877&lng=31.5020&k=2` → `200 OK` with valid res-7 `originH3Index` (`873e60522ffffff`, `873e60535ffffff`). |
| **1. Public & Map (`/`)** | Desktop (`1280×800`) & Mobile (`390×844`) layouts | `PARTIAL` | Desktop 3-zone workspace and Mobile bottom sheet + FilterSheet work interactively without freezing. **Mobile UI issues:** (1) Zagazig price pills (`95 EGP`, `75 EGP`) overlap on map; (2) horizontal city chip strip & vertical list show raw scrollbars; (3) first ride card is partially clipped in collapsed snap (`translate3d(0, 56dvh, 0)`). |
| **2. Authentication** | Register dummy **Driver** (`POST /api/auth/register` + `/api/auth/me`) | `PASS` | `POST /api/auth/register` → `201 Created` (`role: "DRIVER"`, `supabaseAuth: true`), `HttpOnly` `along_token` + Supabase cookies set, redirected to `/profile`. `GET /api/auth/me` → `200 OK`. |
| **2. Authentication** | Register dummy **Passenger** (`POST /api/auth/register` + `/api/auth/me`) | `PASS` | `POST /api/auth/register` → `201 Created` (`role: "PASSENGER"`, `supabaseAuth: true`), `HttpOnly` cookies set, redirected to `/`. `GET /api/auth/me` → `200 OK`. |
| **2. Authentication** | Login valid accounts + invalid password (`POST /api/auth/login`) | `PARTIAL` | Invalid password → `401 Unauthorized` `{"error":"Invalid email or password"}` + red UI banner. Valid Driver & Passenger logins → `200 OK` + redirect to `/rides`. **UI/Hydration issue:** Sidebar briefly flashes `"Sign In / Join"` on route change, and `router.push` + `router.refresh()` race after login can trigger an initial `401` fetch before settling; `/login` & `/register` inputs also lack `htmlFor`/`id` bindings. |
| **2. Authentication** | Logout session cleanup (`POST /api/auth/logout`) | `PASS` | `POST /api/auth/logout` → `200 OK` `{"message":"Logged out"}`, clears `along_token` (`maxAge: 0`) and signs out Supabase session, redirects to `/login`. Subsequent `GET /api/auth/me` → `401 {"user":null}`. |
| **3. Driver Flow** | Register a vehicle (`POST /api/vehicles`) | `PASS` | `POST /api/vehicles` → `201 Created` (`Toyota Corolla`, plate `QA 2026`, `maxPassengerSeats: 4`, `maxLuggageUnits: 6`). Immediately listed under `My Vehicles (1)`. |
| **3. Driver Flow** | Publish ride Zagazig → Cairo (`POST /api/rides`) & H3 verification | `PARTIAL` | `POST /api/rides` → `201 Created` (`originH3Index: "873e60522ffffff"`, confirmed on `GET /api/rides/nearby?lat=30.5877&lng=31.5020` → `200 OK`). **Bug:** Unchecking *"Enable Instant Booking"* in Step 3 shows *"Instant Booking: No"* on Step 7 Review, but saves `instantBooking: true` unless *"Instant booking"* is also unchecked in Step 6 Amenities. |
| **3. Driver Flow** | View incoming requests, Approve, Reject, and mark `COMPLETED` | `PASS` | Approve `PATCH /api/bookings/[id]` → `200 OK` (`status: "CONFIRMED"`, `availableSeats: 1 → 0`). Reject `PATCH /api/bookings/[id]` → `200 OK` (`status: "REJECTED"`, seats unchanged). Complete `PATCH /api/rides/[id]` → `200 OK` (`status: "COMPLETED"`). *(Note: `/rides` defaults to `Booked` tab even for Drivers, and future rides have no departure-time guard before marking `COMPLETED`.)* |
| **4. Passenger Flow** | Search rides by city/date & open Ride Details (`/rides/[id]`) | `PARTIAL` | `GET /api/rides/nearby?origin=Zagazig&dest=Cairo&date=2026-12-05...` → `200 OK` (returned all 3 QA rides); `GET /api/rides/[id]` → `200 OK`. **UI Break:** On `/rides/[id]`, while `"Loading Along Map..."` fallback is visible, `"Driver Reviews (0)"` overlaps the Driver info card until MapLibre finishes mounting. |
| **4. Passenger Flow** | Book a seat & verify `availableSeats` decrement (`POST /api/bookings`) | `PASS` | Instant ride: `POST /api/bookings` → `201 Created` (`CONFIRMED`, `SIMULATED_PAID`), `availableSeats` decremented `1 → 0` atomically. Manual-approval ride: `POST /api/bookings` → `201 Created` (`PENDING`), decremented `1 → 0` upon Driver approval. |
| **4. Passenger Flow** | Book when `availableSeats === 0` (blocked + Standby behavior) | `PASS` | UI hides regular book button when `availableSeats <= 0` and displays `"Full • 0 on Standby"` + `"Join Standby Queue (Free Backup)"`. Submitting `POST /api/bookings` against a 0-seat ride returns `409 Conflict` `{"error":"Not enough available seats"}` and renders a clean red alert. |
| **4. Passenger Flow** | Cancel booking & verify seat restoration (`PATCH /api/bookings/[id]`) | `PASS` | `PATCH /api/bookings/[id]` → `200 OK` (`status: "CANCELLED"`, `paymentStatus: "REFUNDED"`). Confirmed `availableSeats` restored `0 → 1` and `usedLuggageUnits` reset `1 → 0`. |
| **4. Passenger Flow** | Submit Review (1–5★ + tags + comment) on `COMPLETED` ride | `PARTIAL` | `POST /api/reviews` → `201 Created` (`rating: 5`, `tags: ["Punctual","Clean Car"]`, comment saved). **UI Bug:** `loadRide()` is called without `await` so `Driver Reviews (0)` lags behind the green success message, and the `"Rate This Trip"` form stays visible after submitting (re-submitting hits `409 "You have already reviewed this trip"`). |

---

## 3. Non-Essential Features Status Table

| Module | Flow Tested | Status | Exact Observed Error / HTTP Code | Recommendation |
| :--- | :--- | :---: | :--- | :---: |
| **1-to-1 Chat (`/chat`)** | Send & receive real messages between Passenger 1 & Driver | `PARTIAL` | `GET /api/chats` → `200 OK`; `GET /api/chats/[roomId]/messages` → `200 OK` (3s polling); `POST .../messages` → `201 Created` (verified two-way delivery). **UI Bug:** Direct navigation to `/chat` post-login frequently hangs on `"Loading messages..."` (no `try/finally` around `setLoading(false)`), and a stale `?roomId=` leaves the right-hand thread pane blank (`"Select a conversation"`). | `QUICK FIX` |
| **Standby Promotion Flow** | Join Standby on full ride → Passenger 1 cancels → Passenger 2 claims seat | `PASS` | `POST /api/standby` → `201 Created` (`WAITING`). Cancelling confirmed seat (`PATCH /api/bookings/[id]` → `200 OK`) auto-returned `promotedStandby` (`OFFERED`, 30m expiry). Clicking *"Claim Seat Now"* (`PATCH /api/standby/[id]` → `200 OK`) created `CONFIRMED` booking (`PROMOTED`) and decremented `availableSeats` `1 → 0`. | `KEEP AS-IS` |
| **Smart Luggage Fit Check** | Select bag tiers & change seat count on Ride Details | `FAIL` | `POST /api/rides/[id]/luggage-check`: (1) Clearing/typing in *Seats Needed* sends `seatsRequested: 0` → `400 Bad Request` `{"error":"Invalid luggage size"}`; (2) Uncancelled `useEffect` `fetch` calls display stale/previous bag evaluations during clicks; (3) `luggage-check` multiplies `units × seatsRequested` while `requestBooking` stores flat `units`; (4) `EXCEEDS_TRUNK` is never enforced by UI button or `POST /api/bookings`. | `QUICK FIX` |
| **KYC Verification** | Driver & Passenger ID submission + Admin KYC approval | `PASS` | `POST /api/profile/kyc` → `200 OK` (`kycStatus: "PENDING"`). Admin `PATCH /api/admin/users/[id]` → `200 OK` (`kycStatus: "VERIFIED"`), immediately displaying blue `Verified` badge across app. | `KEEP AS-IS` |
| **Profile Overview (`/profile`)** | Stats, `"AI Overview"` summary & Vehicle form visibility | `PARTIAL` | `GET /api/auth/me` → `200 OK`. **Bugs:** (1) `"AI Overview"` renders redundant text `"QA has completed 1 trip with 1 completed carpool trip."` when `completedRides >= 1` and `averageRating === null`; (2) `"Register a Vehicle"` form renders on `PASSENGER` profiles. | `SAFE TO REMOVE` |
| **Admin Panel (`/admin`)** | RBAC guard, Overview Stats, Ban/Unban user, Approve KYC, Delete ride | `PASS` | Anonymous → `401` (redirects `/login`); `PASSENGER` → `403` (`"Access Denied: Admin role required."`); `ADMIN` → `GET /api/admin/{stats,users,rides}` (`200 OK`), Ban/Unban `PATCH /api/admin/users/[id]` (`200 OK`, banned users blocked with `403` on login & `401` on `getCurrentUser`), Delete Ride `DELETE /api/admin/rides/[id]` (`200 OK`, no confirmation dialog). | `KEEP AS-IS` |
| **Automated Test Suite** | Local `npx vitest run` execution | `PASS` | Exit code `0` — `6 passed (6)` files, `25 passed (25)` tests in `1.65s` (`auth`, `h3`, `luggage`, `ride.service`, `booking.service`, `review.service`). Minor Vite warning on ESM syntax in `vitest.config.ts:1:1`. | `KEEP AS-IS` |

---

## 4. Critical Blockers to Fix Immediately (Ranked for Demo Readiness)

Only the bugs below can embarrass a live university grading demo; each has been traced to its exact root cause in the repository:

### Priority 1 — Publish Wizard Silently Overrides `instantBooking = false`
- **Symptom:** Driver unchecks *"Enable Instant Booking"* on Step 3 and confirms *"Instant Booking: No"* on Step 7, but the published ride still allows instant confirmed bookings (`instantBooking: true`).
- **Root Cause:**
  - `src/app/publish/page.tsx` (lines `56` & `73`): Maintains two independent states — `instantBooking` (`true`) on Step 3 and `amenities` (`["AC", "Instant booking"]`) on Step 6. Toggling Step 3 does not remove `"Instant booking"` from `amenities`.
  - `src/services/ride.service.ts` (lines `96–97`): Computes `const instantBooking = Boolean(data.instantBooking) || amenities.includes("Instant booking");`, overriding `data.instantBooking === false`.
- **Exact Fix (<5 min):** Remove `"Instant booking"` from selectable `ALL_AMENITIES` / default `amenities` in `src/app/publish/page.tsx` (syncing the tag strictly from the `instantBooking` boolean), and change `src/services/ride.service.ts#L96-L97` to `const instantBooking = data.instantBooking ?? amenities.includes("Instant booking");`.

### Priority 2 — Smart Luggage Fit Check `HTTP 400`, Stale Async State & Unenforced Trunk Limit
- **Symptom:** Editing *Seats Needed* triggers `POST /api/rides/[id]/luggage-check` → `400 {"error":"Invalid luggage size"}`, clicking luggage tiers displays lagged/previous evaluations, and `EXCEEDS_TRUNK` still lets passengers click *Instant Book*.
- **Root Cause:**
  - `src/app/rides/[id]/page.tsx` (lines `118–130`, `409–410`) & `src/components/map/RideDetailPanel.tsx` (lines `106–118`, `337–338`): `onChange={(e) => setSeatsRequested(Number(e.target.value))}` turns an empty input into `0`, failing `z.number().int().positive()` in `src/app/api/rides/[id]/luggage-check/route.ts` (lines `13`, `24–28`), which hardcodes `"Invalid luggage size"` for *any* Zod validation failure. Additionally, firing uncancelled `fetch` requests on every click causes race conditions when `evaluateLuggageFit()` (`src/lib/luggage.ts`) can already run **synchronously on the client** using `ride.usedLuggageUnits` and `ride.maxLuggageUnits`.
  - `src/services/booking.service.ts` (lines `138–148`): Never checks trunk capacity before creating a booking, and stores `getLuggageUnits(luggageSize)` without multiplying by `seatsRequested` (inconsistent with `luggage-check/route.ts#L50-L51`).
- **Exact Fix (<10 min):** Compute `evaluateLuggageFit` synchronously via `useMemo` in `RideDetailsPage` and `RideDetailPanel` (eliminating network lag and `400` errors completely), clamp `seatsRequested` with `Math.max(1, Number(e.target.value) || 1)`, and disable the Book button / reject in `requestBooking` when `status === "EXCEEDS_TRUNK"`.

### Priority 3 — `/chat` Hanging on `"Loading messages..."` & Blank Active Thread
- **Symptom:** Opening `/chat` right after login can hang permanently on `"Loading messages..."` until manual page refresh, or show `"Select a conversation"` on the right while conversations are listed on the left.
- **Root Cause:**
  - `src/app/chat/page.tsx` (lines `41–58`): `loadRooms()` has no `try / catch / finally { setLoading(false) }`. If `/api/auth/me` or `/api/chats` aborts during post-login `router.push` + `router.refresh()`, `loading` stays `true` forever.
  - `src/app/chat/page.tsx` (lines `36`, `55`, `94`): `setActiveRoomId((prev) => prev ?? list[0]?.id ?? null)` retains a stale `prev` (`initialRoomId`) even when `list.some((r) => r.id === prev)` is `false`, so `rooms.find((r) => r.id === activeRoomId)` evaluates to `undefined`.
- **Exact Fix (<5 min):** Wrap `loadRooms()` in `try { ... } finally { setLoading(false); }` and update room selection to `setActiveRoomId((prev) => (prev && list.some((r) => r.id === prev) ? prev : list[0]?.id ?? null))`.

### Priority 4 — Ride Details Map Placeholder Overlap, Post-Review Form State & Driver Tab Default
- **Symptom:**
  1. On `/rides/[id]`, `"Driver Reviews (0)"` overlaps the Driver info card while `"Loading Along Map..."` is shown.
  2. Submitting a review leaves `"Rate This Trip"` open and updates review count asynchronously after the success message.
  3. Logging in or publishing as a `DRIVER` lands on `/rides` showing `"No bookings in this category"` (`Booked` tab) instead of `Published`.
- **Root Cause:**
  - `src/components/map/AlongMap.tsx` (line `16`): Dynamic loading skeleton uses `h-full min-h-[280px]` instead of matching `props.heightClass` (`h-80`), causing grid height mismatch inside `src/app/rides/[id]/page.tsx#L299`.
  - `src/app/rides/[id]/page.tsx` (lines `228–231`, `510`): `loadRide()` is not `await`ed inside `handleReview`, and the review `<form>` does not hide once `reviewMsg` is set or if the current user already appears in `ride.reviews`.
  - `src/app/dashboard/page.tsx` (lines `69`, `81–101`): Hardcodes initial `mode` to `"BOOKED"` instead of defaulting `DRIVER` accounts (when `bookings.length === 0 && published.length > 0` or `user.role === "DRIVER"`) to `"PUBLISHED"`.

---

## 5. Safe Cut List (<15 Minutes to Guarantee a Clean Demo)

If time is tight before submission, the following non-essential UI blocks/buttons are half-working, redundant, or visually noisy and can be cleanly hidden/removed in **under 15 minutes** with zero database or API breakage:

1. **Remove the `"AI Overview"` Card on `/profile` (`SAFE TO REMOVE` — 1 min)**
   - **Where:** `src/app/profile/page.tsx` (lines `210–219`).
   - **Why:** Not real AI — `computeProfileOverview()` in `src/lib/overview.ts` (lines `23–44`) is a string template that currently generates broken duplicate grammar (`"QA has completed 1 trip with 1 completed carpool trip."`) whenever a user has completed rides without reviews. Removing the 10-line card makes `/profile` cleaner and avoids tough examiner questions about "fake AI".
2. **Hide `"My Vehicles & Trunk Specs"` Form for `PASSENGER` Accounts (`SAFE TO REMOVE` — 1 min)**
   - **Where:** `src/app/profile/page.tsx` (lines `289–407`).
   - **Why:** Wrap this card in `{user.role !== "PASSENGER" && (...)}` so passengers are not prompted to register a car immediately after signing up.
3. **Remove Duplicate `"Instant booking"` Checkbox from Step 6 Amenities (`SAFE TO REMOVE` — 2 min)**
   - **Where:** `src/components/ui/FilterSheet.tsx` (`ALL_AMENITIES`) or filter it out in `src/app/publish/page.tsx` (lines `73`, `566`).
   - **Why:** Step 3 already has a dedicated *"Enable Instant Booking"* toggle card; removing the duplicate checkbox in Step 6 immediately eliminates the state mismatch bug during ride publishing.
4. **Remove Secondary `"Or Join Standby Queue (No Charge)"` Button on Non-Full Rides (`SAFE TO REMOVE` — 2 min)**
   - **Where:** `src/app/rides/[id]/page.tsx` (lines `485–492`).
   - **Why:** Showing *"Join Standby Queue"* when seats **are** available (`!isFull`) confuses evaluators. Keep the Standby CTA strictly for `isFull` (`availableSeats <= 0`), where the Standby & Promotion flow already works `100%` cleanly.
5. **Hide `"Rate This Trip"` Form Immediately After Review Submission (`SAFE TO REMOVE` / Simplify — 2 min)**
   - **Where:** `src/app/rides/[id]/page.tsx` (line `510`).
   - **Why:** Replace the form with the green `"Review published!"` confirmation card once submitted (`reviewMsg !== ""`), preventing accidental double-clicks that trigger `409 "You have already reviewed this trip"`.
6. **Optional Cut if Short on Polish Time — Direct `"Chat"` Shortcut Buttons on Unbooked Rides (`SAFE TO REMOVE` — 3 min)**
   - **Where:** `src/app/rides/[id]/page.tsx` (lines `351–358`) & `src/components/map/RideDetailPanel.tsx` (lines `293–300`).
   - **Why:** Booking a ride already auto-creates the trip chat room in `booking.service.ts` (`ensureTripChatRoom`). Hiding the pre-booking *"Chat"* button on public ride cards keeps anonymous/driver-self clicks (which fail with `400 "Cannot open a chat room with yourself"` when a driver views their own ride) completely out of the demo path.
